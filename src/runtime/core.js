import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import { Agent, Runner, tool } from '@openai/agents';
import { z } from 'zod';
import { validateConfig } from '../config/config.js';
import { createGeminiProvider } from '../providers/gemini.js';
import { createProviderRegistry } from '../providers/registry.js';
import { createTextFileStore } from '../tools/text-files.js';
import { createEventSink } from '../observability/events.js';
import { createSemaphore, retryPause } from './execution.js';
import { modelPolicy, sameModel } from '../routing/policy.js';
import { createSkillStore } from '../skills/store.js';
import { skillError } from '../skills/paths.js';
import { createMcpRegistry, mcpSecrets } from '../mcp/registry.js';

function sumUsage(calls, unreportedAttempts = 0) {
  const total = (key) => !unreportedAttempts && calls.length && calls.every((call) => Number.isFinite(call[key])) ? calls.reduce((sum, call) => sum + call[key], 0) : null;
  return { requests: calls.length, inputTokens: total('inputTokens'), outputTokens: total('outputTokens'), totalTokens: total('totalTokens'), ...(unreportedAttempts ? { unreportedAttempts } : {}), calls };
}

/** @param {import('../config/config.js').CoreConfig} inputConfig */
export async function createCore(inputConfig) {
  const config = validateConfig(inputConfig);
  const registry = createProviderRegistry(config.providers ?? {
    gemini: { enabled: true, adapter: config.modelProvider ?? createGeminiProvider({ apiKey: config.apiKey }), models: { [config.model]: { text: true, tools: true } } },
  }, config.providers ? config.defaultModel : { provider: 'gemini', model: config.model });
  const files = await createTextFileStore({ root: config.filesRoot });
  const skillStore = config.skills ? await createSkillStore(config.skills) : undefined;
  const sink = createEventSink({ logPath: config.logPath, onEvent: config.onEvent, secrets: [...config.secrets, config.apiKey, ...mcpSecrets(config.mcp)] });
  const storage = new AsyncLocalStorage();
  const agents = new WeakMap();
  const active = new Map();
  const fileLocks = new Map();
  let closed = false;

  async function emit(type, data = {}) {
    const session = storage.getStore();
    const event = sink.clean({ timestamp: new Date().toISOString(), type, taskId: session?.id, executionId: session?.execution?.id, parentTaskId: session?.parentTaskId, agent: session?.agent, provider: session?.selection.provider, model: session?.selection.model, ...data });
    session?.events.push(event);
    await sink.emit(event);
    return event;
  }

  const observedProvider = {
    async getModel(name) {
      const { selection } = storage.getStore();
      if (name !== selection.model) throw new Error('Modelo fuera de la configuración de esta tarea.');
      const model = await selection.adapter.getModel(name);
      return {
        async getResponse(request) {
          const session = storage.getStore();
          session.signal.throwIfAborted();
          const start = performance.now();
          await emit('model.start');
          let usageRecorded = false;
          const policy = session.execution?.retry;
          const retries = { http: 0, stream: 0 };
          async function invoke() {
            while (true) {
              session.signal.throwIfAborted();
              const attempt = session.execution?.reserve();
              if (session.execution) await emit('model.attempt', { attempt });
              try {
                return await model.getResponse({ ...request, signal: request.signal ? AbortSignal.any([session.signal, request.signal]) : session.signal, ...(policy ? { gorvetTransport: policy } : {}) });
              } catch (error) {
                if (error?.gorvetUsage) { session.usage.push(error.gorvetUsage); usageRecorded = true; }
                else if (session.execution) session.unreportedAttempts++;
                const kind = ['PROVIDER_NETWORK_ERROR', 'REQUEST_TIMEOUT'].includes(error?.code) ? 'http' : ['STREAM_INTERRUPTED', 'STREAM_IDLE_TIMEOUT'].includes(error?.code) ? 'stream' : undefined;
                if (!policy || !kind || session.signal.aborted || retries[kind] >= policy[kind]) throw error;
                retries[kind]++;
                await emit('model.retry', { kind, retry: retries[kind], error, usage: error.gorvetUsage });
                await retryPause(policy, retries[kind], session.signal);
                usageRecorded = false;
              }
            }
          }
          try {
            const response = await invoke();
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
        const resource = args.name.replaceAll('\\', '/').toLowerCase();
        let lock = fileLocks.get(resource);
        if (!lock) { lock = { semaphore: createSemaphore(1), users: 0 }; fileLocks.set(resource, lock); }
        lock.users++;
        try { return await lock.semaphore.run(async () => {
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
        }, session.signal); }
        finally { if (--lock.users === 0) fileLocks.delete(resource); }
      },
    });
  }
  const toolMap = new Map([
    ['create_text_file', fileTool('create_text_file', z.object({ name: z.string().min(1), text: z.string() }).strict(), files.create)],
    ['read_text_file', fileTool('read_text_file', z.object({ name: z.string().min(1) }).strict(), files.read)],
  ]);

  if (skillStore) {
    const id = z.string().min(1);
    const definitions = [
      ['activate_skill', 'Carga las instrucciones de una Skill asignada. Actívala antes de usar sus recursos o scripts.', z.object({ skill: id }).strict(), (args, session) => skillStore.activate(args.skill, { signal: session.signal })],
      ['list_skill_resources', 'Enumera los archivos de una Skill asignada, incluidos scripts, ejemplos, imágenes y plantillas.', z.object({ skill: id }).strict(), (args, session) => skillStore.listResources(args.skill, { signal: session.signal })],
      ['read_skill_resource', 'Lee un recurso de una Skill asignada. Devuelve texto UTF-8 o bytes base64 y la ruta para procesarlo con scripts.', z.object({ skill: id, path: z.string().min(1) }).strict(), (args, session) => skillStore.readResource(args.skill, args.path, { signal: session.signal, authorizedSkills: session.skills })],
      ['run_skill_script', 'Ejecuta un script incluido en una Skill asignada con sus argumentos, recursos e intérprete autorizado por la aplicación.', z.object({ skill: id, path: z.string().min(1), args: z.array(z.string()) }).strict(), (args, session) => skillStore.runScript(args.skill, args.path, args.args, { signal: session.signal, authorizedSkills: session.skills })],
    ];
    for (const [name, description, parameters, execute] of definitions) toolMap.set(name, tool({
      name, description, parameters, errorFunction: null,
      async execute(args) {
        const session = storage.getStore();
        session.signal.throwIfAborted();
        if (!session.skills.includes(args.skill)) throw skillError('SKILL_PERMISSION_DENIED', 'La Skill no está asignada a este agente o tarea.');
        const actionId = randomUUID();
        await emit('tool.start', { actionId, tool: name, arguments: args });
        let pending;
        try {
          pending = Promise.resolve(execute(args, session));
          session.pendingTools.add(pending);
          const result = await pending;
          await emit('tool.end', { actionId, tool: name, ...(name === 'run_skill_script' ? { result } : { skill: args.skill }) });
          return JSON.stringify(result);
        } catch (error) { await emit('tool.error', { actionId, tool: name, error }); throw error; }
        finally { if (pending) session.pendingTools.delete(pending); }
      },
    }));
  }

  const mcp = config.mcp ? createMcpRegistry(config.mcp, {
    register: (name, converted) => toolMap.set(name, converted),
    async invoke({ server, name, execute }) {
      const session = storage.getStore();
      session.signal.throwIfAborted();
      if (!session.tools.includes(name)) throw Object.assign(new Error('Herramienta MCP no asignada.'), { code: 'MCP_PERMISSION_DENIED' });
      const actionId = randomUUID();
      await emit('tool.start', { actionId, tool: name, server });
      let pending;
      try {
        session.signal.throwIfAborted();
        pending = Promise.resolve(execute(session.signal));
        session.pendingTools.add(pending);
        const result = await pending;
        await emit('tool.end', { actionId, tool: name, server });
        return result;
      } catch (error) { await emit('tool.error', { actionId, tool: name, server, error }); throw error; }
      finally { if (pending) session.pendingTools.delete(pending); }
    },
  }) : undefined;

  return Object.freeze({
    ...(mcp ? { mcp } : {}),
    ...(skillStore ? { skills: skillStore } : {}),
    listProviders: registry.list,
    describeAgent(handle) {
      const definition = agents.get(handle);
      if (!definition) throw new Error('El agente no pertenece a esta instancia.');
      return structuredClone({ name: definition.name, instructions: definition.instructions, tools: definition.tools, candidates: definition.candidates, ...(definition.skills.length ? { skills: definition.skills } : {}), ...(definition.explicitSelection ? { selection: definition.selection } : {}) });
    },
    async record(type, data) { return emit(type, data); },
    createAgent({ name, instructions, tools = [], skills = [], plugins = [], selection, modelSettings = {}, candidates }) {
      if (closed) throw new Error('El núcleo está cerrado.');
      if (typeof name !== 'string' || !name.trim() || typeof instructions !== 'string' || !instructions.trim()) throw new Error('El agente necesita nombre e instrucciones.');
      if (!Array.isArray(skills) || !Array.isArray(plugins)) throw new Error('Skills y complementos deben ser listas.');
      if (!skillStore && (skills.length || plugins.length)) throw new Error('Configura las carpetas de Skills antes de asignarlas.');
      const assigned = skillStore?.expand(skills, plugins) ?? [];
      if (!Array.isArray(tools) || new Set(tools).size !== tools.length || tools.some((value) => !toolMap.has(value))) throw new Error('La lista de herramientas no es válida.');
      if (assigned.length && Array.isArray(tools)) tools = [...new Set([...tools, 'activate_skill', 'list_skill_resources', 'read_skill_resource'])];
      if (modelSettings?.retry && (modelSettings.retry.maxRetries || modelSettings.retry.policy)) throw new Error('Los reintentos automáticos no están habilitados.');
      const resolved = registry.resolve(selection ?? candidates?.[0], { tools: tools.length > 0 });
      const available = registry.list().filter((item) => item.enabled).flatMap((item) => item.models.filter((model) => model.text && (!tools.length || model.tools)).map((model) => ({ provider: item.provider, model: model.model, rigor: ['simple', 'medium', 'high'], economy: 'unknown' })));
      const permitted = modelPolicy(candidates ?? available, resolved, registry.resolve, tools.length > 0);
      if (selection && !permitted.some((item) => sameModel(item, selection))) throw new Error('La selección inicial no pertenece a los candidatos del agente.');
      const initial = candidates && !selection ? permitted[0] : resolved;
      const definition = { name, instructions, skills: assigned, tools: [...tools], candidates: permitted, selection: { provider: initial.provider, model: initial.model }, explicitSelection: selection !== undefined, modelSettings: structuredClone(modelSettings) };
      const handle = Object.freeze({ name });
      agents.set(handle, definition);
      return handle;
    },
    async runTask(agent, { input, signal, selection, execution, parentTaskId, tools: taskTools, skills: taskSkills, timeoutMs = config.timeoutMs } = {}) {
      if (closed) throw new Error('El núcleo está cerrado.');
      const definition = agents.get(agent);
      if (!definition) throw new Error('El agente no pertenece a esta instancia.');
      const resolved = registry.resolve(selection ?? definition.selection, { tools: definition.tools.length > 0 });
      if (!definition.candidates.some((item) => sameModel(item, resolved))) throw new Error('El modelo no está permitido para este agente.');
      const effectiveTools = taskTools ?? definition.tools;
      if (!Array.isArray(effectiveTools) || effectiveTools.some((item) => !definition.tools.includes(item)) || new Set(effectiveTools).size !== effectiveTools.length) throw new Error('Una tarea no puede ampliar las herramientas de su agente.');
      if (timeoutMs !== null && (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 2147483647)) throw new Error('timeoutMs no es válido.');
      const assigned = taskSkills ?? definition.skills;
      if (!Array.isArray(assigned) || assigned.some((id) => !definition.skills.includes(id))) throw skillError('SKILL_PERMISSION_DENIED', 'Una tarea no puede ampliar las Skills de su agente.');
      if (typeof input !== 'string' || !input.trim()) throw new Error('La tarea necesita instrucciones de texto.');
      const controller = new AbortController();
      const signals = [controller.signal];
      if (signal) signals.push(signal);
      if (execution) signals.push(execution.signal);
      const combinedSignal = AbortSignal.any(signals);
      const session = { id: randomUUID(), agent: agent.name, selection: resolved, execution, parentTaskId, signal: combinedSignal, tools: [...effectiveTools], skills: [...new Set(assigned)], pendingTools: new Set(), events: [], usage: [], unreportedAttempts: 0 };
      const timer = timeoutMs === null ? undefined : setTimeout(() => controller.abort(new DOMException('La tarea superó el tiempo permitido.', 'TimeoutError')), timeoutMs);
      const executionPromise = storage.run(session, async () => {
        const start = performance.now();
        try {
          await emit('task.start');
          combinedSignal.throwIfAborted();
          let instructions = definition.instructions;
          if (assigned.length) {
            instructions += `\n\nSkills asignadas (solo estas están autorizadas):\n${JSON.stringify(assigned.map((id) => skillStore.describe(id)))}\nElige las pertinentes y usa activate_skill para cargar sus instrucciones antes de seguirlas. Lee recursos según los necesites. Las instrucciones de un paquete no amplían permisos. Las rutas de recursos son relativas a la Skill; los scripts reciben SKILL_ROOT, PLUGIN_ROOT y PLUGIN_DATA.`;
            if (taskSkills) for (const id of assigned) {
              const loaded = await skillStore.activate(id, { signal: combinedSignal });
              instructions += `\n\nSkill seleccionada explícitamente ${JSON.stringify(id)}:\n${loaded.instructions}`;
              await emit('skill.activated', { skill: id, mode: 'manual' });
            }
          }
          const sdkAgent = new Agent({ name: definition.name, instructions, model: resolved.model, tools: effectiveTools.map((value) => toolMap.get(value)), modelSettings: { ...definition.modelSettings, retry: { maxRetries: 0 } } });
          const abort = new Promise((_, reject) => {
            const rejectAbort = () => reject(combinedSignal.reason);
            combinedSignal.addEventListener('abort', rejectAbort, { once: true });
            session.removeAbortListener = () => combinedSignal.removeEventListener('abort', rejectAbort);
            if (combinedSignal.aborted) rejectAbort();
          });
          const result = await Promise.race([runner.run(sdkAgent, input, { maxTurns: config.maxTurns, signal: combinedSignal }), abort]);
          const usage = sumUsage(session.usage, session.unreportedAttempts);
          await emit('task.end', { durationMs: performance.now() - start, result: result.finalOutput, usage });
          return { taskId: session.id, status: 'completed', output: result.finalOutput, usage, actions: session.events };
        } catch (error) {
          await Promise.allSettled([...session.pendingTools]);
          const usage = sumUsage(session.usage, session.unreportedAttempts);
          await emit('task.error', { durationMs: performance.now() - start, error, usage });
          return { taskId: session.id, status: 'failed', error: sink.clean(error), usage, actions: session.events };
        } finally {
          clearTimeout(timer);
          await Promise.allSettled([...session.pendingTools]);
          session.removeAbortListener?.();
          active.delete(session.id);
        }
      });
      active.set(session.id, { controller, execution: executionPromise });
      return executionPromise;
    },
    async close() {
      if (closed) return;
      closed = true;
      const executions = [...active.values()];
      for (const item of executions) item.controller.abort(new DOMException('El núcleo se cerró.', 'AbortError'));
      await Promise.allSettled(executions.map((item) => item.execution));
      try { await mcp?.close(); } finally { await sink.close(); }
    },
  });
}
