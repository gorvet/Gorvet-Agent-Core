import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Usage } from '@openai/agents';
import { createCore } from '../../../src/index.js';
import { startHttpFixture } from '../../../test/fixtures/mcp-server.js';

const root = await mkdtemp(path.join(os.tmpdir(), 'mcp-audit-'));
const http = await startHttpFixture();
let selected;
const modelProvider = { getModel: () => ({ async getResponse(request) {
  const result = (Array.isArray(request.input) ? request.input : []).find((item) => item.type === 'function_call_result');
  return { usage: new Usage({ requests: 1 }), output: result
    ? [{ type: 'message', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: 'Resultado recibido.' }] }]
    : [{ type: 'function_call', name: selected, callId: 'audit', arguments: '{"text":"audit"}' }] };
} }) };
const core = await createCore({ model: 'audit', modelProvider, filesRoot: root, mcp: { servers: {
  remote: { type: 'streamable-http', url: http.url, headers: { Authorization: 'Bearer audit-secret-header' }, allowedTools: ['echo'], timeoutMs: 2000 },
  local: { type: 'stdio', command: process.execPath, env: { AUDIT_PRIVATE: 'audit-secret-env' }, args: [fileURLToPath(new URL('../../../test/fixtures/mcp-server.js', import.meta.url))], allowedTools: ['echo'], timeoutMs: 3000 },
} } });
const report = { timestamp: new Date().toISOString(), probes: {} };
try {
  const event = await core.record('audit.redaction', { text: 'audit-secret-env audit-secret-header' });
  report.probes.configuredSecretsRedacted = !/audit-secret-env|audit-secret-header/.test(JSON.stringify(event));
  const connected = await Promise.all([core.mcp.connect('local'), core.mcp.connect('local')]);
  assert.deepEqual(connected[0], connected[1]);
  assert.equal(core.mcp.listTools().length, 1);
  report.probes.concurrentConnect = true;
  selected = connected[0][0].name;
  const agent = core.createAgent({ name: 'Audit', instructions: 'Ejecuta la herramienta.', tools: [selected] });
  await core.mcp.disconnect('local');
  const disconnected = await core.runTask(agent, { input: 'Prueba desconectada.' });
  assert.equal(disconnected.status, 'failed');
  assert.equal(disconnected.actions.filter((item) => item.type === 'tool.end').length, 0);
  report.probes.disconnectedNoSuccess = true;
  await core.mcp.connect('local');
  assert.equal((await core.runTask(agent, { input: 'Prueba reconectada.' })).status, 'completed');
  report.probes.reconnectExistingAgent = true;
  await core.mcp.connect('remote');
  await http.close();
  selected = core.mcp.listTools().find((item) => item.server === 'remote').name;
  const remoteAgent = core.createAgent({ name: 'Remote', instructions: 'Ejecuta.', tools: [selected] });
  const unavailable = await core.runTask(remoteAgent, { input: 'Servidor caído.' });
  assert.equal(unavailable.status, 'failed');
  assert.ok(!unavailable.actions.some((item) => item.type === 'tool.end'));
  report.probes.httpServerStopped = true;
  await core.close();
  await core.mcp.close();
  assert.ok(core.mcp.listServers().every((item) => item.status === 'disconnected'));
  report.probes.closeTwice = true;
} finally {
  await core.close();
  await http.close();
  await rm(root, { recursive: true, force: true });
}
const output = process.argv[2] ?? 'AUDIT-01-PROBES.json';
if (!/^[a-zA-Z0-9_-]+\.json$/.test(output)) throw new Error('Nombre de evidencia no válido.');
await writeFile(new URL(`./${output}`, import.meta.url), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report));
assert.equal(report.probes.configuredSecretsRedacted, true, 'El token Bearer sin prefijo debe quedar redactado.');
