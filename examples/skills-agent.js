import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Usage } from '@openai/agents';
import { createCore } from '../src/index.js';

const workspace = await mkdtemp(path.join(os.tmpdir(), 'gorvet-skills-demo-'));
const provider = { getModel: () => ({ async getResponse(request) {
  const items = Array.isArray(request.input) ? request.input : [];
  const results = items.filter((item) => item.type === 'function_call_result');
  const calls = [
    ['activate_skill', { skill: 'recursos-demo:usar-recursos' }],
    ['read_skill_resource', { skill: 'recursos-demo:usar-recursos', path: 'references/ejemplo.txt' }],
    ['run_skill_script', { skill: 'recursos-demo:usar-recursos', path: 'scripts/procesar.mjs', args: [] }],
  ];
  const next = calls[results.length];
  return { usage: new Usage({ requests: 1 }), output: next
    ? [{ type: 'function_call', callId: `skill-${results.length}`, name: next[0], arguments: JSON.stringify(next[1]) }]
    : [{ type: 'message', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: 'Complemento instalado, Skill activada y script ejecutado con sus recursos.' }] }] };
} }) };
let core;
try {
  core = await createCore({ model: 'skills-demo', modelProvider: provider, filesRoot: path.join(workspace, 'files'), skills: { installRoot: path.join(workspace, 'packages'), scripts: { enabled: true } } });
  await core.skills.install(fileURLToPath(new URL('./plugins/recursos-demo', import.meta.url)));
  const agent = core.createAgent({ name: 'Recursos', instructions: 'Usa el complemento para procesar sus recursos.', plugins: ['recursos-demo'], tools: ['run_skill_script'] });
  const result = await core.runTask(agent, { input: 'Procesa el ejemplo y la imagen mediante la Skill.' });
  const script = result.actions.find((event) => event.type === 'tool.end' && event.tool === 'run_skill_script');
  console.log(JSON.stringify({ status: result.status, output: result.output, script: script?.result, error: result.error }, null, 2));
  if (result.status !== 'completed' || !script) process.exitCode = 1;
} finally { await core?.close(); await rm(workspace, { recursive: true, force: true }); }
