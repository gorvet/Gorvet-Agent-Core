import { randomUUID } from 'node:crypto';
import { createCore } from '../src/index.js';
import { createDemoProvider } from './demo-model.js';
import { providerConfig } from './provider-config.js';

const demo = process.argv.includes('--demo');
const name = `prueba-${randomUUID()}.txt`;
const text = 'Gorvet puede crear y leer texto con herramientas autorizadas.';
let core;
try {
  if (!demo && process.env.GORVET_PROVIDER === 'chatgpt') console.error('Usando tu plan de ChatGPT. Gestionar uso: https://chatgpt.com/settings/usage');
  core = await createCore({
    ...(demo ? { model: 'demo-local', modelProvider: createDemoProvider({ name, text }) } : await providerConfig()),
    filesRoot: process.env.GORVET_FILES_ROOT ?? './workspaces/text-agent',
    logPath: process.env.GORVET_LOG_PATH ?? './logs/text-agent.jsonl',
  });
  const agent = core.createAgent({
    name: 'Agente de texto',
    instructions: 'Usa las herramientas indicadas para crear y leer el archivo solicitado. Después devuelve únicamente su contenido. No inventes resultados ni intentes sobrescribir archivos.',
    tools: ['create_text_file', 'read_text_file'],
    modelSettings: !demo && process.env.GORVET_PROVIDER === 'chatgpt' && process.env.CHATGPT_REASONING_EFFORT ? { reasoning: { effort: process.env.CHATGPT_REASONING_EFFORT } } : {},
  });
  const result = await core.runTask(agent, { input: `Crea el archivo ${name} con este contenido exacto: ${text}\nDespués léelo con read_text_file y devuelve su contenido.` });
  const completedTools = result.actions.filter((action) => action.type === 'tool.end').map((action) => action.tool);
  const verified = result.status === 'completed' && result.output === text && completedTools.includes('create_text_file') && completedTools.includes('read_text_file');
  console.log(JSON.stringify({ mode: demo ? 'demo sin inferencia' : `${process.env.GORVET_PROVIDER ?? 'gemini'} real`, verified, file: name, ...result }, null, 2));
  if (!verified) process.exitCode = 1;
} catch (error) {
  // Los mensajes de configuración no contienen valores de credenciales.
  console.error(error.message);
  process.exitCode = 1;
} finally { await core?.close(); }
