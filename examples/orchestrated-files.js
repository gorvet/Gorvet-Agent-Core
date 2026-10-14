import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createCore, createOrchestrator } from '../src/index.js';
import { providerConfig } from './provider-config.js';

const demo = process.argv.includes('--demo');
const suffix = randomUUID();
const files = [{ id: 'a', name: `a-${suffix}.txt`, text: 'Primer trabajo independiente.' }, { id: 'b', name: `b-${suffix}.txt`, text: 'Segundo trabajo independiente.' }];
const root = process.env.GORVET_FILES_ROOT ?? './workspaces/orchestrated-files';
function fixtureProvider() {
  return { getModel() { return { async getResponse(request) {
    const message = (value) => ({ output: [{ type: 'message', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: typeof value === 'string' ? value : JSON.stringify(value) }] }], usage: {} });
    if (request.systemInstructions.includes('COORDINADOR')) {
      if (JSON.stringify(request.input).includes('Planifica')) return message({ mode: 'parallel', reason: 'Dos archivos distintos e independientes.', tasks: files.map((file) => ({ id: file.id, agent: file.id, input: `Crea ${file.name} con el contenido exacto ${file.text}. Devuelve ese contenido.`, rigor: 'simple', dependsOn: [], criteria: [`Crear ${file.name} con el texto ${file.text}`] })) });
      return message({ output: files.map((file) => file.text).join('\n'), assessments: files.map((file) => ({ taskId: file.id, status: 'accepted', reason: 'Herramienta completada y contenido exacto.' })) });
    }
    const file = files.find((item) => request.systemInstructions.includes(`TRABAJADOR ${item.id}`));
    if (request.input.some((item) => item.type === 'function_call_result')) return message(file.text);
    // El fixture usa una espera para acreditar solapamiento observable sin inferencia.
    await new Promise((resolve) => setTimeout(resolve, 20));
    return { output: [{ type: 'function_call', name: 'create_text_file', callId: randomUUID(), arguments: JSON.stringify({ name: file.name, text: file.text }), status: 'completed' }], usage: {} };
  } }; } };
}

let core;
try {
  const config = demo ? { providers: { demo: { enabled: true, adapter: fixtureProvider(), models: { fixture: { text: true, tools: true } }, validation: 'simulated' } }, defaultModel: { provider: 'demo', model: 'fixture' } } : await providerConfig();
  const selected = config.defaultModel;
  const candidates = [{ ...selected, rigor: ['simple', 'medium', 'high'], economy: selected.provider === 'gemini' ? 'free' : selected.provider === 'chatgpt' ? 'included' : 'unknown' }];
  core = await createCore({ ...config, filesRoot: root, logPath: process.env.GORVET_LOG_PATH ?? './logs/orchestrated-files.jsonl' });
  const modelSettings = selected.provider === 'chatgpt' ? { reasoning: { effort: 'low' } } : {};
  const coordinator = core.createAgent({ name: 'Coordinador', instructions: 'COORDINADOR: planifica o evalúa según se solicite. Devuelve únicamente JSON válido con el esquema solicitado, sin Markdown. En este ejemplo los trabajadores solo crean los dos archivos; tú reúnes sus textos al evaluar. La síntesis no es otra subtarea. No ejecutes acciones ni declares resultados inexistentes.', candidates, modelSettings });
  const agents = Object.fromEntries(files.map((file) => [file.id, core.createAgent({ name: `Archivo ${file.id}`, instructions: `TRABAJADOR ${file.id}: usa create_text_file una sola vez para crear el archivo solicitado y devuelve solo su contenido exacto. No inventes acciones ni crees otros archivos.`, tools: ['create_text_file'], candidates, modelSettings })]));
  const orchestrator = createOrchestrator({ core, coordinator, agents, maxCalls: 6, timeoutMs: null, maxConcurrency: 2, maxDepth: 1, maxTasks: 2 });
  if (selected.provider === 'chatgpt') console.error('Usando tu plan de ChatGPT. Gestionar uso: https://chatgpt.com/settings/usage');
  const controller = new AbortController();
  const cancel = () => controller.abort();
  process.once('SIGINT', cancel);
  let result;
  try {
    result = await orchestrator.run({ input: `Son dos trabajos explícitamente independientes: el agente a debe crear ${files[0].name} con el texto exacto ${JSON.stringify(files[0].text)}; el agente b debe crear ${files[1].name} con el texto exacto ${JSON.stringify(files[1].text)}. Cada agente debe devolver el contenido. Después reúne ambos textos en una síntesis que conserve literalmente ambos. Usa los dos trabajadores en paralelo, sin dependencias entre ellos.` , signal: controller.signal });
  } finally { process.removeListener('SIGINT', cancel); }
  const artifacts = await Promise.all(files.map(async (file) => ({ ...file, matches: await readFile(path.join(root, file.name), 'utf8').then((content) => content === file.text).catch(() => false) })));
  const intervals = result.tasks.filter((task) => task.started && task.ended);
  const overlapped = intervals.length === 2 && Math.max(...intervals.map((task) => Date.parse(task.started))) < Math.min(...intervals.map((task) => Date.parse(task.ended)));
  const verified = result.status === 'completed' && result.attempts <= 6 && artifacts.every((file) => file.matches && result.output.includes(file.text)) && overlapped;
  console.log(JSON.stringify({ demo, verified, overlapped, artifacts, ...result }, null, 2));
  if (!verified) process.exitCode = 1;
} catch (error) { console.error(error.code ?? error.name, 'No se completó el ejemplo de orquestación.'); process.exitCode = 1; }
finally { await core?.close(); }
