import { readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { createProtectedStore } from '../../../../src/auth/protected-store.js';

const git = path.join(path.dirname(process.execPath), '../../native/git/cmd/git.exe');
const command = (...args) => execFileSync(git, args, { encoding: 'utf8' }).trim();
const secrets = [];
const env = Object.fromEntries((await readFile('.env', 'utf8')).split(/\r?\n/).filter((line) => /^[A-Z_]+=/.test(line)).map((line) => { const index = line.indexOf('='); return [line.slice(0, index), line.slice(index + 1).replace(/^['"]|['"]$/g, '')]; }));
for (const [key, value] of Object.entries(env)) if (/KEY|TOKEN|SECRET/.test(key) && value.length > 12) secrets.push(value);
const store = await createProtectedStore({ appId: env.GORVET_APP_ID ?? 'gorvet-text-agent' });
const session = await store.locked(({ load }) => load());
function collect(value) {
  if (!value || typeof value !== 'object') return;
  for (const [key, item] of Object.entries(value)) {
    if (/token|secret/i.test(key) && typeof item === 'string' && item.length > 12) secrets.push(item);
    else collect(item);
  }
}
collect(session);
const files = command('ls-files', '--cached', '--others', '--exclude-standard', '-z').split('\0').filter(Boolean);
const logPath = env.GORVET_LOG_PATH ?? './logs/orchestrated-files.jsonl';
const logBytes = await readFile(logPath);
const leaks = [];
if (secrets.some((secret) => logBytes.includes(Buffer.from(secret)))) leaks.push(logPath);
for (const file of files) {
  const bytes = await readFile(file);
  if (secrets.some((secret) => bytes.includes(Buffer.from(secret)))) leaks.push(file);
}
const paths = ['src/runtime/core.js', 'src/runtime/orchestrator.js', 'src/runtime/execution.js', 'src/routing/policy.js', 'src/tools/text-files.js', 'test/text-files.test.js', 'examples/orchestrated-files.js'];
const hashes = {}, fileSecurityUnchanged = {};
for (const file of paths) {
  const bytes = await readFile(file);
  hashes[file] = createHash('sha256').update(bytes).digest('hex');
  if (/text-files/.test(file)) fileSecurityUnchanged[file] = bytes.equals(execFileSync(git, ['show', `HEAD:${file}`]));
}
let real;
try {
  const evidence = JSON.parse((await readFile(new URL(process.argv[3] ?? './AUDIT-01-REAL.json', import.meta.url), 'utf8')).replace(/^\uFEFF/, ''));
  real = { verified: evidence.verified, status: evidence.status, attempts: evidence.attempts, totalTokens: evidence.usage?.totalTokens, overlapped: evidence.overlapped, files: await Promise.all(evidence.artifacts.map(async (file) => ({ name: file.name, matches: await readFile(path.join(env.GORVET_FILES_ROOT ?? './workspaces/orchestrated-files', file.name), 'utf8').then((text) => text === file.text).catch(() => false) }))) };
  const recorded = logBytes.toString('utf8').split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line)).filter((event) => event.executionId === evidence.executionId);
  real.recordedAttempts = recorded.filter((event) => event.type === 'model.attempt').length;
  real.recordedToolCompletions = recorded.filter((event) => event.type === 'tool.end').length;
  real.recordedEnd = recorded.some((event) => event.type === 'execution.end');
} catch { real = { available: false }; }
const snapshot = { timestamp: new Date().toISOString(), node: process.version, commit: command('rev-parse', 'HEAD'), filesChecked: files.length, leaks, hashes, fileSecurityUnchanged, real };
await writeFile(new URL(process.argv[2] ?? './AUDIT-01-SNAPSHOT.json', import.meta.url), JSON.stringify(snapshot, null, 2));
console.log(JSON.stringify(snapshot, null, 2));
if (leaks.length || Object.values(fileSecurityUnchanged).includes(false)) process.exitCode = 1;
