import assert from 'node:assert/strict';
import { mkdtemp, rm, mkdir, writeFile, readFile, link, access, copyFile } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createApplicationContext } from '../../../src/index.js';

const root = await mkdtemp(path.join(os.tmpdir(), 'gorvet-audit-app-'));
const report = { timestamp: new Date().toISOString(), probes: {} };
try {
  let inference = 0;
  const config = { model: 'audit', modelProvider: { getModel() { inference++; throw new Error('No se debe ejecutar.'); } } };
  const app = createApplicationContext({ appId: 'audit', dataRoot: root });
  const other = path.join(root, 'other.log'); await writeFile(other, 'original');
  await mkdir(path.dirname(app.paths.logPath), { recursive: true });
  await link(other, app.paths.logPath);
  await assert.rejects(app.createCore(config), { code: 'APP_STORAGE_UNSAFE' });
  await assert.rejects(access(app.paths.filesRoot), { code: 'ENOENT' });
  assert.equal(await readFile(other, 'utf8'), 'original');
  report.probes.linkedLogNoSideEffects = true;
  const clean = createApplicationContext({ appId: 'clean', dataRoot: root });
  await assert.rejects(clean.createCore({ ...config, skills: { roots: [path.join(root, 'missing')] } }), { code: 'APP_CONFIG_INVALID' });
  await assert.rejects(access(clean.paths.root), { code: 'ENOENT' });
  assert.equal(inference, 0);
  report.probes.missingSourceNoSideEffects = true;
  const diagnostic = clean.diagnose({ ...config, timeoutMs: 'private-diagnostic-marker', secrets: [23] });
  assert.equal(diagnostic.ok, false);
  assert.doesNotMatch(JSON.stringify(diagnostic), /private-diagnostic-marker/);
  assert.equal(inference, 0);
  report.probes.diagnosticNoInferenceOrPrivateValues = true;
  if (process.platform === 'win32') {
    const a = await createApplicationContext({ appId: 'first', dataRoot: root }).createSessionStore('test');
    const b = await createApplicationContext({ appId: 'second', dataRoot: root }).createSessionStore('test');
    await a.locked(({ save }) => save({ token: 'audit-synthetic-token' }));
    await copyFile(path.join(a.directory, 'session.dpapi'), path.join(b.directory, 'session.dpapi'));
    await assert.rejects(b.locked(({ load }) => load()));
    assert.deepEqual(await a.locked(({ load }) => load()), { token: 'audit-synthetic-token' });
    report.probes.copiedCiphertextWrongAppRejected = true;
  }
} finally {
  const relative = path.relative(path.resolve(os.tmpdir()), path.resolve(root));
  assert.ok(relative.startsWith('gorvet-audit-app-') && !relative.includes(path.sep));
  await rm(root, { recursive: true, force: true });
}
await writeFile(new URL('./AUDIT-01-PROBES.json', import.meta.url), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report));
