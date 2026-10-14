import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createCore, createGroqProvider, createOllamaProvider, createChatGPTProvider } from '../src/index.js';
import { createProviderRegistry } from '../src/providers/registry.js';
import { toChatRequest, fromChatResponse } from '../src/providers/chat-completions.js';
import { toResponsesRequest, consumeResponsesStream, fromResponsesResponse } from '../src/providers/chatgpt.js';
import { providerConfig } from '../examples/provider-config.js';

const capabilities = { text: true, tools: true };
const sdkRequest = { input: 'hola', tools: [], modelSettings: { retry: { maxRetries: 0 } }, outputType: { type: 'text' } };
const sse = (event) => `data: ${JSON.stringify(event)}\n\n`;
const complete = (output) => ({ type: 'response.completed', response: { status: 'completed', output, usage: { input_tokens: 10, output_tokens: 2, total_tokens: 12 } } });
const textOutput = (text) => ({ type: 'message', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text }] });

async function server(t, handler) {
  const instance = http.createServer(handler);
  await new Promise((resolve) => instance.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => { instance.closeAllConnections(); instance.close(resolve); }));
  return `http://127.0.0.1:${instance.address().port}`;
}

test('selección por agente/tarea exacta, concurrente y sin fallback; registro inmutable', async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'gorvet-select-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const contacts = [];
  const adapter = (id) => ({ getModel(name) { contacts.push(`${id}/${name}`); return { async getResponse() { await new Promise((resolve) => setTimeout(resolve, 10)); return { output: [textOutput(`${id}/${name}`)], usage: {} }; } }; } });
  const providers = { gemini: { enabled: true, adapter: adapter('gemini'), models: { a: capabilities } }, chatgpt: { enabled: true, adapter: adapter('chatgpt'), models: { b: capabilities } }, groq: { enabled: false }, ollama: { enabled: false } };
  const core = await createCore({ providers, defaultModel: { provider: 'gemini', model: 'a' }, filesRoot: root });
  t.after(() => core.close());
  providers.chatgpt.enabled = false;
  providers.chatgpt.models.b.tools = false;
  const first = core.createAgent({ name: 'uno', instructions: 'texto' });
  const second = core.createAgent({ name: 'dos', instructions: 'texto', selection: { provider: 'chatgpt', model: 'b' } });
  const results = await Promise.all([core.runTask(first, { input: 'x' }), core.runTask(second, { input: 'x' }), core.runTask(first, { input: 'x', selection: { provider: 'chatgpt', model: 'b' } })]);
  assert.deepEqual(results.map((result) => result.output), ['gemini/a', 'chatgpt/b', 'chatgpt/b']);
  assert.equal(results[1].actions[0].provider, 'chatgpt');
  for (const selection of [{ provider: 'groq', model: 'x' }, { provider: 'missing', model: 'a' }, { provider: 'gemini', model: 'b' }]) await assert.rejects(core.runTask(first, { input: 'x', selection }));
  assert.equal(contacts.length, 3);
  assert.equal(core.listProviders().find((item) => item.provider === 'groq').validation, 'pending');
});

test('capacidades insuficientes se rechazan antes del transporte', () => {
  const registry = createProviderRegistry({ a: { enabled: true, adapter: { getModel() { throw Error('contacto indebido'); } }, models: { x: { text: true, tools: false } } } }, { provider: 'a', model: 'x' });
  assert.throws(() => registry.resolve(undefined, { tools: true }), /capacidades/);
  for (const translate of [toChatRequest, toResponsesRequest]) {
    assert.throws(() => translate('x', { ...sdkRequest, modelSettings: { background: true } }), /Opción/);
    assert.throws(() => translate('x', { ...sdkRequest, input: [{ role: 'user', content: [{ type: 'input_image', image: 'no' }] }] }), /texto/);
    assert.throws(() => translate('x', { ...sdkRequest, tools: [{ type: 'web_search' }] }), /funciones/);
    assert.throws(() => translate('x', { ...sdkRequest, previousResponseId: 'remote' }), /remoto/);
  }
  assert.throws(() => toResponsesRequest('x', { ...sdkRequest, modelSettings: { maxTokens: 10 } }), /Opción/);
  assert.deepEqual(toResponsesRequest('x', { ...sdkRequest, modelSettings: { reasoning: { effort: 'low' } } }).reasoning, { effort: 'low' });
  assert.throws(() => toResponsesRequest('x', { ...sdkRequest, modelSettings: { reasoning: { effort: 'low', mode: 'pro' } } }), /solo se admite/);
  assert.throws(() => toResponsesRequest('x', { ...sdkRequest, input: [{ role: 'system', content: 'x' }] }), /instructions/);
  assert.throws(() => createOllamaProvider({ baseUrl: 'http://remote.invalid' }), /HTTPS/);
  assert.equal(fromChatResponse({ choices: [{ finish_reason: 'stop', message: { content: 'x' } }] }, 'groq').providerData.gorvetUsage.totalTokens, null);
});

for (const provider of ['groq', 'ollama', 'chatgpt']) test(`${provider}: Runner y HTTP local completan crear/leer con historial, uso y herramientas`, async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), `gorvet-${provider}-`));
  t.after(() => rm(root, { recursive: true, force: true }));
  const bodies = [];
  const origin = await server(t, async (req, res) => {
    let body = ''; for await (const chunk of req) body += chunk;
    const parsed = JSON.parse(body); bodies.push(parsed);
    assert.equal(req.headers.authorization, 'Bearer fixture-not-a-secret');
    const turn = bodies.length;
    const toolName = turn === 1 ? 'create_text_file' : 'read_text_file';
    const args = turn === 1 ? { name: 'test.txt', text: 'contenido' } : { name: 'test.txt' };
    if (provider === 'chatgpt') {
      assert.equal(parsed.store, false); assert.equal(parsed.stream, true); assert.equal(parsed.tools[0].type, 'namespace');
      assert.equal(parsed.tools[0].name, 'gorvet');
      if (turn > 1) assert.equal(parsed.input.filter((item) => item.type === 'function_call_output').length, turn - 1);
      const output = turn < 3 ? [{ type: 'function_call', namespace: 'gorvet', name: toolName, call_id: `call-${turn}`, arguments: JSON.stringify(args) }] : [textOutput('contenido')];
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      const event = sse(complete(output)); res.write(event.slice(0, 23)); res.end(event.slice(23));
    } else if (provider === 'groq') {
      if (turn > 1) assert.equal(parsed.messages.filter((item) => item.role === 'tool').length, turn - 1);
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ choices: [{ finish_reason: turn < 3 ? 'tool_calls' : 'stop', message: turn < 3 ? { tool_calls: [{ id: `call-${turn}`, type: 'function', function: { name: toolName, arguments: JSON.stringify(args) } }] } : { content: 'contenido' } }], usage: { prompt_tokens: 10, completion_tokens: 2, total_tokens: 12 } }));
    } else {
      if (turn > 1) assert.equal(parsed.messages.filter((item) => item.role === 'tool').at(-1).tool_name, turn === 2 ? 'create_text_file' : 'read_text_file');
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ done: true, done_reason: 'stop', message: turn < 3 ? { tool_calls: [{ function: { name: toolName, arguments: args } }] } : { content: 'contenido' }, prompt_eval_count: 10, eval_count: 2 }));
    }
  });
  const redirectFetch = (url, options) => { assert.equal(new URL(url).origin, provider === 'groq' ? 'https://api.groq.com' : 'https://api.openai.com'); return fetch(origin, options); };
  const adapter = provider === 'groq' ? createGroqProvider({ apiKey: 'fixture-not-a-secret', fetchImpl: redirectFetch }) : provider === 'ollama' ? createOllamaProvider({ baseUrl: origin, apiKey: 'fixture-not-a-secret' }) : createChatGPTProvider({ auth: { authorizeModel: async (name) => { assert.equal(name, 'fixture'); return 'fixture-not-a-secret'; } }, fetchImpl: redirectFetch });
  const core = await createCore({ providers: { [provider]: { enabled: true, adapter, models: { fixture: { text: true, tools: true } }, validation: 'simulated' } }, defaultModel: { provider, model: 'fixture' }, filesRoot: root });
  t.after(() => core.close());
  const agent = core.createAgent({ name: provider, instructions: 'crear y leer', tools: ['create_text_file', 'read_text_file'] });
  const result = await core.runTask(agent, { input: 'ejecuta' });
  assert.equal(result.status, 'completed', JSON.stringify(result.error));
  assert.equal(result.output, 'contenido');
  assert.equal(result.usage.requests, 3); assert.equal(result.usage.totalTokens, 36);
  assert.equal(await readFile(path.join(root, 'test.txt'), 'utf8'), 'contenido');
});

test('ChatGPT: SSE fallido, incompleto o interrumpido nunca acredita éxito y conserva métricas', async () => {
  for (const type of ['response.failed', 'response.incomplete', 'error', 'interrupted']) {
    const events = sse({ type: 'response.output_text.delta', delta: 'aparente éxito' }) + sse({ type: type === 'interrupted' ? 'response.in_progress' : type, response: { usage: { input_tokens: 5, output_tokens: 2, total_tokens: 7 }, error: { code: 'subscription_sharing_usage_limit_exceeded', message: 'secreto remoto' } } });
    await assert.rejects(consumeResponsesStream(new Response(events, { headers: { 'Content-Type': 'text/event-stream' } })), (error) => { assert.equal(error.gorvetUsage.totalTokens, 7); assert.ok(!error.message.includes('secreto remoto')); return true; });
  }
  const result = await consumeResponsesStream(new Response(sse(complete([textOutput('sí')])).replace(/\n/g, '\r\n'), { headers: { 'Content-Type': 'text/event-stream' } }));
  assert.equal(result.output[0].content[0].text, 'sí');
});

test('opciones incompatibles, cuota y catálogo ajeno no provocan transportes adicionales', async () => {
  let calls = 0;
  const fetchImpl = async () => { calls++; return new Response('secreto remoto', { status: 429 }); };
  const groq = createGroqProvider({ apiKey: 'fixture', fetchImpl }).getModel('x');
  await assert.rejects(groq.getResponse({ ...sdkRequest, modelSettings: { topK: 1 } }));
  assert.equal(calls, 0);
  await assert.rejects(groq.getResponse(sdkRequest), { code: 'QUOTA_EXCEEDED' });
  assert.equal(calls, 1);
  const chatgpt = createChatGPTProvider({ auth: { authorizeModel: async () => { throw Object.assign(new Error('Modelo no autorizado.'), { code: 'MODEL_NOT_AUTHORIZED' }); } }, fetchImpl }).getModel('x');
  await assert.rejects(chatgpt.getResponse(sdkRequest), { code: 'MODEL_NOT_AUTHORIZED' });
  assert.equal(calls, 1);
});

test('conversión inválida conserva uso; secretos de transporte no se propagan; cancelación no reintenta', async () => {
  assert.throws(() => fromChatResponse({ choices: [{ finish_reason: 'tool_calls', message: { tool_calls: [{ type: 'function', function: { name: 'x', arguments: '{invalid' } }] } }], usage: { total_tokens: 8 } }, 'groq'), (error) => error.gorvetUsage.totalTokens === 8);
  assert.throws(() => fromResponsesResponse({ status: 'completed', output: [{ type: 'message', role: 'assistant', content: [{ type: 'refusal', refusal: 'no' }] }], usage: { total_tokens: 9 } }), (error) => error.gorvetUsage.totalTokens === 9);
  let contacts = 0;
  const model = createGroqProvider({ apiKey: 'credential-fixture', fetchImpl: async () => { contacts++; throw new Error('credential-fixture'); } }).getModel('x');
  await assert.rejects(model.getResponse(sdkRequest), (error) => error.code === 'PROVIDER_NETWORK_ERROR' && !error.message.includes('credential-fixture'));
  const controller = new AbortController(); controller.abort();
  await assert.rejects(model.getResponse({ ...sdkRequest, signal: controller.signal }));
  assert.equal(contacts, 1);
});

test('ChatGPT conserva razonamiento cifrado y llamadas en historial; CRLF dividido se decodifica', async () => {
  const native = [{ type: 'reasoning', id: 'reasoning-fixture', summary: [], encrypted_content: 'opaque-fixture' }, { type: 'function_call', namespace: 'gorvet', name: 'read_text_file', call_id: 'call-fixture', arguments: '{"name":"a.txt"}' }];
  const response = fromResponsesResponse({ status: 'completed', output: native });
  const request = toResponsesRequest('fixture', { ...sdkRequest, input: [...response.output, { type: 'function_call_result', callId: 'call-fixture', output: 'texto' }] });
  assert.deepEqual(request.input.slice(0, 2), native);
  const bytes = new TextEncoder().encode(sse(complete([textOutput('á')])).replace(/\n/g, '\r\n'));
  const stream = new ReadableStream({ start(controller) { for (const byte of bytes) controller.enqueue(new Uint8Array([byte])); controller.close(); } });
  const decoded = await consumeResponsesStream(new Response(stream, { headers: { 'Content-Type': 'text/event-stream' } }));
  assert.equal(decoded.output[0].content[0].text, 'á');
});

test('ChatGPT valida framing sin cabecera y cancela un stream bloqueado', async () => {
  const withoutHeader = new Response(sse(complete([textOutput('ok')])));
  withoutHeader.headers.delete('Content-Type');
  assert.equal((await consumeResponsesStream(withoutHeader)).output[0].content[0].text, 'ok');
  await assert.rejects(consumeResponsesStream(new Response('{}', { headers: { 'Content-Type': 'application/json' } })), { code: 'INVALID_STREAM' });
  let cancelled = false;
  const stream = new ReadableStream({ cancel() { cancelled = true; } });
  const controller = new AbortController();
  const pending = consumeResponsesStream(new Response(stream, { headers: { 'Content-Type': 'text/event-stream' } }), controller.signal);
  controller.abort();
  await assert.rejects(pending);
  assert.equal(cancelled, true);
  const events = sse({ type: 'response.output_item.done', output_index: 0, item: textOutput('finalizado') }) + sse({ type: 'response.completed', response: { status: 'completed', output: [], usage: { total_tokens: 4 } } });
  const result = await consumeResponsesStream(new Response(events, { headers: { 'Content-Type': 'text/event-stream' } }));
  assert.equal(result.output[0].content[0].text, 'finalizado');
  assert.equal(result.providerData.gorvetUsage.totalTokens, 4);
});

test('configuración externa mantiene proveedores preparados desactivados y no inicializa credenciales', async () => {
  const config = await providerConfig({ GEMINI_ENABLED: 'false' });
  for (const entry of Object.values(config.providers)) { assert.equal(entry.enabled, false); assert.equal(entry.adapter, undefined); }
  await assert.rejects(providerConfig({ GROQ_ENABLED: 'yes' }), /true o false/);
});

for (const provider of ['groq', 'ollama', 'chatgpt']) test(`${provider}: autenticación, cuota y cancelación respetan el contrato común sin reintentos`, async () => {
  let calls = 0;
  let status = 401;
  const fetchImpl = async () => { calls++; return new Response('detalle remoto confidencial', { status }); };
  const adapter = provider === 'groq' ? createGroqProvider({ apiKey: 'fixture', fetchImpl }) : provider === 'ollama' ? createOllamaProvider({ baseUrl: 'https://ollama.example.invalid', fetchImpl }) : createChatGPTProvider({ auth: { authorizeModel: async () => 'fixture' }, fetchImpl });
  const model = adapter.getModel('fixture');
  await assert.rejects(model.getResponse(sdkRequest), (error) => error.code === 'AUTHORIZATION_FAILED' && !error.message.includes('confidencial'));
  status = 429;
  await assert.rejects(model.getResponse(sdkRequest), { code: 'QUOTA_EXCEEDED' });
  const controller = new AbortController(); controller.abort();
  await assert.rejects(model.getResponse({ ...sdkRequest, signal: controller.signal }));
  assert.equal(calls, 2);
});

test('SSE conserva snapshots parciales, cero explícito y uso previo en terminales sin métricas', async () => {
  for (const terminal of ['response.completed', 'response.failed', 'response.incomplete', 'interrupted']) {
    const prefix = sse({ type: 'response.in_progress', response: { usage: { input_tokens: 5, output_tokens: 2, total_tokens: 7 } } });
    const suffix = terminal === 'interrupted' ? '' : sse({ type: terminal, response: { status: terminal === 'response.completed' ? 'completed' : 'failed', output: [textOutput('ok')] } });
    const response = new Response(prefix + suffix, { headers: { 'Content-Type': 'text/event-stream' } });
    if (terminal === 'response.completed') assert.equal((await consumeResponsesStream(response)).providerData.gorvetUsage.totalTokens, 7);
    else await assert.rejects(consumeResponsesStream(response), (error) => error.gorvetUsage.totalTokens === 7);
  }
  const events = sse({ type: 'response.in_progress', response: { usage: { input_tokens: 5, output_tokens: 2, total_tokens: 7 } } }) + sse({ type: 'response.completed', response: { status: 'completed', output: [textOutput('ok')], usage: { output_tokens: 0 } } });
  const result = await consumeResponsesStream(new Response(events, { headers: { 'Content-Type': 'text/event-stream' } }));
  assert.deepEqual(result.providerData.gorvetUsage, { source: 'chatgpt', inputTokens: 5, outputTokens: 0, totalTokens: 7 });
  const missing = await consumeResponsesStream(new Response(sse({ type: 'response.completed', response: { status: 'completed', output: [textOutput('ok')] } }), { headers: { 'Content-Type': 'text/event-stream' } }));
  assert.equal(missing.providerData.gorvetUsage.totalTokens, null);
});

test('Runner sanea errores SSE con/sin uso en resultado, eventos y JSONL sin duplicar consumo', async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'gorvet-sse-error-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const marker = 'SYNTHETIC_PRIVATE_READER_VALUE';
  for (const mode of ['no-usage', 'usage', 'decode']) {
    let reads = 0;
    const stream = new ReadableStream({ pull(controller) {
      if (mode === 'decode') { controller.enqueue(new Uint8Array([0xff])); controller.close(); return; }
      if (mode === 'usage' && reads++ === 0) controller.enqueue(new TextEncoder().encode(sse({ type: 'response.in_progress', response: { usage: { input_tokens: 5, output_tokens: 2, total_tokens: 7 } } })));
      else controller.error(Object.assign(new Error(marker), { code: marker }));
    } });
    const events = [];
    const logPath = path.join(root, `${mode}.jsonl`);
    const adapter = createChatGPTProvider({ auth: { authorizeModel: async () => marker }, fetchImpl: async () => new Response(stream, { headers: { 'Content-Type': 'text/event-stream' } }) });
    const core = await createCore({ providers: { chatgpt: { enabled: true, adapter, models: { fixture: { text: true, tools: true } } } }, defaultModel: { provider: 'chatgpt', model: 'fixture' }, filesRoot: path.join(root, mode), logPath, onEvent: (event) => events.push(event) });
    const result = await core.runTask(core.createAgent({ name: mode, instructions: 'texto' }), { input: 'hola' });
    await core.close();
    assert.equal(result.status, 'failed'); assert.equal(result.error.code, 'STREAM_INTERRUPTED');
    assert.ok(!JSON.stringify({ result, events }).includes(marker));
    assert.ok(!(await readFile(logPath, 'utf8')).includes(marker));
    assert.equal(result.usage.requests, mode === 'usage' ? 1 : 0);
    assert.equal(result.usage.totalTokens, mode === 'usage' ? 7 : null);
  }
  const controller = new AbortController();
  const pending = consumeResponsesStream(new Response(new ReadableStream({}), { headers: { 'Content-Type': 'text/event-stream' } }), controller.signal);
  controller.abort(new Error(marker));
  await assert.rejects(pending, (error) => error.code === 'ABORTED' && !error.message.includes(marker));
});
