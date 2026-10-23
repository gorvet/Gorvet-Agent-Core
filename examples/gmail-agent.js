import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { Usage } from '@openai/agents';
import { createCore } from '../src/index.js';

const directory = await mkdtemp(path.join(os.tmpdir(), 'gorvet-gmail-demo-'));
let core;
try {
  let names;
  const provider = { getModel: () => ({ async getResponse(request) {
    const results = (Array.isArray(request.input) ? request.input : []).filter((item) => item.type === 'function_call_result');
    const call = results.length === 0 ? [names.get_profile, {}] : results.length === 1 ? [names.search_emails, { query: 'in:inbox', maxResults: 3 }] : undefined;
    return { usage: new Usage({ requests: 1 }), output: call
      ? [{ type: 'function_call', callId: `gmail-${results.length}`, name: call[0], arguments: JSON.stringify(call[1]) }]
      : [{ type: 'message', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: 'Gmail consultado mediante MCP: perfil y búsqueda de hasta tres mensajes.' }] }] };
  } }) };
  core = await createCore({ model: 'gmail-deterministic-demo', modelProvider: provider, filesRoot: path.join(directory, 'files'), mcp: { servers: { gmail: {
    type: 'stdio', command: process.execPath, args: [fileURLToPath(new URL('./gmail/server.js', import.meta.url))], allowedTools: ['get_profile', 'search_emails', 'read_email'], timeoutMs: 30000,
  } } } });
  names = Object.fromEntries((await core.mcp.connect('gmail')).map((item) => [item.tool, item.name]));
  const agent = core.createAgent({ name: 'Gmail', instructions: 'Consulta Gmail con las herramientas asignadas.', tools: [names.get_profile, names.search_emails] });
  const result = await core.runTask(agent, { input: 'Comprueba el perfil y consulta los tres mensajes más recientes de la bandeja.', timeoutMs: 90000 });
  console.log(JSON.stringify({ status: result.status, output: result.output, error: result.error, calls: result.actions.filter((item) => item.type === 'tool.end').length }, null, 2));
  if (result.status !== 'completed') process.exitCode = 1;
} finally { await core?.close(); await rm(directory, { recursive: true, force: true }); }
