import test from 'node:test';
import assert from 'node:assert/strict';
import { fromGeminiResponse, toGeminiRequest, geminiUsage, createGeminiProvider } from '../src/providers/gemini.js';

const request = (extra = {}) => ({ input: 'hola', tools: [], handoffs: [], outputType: { type: 'text' }, modelSettings: {}, ...extra });

test('traduce texto, instrucciones y esquemas; rechaza capacidades incompatibles', () => {
  const declaration = { type: 'function', name: 'read', description: 'Lee', parameters: { type: 'object', properties: { name: { type: 'string' } }, required: ['name'], additionalProperties: false } };
  const native = toGeminiRequest('modelo', request({ tools: [declaration], systemInstructions: 'instrucciones', modelSettings: { maxTokens: 100, toolChoice: 'read' } }));
  assert.equal(native.config.systemInstruction, 'instrucciones');
  assert.deepEqual(native.contents, [{ role: 'user', parts: [{ text: 'hola' }] }]);
  assert.deepEqual(native.config.tools[0].functionDeclarations[0].parametersJsonSchema, declaration.parameters);
  assert.equal(native.config.maxOutputTokens, 100);
  assert.deepEqual(native.config.toolConfig.functionCallingConfig, { mode: 'ANY', allowedFunctionNames: ['read'] });
  for (const extra of [{ modelSettings: { frequencyPenalty: 1 } }, { outputType: { type: 'json_schema' } }, { tools: [{ type: 'hosted_tool' }] }, { previousResponseId: 'remote' }, { input: [{ role: 'user', content: [{ type: 'input_image', image: 'x' }] }] }]) {
    assert.throws(() => toGeminiRequest('modelo', request(extra)), { code: 'UNSUPPORTED_CAPABILITY' });
  }
});

test('conserva orden, firmas y dos llamadas paralelas una sola vez en el historial', () => {
  const parts = [
    { text: 'pensamiento privado', thought: true, thoughtSignature: 'thought-signature' },
    { text: 'Voy a leer.' },
    { functionCall: { name: 'read', args: { name: 'a.txt' }, id: 'native-a' }, thoughtSignature: 'call-signature' },
    { functionCall: { name: 'read', args: { name: 'b.txt' }, id: 'native-b' } },
  ];
  const response = fromGeminiResponse({ responseId: 'google-id', candidates: [{ finishReason: 'STOP', content: { parts } }] });
  assert.equal(response.output.length, 3);
  assert.equal(response.responseId, undefined, 'no solicita estado remoto al Runner');
  const [a, b] = response.output.filter((item) => item.type === 'function_call');
  const native = toGeminiRequest('modelo', request({ input: [
    { role: 'user', content: 'lee ambos' }, ...response.output,
    { type: 'function_call_result', name: 'read', callId: a.callId, output: 'resultado A' },
    { type: 'function_call_result', name: 'read', callId: b.callId, output: 'resultado B' },
  ] }));
  assert.deepEqual(native.contents[1], { role: 'model', parts });
  assert.deepEqual(native.contents[2].parts.map((part) => part.functionResponse), [
    { name: 'read', id: 'native-a', response: { result: 'resultado A' } },
    { name: 'read', id: 'native-b', response: { result: 'resultado B' } },
  ]);
  assert.equal(response.output[0].content[0].text, 'Voy a leer.');
});

test('uso real distingue pensamiento y campos ausentes', () => {
  assert.equal(geminiUsage().inputTokens, null);
  assert.deepEqual(geminiUsage({ promptTokenCount: 10, candidatesTokenCount: 3, thoughtsTokenCount: 2, totalTokenCount: 15, cachedContentTokenCount: 1 }), { source: 'gemini', inputTokens: 10, outputTokens: 5, totalTokens: 15, candidateTokens: 3, thoughtTokens: 2, cachedTokens: 1 });
  assert.throws(() => fromGeminiResponse({ candidates: [{ finishReason: 'MAX_TOKENS', content: { parts: [{ text: 'parcial' }] } }] }), { code: 'MODEL_INCOMPLETE' });
  assert.throws(() => fromGeminiResponse({ promptFeedback: { blockReason: 'SAFETY' } }), { code: 'MODEL_BLOCKED' });
});

test('proveedor propaga abort y no contacta transporte con opciones rechazadas', async () => {
  let calls = 0;
  const signal = new AbortController().signal;
  const model = createGeminiProvider({ client: { models: { async generateContent(native) {
    calls++;
    assert.equal(native.config.abortSignal, signal);
    return { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'hola' }] } }] };
  } } } }).getModel('modelo');
  assert.equal((await model.getResponse(request({ signal }))).output[0].content[0].text, 'hola');
  await assert.rejects(model.getResponse(request({ modelSettings: { reasoning: { effort: 'high' } } })), { code: 'UNSUPPORTED_CAPABILITY' });
  await assert.rejects(model.getResponse(request({ signal: AbortSignal.abort() })), { name: 'AbortError' });
  assert.equal(calls, 1);
  await assert.rejects(async () => { for await (const event of model.getStreamedResponse()) void event; }, { code: 'UNSUPPORTED_CAPABILITY' });
});

test('la conversión fallida conserva métricas normalizadas sin adjuntar datos de respuesta', () => {
  const usageMetadata = { promptTokenCount: 10, candidatesTokenCount: 2, totalTokenCount: 12 };
  const fixtures = [
    { candidates: [{ finishReason: 'MAX_TOKENS' }] },
    { promptFeedback: { blockReason: 'SAFETY' } },
    { candidates: [{ finishReason: 'STOP', content: { parts: [] } }] },
    { candidates: [{ finishReason: 'STOP', content: { parts: [{ inlineData: { data: 'dato-privado' } }] } }] },
    { candidates: [{ finishReason: 'STOP', content: { parts: [{ functionCall: { name: 'read', args: 'inválido' } }] } }] },
  ];
  for (const fixture of fixtures) {
    assert.throws(() => fromGeminiResponse({ ...fixture, usageMetadata }), error => {
      assert.equal(error.gorvetUsage.totalTokens, 12);
      assert.equal(error.gorvetUsage.inputTokens, 10);
      assert.equal(Object.hasOwn(error, 'response'), false);
      assert.equal(JSON.stringify(error).includes('dato-privado'), false);
      return true;
    });
  }
});

test('cancelación recibida después de inferencia conserva el consumo disponible', async () => {
  const controller = new AbortController();
  const model = createGeminiProvider({ client: { models: { async generateContent() {
    controller.abort(Object.freeze(new DOMException('Cancelado.', 'AbortError')));
    return { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'listo' }] } }], usageMetadata: { totalTokenCount: 12 } };
  } } } }).getModel('modelo');
  await assert.rejects(model.getResponse(request({ signal: controller.signal })), error => {
    assert.equal(error.name, 'AbortError');
    assert.equal(error.gorvetUsage.totalTokens, 12);
    return true;
  });
});
