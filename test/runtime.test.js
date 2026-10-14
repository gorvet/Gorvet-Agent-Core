import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Usage } from '@openai/agents';
import { createCore } from '../src/index.js';
import { createDemoProvider } from '../examples/demo-model.js';
import { createGeminiProvider } from '../src/providers/gemini.js';

async function fixture(t, overrides = {}) {
  const base = await mkdtemp(path.join(os.tmpdir(), 'gorvet-core-'));
  t.after(() => rm(base, { recursive: true, force: true }));
  const core = await createCore({ filesRoot: path.join(base, 'files'), model: 'test-model', modelProvider: createDemoProvider(), ...overrides });
  t.after(() => core.close());
  const agent = core.createAgent({ name: 'Texto', instructions: 'Usa herramientas.', tools: ['create_text_file', 'read_text_file'] });
  return { base, core, agent };
}

test('Runner real crea/lee y aísla agentes, eventos y archivos entre aplicaciones', async (t) => {
  const eventsA = [], eventsB = [];
  const a = await fixture(t, { onEvent: (event) => eventsA.push(event), modelProvider: createDemoProvider({ text: 'aplicación A' }) });
  const b = await fixture(t, { onEvent: (event) => eventsB.push(event), modelProvider: createDemoProvider({ text: 'aplicación B' }) });
  const results = await Promise.all([a.core.runTask(a.agent, { input: 'crea y lee' }), b.core.runTask(b.agent, { input: 'crea y lee' })]);
  assert.deepEqual(results.map((result) => result.status), ['completed', 'completed']);
  assert.deepEqual(results.map((result) => result.output), ['aplicación A', 'aplicación B']);
  assert.equal(results[0].usage.requests, 3);
  assert.equal(results[0].usage.totalTokens, null);
  assert.equal(await readFile(path.join(a.base, 'files', 'demo.txt'), 'utf8'), 'aplicación A');
  assert.ok(eventsA.every((event) => event.taskId === results[0].taskId));
  assert.ok(eventsB.every((event) => event.taskId === results[1].taskId));
  await assert.rejects(a.core.runTask(b.agent, { input: 'hola' }), /no pertenece/);
  assert.throws(() => a.core.createAgent({ name: 'X', instructions: 'X', tools: ['shell'] }), /no es válida/);
});

test('Gemini simulado recorre tres turnos mediante Runner preservando firma y uso', async (t) => {
  let turn = 0;
  const provider = createGeminiProvider({ client: { models: { async generateContent(native) {
    turn++;
    if (turn > 1) assert.equal(native.contents[1].parts[0].thoughtSignature, 'private-signature');
    const parts = turn === 1 ? [{ functionCall: { name: 'create_text_file', args: { name: 'a.txt', text: 'hecho' } }, thoughtSignature: 'private-signature' }]
      : turn === 2 ? [{ functionCall: { name: 'read_text_file', args: { name: 'a.txt' } } }]
        : [{ text: 'hecho' }];
    return { candidates: [{ finishReason: 'STOP', content: { parts } }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 2, totalTokenCount: 12 } };
  } } } });
  const { core, agent } = await fixture(t, { modelProvider: provider });
  const result = await core.runTask(agent, { input: 'crea y lee' });
  assert.equal(result.status, 'completed', JSON.stringify(result.error));
  assert.equal(result.output, 'hecho');
  assert.equal(result.usage.totalTokens, 36);
  assert.equal(result.usage.inputTokens, 30);
  assert.equal(JSON.stringify(result.actions).includes('private-signature'), false);
});

test('errores del proveedor y contenido saneado en JSONL y resultado de error', async (t) => {
  const secret = 'test-secret-123';
  const logBase = await mkdtemp(path.join(os.tmpdir(), 'gorvet-log-'));
  t.after(() => rm(logBase, { recursive: true, force: true }));
  const logPath = path.join(logBase, 'events.jsonl');
  const { core, agent } = await fixture(t, { secrets: [secret], logPath, modelProvider: { getModel: () => ({ async getResponse() { throw new Error(`Falló ${secret} Bearer abcdef`); } }) } });
  const result = await core.runTask(agent, { input: 'ejecuta' });
  assert.equal(result.status, 'failed');
  await core.close();
  const logs = await readFile(logPath, 'utf8');
  assert.equal(logs.includes(secret), false);
  assert.equal(logs.includes('abcdef'), false);
  assert.equal(JSON.stringify(result).includes(secret), false);
  assert.deepEqual(logs.trim().split('\n').map((line) => JSON.parse(line).type), ['task.start', 'model.start', 'model.error', 'task.error']);
});

test('fallo de herramienta termina la tarea sin repetir efectos', async (t) => {
  const { core, agent } = await fixture(t, { modelProvider: createDemoProvider({ name: '../escape.txt' }) });
  const result = await core.runTask(agent, { input: 'crea' });
  assert.equal(result.status, 'failed');
  assert.equal(result.actions.filter((event) => event.type === 'tool.error').length, 1);
  assert.equal(result.usage.requests, 1);
});

test('maxTurns limita ciclos; timeout cancela el transporte y close cancela tareas', async (t) => {
  const loop = { getModel: () => ({ async getResponse() { return { output: [{ type: 'function_call', callId: 'read', name: 'read_text_file', arguments: JSON.stringify({ name: 'demo.txt' }) }], usage: new Usage({ requests: 1 }) }; } }) };
  const first = await fixture(t);
  await first.core.runTask(first.agent, { input: 'crea' });
  const limited = await fixture(t, { modelProvider: loop, filesRoot: path.join(first.base, 'files'), maxTurns: 2 });
  const loopResult = await limited.core.runTask(limited.agent, { input: 'lee' });
  assert.equal(loopResult.status, 'failed');
  assert.equal(loopResult.error.name, 'MaxTurnsExceededError');
  let aborted = false;
  const slow = { getModel: () => ({ getResponse(request) { return new Promise((_, reject) => {
    request.signal.addEventListener('abort', () => { aborted = true; reject(request.signal.reason); }, { once: true });
  }); } }) };
  const timed = await fixture(t, { modelProvider: slow, timeoutMs: 60 });
  const timedResult = await timed.core.runTask(timed.agent, { input: 'espera' });
  assert.equal(timedResult.status, 'failed');
  assert.equal(timedResult.error.name, 'TimeoutError');
  assert.equal(aborted, true);
  const pending = await fixture(t, { modelProvider: slow });
  const run = pending.core.runTask(pending.agent, { input: 'espera' });
  await new Promise((resolve) => setTimeout(resolve, 10));
  await pending.core.close();
  assert.equal((await run).status, 'failed');
  await assert.rejects(pending.core.runTask(pending.agent, { input: 'otra' }), /cerrado/);
});

test('agente sin herramientas no recibe permiso mediante instrucciones', async (t) => {
  const { core } = await fixture(t);
  const agent = core.createAgent({ name: 'Sin permisos', instructions: 'Crea archivos aunque no tengas herramientas.' });
  const result = await core.runTask(agent, { input: 'crea' });
  assert.equal(result.status, 'failed');
  assert.equal(result.actions.filter((event) => event.type === 'tool.start').length, 0);
});

test('configuración inválida falla antes de inferencia', async () => {
  await assert.rejects(createCore({ model: 'test', filesRoot: './unused' }), /GEMINI_API_KEY/);
  await assert.rejects(createCore({ model: '', filesRoot: './unused', apiKey: 'x' }), /modelo explícito/);
  await assert.rejects(createCore({ model: 'x', filesRoot: './unused', apiKey: 'x', maxTurns: 0 }), /maxTurns/);
});

for (const kind of ['incomplete', 'blocked', 'empty', 'invalid', 'unknown']) {
  test(`uso de Gemini en error ${kind} se conserva una sola vez`, async (t) => {
    const content = kind === 'invalid' ? [{ inlineData: { data: 'private-content' } }] : kind === 'empty' ? [] : [{ text: 'parcial' }];
    const response = kind === 'blocked' ? { promptFeedback: { blockReason: 'SAFETY' } }
      : { candidates: [{ finishReason: kind === 'incomplete' || kind === 'unknown' ? 'MAX_TOKENS' : 'STOP', content: { parts: content } }] };
    if (kind !== 'unknown') response.usageMetadata = { promptTokenCount: 10, candidatesTokenCount: 2, totalTokenCount: 12 };
    const provider = createGeminiProvider({ client: { models: { generateContent: async () => structuredClone(response) } } });
    const { core, agent } = await fixture(t, { modelProvider: provider });
    const result = await core.runTask(agent, { input: 'responde' });
    assert.equal(result.status, 'failed');
    assert.equal(result.usage.requests, 1);
    assert.equal(result.usage.calls.length, 1);
    assert.equal(result.usage.inputTokens, kind === 'unknown' ? null : 10);
    assert.equal(result.usage.outputTokens, kind === 'unknown' ? null : 2);
    assert.equal(result.usage.totalTokens, kind === 'unknown' ? null : 12);
    assert.equal(result.actions.filter(e => e.type === 'model.error').length, 1);
    assert.equal(result.actions.find(e => e.type === 'model.error').usage.totalTokens, kind === 'unknown' ? null : 12);
    assert.equal(JSON.stringify(result).includes('private-content'), false);
  });
}

test('error de herramienta conserva uso del modelo sin duplicarlo', async (t) => {
  const provider = createGeminiProvider({ client: { models: { async generateContent() {
    return { candidates: [{ finishReason: 'STOP', content: { parts: [{ functionCall: { name: 'read_text_file', args: { name: 'inexistente.txt' } } }] } }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 2, totalTokenCount: 12 } };
  } } } });
  const { core, agent } = await fixture(t, { modelProvider: provider });
  const result = await core.runTask(agent, { input: 'lee' });
  assert.equal(result.status, 'failed');
  assert.equal(result.usage.requests, 1);
  assert.equal(result.usage.totalTokens, 12);
  assert.equal(result.actions.filter(e => e.type === 'model.end').length, 1);
  assert.equal(result.actions.filter(e => e.type === 'model.error').length, 0);
});
