import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile, writeFile, mkdir, symlink, access } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { Usage } from '@openai/agents';
import { createApplicationContext, diagnoseCoreConfig } from '../src/index.js';

function fileProvider(text) {
  return { getModel: () => ({ async getResponse(request) {
    const result = (Array.isArray(request.input) ? request.input : []).some((item) => item.type === 'function_call_result');
    return { usage: new Usage({ requests: 1 }), output: result
      ? [{ type: 'message', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text }] }]
      : [{ type: 'function_call', callId: 'create', name: 'create_text_file', arguments: JSON.stringify({ name: 'example.txt', text }) }] };
  } }) };
}
async function workspace(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'gorvet-apps-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}

test('diagnóstico acumula campos inválidos sin inferencia ni exponer valores privados', () => {
  const report = diagnoseCoreConfig({ maxTurns: -1, timeoutMs: 'private-input', secrets: ['private-marker', 3] });
  assert.equal(report.ok, false);
  for (const field of ['model', 'apiKey', 'filesRoot', 'maxTurns', 'timeoutMs', 'secrets']) assert.ok(report.errors.some((error) => error.field === field));
  assert.doesNotMatch(JSON.stringify(report), /private-input|private-marker/);
  let calls = 0;
  const provider = { getModel() { calls++; throw new Error('must not run'); } };
  assert.equal(diagnoseCoreConfig({ model: 'test', modelProvider: provider, filesRoot: '.' }).ok, true);
  assert.equal(calls, 0);
  assert.equal(diagnoseCoreConfig({ providers: {}, defaultModel: { provider: 'missing', model: 'x' }, filesRoot: '.' }).errors[0].code, 'PROVIDERS_CONFIG_INVALID');
});

test('contexto rechaza configuración antes de crear el namespace', async (t) => {
  const root = await workspace(t);
  const app = createApplicationContext({ appId: 'invalid-app', dataRoot: root });
  const invalid = [
    {},
    { model: 'test', modelProvider: fileProvider('x'), filesRoot: '/other' },
    { model: 'test', modelProvider: fileProvider('x'), skills: { limits: { maxFiles: -1 } } },
    { model: 'test', modelProvider: fileProvider('x'), skills: { installRoot: '/other' } },
    { model: 'test', modelProvider: fileProvider('x'), mcp: { servers: { bad: { type: 'stdio', command: 'node' } } } },
  ];
  for (const config of invalid) {
    assert.equal(app.diagnose(config).ok, false);
    await assert.rejects(app.createCore(config), { code: 'APP_CONFIG_INVALID' });
    await assert.rejects(access(app.paths.root), { code: 'ENOENT' });
  }
  await assert.rejects(app.createCore({ model: 'test', modelProvider: fileProvider('x'), skills: { roots: [path.join(root, 'missing-source')] } }), (error) => error.code === 'APP_CONFIG_INVALID' && error.issues[0].code === 'SKILLS_ROOT_UNAVAILABLE');
  await assert.rejects(access(app.paths.root), { code: 'ENOENT' });
});

test('dos aplicaciones mantienen modelos, archivos, Skills y registros separados', async (t) => {
  const root = await workspace(t);
  const apps = ['first', 'second'].map((appId) => createApplicationContext({ appId, dataRoot: root }));
  const cores = await Promise.all(apps.map((app, index) => app.createCore({ model: `model-${index}`, modelProvider: fileProvider(`text-${index}`), skills: {} })));
  t.after(() => Promise.all(cores.map((core) => core.close())));
  const source = path.join(root, 'app-skill'); await mkdir(source);
  await writeFile(path.join(source, 'SKILL.md'), '---\nname: app-skill\ndescription: Used by one app.\n---\nInstructions.\n');
  await cores[0].skills.install(source);
  assert.equal(cores[0].skills.list().length, 1); assert.equal(cores[1].skills.list().length, 0);
  await Promise.all(cores.map(async (core, index) => {
    const agent = core.createAgent({ name: 'Files', instructions: 'Create a file.', tools: ['create_text_file'] });
    const result = await core.runTask(agent, { input: 'Create.' });
    assert.equal(result.status, 'completed'); assert.equal(result.output, `text-${index}`);
    assert.ok(result.actions.filter((event) => event.type.startsWith('model.')).every((event) => event.model === `model-${index}`));
    assert.equal(await readFile(path.join(apps[index].paths.filesRoot, 'example.txt'), 'utf8'), `text-${index}`);
    const logs = await readFile(apps[index].paths.logPath, 'utf8'); assert.match(logs, new RegExp(`text-${index}`)); assert.doesNotMatch(logs, new RegExp(`text-${1 - index}`));
  }));
});

test('sesiones cifradas se separan por aplicación y conexión y persisten al reiniciar', async (t) => {
  if (process.platform !== 'win32') return t.skip('DPAPI requiere Windows.');
  const root = await workspace(t);
  const first = createApplicationContext({ appId: 'one', dataRoot: root });
  const second = createApplicationContext({ appId: 'two', dataRoot: root });
  const a = await first.createSessionStore('test');
  await a.locked(({ save }) => save({ token: 'private-test-value' }));
  for (const store of [await second.createSessionStore('test'), await first.createSessionStore('different')]) assert.equal(await store.locked(({ load }) => load()), null);
  const restart = await createApplicationContext({ appId: 'one', dataRoot: root }).createSessionStore('test');
  assert.deepEqual(await restart.locked(({ load }) => load()), { token: 'private-test-value' });
  assert.doesNotMatch((await readFile(path.join(a.directory, 'session.dpapi'))).toString('utf8'), /private-test-value/);
});

test('identificadores y junctions no permiten mezclar namespaces', async (t) => {
  const root = await workspace(t);
  for (const appId of ['../other', 'con', 'A', '', 'foo/bar', 'nul']) assert.throws(() => createApplicationContext({ appId, dataRoot: root }), { code: 'APP_ID_INVALID' });
  const victim = path.join(root, 'victim'); await mkdir(victim);
  const aliased = path.join(root, 'aliased');
  await symlink(victim, aliased, process.platform === 'win32' ? 'junction' : 'dir');
  const app = createApplicationContext({ appId: 'aliased', dataRoot: root });
  await assert.rejects(app.createCore({ model: 'test', modelProvider: fileProvider('x') }), { code: 'APP_STORAGE_UNSAFE' });
  await assert.rejects(app.createSessionStore('test'), { code: 'APP_STORAGE_UNSAFE' });
  await assert.rejects(access(path.join(victim, 'files')), { code: 'ENOENT' });
});
