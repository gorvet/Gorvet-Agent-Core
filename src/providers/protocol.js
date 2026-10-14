import { Usage } from '@openai/agents';

export const unsupported = (detail) => Object.assign(new Error(detail), { code: 'UNSUPPORTED_CAPABILITY' });
export function validateRequest(request, allowed) {
  if (request.conversationId || request.previousResponseId || request.prompt || request.handoffs?.length) throw unsupported('No se admite estado remoto, plantillas ni handoffs.');
  if (request.outputType && request.outputType !== 'text' && request.outputType.type !== 'text') throw unsupported('Solo se admite salida de texto.');
  for (const [key, value] of Object.entries(request.modelSettings ?? {})) {
    if (value == null || (key === 'reasoning' && request._internal?.reasoningEffortImplicit)) continue;
    if (!allowed.includes(key)) throw unsupported(`Opción no admitida: ${key}.`);
    if (key === 'retry' && (value.maxRetries || value.policy)) throw unsupported('No se admiten reintentos automáticos.');
  }
  for (const item of request.tools ?? []) {
    if (item.type !== 'function' || item.namespace || item.deferLoading || item.allowedCallers) throw unsupported('Solo se admiten funciones locales simples.');
  }
}
export function plainText(content) {
  if (typeof content === 'string') return content;
  const parts = Array.isArray(content) ? content : [content];
  return parts.map((part) => {
    if (!part || !['input_text', 'output_text', 'text'].includes(part.type) || typeof part.text !== 'string') throw unsupported('Solo se admite contenido de texto.');
    return part.text;
  }).join('\n');
}
export const inputItems = (request) => typeof request.input === 'string' ? [{ role: 'user', content: request.input }] : request.input;
export function reportedUsage(source, input, output, total) {
  const count = (value) => Number.isFinite(value) && value >= 0 ? value : null;
  return { source, inputTokens: count(input), outputTokens: count(output), totalTokens: count(total) };
}
export function modelResponse(output, usage) {
  if (!output.length) throw failure('EMPTY_RESPONSE', 'El proveedor devolvió una respuesta vacía.', usage);
  return { output, usage: new Usage({ requests: 1, inputTokens: usage.inputTokens ?? 0, outputTokens: usage.outputTokens ?? 0, totalTokens: usage.totalTokens ?? 0 }), providerData: { gorvetUsage: usage } };
}
export function withUsage(usage, convert, signal) {
  try { signal?.throwIfAborted(); return convert(); }
  catch (error) {
    if (error.gorvetUsage) throw error;
    throw failure(error.code ?? (signal?.aborted ? 'ABORTED' : 'INVALID_RESPONSE'), signal?.aborted ? 'Solicitud cancelada después de recibir la respuesta.' : 'El proveedor devolvió contenido no válido o no admitido.', usage);
  }
}
export function failure(code, message, usage) {
  const error = Object.assign(new Error(message), { code });
  if (usage) Object.defineProperty(error, 'gorvetUsage', { value: usage });
  return error;
}
export function httpFailure(status) {
  return failure(status === 401 || status === 403 ? 'AUTHORIZATION_FAILED' : status === 429 ? 'QUOTA_EXCEEDED' : 'PROVIDER_HTTP_ERROR', `El proveedor rechazó la solicitud (HTTP ${status}).`);
}
export async function transport(fetchImpl, url, options) {
  const { timeoutMs, parseJson = false, ...request } = options;
  const controller = new AbortController();
  const timer = timeoutMs ? setTimeout(() => controller.abort(), timeoutMs) : undefined;
  const signal = options.signal ? AbortSignal.any([options.signal, controller.signal]) : controller.signal;
  try {
    const response = await fetchImpl(url, { ...request, signal, redirect: 'error' });
    if (!parseJson) return response;
    if (!response.ok) throw httpFailure(response.status);
    try { return await response.json(); }
    catch { signal.throwIfAborted(); throw failure('INVALID_RESPONSE', 'El proveedor devolvió JSON no válido.'); }
  }
  catch (error) {
    options.signal?.throwIfAborted();
    if (['AUTHORIZATION_FAILED', 'QUOTA_EXCEEDED', 'PROVIDER_HTTP_ERROR', 'INVALID_RESPONSE'].includes(error.code)) throw error;
    throw failure(controller.signal.aborted ? 'REQUEST_TIMEOUT' : 'PROVIDER_NETWORK_ERROR', 'No se pudo contactar con el proveedor configurado.');
  }
  finally { clearTimeout(timer); }
}
