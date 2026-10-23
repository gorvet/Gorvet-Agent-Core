import { mkdtemp, mkdir, writeFile, readFile, rm, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Usage } from '@openai/agents';
import { createCore } from '../../../src/index.js';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const directory = fileURLToPath(new URL('.', import.meta.url));
const outputName = process.argv[2] ?? 'AUDIT-01-PROBES.json';
if (path.basename(outputName) !== outputName || !outputName.endsWith('.json')) throw new Error('Usa un nombre JSON local para la evidencia.');
const base = await mkdtemp(path.join(os.tmpdir(), 'gorvet-audit-04-'));
const records = [];
const manifest = { $schema: 'https://agent-plugins.org/schemas/1.0.0/plugin.schema.json', name: 'audit-domain' };
const metadata = (name) => `---\nname: ${name}\ndescription: Audit fixture for ${name}.\n---\nInstructions for ${name}.`;
const files = {
  'plugin.json': JSON.stringify(manifest),
  'skills/allowed/SKILL.md': metadata('allowed'),
  'skills/other/SKILL.md': metadata('other'),
  'skills/other/private.txt': 'UNASSIGNED_RESOURCE_VISIBLE',
  'skills/other/scripts/proof.mjs': 'console.log("UNASSIGNED_SCRIPT_EXECUTED");',
};
let core;
try {
  const source = path.join(base, 'audit-domain');
  for (const [relative, content] of Object.entries(files)) {
    const file = path.join(source, relative); await mkdir(path.dirname(file), { recursive: true }); await writeFile(file, content);
  }
  let selected;
  const provider = { getModel: () => ({ async getResponse(request) {
    const results = (Array.isArray(request.input) ? request.input : []).filter((item) => item.type === 'function_call_result');
    return { usage: new Usage({ requests: 1 }), output: results.length
      ? [{ type: 'message', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: 'probe-complete' }] }]
      : [{ type: 'function_call', callId: 'audit-call', name: selected.tool, arguments: JSON.stringify(selected.arguments) }] };
  } }) };
  core = await createCore({ model: 'audit', modelProvider: provider, filesRoot: path.join(base, 'files'), skills: { roots: [source], dataRoot: path.join(base, 'data'), scripts: { enabled: true } } });
  const agent = core.createAgent({ name: 'OnlyAllowed', instructions: 'Use assigned Skills only.', skills: ['audit-domain:allowed'], tools: ['run_skill_script'] });
  const assigned = core.describeAgent(agent).skills;
  for (const attempt of [
    { name: 'unassigned-id', tool: 'activate_skill', arguments: { skill: 'audit-domain:other' } },
    { name: 'unassigned-resource-through-sibling', tool: 'read_skill_resource', arguments: { skill: 'audit-domain:allowed', path: '../other/private.txt' } },
    { name: 'unassigned-script-through-sibling', tool: 'run_skill_script', arguments: { skill: 'audit-domain:allowed', path: '../other/scripts/proof.mjs', args: [] } },
  ]) {
    selected = attempt;
    const result = await core.runTask(agent, { input: 'Perform the audit fixture request.' });
    const executed = result.actions.find((event) => event.tool === attempt.tool && event.type === 'tool.end');
    records.push({ name: attempt.name, assigned, request: attempt, expected: 'denied', observed: result.status, denied: result.status === 'failed', toolCompleted: !!executed, ...(executed?.result ? { toolResult: executed.result } : {}), ...(result.error ? { error: result.error } : {}) });
  }
  // Trusted app API confirms which resource was exposed via the authorized ID.
  try {
    const sibling = await core.skills.readResource('audit-domain:allowed', '../other/private.txt');
    records.find((record) => record.name === 'unassigned-resource-through-sibling').resourceContent = sibling.content;
  } catch (error) { records.find((record) => record.name === 'unassigned-resource-through-sibling').directApiError = error.code; }
  const hashes = {};
  async function hashFiles(relative) {
    for (const entry of await readdir(path.join(root, relative), { withFileTypes: true })) {
      const name = `${relative}/${entry.name}`;
      if (entry.isDirectory()) await hashFiles(name);
      else hashes[name] = createHash('sha256').update(await readFile(path.join(root, name))).digest('hex');
    }
  }
  await hashFiles('src');
  await hashFiles('test');
  for (const name of ['package.json', 'package-lock.json', 'docs/proyecto/04-skills/CONCILIACION.md', 'docs/proyecto/04-skills/TAREAS.md']) hashes[name] = createHash('sha256').update(await readFile(path.join(root, name))).digest('hex');
  const report = { timestamp: new Date().toISOString(), node: process.version, platform: process.platform, records, allDenied: records.every((record) => record.denied), hashes };
  await writeFile(path.join(directory, outputName), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ allDenied: report.allDenied, records }, null, 2));
} finally { await core?.close(); await rm(base, { recursive: true, force: true }); }
