import test from 'node:test';
import assert from 'node:assert/strict';
import { createEventSink, createSanitizer } from '../src/observability/events.js';

test('redacta credenciales anidadas sin ocultar métricas de tokens', () => {
  const sanitize = createSanitizer(['secret-value']);
  const safe = sanitize({ inputTokens: 12, outputTokens: 5, totalTokens: 17, nested: { apiKey: 'key', access_token: 'oauth', thoughtSignature: 'signature' }, text: 'secret-value y Bearer abc' });
  assert.equal(safe.totalTokens, 17);
  assert.equal(safe.nested.access_token, '[redactado]');
  assert.equal(safe.nested.thoughtSignature, '[redactado]');
  assert.equal(JSON.stringify(safe).includes('secret-value'), false);
  assert.equal(JSON.stringify(safe).includes('Bearer abc'), false);
});

test('eventos secuenciales, timestamp y errores de destino visibles', async () => {
  const received = [];
  const sink = createEventSink({ onEvent: async (event) => { received.push(event); } });
  await Promise.all([sink.emit({ type: 'a' }), sink.emit({ type: 'b' })]);
  await sink.close();
  assert.deepEqual(received.map((event) => event.type), ['a', 'b']);
  assert.ok(received.every((event) => !Number.isNaN(Date.parse(event.timestamp))));
  assert.throws(() => sink.emit({ type: 'c' }), /cerrado/);
  const failing = createEventSink({ onEvent: () => { throw new Error('destino falló'); } });
  await assert.rejects(failing.emit({ type: 'x' }), /destino falló/);
  await assert.rejects(failing.close(), /destino falló/);
});
