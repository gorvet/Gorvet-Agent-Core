import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { createCore, createOrchestrator } from '../src/index.js';
import { createExecution } from '../src/runtime/execution.js';
import { consumeResponsesStream } from '../src/providers/chatgpt.js';
import { createChatGPTProvider } from '../src/providers/chatgpt.js';
import http from 'node:http';

const candidate = (model, rigor = ['simple', 'medium', 'high'], economy = 'unknown', costRank = 0) => ({ provider: 'fixture', model, rigor, economy, costRank });
const text = (value) => ({ output: [{ type: 'message', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: typeof value === 'string' ? value : JSON.stringify(value) }] }], usage: {}, providerData: { gorvetUsage: { source: 'fixture', inputTokens: 1, outputTokens: 1, totalTokens: 2 } } });
const entry = (id, dependsOn = []) => ({ id, agent: id, input: `tarea ${id}`, rigor: 'simple', dependsOn, criteria: [`completar ${id}`] });
const plan = (mode, tasks) => ({ mode, reason: 'Dependencias de prueba.', tasks });
const review = (ids, status = 'accepted') => ({ output: 'síntesis', assessments: ids.map((taskId) => ({ taskId, status, reason: 'Criterio evaluado.' })) });

async function setup(t, handler, { tools = [], timeoutMs = 60000 } = {}) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'gorvet-orchestrator-'));
  const calls = [];
  const adapter = { getModel(name) { return { async getResponse(request) { calls.push({ name, request }); return handler(name, request, calls); } }; } };
  const core = await createCore({ providers: { fixture: { enabled: true, adapter, models: Object.fromEntries(['planner', 'basic', 'strong', 'paid'].map((name) => [name, { text: true, tools: true }])) } }, defaultModel: { provider: 'fixture', model: 'basic' }, filesRoot: root, timeoutMs });
  const coordinator = core.createAgent({ name: 'coordinador', instructions: 'Decisiones JSON.', candidates: [candidate('planner')] });
  const worker = (name) => core.createAgent({ name, instructions: name, tools, candidates: [candidate('basic', ['simple', 'medium'], 'free'), candidate('strong', ['simple', 'medium', 'high'], 'included'), candidate('paid', ['simple'], 'metered')] });
  const agents = { a: worker('a'), b: worker('b'), c: worker('c') };
  t.after(async () => { await core.close(); await rm(root, { recursive: true, force: true }); });
  return { core, coordinator, agents, root, calls, orchestrator: (options) => createOrchestrator({ core, coordinator, agents, ...options }) };
}

test('selección por rigor/economía, elección explícita y rechazo de agente/modelo ajeno sin inferencia', async (t) => {
  const f = await setup(t, async (name) => text(name));
  const o = f.orchestrator();
  assert.equal((await o.run({ input: 'sencilla', agent: 'a' })).output, 'basic');
  assert.equal((await o.run({ input: 'exigente', agent: 'a', rigor: 'high' })).output, 'strong');
  assert.equal((await o.run({ input: 'fija', agent: 'a', selection: candidate('strong') })).output, 'strong');
  assert.equal(f.calls.length, 3); // Camino directo: un agente y una llamada, sin planificador.
  await assert.rejects(o.run({ input: 'x', agent: 'a', selection: candidate('planner') }), /permitido/);
  await assert.rejects(o.run({ input: 'x', agent: 'missing' }));
  assert.equal(f.calls.length, 3);
  assert.throws(() => createOrchestrator({ core: f.core, coordinator: {}, agents: f.agents }), /pertenece/);
});

test('modelo fijado por agente prevalece en rutas directa/planificada; override por tarea y mejora requieren autorización', async (t) => {
  for (const planned of [false, true]) {
    for (const allow of [undefined, false, true]) {
      let reviews = 0;
      const id = planned ? 'a' : 'main';
      const f = await setup(t, async (name, request) => {
        if (name === 'planner') {
          if (JSON.stringify(request.input).includes('Planifica')) return text(plan('individual', [entry('a')]));
          return text(review([id], reviews++ === 0 ? 'insufficient' : 'accepted'));
        }
        return text(name);
      });
      const fixed = f.core.createAgent({ name: 'fijo', instructions: 'Trabajador fijo.', selection: candidate('strong'), candidates: [candidate('basic', ['simple'], 'free'), candidate('strong', ['simple', 'high'], 'included')] });
      assert.equal(f.core.describeAgent(fixed).selection.model, 'strong');
      assert.equal(f.core.describeAgent(f.agents.a).selection, undefined);
      const o = createOrchestrator({ core: f.core, coordinator: f.coordinator, agents: { a: fixed } });
      const result = await o.run({ input: 'tarea', ...(planned ? {} : { agent: 'a', criteria: ['criterio'] }), ...(allow === undefined ? {} : { allowModelUpgrade: allow }) });
      assert.equal(result.tasks[0].modelsUsed[0].model, 'strong');
      assert.equal(result.tasks[0].improvements, allow === true ? 1 : 0);
      assert.equal(result.actions.find((item) => item.type === 'model.selected').reason, 'Elección explícita autorizada.');
      if (!planned) {
        const overridden = await o.run({ input: 'elección por tarea', agent: 'a', selection: candidate('basic') });
        assert.equal(overridden.output, 'basic');
      }
    }
  }
});

test('dos tareas independientes se solapan; concurrencia uno serializa; decisiones y relaciones trazables', async (t) => {
  for (const concurrency of [2, 1]) {
    let active = 0, peak = 0, arrived = 0, release;
    const barrier = new Promise((resolve) => { release = resolve; });
    const f = await setup(t, async (name, request) => {
      if (name === 'planner') return text(JSON.stringify(request.input).includes('Planifica') ? plan('parallel', [entry('a'), entry('b')]) : review(['a', 'b']));
      active++; peak = Math.max(peak, active); arrived++;
      if (concurrency === 2) { if (arrived === 2) release(); await barrier; }
      await delay(5, undefined, { signal: request.signal }); active--; return text(request.systemInstructions);
    });
    const result = await f.orchestrator({ maxConcurrency: concurrency }).run({ input: 'dos trabajos' });
    assert.equal(result.status, 'completed'); assert.equal(peak, concurrency);
    assert.equal(result.attempts, 4); assert.equal(result.usage.totalTokens, 8);
    assert.equal(result.actions.filter((event) => event.type === 'model.selected').length, 2);
    assert.ok(result.results.every((item) => item.actions[0].executionId === result.executionId));
  }
});

test('dependencias encadenadas reciben solo sus resultados; fallo bloquea dependientes y conserva independientes', async (t) => {
  const f = await setup(t, async (name, request) => {
    if (name === 'planner') return text(JSON.stringify(request.input).includes('Planifica') ? plan('chained', [entry('a'), entry('b', ['a']), entry('c')]) : review(['c']));
    if (request.systemInstructions === 'a') throw Object.assign(Error('cuota'), { code: 'QUOTA_EXCEEDED' });
    assert.equal(request.systemInstructions, 'c');
    assert.ok(!JSON.stringify(request.input).includes('Resultados de dependencias')); return text('independiente completada');
  });
  const result = await f.orchestrator().run({ input: 'trabajo con dependencia fallida' });
  assert.equal(result.status, 'partial'); assert.equal(result.tasks.find((item) => item.id === 'b').status, 'skipped');
  assert.equal(result.tasks.find((item) => item.id === 'c').status, 'completed'); assert.equal(f.calls.length, 4);
  const chained = await setup(t, async (name, request) => {
    if (name === 'planner') return text(JSON.stringify(request.input).includes('Planifica') ? plan('chained', [entry('a'), entry('b', ['a'])]) : review(['a', 'b']));
    if (request.systemInstructions === 'b') assert.ok(JSON.stringify(request.input).includes('resultado primero'));
    return text('resultado primero');
  });
  assert.equal((await chained.orchestrator().run({ input: 'encadena' })).status, 'completed');
});

test('planes cíclicos, agentes desconocidos, profundidad y límites inválidos se rechazan antes de trabajadores', async (t) => {
  for (const value of [plan('chained', [entry('a', ['b']), entry('b', ['a'])]), plan('individual', [entry('unknown')]), plan('parallel', [entry('a'), entry('b')])]) {
    const f = await setup(t, async () => text(value));
    const result = await f.orchestrator({ maxDepth: 0 }).run({ input: 'plan inválido' });
    assert.equal(result.status, 'failed'); assert.equal(f.calls.length, 1);
  }
  const f = await setup(t, async () => text('ok'));
  for (const options of [{ maxCalls: Infinity }, { maxConcurrency: 0 }, { maxDepth: -1 }, { maxImprovements: 1.5 }]) assert.throws(() => f.orchestrator(options));
});

test('presupuesto compartido se reserva antes del transporte bajo carreras; plazo opcional y cancelación', async (t) => {
  const execution = createExecution({ maxCalls: 2 });
  const reservations = await Promise.allSettled(Array.from({ length: 10 }, async () => execution.reserve()));
  assert.equal(reservations.filter((item) => item.status === 'fulfilled').length, 2); execution.dispose();
  const f = await setup(t, async (name, request) => { await delay(30, undefined, { signal: request.signal }); return text('ok'); }, { timeoutMs: 5 });
  assert.equal((await f.orchestrator().run({ input: 'sin corte global', agent: 'a' })).status, 'completed');
  assert.equal((await f.orchestrator({ timeoutMs: 5 }).run({ input: 'corte global', agent: 'a' })).status, 'failed');
  const before = f.calls.length;
  assert.equal((await f.orchestrator({ maxCalls: 0 }).run({ input: 'sin presupuesto', agent: 'a' })).attempts, 0);
  assert.equal(f.calls.length, before);
  const controller = new AbortController();
  const pending = f.orchestrator().run({ input: 'cancelar', agent: 'a', signal: controller.signal }); controller.abort();
  assert.equal((await pending).status, 'failed');
});

test('reintentos técnicos con mismo modelo respetan máximos, presupuesto y uso; no reintentan cuota', async (t) => {
  let attempts = 0;
  const f = await setup(t, async () => { if (++attempts < 3) throw Object.assign(Error('desconexión'), { code: 'PROVIDER_NETWORK_ERROR' }); return text('ok'); });
  const result = await f.orchestrator({ retry: { delayMs: 1 } }).run({ input: 'x', agent: 'a' });
  assert.equal(result.status, 'completed'); assert.equal(result.attempts, 3); assert.equal(result.usage.requests, 1);
  assert.equal(result.usage.totalTokens, null); assert.equal(result.usage.unreportedAttempts, 2);
  assert.ok(f.calls.every((item) => item.name === 'basic'));
  for (const [code, maxCalls, expected] of [['STREAM_INTERRUPTED', 2, 2], ['PROVIDER_NETWORK_ERROR', 10, 5], ['STREAM_INTERRUPTED', 10, 6], ['QUOTA_EXCEEDED', 10, 1]]) {
    const g = await setup(t, async () => { throw Object.assign(Error('fallo'), { code }); });
    const failed = await g.orchestrator({ maxCalls, retry: { delayMs: 0 } }).run({ input: 'x', agent: 'a' });
    assert.equal(failed.status, 'failed'); assert.equal(g.calls.length, expected); assert.equal(failed.attempts, expected);
  }
});

test('reintentar una respuesta no repite la herramienta ya ejecutada; el historial se conserva', async (t) => {
  let turn = 0, history;
  const f = await setup(t, async (name, request) => {
    turn++;
    if (turn === 1) return { ...text(''), output: [{ type: 'function_call', name: 'create_text_file', callId: 'write', arguments: '{"name":"once.txt","text":"una vez"}', status: 'completed' }] };
    if (turn === 2) { history = structuredClone(request.input); throw Object.assign(Error('red'), { code: 'PROVIDER_NETWORK_ERROR' }); }
    assert.deepEqual(request.input, history); return text('hecho');
  }, { tools: ['create_text_file'] });
  const result = await f.orchestrator({ retry: { delayMs: 0 } }).run({ input: 'crear', agent: 'a' });
  assert.equal(result.status, 'completed'); assert.equal(result.attempts, 3);
  assert.equal(result.results[0].actions.filter((event) => event.type === 'tool.end').length, 1);
  assert.equal(await readFile(path.join(f.root, 'once.txt'), 'utf8'), 'una vez');
});

test('calidad insuficiente mejora una vez sin herramientas; modelo fijo conserva elección salvo permiso', async (t) => {
  for (const allow of [false, true]) {
    let reviews = 0;
    const f = await setup(t, async (name, request) => {
      if (name === 'planner') return text(review(['main'], reviews++ === 0 ? 'insufficient' : 'accepted'));
      if (name === 'strong') assert.equal(request.tools.length, 0);
      return text(name);
    }, { tools: ['create_text_file'] });
    const result = await f.orchestrator().run({ input: 'calidad', agent: 'a', criteria: ['respuesta correcta'], selection: candidate('basic'), allowModelUpgrade: allow });
    assert.equal(result.status, allow ? 'completed' : 'partial');
    assert.equal(result.tasks[0].improvements, allow ? 1 : 0);
    assert.equal(result.attempts, allow ? 4 : 2);
  }
});

test('evaluación ambigua consulta sin mejorar; límite cero/uno corta mejoras sin cambiar por errores técnicos', async (t) => {
  const f = await setup(t, async (name) => text(name === 'planner' ? review(['main'], 'uncertain') : 'respuesta'));
  const result = await f.orchestrator().run({ input: 'x', agent: 'a', criteria: ['calidad'] });
  assert.equal(result.status, 'needs_input'); assert.equal(result.attempts, 2); assert.equal(result.questions.length, 1);
  for (const limit of [0, 1]) {
    const g = await setup(t, async (name) => text(name === 'planner' ? review(['main'], 'insufficient') : 'insuficiente'));
    const result = await g.orchestrator({ maxImprovements: limit }).run({ input: 'x', agent: 'a', criteria: ['calidad'] });
    assert.equal(result.status, 'partial'); assert.equal(result.tasks[0].improvements, limit);
    assert.equal(result.attempts, limit ? 4 : 2);
  }
});

test('inactividad SSE corta lectura bloqueada y se reinicia con progreso', async () => {
  let cancelled = false;
  const stalled = new ReadableStream({ cancel() { cancelled = true; } });
  await assert.rejects(consumeResponsesStream(new Response(stalled, { headers: { 'Content-Type': 'text/event-stream' } }), undefined, { idleTimeoutMs: 10 }), { code: 'STREAM_IDLE_TIMEOUT' });
  assert.equal(cancelled, true);
  let index = 0;
  const flowing = new ReadableStream({ async pull(controller) {
    await delay(10);
    const event = index++ < 12 ? { type: 'response.in_progress' } : { type: 'response.completed', response: { status: 'completed', output: text('ok').output } };
    controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(event)}\n\n`));
    if (index === 13) controller.close();
  } });
  assert.equal((await consumeResponsesStream(new Response(flowing, { headers: { 'Content-Type': 'text/event-stream' } }), undefined, { idleTimeoutMs: 100 })).output[0].content[0].text, 'ok');
});

test('recursos de archivos en conflicto se serializan y una colisión no sobrescribe contenido', async (t) => {
  const f = await setup(t, async (name, request) => {
    if (name === 'planner') return text(JSON.stringify(request.input).includes('Planifica') ? plan('parallel', [entry('a'), entry('b')]) : review(['a']));
    if (request.input.some((item) => item.type === 'function_call_result')) return text('creado');
    if (request.systemInstructions === 'b') await delay(10);
    return { ...text(''), output: [{ type: 'function_call', name: 'create_text_file', callId: randomId(), arguments: '{"name":"same.txt","text":"original"}', status: 'completed' }] };
  }, { tools: ['create_text_file'] });
  const result = await f.orchestrator({ maxCalls: 8 }).run({ input: 'colisión controlada' });
  assert.equal(result.status, 'partial');
  const events = result.results.flatMap((item) => item.actions).filter((event) => event.type.startsWith('tool.')).sort((left, right) => Date.parse(left.timestamp) - Date.parse(right.timestamp));
  let running = 0;
  for (const event of events) { running += event.type === 'tool.start' ? 1 : -1; assert.ok(running <= 1 && running >= 0); }
  assert.equal(await readFile(path.join(f.root, 'same.txt'), 'utf8'), 'original');
});
let sequence = 0;
const randomId = () => `call-${++sequence}`;

test('presupuesto agotado en paralelo no deja tareas desaparecidas ni excede transportes', async (t) => {
  const f = await setup(t, async (name, request) => {
    if (name === 'planner') return text(plan('parallel', [entry('a'), entry('b'), entry('c')]));
    await delay(30, undefined, { signal: request.signal }); return text('ok');
  });
  const result = await f.orchestrator({ maxCalls: 2, maxConcurrency: 2 }).run({ input: 'más tareas que presupuesto' });
  assert.equal(result.attempts, 2); assert.equal(f.calls.length, 2);
  assert.equal(result.tasks.length, 3); assert.ok(result.tasks.every((task) => ['failed', 'cancelled', 'skipped'].includes(task.status)));
});

test('consulta humana cancelable no mejora sin respuesta; aprobación permite una mejora', async (t) => {
  let approve;
  const signalled = new Promise((resolve) => { approve = resolve; });
  const f = await setup(t, async (name) => text(name === 'planner' ? review(['main'], 'uncertain') : 'respuesta'));
  const controller = new AbortController();
  const pending = f.orchestrator({ onReview: () => { approve(); return new Promise(() => {}); } }).run({ input: 'x', agent: 'a', criteria: ['calidad'], signal: controller.signal });
  await signalled; controller.abort();
  const cancelled = await pending; assert.equal(cancelled.status, 'partial'); assert.equal(cancelled.attempts, 2);
  let reviews = 0;
  const g = await setup(t, async (name) => text(name === 'planner' ? review(['main'], reviews++ ? 'accepted' : 'uncertain') : 'respuesta'));
  const result = await g.orchestrator({ onReview: async () => true }).run({ input: 'x', agent: 'a', criteria: ['calidad'] });
  assert.equal(result.status, 'completed'); assert.equal(result.tasks[0].improvements, 1);
});

test('cancelación durante backoff detiene reintentos y métricas por intento se suman una sola vez', async (t) => {
  const f = await setup(t, async () => { throw Object.assign(Error('red'), { code: 'STREAM_INTERRUPTED', gorvetUsage: { source: 'fixture', inputTokens: 5, outputTokens: 2, totalTokens: 7 } }); });
  const result = await f.orchestrator({ maxCalls: 3, retry: { stream: 1, delayMs: 0 } }).run({ input: 'x', agent: 'a' });
  assert.equal(result.attempts, 2); assert.equal(result.usage.requests, 2); assert.equal(result.usage.totalTokens, 14);
  const controller = new AbortController();
  const started = f.calls.length;
  const pending = f.orchestrator({ retry: { delayMs: 100 } }).run({ input: 'x', agent: 'a', signal: controller.signal });
  while (f.calls.length === started) await delay(1);
  controller.abort(); await pending;
  assert.equal(f.calls.length, started + 1);
});

test('HTTP/SSE real local: reconexión e inactividad conservan petición y presupuesto entre adaptador y Runner', async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'gorvet-http-retry-'));
  const bodies = [];
  const server = http.createServer(async (req, res) => {
    let body = ''; for await (const chunk of req) body += chunk; bodies.push(JSON.parse(body));
    if (bodies.length === 1) { req.socket.destroy(); return; }
    res.writeHead(200, { 'Content-Type': 'text/event-stream' });
    if (bodies.length === 2) { res.write(': heartbeat\n\n'); return; }
    res.end(`data: ${JSON.stringify({ type: 'response.completed', response: { status: 'completed', output: text('reconectado').output, usage: { total_tokens: 2 } } })}\n\n`);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const adapter = createChatGPTProvider({ auth: { authorizeModel: async () => 'fixture' }, fetchImpl: (url, options) => fetch(`http://127.0.0.1:${server.address().port}`, options) });
  const core = await createCore({ providers: { chatgpt: { enabled: true, adapter, models: { fixture: { text: true, tools: true } } } }, defaultModel: { provider: 'chatgpt', model: 'fixture' }, filesRoot: root });
  t.after(async () => { await core.close(); server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)); await rm(root, { recursive: true, force: true }); });
  const coordinator = core.createAgent({ name: 'coordinador', instructions: 'planifica' });
  const agent = core.createAgent({ name: 'trabajador', instructions: 'responde' });
  const o = createOrchestrator({ core, coordinator, agents: { a: agent }, maxCalls: 3, retry: { delayMs: 0, streamIdleTimeoutMs: 20, requestTimeoutMs: 2000 } });
  const result = await o.run({ input: 'hola', agent: 'a' });
  assert.equal(result.status, 'completed'); assert.equal(result.attempts, 3); assert.equal(bodies.length, 3);
  assert.deepEqual(bodies[0], bodies[1]); assert.deepEqual(bodies[1], bodies[2]);
  assert.equal(result.usage.totalTokens, null); assert.equal(result.usage.calls[0].totalTokens, 2); assert.equal(result.usage.unreportedAttempts, 2);
});
