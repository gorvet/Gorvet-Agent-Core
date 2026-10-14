import { randomUUID } from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import { Usage } from '@openai/agents';

const unsupported = (detail) => Object.assign(new Error(`Gemini: ${detail}`), { code: 'UNSUPPORTED_CAPABILITY' });

function textParts(content) {
  if (typeof content === 'string') return [{ text: content }];
  if (!Array.isArray(content)) throw unsupported('el contenido debe ser texto.');
  return content.map((part) => {
    if (!['input_text', 'output_text', 'text'].includes(part.type) || typeof part.text !== 'string') {
      throw unsupported('solo se admite texto en esta etapa.');
    }
    return { text: part.text };
  });
}

/** Traduce historial explícito; conserva cada turno nativo una sola vez. */
export function toGeminiRequest(name, request) {
  if (request.conversationId || request.previousResponseId || request.prompt) throw unsupported('no se admite estado remoto ni plantillas hospedadas.');
  if (request.handoffs?.length) throw unsupported('los handoffs pertenecen a una etapa posterior.');
  if (request.outputType && request.outputType !== 'text' && request.outputType.type !== 'text') throw unsupported('solo se admite salida de texto.');
  const config = { candidateCount: 1, abortSignal: request.signal };
  const settings = request.modelSettings ?? {};
  const allowed = new Set(['temperature', 'topP', 'maxTokens', 'toolChoice', 'timeoutMs', 'preserveRawUsage', 'retry']);
  for (const [key, value] of Object.entries(settings)) {
    if (value == null) continue;
    if (key === 'reasoning' && request._internal?.reasoningEffortImplicit) continue;
    if (!allowed.has(key)) throw unsupported(`opción no admitida: ${key}.`);
    if (key === 'retry' && (value.maxRetries || value.policy)) throw unsupported('los reintentos automáticos no están habilitados.');
  }
  if (settings.temperature !== undefined) config.temperature = settings.temperature;
  if (settings.topP !== undefined) config.topP = settings.topP;
  if (settings.maxTokens !== undefined) config.maxOutputTokens = settings.maxTokens;
  if (settings.timeoutMs !== undefined) config.httpOptions = { timeout: settings.timeoutMs };

  const instructions = request.systemInstructions ? [request.systemInstructions] : [];
  const contents = [];
  const calls = new Map();
  const seenTurns = new Set();
  function append(role, parts) {
    if (!parts.length) return;
    if (contents.at(-1)?.role === role) contents.at(-1).parts.push(...parts);
    else contents.push({ role, parts: [...parts] });
  }
  const input = typeof request.input === 'string' ? [{ role: 'user', content: request.input }] : request.input;
  for (const item of input) {
    const native = item.providerData?.gemini;
    if (item.type === 'function_call') {
      const nativeCall = native?.parts?.find((part) => part.functionCall?.name === item.name && JSON.stringify(part.functionCall.args ?? {}) === item.arguments)?.functionCall;
      calls.set(item.callId, { name: item.name, id: item.providerData?.geminiCallId ?? nativeCall?.id });
    }
    if (native?.turnId && Array.isArray(native.parts)) {
      if (!seenTurns.has(native.turnId)) {
        append('model', structuredClone(native.parts));
        seenTurns.add(native.turnId);
      }
      continue;
    }
    if (item.type === 'function_call') {
      append('model', [{ functionCall: { name: item.name, args: JSON.parse(item.arguments) } }]);
    } else if (item.type === 'function_call_result') {
      const call = calls.get(item.callId);
      if (!call) throw unsupported('resultado de herramienta sin llamada correspondiente.');
      const result = typeof item.output === 'string' ? item.output : textParts(Array.isArray(item.output) ? item.output : [item.output]).map((part) => part.text).join('\n');
      append('user', [{ functionResponse: { name: call.name, ...(call.id ? { id: call.id } : {}), response: { result } } }]);
    } else if (!item.type || item.type === 'message') {
      if (item.role === 'system' || item.role === 'developer') instructions.push(textParts(item.content).map((part) => part.text).join('\n'));
      else if (item.role === 'assistant' || item.role === 'user') append(item.role === 'assistant' ? 'model' : 'user', textParts(item.content));
      else throw unsupported(`rol no admitido: ${item.role}.`);
    } else throw unsupported(`elemento no admitido: ${item.type}.`);
  }
  if (instructions.length) config.systemInstruction = instructions.join('\n\n');
  const declarations = (request.tools ?? []).map((item) => {
    if (item.type !== 'function' || item.namespace || item.deferLoading || item.allowedCallers) throw unsupported('solo se admiten herramientas de función locales simples.');
    return { name: item.name, description: item.description, parametersJsonSchema: item.parameters };
  });
  if (declarations.length) config.tools = [{ functionDeclarations: declarations }];
  const choice = settings.toolChoice ?? 'auto';
  if (choice !== 'auto' && !declarations.length) throw unsupported('toolChoice requiere herramientas.');
  if (declarations.length) {
    const names = declarations.map((item) => item.name);
    if (!['auto', 'required', 'none'].includes(choice) && !names.includes(choice)) throw unsupported('toolChoice no corresponde a una herramienta autorizada.');
    config.toolConfig = { functionCallingConfig: {
      mode: choice === 'none' ? 'NONE' : choice === 'auto' ? 'AUTO' : 'ANY',
      ...(!['auto', 'required', 'none'].includes(choice) ? { allowedFunctionNames: [choice] } : {}),
    } };
  }
  return { model: name, contents, config };
}

/** Normaliza sin convertir métricas ausentes en consumo cero. */
export function geminiUsage(metadata) {
  const count = (key) => Number.isFinite(metadata?.[key]) ? metadata[key] : null;
  const candidates = count('candidatesTokenCount');
  const thoughts = count('thoughtsTokenCount');
  return {
    source: 'gemini',
    inputTokens: count('promptTokenCount'),
    outputTokens: candidates === null ? null : candidates + (thoughts ?? 0),
    totalTokens: count('totalTokenCount'),
    candidateTokens: candidates,
    thoughtTokens: thoughts,
    cachedTokens: count('cachedContentTokenCount'),
  };
}

export function fromGeminiResponse(response) {
  const reportedUsage = geminiUsage(response?.usageMetadata);
  try {
    return decodeGeminiResponse(response, reportedUsage);
  } catch (error) {
    // Solo métricas normalizadas; nunca adjuntar la respuesta cruda al error.
    Object.defineProperty(error, 'gorvetUsage', { value: reportedUsage });
    throw error;
  }
}

function decodeGeminiResponse(response, reportedUsage) {
  const candidate = response.candidates?.[0];
  if (response.promptFeedback?.blockReason || !candidate) throw Object.assign(new Error('Gemini bloqueó la solicitud o no devolvió candidatos.'), { code: 'MODEL_BLOCKED' });
  if (candidate.finishReason && candidate.finishReason !== 'STOP') throw Object.assign(new Error(`Gemini no completó la respuesta: ${candidate.finishReason}.`), { code: 'MODEL_INCOMPLETE' });
  const parts = candidate.content?.parts ?? [];
  const native = { gemini: { turnId: randomUUID(), parts: structuredClone(parts) } };
  const output = [];
  const text = parts.filter((part) => typeof part.text === 'string' && !part.thought).map((part) => part.text).join('');
  if (text) output.push({ type: 'message', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text }], providerData: native });
  for (const part of parts) {
    if (part.functionCall) {
      const call = part.functionCall;
      if (!call.name || (call.args != null && (typeof call.args !== 'object' || Array.isArray(call.args)))) throw new Error('Gemini devolvió una llamada no válida.');
      output.push({ type: 'function_call', name: call.name, callId: randomUUID(), arguments: JSON.stringify(call.args ?? {}), status: 'completed', providerData: { ...native, geminiCallId: call.id } });
    } else if (Object.keys(part).some((key) => !['text', 'thought', 'thoughtSignature'].includes(key))) throw unsupported('Gemini devolvió una modalidad no admitida.');
  }
  if (!output.length) throw Object.assign(new Error('Gemini devolvió una respuesta vacía.'), { code: 'EMPTY_RESPONSE' });
  return {
    output,
    usage: new Usage({ requests: 1, inputTokens: reportedUsage.inputTokens ?? 0, outputTokens: reportedUsage.outputTokens ?? 0, totalTokens: reportedUsage.totalTokens ?? 0 }),
    providerData: { gorvetUsage: reportedUsage },
  };
}

/** Proveedor nativo; las credenciales nunca se incorporan a los resultados. */
export function createGeminiProvider({ apiKey, client } = {}) {
  if (!client && !apiKey) throw new Error('Falta la credencial de Gemini.');
  const api = client ?? new GoogleGenAI({ apiKey, httpOptions: { retryOptions: { attempts: 1 } } });
  return Object.freeze({
    async listModels() {
      const catalog = await api.models.list();
      const models = [];
      for await (const item of catalog) models.push({ model: item.name?.replace(/^models\//, ''), displayName: item.displayName, supportedActions: item.supportedActions ?? [] });
      return models;
    },
    getModel(name) {
      if (typeof name !== 'string' || !name.trim()) throw new Error('Falta el nombre del modelo Gemini.');
      return {
        name,
        async getResponse(request) {
          request.signal?.throwIfAborted();
          const translated = toGeminiRequest(name, request);
          const controller = new AbortController();
          const timer = request.gorvetTransport ? setTimeout(() => controller.abort(), request.gorvetTransport.requestTimeoutMs) : undefined;
          if (request.gorvetTransport) translated.config.abortSignal = request.signal ? AbortSignal.any([request.signal, controller.signal]) : controller.signal;
          let response;
          try { response = await api.models.generateContent(translated); }
          catch (error) {
            request.signal?.throwIfAborted();
            if (controller.signal.aborted) throw Object.assign(new Error('Gemini superó el tiempo de espera de la solicitud.'), { code: 'REQUEST_TIMEOUT' });
            if (request.gorvetTransport && error?.name === 'TypeError') throw Object.assign(new Error('No se pudo contactar con Gemini.'), { code: 'PROVIDER_NETWORK_ERROR' });
            throw error;
          } finally { clearTimeout(timer); }
          try { request.signal?.throwIfAborted(); }
          catch (error) {
            const failure = new Error(error?.message ?? 'La solicitud fue cancelada.');
            failure.name = error?.name ?? 'AbortError';
            Object.defineProperty(failure, 'gorvetUsage', { value: geminiUsage(response.usageMetadata) });
            throw failure;
          }
          return fromGeminiResponse(response);
        },
        async *getStreamedResponse() { throw unsupported('streaming público pendiente de una etapa posterior.'); },
      };
    },
  });
}
