import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createCore, createGeminiProvider } from '../../../../src/index.js';
import { createDemoProvider } from '../../../../examples/demo-model.js';

const base = await mkdtemp(path.join(os.tmpdir(), 'gorvet-audit-'));
const cores = [];
const observations = [];
const originalFetch = globalThis.fetch;
let networkCalls = 0;
globalThis.fetch = async () => { networkCalls++; throw new Error('Red bloqueada en la prueba de aislamiento.'); };

async function core(config) {
  const instance = await createCore(config);
  cores.push(instance);
  return instance;
}
try {
  const a = await core({ filesRoot: path.join(base, 'a'), model: 'modelo-a', modelProvider: createDemoProvider({ text: 'A' }) });
  const b = await core({ filesRoot: path.join(base, 'b'), model: 'modelo-b', modelProvider: createDemoProvider({ text: 'B' }) });
  const makeAgent = (instance) => instance.createAgent({ name: 'Agente', instructions: 'Crea y lee.', tools: ['create_text_file', 'read_text_file'] });
  const [ra, rb] = await Promise.all([a.runTask(makeAgent(a), { input: 'crea' }), b.runTask(makeAgent(b), { input: 'crea' })]);
  observations.push({ case: 'instancias_y_ausencia_de_red', expected: ['A', 'B', 0], observed: [ra.output, rb.output, networkCalls], pass: ra.output === 'A' && rb.output === 'B' && networkCalls === 0 && ra.actions.every(e => e.model === 'modelo-a') && rb.actions.every(e => e.model === 'modelo-b') });

  const fixture = { candidates: [{ finishReason: 'MAX_TOKENS', content: { parts: [{ text: 'respuesta incompleta' }] } }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 2, totalTokenCount: 12 } };
  const incomplete = await core({ filesRoot: path.join(base, 'incomplete'), model: 'fixture-gemini', modelProvider: createGeminiProvider({ client: { models: { generateContent: async () => structuredClone(fixture) } } }) });
  const ri = await incomplete.runTask(incomplete.createAgent({ name: 'Incompleto', instructions: 'Responde.' }), { input: 'hola' });
  observations.push({ case: 'consumo_en_respuesta_incompleta', expected: { status: 'failed', requests: 1, inputTokens: 10, outputTokens: 2, totalTokens: 12 }, observed: { status: ri.status, requests: ri.usage.requests, inputTokens: ri.usage.inputTokens, outputTokens: ri.usage.outputTokens, totalTokens: ri.usage.totalTokens }, pass: ri.status === 'failed' && ri.usage.requests === 1 && ri.usage.totalTokens === 12 });
} finally {
  await Promise.allSettled(cores.map(instance => instance.close()));
  globalThis.fetch = originalFetch;
  const resolved = path.resolve(base);
  if (path.dirname(resolved) !== path.resolve(os.tmpdir()) || !path.basename(resolved).startsWith('gorvet-audit-')) throw new Error('Ruta temporal fuera del ámbito de limpieza.');
  await rm(resolved, { recursive: true, force: true });
}
console.log(JSON.stringify({ timestamp: new Date().toISOString(), observations }, null, 2));
if (observations.some(item => !item.pass)) process.exitCode = 1;
