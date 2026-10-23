import assert from 'node:assert/strict';
import { mkdtemp, rm, cp, readFile, realpath } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { npmPath, run } from './package-utils.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const node = process.env.npm_node_execpath || process.execPath;
const npm = npmPath();
const temporary = await mkdtemp(path.join(os.tmpdir(), 'gorvet-package-'));
try {
  const [packed] = JSON.parse(await run(node, [npm, 'pack', '--json', '--ignore-scripts', '--pack-destination', temporary], root));
  assert.ok(packed.files.some((item) => item.path === 'src/index.js'));
  assert.ok(packed.files.every((item) => item.path === 'package.json' || item.path === 'README.md' || item.path.startsWith('src/') || item.path.startsWith('docs/')));
  assert.ok(packed.files.every((item) => !/(^|\/)\.env(?:\.|$)|\.dpapi$|(^|\/)client_secret[^/]*\.json$/i.test(item.path)));
  const consumer = path.join(temporary, 'consumer');
  await cp(path.join(root, 'examples', 'minimal-app'), consumer, { recursive: true });
  await run(node, [npm, 'install', '--ignore-scripts', '--omit=dev', '--no-audit', '--no-fund', '--prefer-offline', path.join(temporary, packed.filename)], consumer);
  const installed = await realpath(path.join(consumer, 'node_modules', 'gorvet-agent-core'));
  const canonicalConsumer = await realpath(consumer);
  assert.equal(installed, path.join(canonicalConsumer, 'node_modules', 'gorvet-agent-core'));
  assert.notEqual(installed, await realpath(root));
  const output = await run(node, ['app.js'], consumer, { ...process.env, APP_DATA_ROOT: path.join(temporary, 'data') });
  const result = JSON.parse(output);
  assert.equal(result.status, 'completed');
  assert.equal(await readFile(path.join(temporary, 'data', result.appId, 'files', result.file), 'utf8'), 'Ejemplo de consumo del paquete.');
  assert.equal(result.usage.requests, 2);
  console.log(JSON.stringify({ status: 'passed', package: packed.name, version: packed.version, packedFiles: packed.files.length, externalInstallation: true, developmentDependenciesOmitted: true, consumer: result }, null, 2));
} finally {
  const parent = await realpath(os.tmpdir());
  const target = await realpath(temporary);
  assert.equal(path.dirname(target), parent);
  assert.ok(path.basename(target).startsWith('gorvet-package-'));
  await rm(target, { recursive: true, force: true });
}
