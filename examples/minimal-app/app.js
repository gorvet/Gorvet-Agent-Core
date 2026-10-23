import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { createApplicationContext } from 'gorvet-agent-core';

// Proveedor determinista: prueba el contrato sin enviar datos a un LLM.
const filename = `example-${randomUUID()}.txt`;
const provider = { getModel: () => ({ async getResponse(request) {
  const previous = (Array.isArray(request.input) ? request.input : []).some((item) => item.type === 'function_call_result');
  return { usage: { requests: 1, inputTokens: 0, outputTokens: 0, totalTokens: 0 }, output: previous
    ? [{ type: 'message', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: 'Archivo creado desde una aplicación independiente.' }] }]
    : [{ type: 'function_call', name: 'create_text_file', callId: 'create-file', arguments: JSON.stringify({ name: filename, text: 'Ejemplo de consumo del paquete.' }) }] };
} }) };

const app = createApplicationContext({ appId: 'minimal-app', dataRoot: process.env.APP_DATA_ROOT || path.join(fileURLToPath(new URL('.', import.meta.url)), '.app-data') });
const config = { model: 'deterministic-demo', modelProvider: provider };
const diagnostic = app.diagnose(config);
if (!diagnostic.ok) { console.error(JSON.stringify(diagnostic)); process.exitCode = 1; }
else {
  const core = await app.createCore(config);
  try {
    const agent = core.createAgent({ name: 'Files', instructions: 'Crea el archivo solicitado.', tools: ['create_text_file'] });
    const result = await core.runTask(agent, { input: 'Crea un archivo de ejemplo.' });
    console.log(JSON.stringify({ appId: app.appId, status: result.status, output: result.output, file: filename, usage: result.usage, error: result.error }, null, 2));
    if (result.status !== 'completed') process.exitCode = 1;
  } finally { await core.close(); }
}
