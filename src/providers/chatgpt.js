import { validateRequest, plainText, inputItems, reportedUsage, modelResponse, failure, httpFailure, unsupported, transport, withUsage } from './protocol.js';

export function toResponsesRequest(model, request) {
  validateRequest(request, ['retry', 'preserveRawUsage', 'reasoning']);
  const reasoning = request._internal?.reasoningEffortImplicit ? undefined : request.modelSettings?.reasoning;
  if (reasoning != null && (typeof reasoning !== 'object' || reasoning.effort !== 'low' || Object.keys(reasoning).some((key) => key !== 'effort'))) throw unsupported('En esta etapa solo se admite reasoning: { effort: "low" } explícito.');
  const input = [];
  const calls = new Set();
  for (const item of inputItems(request)) {
    if (item.type === 'function_call') {
      calls.add(item.callId);
      input.push(item.providerData?.responsesItem ?? { type: 'function_call', call_id: item.callId, name: item.name, arguments: item.arguments, namespace: 'gorvet' });
    } else if (item.type === 'function_call_result') {
      if (!calls.has(item.callId)) throw unsupported('Resultado sin llamada correspondiente.');
      input.push({ type: 'function_call_output', call_id: item.callId, output: plainText(item.output) });
    } else if (item.providerData?.responsesItem && ['reasoning', 'message'].includes(item.type)) input.push(structuredClone(item.providerData.responsesItem));
    else if ((!item.type || item.type === 'message') && ['user', 'assistant', 'developer'].includes(item.role)) input.push({ role: item.role, content: plainText(item.content) });
    else throw unsupported('ChatGPT no admite este elemento de historial. Usa instructions para instrucciones del sistema.');
  }
  const tools = request.tools?.length ? [{ type: 'namespace', name: 'gorvet', description: 'Herramientas locales autorizadas para esta tarea.', tools: request.tools.map(({ name, description, parameters, strict }) => ({ type: 'function', name, description, parameters, strict: strict ?? true })) }] : [];
  return { model, input, store: false, stream: true, include: ['reasoning.encrypted_content'], ...(reasoning ? { reasoning: { effort: 'low' } } : {}), ...(request.systemInstructions ? { instructions: request.systemInstructions } : {}), ...(tools.length ? { tools } : {}) };
}

const usageOf = (response) => reportedUsage('chatgpt', response?.usage?.input_tokens, response?.usage?.output_tokens, response?.usage?.total_tokens);
export function fromResponsesResponse(response, usage = usageOf(response)) {
  return withUsage(usage, () => {
  if (response.status !== 'completed') throw failure('MODEL_INCOMPLETE', 'ChatGPT no completó la respuesta.', usage);
  const output = [];
  for (const item of response.output ?? []) {
    const providerData = { responsesItem: structuredClone(item) };
    if (item.type === 'message' && item.role === 'assistant') output.push({ type: 'message', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: plainText(item.content) }], providerData });
    else if (item.type === 'reasoning') output.push({ type: 'reasoning', id: item.id, content: [], providerData });
    else if (item.type === 'function_call' && item.name && typeof item.arguments === 'string' && item.call_id && (!item.namespace || item.namespace === 'gorvet')) {
      try { JSON.parse(item.arguments); } catch { throw failure('INVALID_RESPONSE', 'ChatGPT devolvió argumentos no válidos.', usage); }
      output.push({ type: 'function_call', callId: item.call_id, name: item.name, arguments: item.arguments, status: 'completed', providerData });
    } else throw failure('UNSUPPORTED_CAPABILITY', 'ChatGPT devolvió contenido no admitido.', usage);
  }
  if (!output.some((item) => item.type !== 'reasoning')) throw failure('EMPTY_RESPONSE', 'ChatGPT no devolvió texto ni herramientas.', usage);
  return modelResponse(output, usage);
  });
}

/** Lee SSE hasta el evento terminal; los deltas nunca acreditan éxito. */
export async function consumeResponsesStream(response, signal, { idleTimeoutMs } = {}) {
  const contentType = response.headers.get('content-type');
  // Algunos transportes omiten la cabecera: el framing y el evento terminal siguen siendo obligatorios.
  if ((contentType && !contentType.toLowerCase().includes('text/event-stream')) || !response.body) throw failure('INVALID_STREAM', 'ChatGPT no devolvió un stream SSE.');
  const reader = response.body.getReader();
  let idleTimer;
  let idleExpired = false;
  const resetIdle = () => {
    clearTimeout(idleTimer);
    if (idleTimeoutMs) idleTimer = setTimeout(() => { idleExpired = true; reader.cancel().catch(() => {}); }, idleTimeoutMs);
  };
  const cancel = () => { reader.cancel(signal.reason).catch(() => {}); };
  signal?.addEventListener('abort', cancel, { once: true });
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let buffer = '';
  let usage;
  let completed;
  const finishedItems = new Map();
  function event(block) {
    const data = block.split('\n').filter((line) => line.startsWith('data:')).map((line) => line.slice(5).trimStart()).join('\n');
    if (!data || data === '[DONE]') return;
    let item;
    try { item = JSON.parse(data); } catch { throw failure('INVALID_STREAM', 'Evento SSE no válido.', usage); }
    if (item.type === 'response.output_item.done' && Number.isSafeInteger(item.output_index) && item.output_index >= 0 && item.item) finishedItems.set(item.output_index, item.item);
    if (item.response?.usage || ['response.completed', 'response.failed', 'response.incomplete'].includes(item.type)) {
      const snapshot = usageOf(item.response);
      // Son snapshots acumulados, no incrementos. Ausencia no borra lo ya reportado.
      usage = Object.fromEntries(Object.entries(snapshot).map(([key, value]) => [key, value ?? usage?.[key] ?? null]));
    }
    if (item.type === 'response.completed') { completed = item.response; return; }
    if (['response.failed', 'response.incomplete', 'error'].includes(item.type)) {
      const rawCode = item.response?.error?.code ?? item.code;
      const code = ['subscription_sharing_usage_limit_exceeded', 'subscription_sharing_usage_unavailable'].includes(rawCode) ? rawCode : item.type === 'response.incomplete' ? 'MODEL_INCOMPLETE' : 'PROVIDER_ERROR';
      throw failure(code, 'ChatGPT no pudo completar la inferencia; revisa los permisos y límites de uso de tu cuenta.', usage);
    }
  }
  try {
    resetIdle();
    while (!completed) {
      signal?.throwIfAborted();
      const { done, value } = await reader.read();
      if (idleExpired) throw failure('STREAM_IDLE_TIMEOUT', 'El stream superó el tiempo de inactividad.', usage);
      if (done) { buffer += decoder.decode(); break; }
      resetIdle();
      buffer = (buffer + decoder.decode(value, { stream: true })).replace(/\r\n/g, '\n');
      if (buffer.length > 8 * 1024 * 1024) throw failure('INVALID_STREAM', 'Evento SSE demasiado grande.', usage);
      let boundary;
      while ((boundary = buffer.indexOf('\n\n')) >= 0) { const block = buffer.slice(0, boundary); buffer = buffer.slice(boundary + 2); event(block); }
    }
    if (!completed && buffer.trim()) event(buffer);
    signal?.throwIfAborted();
    if (!completed) throw failure('STREAM_INTERRUPTED', 'El stream terminó sin response.completed.', usage);
    const output = completed.output?.length ? completed.output : [...finishedItems].sort(([left], [right]) => left - right).map(([, item]) => item);
    return fromResponsesResponse({ ...completed, output }, usage);
  } catch (error) {
    const safeCodes = new Set(['INVALID_STREAM', 'STREAM_INTERRUPTED', 'STREAM_IDLE_TIMEOUT', 'MODEL_INCOMPLETE', 'PROVIDER_ERROR', 'EMPTY_RESPONSE', 'INVALID_RESPONSE', 'UNSUPPORTED_CAPABILITY', 'subscription_sharing_usage_limit_exceeded', 'subscription_sharing_usage_unavailable']);
    const code = signal?.aborted ? (signal.reason?.name === 'TimeoutError' ? 'TIMED_OUT' : 'ABORTED') : safeCodes.has(error?.code) ? error.code : 'STREAM_INTERRUPTED';
    // Los errores del lector pueden contener datos remotos o credenciales desconocidas.
    throw failure(code, code === 'ABORTED' ? 'La lectura del stream fue cancelada.' : code === 'TIMED_OUT' ? 'La lectura del stream superó el tiempo permitido.' : 'ChatGPT no pudo completar la lectura del stream.', usage);
  } finally { clearTimeout(idleTimer); signal?.removeEventListener('abort', cancel); await reader.cancel().catch(() => {}); reader.releaseLock(); }
}

export function createChatGPTProvider({ auth, fetchImpl = fetch } = {}) {
  if (typeof auth?.authorizeModel !== 'function') throw new Error('ChatGPT requiere una sesión OAuth oficial con autorización de modelo.');
  return Object.freeze({ getModel: (name) => ({
    name,
    async getResponse(request) {
      const body = toResponsesRequest(name, request);
      request.signal?.throwIfAborted();
      const token = await auth.authorizeModel(name, { signal: request.signal });
      const response = await transport(fetchImpl, 'https://api.openai.com/v1/responses', { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: request.signal, timeoutMs: request.gorvetTransport?.requestTimeoutMs });
      if (!response.ok) throw httpFailure(response.status);
      return consumeResponsesStream(response, request.signal, { idleTimeoutMs: request.gorvetTransport?.streamIdleTimeoutMs });
    },
    async *getStreamedResponse() { throw unsupported('El streaming se consume internamente en esta etapa.'); },
  }) });
}
