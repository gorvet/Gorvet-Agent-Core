import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { Usage } from '@openai/agents';
import { createCore } from '../src/index.js';

const directory = await mkdtemp(path.join(os.tmpdir(), 'gorvet-mcp-demo-'));
let core;
try {
  let toolName;
  const provider = { getModel: () => ({ async getResponse(request) {
    const result = (Array.isArray(request.input) ? request.input : []).find((item) => item.type === 'function_call_result');
    return { usage: new Usage({ requests: 1 }), output: result
      ? [{ type: 'message', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: JSON.stringify(result.output) }] }]
      : [{ type: 'function_call', callId: 'mcp-demo', name: toolName, arguments: JSON.stringify({ text: 'Herramienta MCP ejecutada en un proceso real.' }) }] };
  } }) };
  core = await createCore({ model: 'mcp-deterministic-demo', modelProvider: provider, filesRoot: path.join(directory, 'files'), mcp: { servers: { reference: {
    type: 'stdio', command: process.execPath, args: [fileURLToPath(new URL('../test/fixtures/mcp-server.js', import.meta.url))], allowedTools: ['echo'],
  } } } });
  toolName = (await core.mcp.connect('reference'))[0].name;
  const agent = core.createAgent({ name: 'MCP', instructions: 'Ejecuta la herramienta asignada.', tools: [toolName] });
  const result = await core.runTask(agent, { input: 'Comprueba MCP.' });
  console.log(JSON.stringify({ status: result.status, output: result.output, error: result.error }, null, 2));
  if (result.status !== 'completed') process.exitCode = 1;
} finally { await core?.close(); await rm(directory, { recursive: true, force: true }); }
