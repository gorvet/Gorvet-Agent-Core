import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createCore, createOrchestrator } from '../../../../src/index.js';

const root = await mkdtemp(path.join(os.tmpdir(), 'gorvet-audit03-'));
const calls = [];
const text = (value) => ({ output: [{ type: 'message', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: value }] }], usage: {} });
const candidate = (model, economy) => ({ provider: 'fixture', model, economy, rigor: ['simple', 'medium', 'high'] });
const core = await createCore({ filesRoot: root, providers: { fixture: { enabled: true, models: { basic: { text: true, tools: true }, fixed: { text: true, tools: true }, planner: { text: true, tools: true } }, adapter: { getModel(model) { return { async getResponse() { calls.push(model); return text(model); } }; } } } }, defaultModel: { provider: 'fixture', model: 'basic' } });
const checks = [];
try {
  const coordinator = core.createAgent({ name: 'coordinator', instructions: 'Decisiones.', selection: { provider: 'fixture', model: 'planner' } });
  const worker = core.createAgent({ name: 'worker', instructions: 'Texto.', selection: { provider: 'fixture', model: 'fixed' }, candidates: [candidate('basic', 'free'), candidate('fixed', 'included')] });
  const direct = await core.runTask(worker, { input: 'Modelo fijado por agente.' });
  const orchestration = createOrchestrator({ core, coordinator, agents: { worker } });
  const routed = await orchestration.run({ input: 'Modelo fijado por agente.', agent: 'worker' });
  checks.push({ id: 'agent-explicit-selection', expected: 'fixed', direct: direct.output, observed: routed.output, passed: routed.output === 'fixed' });
  const explicit = await orchestration.run({ input: 'Modelo fijado por tarea.', agent: 'worker', selection: { provider: 'fixture', model: 'fixed' } });
  checks.push({ id: 'task-explicit-control', expected: 'fixed', observed: explicit.output, passed: explicit.output === 'fixed' });
  assert.equal(direct.output, 'fixed');
} finally {
  await core.close();
  await rm(root, { recursive: true, force: true });
}
const report = { timestamp: new Date().toISOString(), node: process.version, checks, calls };
await writeFile(new URL(process.argv[2] ?? './AUDIT-01-PROBES.json', import.meta.url), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
if (checks.some((check) => !check.passed)) process.exitCode = 1;
