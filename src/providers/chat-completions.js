import { randomUUID } from 'node:crypto';
import { validateRequest, plainText, inputItems, reportedUsage, modelResponse, failure, httpFailure, unsupported, transport, withUsage } from './protocol.js';

export function toChatRequest(model, request) {
  validateRequest(request, ['temperature', 'topP', 'maxTokens', 'toolChoice', 'retry', 'preserveRawUsage']);
  const messages = request.systemInstructions ? [{ role: 'system', content: request.systemInstructions }] : [];
  const calls = new Set();
  for (const item of inputItems(request)) {
    if (item.type === 'function_call') {
      calls.add(item.callId);
      const call = { id: item.callId, type: 'function', function: { name: item.name, arguments: item.arguments } };
      if (messages.at(-1)?.role === 'assistant' && messages.at(-1).tool_calls) messages.at(-1).tool_calls.push(call);
      else messages.push({ role: 'assistant', content: null, tool_calls: [call] });
    } else if (item.type === 'function_call_result') {
      if (!calls.has(item.callId)) throw unsupported('Resultado sin llamada de herramienta.');
      messages.push({ role: 'tool', tool_call_id: item.callId, content: plainText(item.output) });
    } else if ((!item.type || item.type === 'message') && ['user', 'assistant', 'system', 'developer'].includes(item.role)) messages.push({ role: item.role, content: plainText(item.content) });
    else throw unsupported('Elemento de historial no admitido.');
  }
  const settings = request.modelSettings ?? {};
  const tools = (request.tools ?? []).map(({ name, description, parameters }) => ({ type: 'function', function: { name, description, parameters } }));
  const choice = settings.toolChoice;
  if (choice && choice !== 'auto' && !tools.length) throw unsupported('toolChoice requiere herramientas.');
  if (choice && !['auto', 'none', 'required'].includes(choice) && !tools.some((item) => item.function.name === choice)) throw unsupported('Herramienta no autorizada.');
  return { model, messages, stream: false, ...(tools.length ? { tools } : {}),
    ...(choice ? { tool_choice: ['auto', 'none', 'required'].includes(choice) ? choice : { type: 'function', function: { name: choice } } } : {}),
    ...(settings.temperature !== undefined ? { temperature: settings.temperature } : {}),
    ...(settings.topP !== undefined ? { top_p: settings.topP } : {}),
    ...(settings.maxTokens !== undefined ? { max_tokens: settings.maxTokens } : {}),
  };
}
export function fromChatResponse(body, source, signal) {
  const usage = reportedUsage(source, body.usage?.prompt_tokens, body.usage?.completion_tokens, body.usage?.total_tokens);
  return withUsage(usage, () => {
  const choice = body.choices?.[0];
  if (!choice || !['stop', 'tool_calls'].includes(choice.finish_reason)) throw failure('MODEL_INCOMPLETE', 'El proveedor no completó la respuesta.', usage);
  const output = [];
  if (choice.message?.content) output.push({ type: 'message', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: plainText(choice.message.content) }] });
  for (const call of choice.message?.tool_calls ?? []) {
    if (call.type !== 'function' || !call.function?.name || typeof call.function.arguments !== 'string') throw failure('INVALID_RESPONSE', 'Llamada de herramienta no válida.', usage);
    JSON.parse(call.function.arguments);
    output.push({ type: 'function_call', name: call.function.name, callId: call.id ?? randomUUID(), arguments: call.function.arguments, status: 'completed' });
  }
  return modelResponse(output, usage);
  }, signal);
}

/** Groq usa su contrato Chat Completions; no se presume paridad con Responses. */
export function createGroqProvider({ apiKey, fetchImpl = fetch } = {}) {
  if (!apiKey) throw new Error('Falta GROQ_API_KEY.');
  return Object.freeze({ getModel: (name) => ({
    name,
    async getResponse(request) {
      const body = toChatRequest(name, request);
      request.signal?.throwIfAborted();
      const response = await transport(fetchImpl, 'https://api.groq.com/openai/v1/chat/completions', { method: 'POST', headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: request.signal, timeoutMs: request.gorvetTransport?.requestTimeoutMs, parseJson: true });
      return fromChatResponse(response, 'groq', request.signal);
    },
    async *getStreamedResponse() { throw unsupported('Streaming público no habilitado.'); },
  }) });
}
