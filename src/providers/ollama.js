import { toChatRequest } from './chat-completions.js';
import { reportedUsage, modelResponse, failure, httpFailure, unsupported, transport, withUsage } from './protocol.js';
import { randomUUID } from 'node:crypto';

export function createOllamaProvider({ baseUrl, apiKey, fetchImpl = fetch } = {}) {
  const url = new URL(baseUrl);
  if (url.username || url.password || url.search || url.hash || url.pathname !== '/' || (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['127.0.0.1', '[::1]', 'localhost'].includes(url.hostname)))) throw new Error('Ollama requiere un origen HTTPS, o HTTP en loopback.');
  return Object.freeze({ getModel: (name) => ({
    name,
    async getResponse(request) {
      const translated = toChatRequest(name, request);
      if (translated.tool_choice !== undefined) throw unsupported('Ollama nativo no admite toolChoice en este adaptador.');
      const messages = translated.messages.map((message) => ({ ...message, ...(message.tool_calls ? { tool_calls: message.tool_calls.map((call) => ({ function: { name: call.function.name, arguments: JSON.parse(call.function.arguments) } })) } : {}) }));
      // Ollama identifica los resultados por nombre de herramienta, no por call_id.
      const names = new Map();
      for (const message of translated.messages) for (const call of message.tool_calls ?? []) names.set(call.id, call.function.name);
      for (const message of messages) if (message.role === 'tool') { message.tool_name = names.get(message.tool_call_id); delete message.tool_call_id; }
      const options = { ...(translated.temperature !== undefined ? { temperature: translated.temperature } : {}), ...(translated.top_p !== undefined ? { top_p: translated.top_p } : {}), ...(translated.max_tokens !== undefined ? { num_predict: translated.max_tokens } : {}) };
      request.signal?.throwIfAborted();
      const body = await transport(fetchImpl, new URL('/api/chat', url), { method: 'POST', headers: { 'Content-Type': 'application/json', ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}) }, body: JSON.stringify({ model: name, messages, stream: false, ...(translated.tools ? { tools: translated.tools } : {}), options }), signal: request.signal, timeoutMs: request.gorvetTransport?.requestTimeoutMs, parseJson: true });
      const total = Number.isFinite(body.prompt_eval_count) && Number.isFinite(body.eval_count) ? body.prompt_eval_count + body.eval_count : null;
      const usage = reportedUsage('ollama', body.prompt_eval_count, body.eval_count, total);
      return withUsage(usage, () => {
      if (!body.done || (body.done_reason && body.done_reason !== 'stop')) throw failure('MODEL_INCOMPLETE', 'Ollama no completó la respuesta.', usage);
      const output = [];
      if (body.message?.content) output.push({ type: 'message', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: body.message.content }] });
      for (const call of body.message?.tool_calls ?? []) {
        if (!call.function?.name || !call.function.arguments || typeof call.function.arguments !== 'object' || Array.isArray(call.function.arguments)) throw failure('INVALID_RESPONSE', 'Llamada Ollama no válida.', usage);
        output.push({ type: 'function_call', name: call.function.name, arguments: JSON.stringify(call.function.arguments), callId: randomUUID(), status: 'completed' });
      }
      return modelResponse(output, usage);
      }, request.signal);
    },
    async *getStreamedResponse() { throw unsupported('Streaming público no habilitado.'); },
  }) });
}
