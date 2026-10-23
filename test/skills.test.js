import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, readdir, rm, symlink, unlink } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { crc32 } from 'node:zlib';
import { Usage } from '@openai/agents';
import { execFile as execFileCallback } from 'node:child_process';
import { promisify } from 'node:util';
import { createSkillStore, createCore } from '../src/index.js';
import { PLUGIN_SCHEMA } from '../src/skills/formats.js';
const execFile = promisify(execFileCallback);

const metadata = (name = 'complete') => `---\nname: ${name}\ndescription: >-\n  Skill with scripts, images and examples.\nmetadata:\n  version: "1"\nallowed-tools: anything\n---\nUse references/example.txt and scripts/read.mjs.\n`;
const script = `import { readFile } from 'node:fs/promises';
import path from 'node:path';
const text = await readFile(path.join(process.env.SKILL_ROOT, 'references/example.txt'), 'utf8');
const bytes = await readFile(path.join(process.env.SKILL_ROOT, 'assets/image.bin'));
console.log(JSON.stringify({text, bytes:[...bytes], args:process.argv.slice(2), secret:process.env.GORVET_TEST_SECRET ?? null, root:process.env.PLUGIN_ROOT, data:process.env.PLUGIN_DATA}));`;
const content = () => ({ 'plugin.json': JSON.stringify({ $schema: PLUGIN_SCHEMA, name: 'sample.tools', version: 'custom' }), 'skills/complete/SKILL.md': metadata(), 'skills/complete/references/example.txt': 'ejemplo íntegro', 'skills/complete/assets/image.bin': Buffer.from([0, 255, 128, 13, 10]), 'skills/complete/scripts/read.mjs': script, 'mcp.json': '{"not":"activated"}' });

async function fixture(t, files = content()) {
  const base = await mkdtemp(path.join(os.tmpdir(), 'gorvet-skill-test-'));
  t.after(() => rm(base, { recursive: true, force: true }));
  const source = path.join(base, 'sample.tools');
  for (const [relative, value] of Object.entries(files)) { const target = path.join(source, relative); await mkdir(path.dirname(target), { recursive: true }); await writeFile(target, value); }
  const config = { installRoot: path.join(base, 'installed'), scripts: { enabled: true } };
  return { base, source, config, store: await createSkillStore(config) };
}

// Minimal stored ZIP writer for adversarial archive tests, independent of the reader.
function zip(files) {
  const locals = [], central = [];
  let offset = 0;
  for (const [name, data] of Object.entries(files)) {
    const filename = Buffer.from(name), bytes = Buffer.from(data), checksum = crc32(bytes);
    const header = Buffer.alloc(30); header.writeUInt32LE(0x04034b50); header.writeUInt16LE(20, 4); header.writeUInt32LE(checksum, 14); header.writeUInt32LE(bytes.length, 18); header.writeUInt32LE(bytes.length, 22); header.writeUInt16LE(filename.length, 26);
    locals.push(header, filename, bytes);
    const entry = Buffer.alloc(46); entry.writeUInt32LE(0x02014b50); entry.writeUInt16LE(20, 4); entry.writeUInt16LE(20, 6); entry.writeUInt32LE(checksum, 16); entry.writeUInt32LE(bytes.length, 20); entry.writeUInt32LE(bytes.length, 24); entry.writeUInt16LE(filename.length, 28); entry.writeUInt32LE(offset, 42);
    central.push(entry, filename); offset += header.length + filename.length + bytes.length;
  }
  const directory = Buffer.concat(central), end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50); end.writeUInt16LE(Object.keys(files).length, 8); end.writeUInt16LE(Object.keys(files).length, 10); end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

test('instala complemento completo desde carpeta, conserva binarios y ejecuta Node real', async (t) => {
  const { store, source } = await fixture(t);
  const installed = await store.install(source);
  assert.equal(installed.type, 'plugin');
  assert.deepEqual(store.list().map((skill) => skill.id), ['sample.tools:complete']);
  const resource = await store.readResource('sample.tools:complete', 'assets/image.bin');
  assert.equal(resource.encoding, 'base64'); assert.deepEqual([...Buffer.from(resource.content, 'base64')], [0, 255, 128, 13, 10]);
  assert.match((await store.activate('sample.tools:complete')).instructions, /Use references/);
  assert.ok((await store.listResources('sample.tools:complete')).files.includes('scripts/read.mjs'));
  process.env.GORVET_TEST_SECRET = 'never-inherit';
  t.after(() => { delete process.env.GORVET_TEST_SECRET; });
  const output = JSON.parse((await store.runScript('sample.tools:complete', 'scripts/read.mjs', ['a; echo injected', '$(no)'])).stdout);
  assert.equal(output.text, 'ejemplo íntegro'); assert.deepEqual(output.bytes, [0, 255, 128, 13, 10]); assert.equal(output.secret, null); assert.deepEqual(output.args, ['a; echo injected', '$(no)']);
  assert.equal(output.root, installed.root); assert.ok(output.data.includes('plugin-sample.tools'));
  assert.ok(store.diagnostics().some((item) => item.component === 'mcp'));
  await assert.rejects(store.install(source), { code: 'PACKAGE_EXISTS' });
  await assert.rejects(store.readResource('sample.tools:complete', '../../../outside'), { code: 'UNSAFE_PATH' });
});

test('ZIP portable envuelto y ZIP de Skill en raíz preservan todos los recursos', async (t) => {
  const { base, store } = await fixture(t);
  const archive = path.join(base, 'plugin.zip');
  await writeFile(archive, zip(Object.fromEntries(Object.entries(content()).map(([name, value]) => [`wrapper/${name}`, value]))));
  await store.install(archive);
  assert.equal((await store.runScript('sample.tools:complete', 'scripts/read.mjs')).exitCode, 0);
  const single = path.join(base, 'single.zip');
  await writeFile(single, zip({ 'SKILL.md': metadata('single'), 'examples/data.bin': Buffer.from([254, 0]) }));
  await store.install(single);
  assert.ok(store.list().some((skill) => skill.id === 'single'));
  assert.equal((await store.readResource('single', 'examples/data.bin')).content, '/gA=');
});

test('ZIP peligrosos, duplicados, corruptos y límites fallan sin instalación parcial', async (t) => {
  const { base, store, config } = await fixture(t);
  const bad = [
    zip({ '../escape.txt': 'bad' }), zip({ 'C:/outside': 'bad' }), zip({ 'a': 'one', 'A': 'two' }),
    zip({ 'SKILL.md': 'not-yaml' }), Buffer.from('invalid ZIP'),
  ];
  for (let index = 0; index < bad.length; index++) {
    const archive = path.join(base, `bad-${index}.zip`); await writeFile(archive, bad[index]);
    await assert.rejects(store.install(archive));
    assert.equal((await readdir(config.installRoot)).some((name) => name.startsWith('.install-')), false);
    assert.equal(store.list().length, 0);
  }
  const archive = path.join(base, 'limit.zip'); await writeFile(archive, zip(content()));
  const small = await createSkillStore({ ...config, limits: { maxPackageBytes: 20 } });
  await assert.rejects(small.install(archive), { code: 'PACKAGE_LIMIT' });
  const corrupt = zip({ 'SKILL.md': metadata('single') });
  corrupt[30 + Buffer.byteLength('SKILL.md') + 4] ^= 1;
  const corruptFile = path.join(base, 'crc.zip'); await writeFile(corruptFile, corrupt);
  await assert.rejects(store.install(corruptFile), /CRC/);
  const bytes = await readFile(archive); await writeFile(archive, bytes.subarray(0, bytes.length - 8));
  await assert.rejects(store.install(archive));
});

test('manifiesto portable: validación, fallos aislados y descubrimiento no recursivo', async (t) => {
  const files = content();
  files['plugin.json'] = JSON.stringify({ $schema: PLUGIN_SCHEMA, name: 'sample.tools', skills: '../ignored', extensions: 'invalid' });
  files['skills/invalid/SKILL.md'] = metadata('wrong-name');
  files['skills/nested/deeper/SKILL.md'] = metadata('deeper');
  const { store, source, base } = await fixture(t, files);
  await store.install(source);
  assert.equal(store.list().length, 1);
  assert.ok(store.diagnostics().some((entry) => entry.code === 'UNKNOWN_MANIFEST_FIELD'));
  assert.ok(store.diagnostics().some((entry) => entry.code === 'INVALID_SKILL'));
  assert.ok(store.diagnostics().some((entry) => entry.code === 'IGNORED_EXTENSIONS'));
  for (const manifest of [{ name: 'missing-schema' }, { $schema: PLUGIN_SCHEMA, name: 'Bad' }, { $schema: PLUGIN_SCHEMA, name: 'valid', version: 1 }, { $schema: PLUGIN_SCHEMA, name: 'valid', author: { extra: true } }]) {
    await writeFile(path.join(source, 'plugin.json'), JSON.stringify(manifest));
    await assert.rejects(createSkillStore({ roots: [source] }), { code: 'INVALID_PACKAGE' });
  }
  const single = path.join(base, 'complete'); await mkdir(single); await writeFile(path.join(single, 'SKILL.md'), metadata());
  const one = await createSkillStore({ roots: [single] });
  assert.equal(one.list()[0].id, 'complete');
  await writeFile(path.join(single, 'SKILL.md'), metadata().replace('name: complete', 'name: complete\nname: duplicate'));
  await assert.rejects(one.refresh(), /YAML/);
  assert.equal(one.list().length, 1, 'failed refresh does not erase the previous catalog');
});

test('scripts deshabilitados, intérprete ausente, errores, salida excesiva, plazo y cancelación', async (t) => {
  const { store, source, config, base } = await fixture(t);
  await store.install(source);
  const disabled = await createSkillStore({ installRoot: config.installRoot });
  await assert.rejects(disabled.runScript('sample.tools:complete', 'scripts/read.mjs'), { code: 'SCRIPT_PERMISSION_DENIED' });
  const root = path.join(config.installRoot, 'plugins/sample.tools/skills/complete');
  await writeFile(path.join(root, 'scripts/unknown.xyz'), 'no');
  await assert.rejects(store.runScript('sample.tools:complete', 'scripts/unknown.xyz'), { code: 'UNSUPPORTED_INTERPRETER' });
  await writeFile(path.join(root, 'scripts/fail.mjs'), 'process.exit(7)');
  await assert.rejects(store.runScript('sample.tools:complete', 'scripts/fail.mjs'), { code: 'SCRIPT_FAILED' });
  await writeFile(path.join(root, 'scripts/flood.mjs'), 'process.stdout.write("x".repeat(8192)); setInterval(()=>{},1000)');
  const limited = await createSkillStore({ ...config, limits: { maxOutputBytes: 32, scriptTimeoutMs: 1000 } });
  await assert.rejects(limited.runScript('sample.tools:complete', 'scripts/flood.mjs'), { code: 'SCRIPT_OUTPUT_LIMIT' });
  const pidFile = path.join(base, 'process.pid');
  await writeFile(path.join(root, 'scripts/wait.mjs'), 'import {writeFileSync} from "node:fs"; writeFileSync(process.argv[2], String(process.pid)); setInterval(()=>{},1000);');
  const timed = await createSkillStore({ ...config, limits: { scriptTimeoutMs: 800 } });
  await assert.rejects(timed.runScript('sample.tools:complete', 'scripts/wait.mjs', [pidFile]), { code: 'SCRIPT_TIMEOUT' });
  const pid = Number(await readFile(pidFile, 'utf8'));
  assert.throws(() => process.kill(pid, 0), 'timed-out child must be gone');
  const controller = new AbortController();
  const pending = store.runScript('sample.tools:complete', 'scripts/wait.mjs', [pidFile], { signal: controller.signal });
  const rejection = assert.rejects(pending, /stop-script/);
  setTimeout(() => controller.abort(new Error('stop-script')), 200);
  await rejection;
  const cancelPid = Number(await readFile(pidFile, 'utf8')); assert.throws(() => process.kill(cancelPid, 0));
  await assert.rejects(limited.readResource('sample.tools:complete', 'SKILL.md', { encoding: 'invalid' }), { code: 'INVALID_ENCODING' });
});

test('enlaces externos no se instalan ni se leen', async (t) => {
  const { source, store, base } = await fixture(t);
  const outside = path.join(base, 'external'); await mkdir(outside); await writeFile(path.join(outside, 'secret.txt'), 'secret');
  try { await symlink(outside, path.join(source, 'skills/complete/external'), 'junction'); }
  catch (error) { if (error.code === 'EPERM') { t.skip('Windows no permite crear junction en este perfil.'); return; } throw error; }
  try {
    await assert.rejects(store.install(source), { code: 'UNSAFE_PATH' });
    const direct = await createSkillStore({ roots: [source] });
    await assert.rejects(direct.readResource('sample.tools:complete', 'external/secret.txt'), { code: 'UNSAFE_PATH' });
  } finally { await unlink(path.join(source, 'skills/complete/external')); }
  const escapedRoot = path.join(base, 'escaped-install'); await mkdir(escapedRoot);
  const linked = path.join(escapedRoot, 'plugins'); await symlink(outside, linked, 'junction');
  try { await assert.rejects(createSkillStore({ installRoot: escapedRoot }), { code: 'UNSAFE_PATH' }); }
  finally { await unlink(linked); }
});

function sequenceProvider(calls, inspect) {
  return { getModel: () => ({ async getResponse(request) {
    inspect?.(request);
    const results = (Array.isArray(request.input) ? request.input : []).filter((item) => item.type === 'function_call_result');
    const next = calls[results.length];
    return { usage: new Usage({ requests: 1 }), output: next ? [{ type: 'function_call', callId: `call-${results.length}`, name: next[0], arguments: JSON.stringify(next[1]) }] : [{ type: 'message', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: 'done' }] }] };
  } }) };
}

test('Runner público activa Skill, lee binario y ejecuta script; selección manual y aislamiento', async (t) => {
  const { base, config, source } = await fixture(t);
  const id = 'sample.tools:complete';
  const calls = [['activate_skill', { skill: id }], ['read_skill_resource', { skill: id, path: 'assets/image.bin' }], ['run_skill_script', { skill: id, path: 'scripts/read.mjs', args: ['test'] }]];
  const observed = [];
  const core = await createCore({ model: 'test', modelProvider: sequenceProvider(calls, (request) => observed.push(request)), filesRoot: path.join(base, 'files'), skills: config });
  t.after(() => core.close());
  await core.skills.install(source);
  const agent = core.createAgent({ name: 'Worker', instructions: 'Use Skills.', plugins: ['sample.tools'], tools: ['run_skill_script'] });
  const result = await core.runTask(agent, { input: 'Run the Skill.' });
  assert.equal(result.status, 'completed', JSON.stringify(result.error));
  assert.equal(result.usage.requests, 4);
  const output = result.actions.find((entry) => entry.tool === 'run_skill_script' && entry.type === 'tool.end');
  assert.deepEqual(JSON.parse(output.result.stdout).bytes, [0, 255, 128, 13, 10]);
  assert.equal(observed[0].systemInstructions.includes('Use references/example.txt'), false, 'instructions are loaded progressively');
  const manual = await core.runTask(agent, { input: 'Run explicitly.', skills: [id] });
  assert.equal(manual.status, 'completed');
  assert.ok(observed[4].systemInstructions.includes('Use references/example.txt'));
  const unassigned = core.createAgent({ name: 'Other', instructions: 'No Skills.', tools: ['activate_skill'] });
  assert.equal((await core.runTask(unassigned, { input: 'Try unauthorized Skill.' })).status, 'failed');
  await assert.rejects(core.runTask(unassigned, { input: 'No.', skills: [id] }), { code: 'SKILL_PERMISSION_DENIED' });
  const other = await createCore({ model: 'test', modelProvider: sequenceProvider([]), filesRoot: path.join(base, 'other'), skills: { installRoot: path.join(base, 'other-packages') } });
  t.after(() => other.close());
  assert.equal(other.skills.list().length, 0);
  assert.throws(() => other.createAgent({ name: 'X', instructions: 'x', skills: [id] }), { code: 'SKILL_NOT_FOUND' });
});

test('recursos compartidos del complemento, rollback de catálogo duplicado y CLI real', async (t) => {
  const { source, base, config } = await fixture(t, { ...content(), 'assets/shared.bin': Buffer.from([5, 6]) });
  const direct = await createSkillStore({ roots: [source], installRoot: config.installRoot });
  assert.equal((await direct.readResource('sample.tools:complete', '../../assets/shared.bin')).content, Buffer.from([5, 6]).toString());
  await assert.rejects(direct.install(source), { code: 'DUPLICATE_PACKAGE' });
  assert.equal(direct.list().length, 1);
  assert.equal((await readdir(path.join(config.installRoot, 'plugins'))).length, 0);
  const cliRoot = path.join(base, 'cli');
  const install = await execFile(process.execPath, ['scripts/skills.js', 'install', cliRoot, source], { cwd: process.cwd() });
  assert.equal(JSON.parse(install.stdout).name, 'sample.tools');
  const list = await execFile(process.execPath, ['scripts/skills.js', 'list', cliRoot], { cwd: process.cwd() });
  assert.equal(JSON.parse(list.stdout).skills[0].id, 'sample.tools:complete');
  const collision = await Promise.allSettled([createSkillStore({ installRoot: cliRoot }).then((store) => store.install(source)), createSkillStore({ installRoot: cliRoot }).then((store) => store.install(source))]);
  assert.ok(collision.every((result) => result.status === 'rejected'));
});

test('close del núcleo cancela y espera al proceso de una herramienta SDK', async (t) => {
  const { source, base, config } = await fixture(t);
  const pidFile = path.join(base, 'active.pid');
  await writeFile(path.join(source, 'skills/complete/scripts/wait.mjs'), 'import {writeFileSync} from "node:fs";writeFileSync(process.argv[2],String(process.pid));setInterval(()=>{},1000)');
  const core = await createCore({ model: 'test', modelProvider: sequenceProvider([['run_skill_script', { skill: 'sample.tools:complete', path: 'scripts/wait.mjs', args: [pidFile] }]]), filesRoot: path.join(base, 'files'), skills: config });
  t.after(() => core.close());
  await core.skills.install(source);
  const agent = core.createAgent({ name: 'Worker', instructions: 'Run.', plugins: ['sample.tools'], tools: ['run_skill_script'] });
  const pending = core.runTask(agent, { input: 'Wait.' });
  const started = Date.now();
  let pid;
  while (!pid && Date.now() - started < 10000) {
    try { pid = Number(await readFile(pidFile, 'utf8')); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    if (!pid) await new Promise((resolve) => setTimeout(resolve, 20));
  }
  assert.ok(pid, 'the real script started');
  await core.close();
  assert.equal((await pending).status, 'failed');
  assert.throws(() => process.kill(pid, 0));
});

test('Skills colaboran cuando están asignadas; rutas y alias no amplían la asignación de la tarea', async (t) => {
  const files = { ...content(),
    'assets/shared.txt': 'SHARED_ALLOWED',
    'skills/helper/SKILL.md': metadata('helper'),
    'skills/helper/private.txt': 'HELPER_RESOURCE',
    'skills/helper/scripts/proof.mjs': 'console.log("HELPER_SCRIPT");',
  };
  const { base, source, config } = await fixture(t, files);
  const id = 'sample.tools:complete';
  let selected;
  const requests = [];
  const provider = { getModel: () => ({ async getResponse(request) {
    requests.push(request);
    const results = (Array.isArray(request.input) ? request.input : []).filter((item) => item.type === 'function_call_result');
    return { usage: new Usage({ requests: 1 }), output: results.length
      ? [{ type: 'message', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: 'done' }] }]
      : [{ type: 'function_call', callId: 'cross-skill', name: selected.tool, arguments: JSON.stringify(selected.arguments) }] };
  } }) };
  const core = await createCore({ model: 'test', modelProvider: provider, filesRoot: path.join(base, 'files'), skills: config });
  t.after(() => core.close());
  await core.skills.install(source);
  const limited = core.createAgent({ name: 'One', instructions: 'Use assigned Skills.', skills: [id], tools: ['run_skill_script'] });
  const whole = core.createAgent({ name: 'Whole', instructions: 'Collaborate.', plugins: ['sample.tools'], tools: ['run_skill_script'] });
  for (const attempt of [
    { tool: 'read_skill_resource', arguments: { skill: id, path: '../helper/private.txt' } },
    { tool: 'run_skill_script', arguments: { skill: id, path: '../helper/scripts/proof.mjs', args: [] } },
  ]) {
    selected = attempt;
    const denied = await core.runTask(limited, { input: 'Run fixture.' });
    assert.equal(denied.status, 'failed');
    assert.match(JSON.stringify(denied.error), /no asignada/);
    assert.equal(denied.actions.some((event) => event.type === 'tool.end'), false);
    const allowed = await core.runTask(whole, { input: 'Run fixture.' });
    assert.equal(allowed.status, 'completed', JSON.stringify(allowed.error));
    const narrowed = await core.runTask(whole, { input: 'Run fixture.', skills: [id] });
    assert.equal(narrowed.status, 'failed', 'manual selection must narrow access');
  }
  assert.match(JSON.stringify(requests), /HELPER_RESOURCE/);
  assert.match(JSON.stringify(requests), /HELPER_SCRIPT/);
  selected = { tool: 'read_skill_resource', arguments: { skill: id, path: '../../assets/shared.txt' } };
  assert.equal((await core.runTask(limited, { input: 'Shared fixture.' })).status, 'completed');
  assert.equal((await core.skills.readResource(id, '../../assets/shared.txt')).content, 'SHARED_ALLOWED');
  await assert.rejects(core.skills.readResource(id, '../helper/private.txt'), { code: 'SKILL_PERMISSION_DENIED' });
  const apiAllowed = await core.skills.readResource(id, '../helper/private.txt', { authorizedSkills: [id, 'sample.tools:helper'] });
  assert.equal(apiAllowed.content, 'HELPER_RESOURCE');
  const pluginRoot = path.join(config.installRoot, 'plugins/sample.tools');
  const alias = path.join(pluginRoot, 'skills/complete/helper-alias');
  await symlink(path.join(pluginRoot, 'skills/helper'), alias, 'junction');
  try {
    selected = { tool: 'read_skill_resource', arguments: { skill: id, path: 'helper-alias/private.txt' } };
    assert.equal((await core.runTask(limited, { input: 'Alias fixture.' })).status, 'failed');
    assert.equal((await core.runTask(whole, { input: 'Alias fixture.' })).status, 'completed');
  } finally { await unlink(alias); }
});
