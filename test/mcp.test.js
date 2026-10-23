import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { Usage } from '@openai/agents';
import { createCore } from '../src/index.js';
import { startHttpFixture } from './fixtures/mcp-server.js';

const script = fileURLToPath(new URL('./fixtures/mcp-server.js', import.meta.url));
const stdio = (extra = {}) => ({ type: 'stdio', command: process.execPath, args: [script], allowedTools: ['echo', 'failure', 'slow'], timeoutMs: 3000, ...extra });
function providerFor(select, args = { text: 'MCP real' }) {
  return { getModel: () => ({ async getResponse(request) {
    const results = (Array.isArray(request.input) ? request.input : []).filter((item) => item.type === 'function_call_result');
    return { usage: new Usage({ requests: 1 }), output: results.length
      ? [{ type: 'message', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: JSON.stringify(results.at(-1).output) }] }]
      : [{ type: 'function_call', callId: 'mcp-1', name: select(request.tools), arguments: JSON.stringify(args) }] };
  } }) };
}
async function setup(t, servers, provider = providerFor((tools) => tools[0].name)) {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'gorvet-mcp-'));
  const core = await createCore({ model: 'deterministic', modelProvider: provider, filesRoot: path.join(directory, 'files'), mcp: { servers } });
  t.after(async () => { await core.close(); await rm(directory, { recursive: true, force: true }); });
  return { core, directory };
}
const agentFor = (core, tools) => core.createAgent({ name: 'MCP', instructions: 'Usa la herramienta asignada.', tools });

test('MCP redacta tokens Bearer completos y aislados también en JSONL', async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'mcp-redaction-'));
  const logPath = path.join(root, 'events.jsonl');
  const observed = [];
  const core = await createCore({ model: 'test', modelProvider: providerFor(() => ''), filesRoot: path.join(root, 'files'), logPath, onEvent: (event) => observed.push(event), mcp: { servers: {
    http: { type: 'streamable-http', url: 'http://127.0.0.1:1/mcp', allowedTools: [], headers: { Authorization: 'Bearer primary-private-token', 'pRoXy-AuThOrIzAtIoN': '  bEaReR\tproxy-private-token  ' } },
    local: stdio({ env: { PRIVATE_VALUE: 'private-env-value' } }),
  } } });
  t.after(async () => { await core.close(); await rm(root, { recursive: true, force: true }); });
  await core.record('test.redaction', { text: 'Bearer primary-private-token primary-private-token proxy-private-token private-env-value', ordinary: 'contenido ordinario' });
  await core.close();
  const logged = await readFile(logPath, 'utf8');
  for (const data of [logged, JSON.stringify(observed)]) assert.doesNotMatch(data, /primary-private-token|proxy-private-token|private-env-value/);
  assert.equal(JSON.parse(logged).ordinary, 'contenido ordinario');
  assert.match(logged, /redactado/);
});

test('MCP stdio: Runner real ejecuta proceso y no hereda secretos no asignados', async (t) => {
  process.env.MCP_UNASSIGNED_SECRET = 'do-not-inherit';
  t.after(() => { delete process.env.MCP_UNASSIGNED_SECRET; });
  const { core } = await setup(t, { local: stdio({ allowedTools: ['echo'] }) });
  const [descriptor] = await core.mcp.connect('local');
  assert.equal(descriptor.tool, 'echo');
  assert.equal(core.mcp.listTools().length, 1);
  const result = await core.runTask(agentFor(core, [descriptor.name]), { input: 'Prueba.' });
  assert.equal(result.status, 'completed', JSON.stringify(result.error));
  assert.match(result.output, /MCP real/);
  assert.match(result.output, /inheritedSecret/);
  assert.doesNotMatch(result.output, /do-not-inherit/);
  const pid = Number(result.output.match(/pid\\?":(\d+)/)?.[1]);
  assert.ok(pid > 0 && pid !== process.pid, result.output);
  const events = result.actions.filter((event) => event.type.startsWith('tool.'));
  assert.deepEqual(events.map((event) => event.type), ['tool.start', 'tool.end']);
  assert.ok(events.every((event) => !('arguments' in event) && !('result' in event)));
  await core.close();
  assert.throws(() => process.kill(pid, 0));
  await assert.rejects(core.mcp.connect('local'), { code: 'MCP_CLOSED' });
});

test('MCP Streamable HTTP usa el transporte real del SDK', async (t) => {
  const http = await startHttpFixture(); t.after(() => http.close());
  const { core } = await setup(t, { remote: { type: 'streamable-http', url: http.url, allowedTools: ['echo'], timeoutMs: 3000 } });
  const [descriptor] = await core.mcp.connect('remote');
  const result = await core.runTask(agentFor(core, [descriptor.name]), { input: 'Prueba HTTP.' });
  assert.equal(result.status, 'completed', JSON.stringify(result.error));
  assert.match(result.output, /MCP real/);
});

test('MCP deniega servidores, agentes y tareas sin permiso; nombres sin colisiones', async (t) => {
  let chosen;
  const provider = providerFor(() => chosen);
  const markers = await mkdtemp(path.join(os.tmpdir(), 'mcp-denied-'));
  t.after(() => rm(markers, { recursive: true, force: true }));
  const marker = path.join(markers, 'called.txt');
  const { core, directory } = await setup(t, { one: stdio({ allowedTools: ['echo'], env: { MCP_MARKER: marker } }), two: stdio({ allowedTools: ['echo'], env: { MCP_MARKER: marker } }), disabled: stdio({ enabled: false }) }, provider);
  await assert.rejects(core.mcp.connect('absent'), { code: 'MCP_PERMISSION_DENIED' });
  await assert.rejects(core.mcp.connect('disabled'), { code: 'MCP_PERMISSION_DENIED' });
  const one = (await core.mcp.connect('one'))[0], two = (await core.mcp.connect('two'))[0];
  assert.notEqual(one.name, two.name); assert.ok(one.name.length <= 64);
  chosen = two.name;
  assert.equal((await core.runTask(agentFor(core, [one.name]), { input: 'Llama la otra herramienta.' })).status, 'failed');
  chosen = one.name;
  assert.equal((await core.runTask(agentFor(core, [one.name]), { input: 'Sin herramientas.', tools: [] })).status, 'failed');
  await assert.rejects(core.runTask(agentFor(core, [one.name]), { input: 'Ampliar.', tools: [two.name] }));
  await assert.rejects(readFile(marker), { code: 'ENOENT' });
  const isolated = await createCore({ model: 'deterministic', modelProvider: provider, filesRoot: path.join(directory, 'isolated') });
  try { assert.throws(() => agentFor(isolated, [one.name])); } finally { await isolated.close(); }
});

test('MCP indisponible, esquema inválido y isError son fallos explícitos sin secretos', async (t) => {
  let target;
  const { core } = await setup(t, { local: stdio({ env: { MCP_SECRET: 'sensitive-value' } }), bad: stdio({ command: path.join(os.tmpdir(), 'missing-gorvet-executable'), timeoutMs: 300 }), missingTool: stdio({ allowedTools: ['not_present'] }) }, providerFor(() => target, {}));
  await assert.rejects(core.mcp.connect('bad'), { code: 'MCP_CONNECT_FAILED' });
  await assert.rejects(core.mcp.connect('missingTool'), { code: 'MCP_DISCOVERY_FAILED' });
  const tools = await core.mcp.connect('local');
  target = tools.find((item) => item.tool === 'failure').name;
  const failure = await core.runTask(agentFor(core, [target]), { input: 'Falla.' });
  assert.equal(failure.status, 'failed');
  assert.match(JSON.stringify(failure), /MCP_REMOTE_ERROR/);
  assert.doesNotMatch(JSON.stringify(failure), /sensitive-value|private-remote-error/);
  target = tools.find((item) => item.tool === 'echo').name;
  assert.equal((await core.runTask(agentFor(core, [target]), { input: 'Argumentos inválidos.' })).status, 'failed');
  await core.mcp.disconnect('local');
  assert.equal((await core.runTask(agentFor(core, [target]), { input: 'Desconectado.' })).status, 'failed');
  assert.equal(core.mcp.listTools().length, 0);
});

test('MCP petición lenta se cancela y el core cierra el proceso', async (t) => {
  let chosen;
  const { core, directory } = await setup(t, { local: stdio({ timeoutMs: 10000 }) }, providerFor(() => chosen, {}));
  const marker = path.join(directory, 'marker.txt');
  // Un segundo core permite fijar el marcador antes de arrancar el proceso.
  const second = await createCore({ model: 'deterministic', modelProvider: providerFor(() => chosen, {}), filesRoot: path.join(directory, 'second'), mcp: { servers: { local: stdio({ timeoutMs: 10000, env: { MCP_MARKER: marker } }) } } });
  t.after(() => second.close());
  chosen = (await second.mcp.connect('local')).find((item) => item.tool === 'slow').name;
  const controller = new AbortController();
  const pending = second.runTask(agentFor(second, [chosen]), { input: 'Espera.', signal: controller.signal });
  for (let i = 0; i < 150; i++) {
    if ((await readFile(marker, 'utf8').catch(() => '')).includes('slow-start')) break;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  assert.match(await readFile(marker, 'utf8'), /slow-start/);
  const start = performance.now();
  controller.abort(new DOMException('Cancelación de prueba.', 'AbortError'));
  assert.equal((await pending).status, 'failed');
  assert.ok(performance.now() - start < 2500);
  await second.close();
  assert.equal(core.mcp.listServers()[0].status, 'disconnected');
});

test('MCP configuración es explícita, copiada y no expone credenciales', async (t) => {
  const definition = stdio({ allowedTools: ['echo'], env: { MCP_SECRET: 'secret-private' } });
  const { core } = await setup(t, { local: definition });
  definition.allowedTools.push('failure'); definition.env.MCP_SECRET = 'changed';
  await core.mcp.connect('local');
  assert.deepEqual(core.mcp.listTools().map((item) => item.tool), ['echo']);
  assert.doesNotMatch(JSON.stringify(core.mcp.listServers()), /secret-private|changed/);
  await assert.rejects(createCore({ model: 'x', modelProvider: providerFor(() => ''), filesRoot: '.', mcp: { servers: { a: { type: 'stdio', command: process.execPath } } } }), { code: 'MCP_CONFIG' });
});

test('MCP cierre durante una llamada y timeout terminan sin éxito tardío', async (t) => {
  let chosen;
  const { core } = await setup(t, { local: stdio({ timeoutMs: 2500 }) }, providerFor(() => chosen, {}));
  const tools = await core.mcp.connect('local');
  chosen = tools.find((item) => item.tool === 'slow').name;
  const agent = agentFor(core, [chosen]);
  const timeout = await core.runTask(agent, { input: 'Espera hasta el timeout MCP.' });
  assert.equal(timeout.status, 'failed');
  assert.ok(timeout.actions.some((item) => item.type === 'tool.error' && item.error.code === 'MCP_CALL_FAILED'));
  const pending = core.runTask(agent, { input: 'Espera hasta cerrar.' });
  await new Promise((resolve) => setTimeout(resolve, 100));
  await core.close();
  const result = await pending;
  assert.equal(result.status, 'failed');
  assert.ok(!result.actions.some((item) => item.type === 'tool.end'));
  assert.equal(result.actions.at(-1).type, 'task.error');
  assert.equal(core.mcp.listServers()[0].status, 'disconnected');
});
