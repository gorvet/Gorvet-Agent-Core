import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import { Agent, Runner, tool } from '@openai/agents';
import { z } from 'zod';
import { validateConfig } from '../config/config.js';
import { createGeminiProvider } from '../providers/gemini.js';
import { createTextFileStore } from '../tools/text-files.js';
import { createEventSink } from '../observability/events.js';

function sumUsage(calls) {
  const total = (key) => calls.length && calls.every((call) => Number.isFinite(call[key])) ? calls.reduce((sum, call) => sum + call[key], 0) : null;
  return { requests: calls.length, inputTokens: total('inputTokens'), outputTokens: total('outputTokens'), totalTokens: total('totalTokens'), calls };
}

/** @param {import('../config/config.js').CoreConfig} inputConfig */
export async function createCore(inputConfig) {
  const config = validateConfig(inputConfig);
  const files = await createTextFileStore({ root: config.filesRoot });
  const sink = createEventSink({ logPath: config.logPath, onEvent: config.onEvent, secrets: [...config.secrets, config.apiKey] });
  const storage = new AsyncLocalStorage();
  const agents = new WeakMap();
  const active = new Map();
  let closed = false;
  const provider = config.modelProvider ?? createGeminiProvider({ apiKey: config.apiKey });

  async function emit(type, data = {}) {
    const session = storage.getStore();
    const event = sink.clean({ timestamp: new Date().toISOString(), type, taskId: session?.id, agent: session?.agent, model: config.model, ...data });
    session?.events.push(event);
    await sink.emit(event);
  }

  const observedProvider = {
    async getModel(name) {
      if (name !== config.model) throw new Error('Modelo fuera de la configuración de esta instancia.');
      const model = await provider.getModel(name);
      return {
        async getResponse(request) {
          const session = storage.getStore();
          session.signal.throwIfAborted();
          const start = performance.now();
          await emit('model.start');
          let usageRecorded = false;
          try {
            const response = await model.getResponse({ ...request, signal: request.signal ? AbortSignal.any([session.signal, request.signal]) : session.signal });
            const usage = response.providerData?.gorvetUsage ?? { source: 'unreported', inputTokens: null, outputTokens: null, totalTokens: null };
            session.usage.push(usage);
            usageRecorded = true;
            session.signal.throwIfAborted();
            await emit('model.end', { durationMs: performance.now() - start, usage });
            return response;
          } catch (error) {
            const usage = error?.gorvetUsage;
            if (!usageRecorded && usage) session.usage.push(usage);
            await emit('model.error', { durationMs: performance.now() - start, error, ...(usage ? { usage } : {}) });
            throw error;
          }
        },
        async *getStreamedResponse() { throw new Error('Streaming no habilitado.'); },
      };
    },
  };
  const runner = new Runner({ modelProvider: observedProvider, tracingDisabled: true, traceIncludeSensitiveData: false, toolNotFoundBehavior: 'raise_error' });

  function fileTool(name, parameters, execute) {
    return tool({
      name,
      description: name === 'create_text_file' ? 'Crea un archivo .txt UTF-8 en la carpeta autorizada, sin sobrescribir; máximo 64 KiB.' : 'Lee un archivo .txt UTF-8 existente en la carpeta autorizada; máximo 64 KiB.',
      parameters,
      errorFunction: null,
      async execute(args) {
        const session = storage.getStore();
        session.signal.throwIfAborted();
        const actionId = randomUUID();
        await emit('tool.start', { actionId, tool: name, arguments: args });
        try {
          const result = await execute(args, { signal: session.signal });
          await emit('tool.end', { actionId, tool: name, result });
          return JSON.stringify(result);
        } catch (error) {
          await emit('tool.error', { actionId, tool: name, error });
          throw error;
        }
      },
    });
  }
  const toolMap = new Map([
    ['create_text_file', fileTool('create_text_file', z.object({ name: z.string().min(1), text: z.string() }).strict(), files.create)],
    ['read_text_file', fileTool('read_text_file', z.object({ name: z.string().min(1) }).strict(), files.read)],
  ]);

  return Object.freeze({
    createAgent({ name, instructions, tools = [] }) {
      if (closed) throw new Error('El núcleo está cerrado.');
      if (typeof name !== 'string' || !name.trim() || typeof instructions !== 'string' || !instructions.trim()) throw new Error('El agente necesita nombre e instrucciones.');
      if (!Array.isArray(tools) || new Set(tools).size !== tools.length || tools.some((value) => !toolMap.has(value))) throw new Error('La lista de herramientas no es válida.');
      const sdkAgent = new Agent({ name, instructions, model: config.model, tools: tools.map((value) => toolMap.get(value)), modelSettings: { retry: { maxRetries: 0 } } });
      const handle = Object.freeze({ name });
      agents.set(handle, sdkAgent);
      return handle;
    },
    async runTask(agent, { input, signal } = {}) {
      if (closed) throw new Error('El núcleo está cerrado.');
      const sdkAgent = agents.get(agent);
      if (!sdkAgent) throw new Error('El agente no pertenece a esta instancia.');
      if (typeof input !== 'string' || !input.trim()) throw new Error('La tarea necesita instrucciones de texto.');
      const controller = new AbortController();
      const signals = [controller.signal];
      if (signal) signals.push(signal);
      const combinedSignal = AbortSignal.any(signals);
      const session = { id: randomUUID(), agent: agent.name, signal: combinedSignal, events: [], usage: [] };
      const timer = setTimeout(() => controller.abort(new DOMException('La tarea superó el tiempo permitido.', 'TimeoutError')), config.timeoutMs);
      const execution = storage.run(session, async () => {
        const start = performance.now();
        try {
          await emit('task.start');
          combinedSignal.throwIfAborted();
          const abort = new Promise((_, reject) => {
            const rejectAbort = () => reject(combinedSignal.reason);
            combinedSignal.addEventListener('abort', rejectAbort, { once: true });
            session.removeAbortListener = () => combinedSignal.removeEventListener('abort', rejectAbort);
            if (combinedSignal.aborted) rejectAbort();
          });
          const result = await Promise.race([runner.run(sdkAgent, input, { maxTurns: config.maxTurns, signal: combinedSignal }), abort]);
          const usage = sumUsage(session.usage);
          await emit('task.end', { durationMs: performance.now() - start, result: result.finalOutput, usage });
          return { taskId: session.id, status: 'completed', output: result.finalOutput, usage, actions: session.events };
        } catch (error) {
          const usage = sumUsage(session.usage);
          await emit('task.error', { durationMs: performance.now() - start, error, usage });
          return { taskId: session.id, status: 'failed', error: sink.clean(error), usage, actions: session.events };
        } finally {
          clearTimeout(timer);
          session.removeAbortListener?.();
          active.delete(session.id);
        }
      });
      active.set(session.id, { controller, execution });
      return execution;
    },
    async close() {
      if (closed) return;
      closed = true;
      const executions = [...active.values()];
      for (const item of executions) item.controller.abort(new DOMException('El núcleo se cerró.', 'AbortError'));
      await Promise.allSettled(executions.map((item) => item.execution));
      await sink.close();
    },
  });
}
