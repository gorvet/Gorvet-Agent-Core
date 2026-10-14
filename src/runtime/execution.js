import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';

export const executionError = (code, message) => Object.assign(new Error(message), { code });
export function integer(value, name, minimum = 0, maximum = 10000) {
  if (!Number.isSafeInteger(value) || value < minimum || value > maximum) throw new Error(`${name} no es válido.`);
  return value;
}
export function createExecution({ maxCalls = 6, timeoutMs = null, signal, retry = {} } = {}) {
  integer(maxCalls, 'maxCalls');
  if (timeoutMs !== null) integer(timeoutMs, 'timeoutMs', 1, 2147483647);
  const policy = { http: 4, stream: 5, delayMs: 200, requestTimeoutMs: 30000, streamIdleTimeoutMs: 300000, ...retry };
  if (!retry || typeof retry !== 'object' || Array.isArray(retry) || Object.keys(retry).some((key) => !['http', 'stream', 'delayMs', 'requestTimeoutMs', 'streamIdleTimeoutMs'].includes(key))) throw new Error('Política de reintentos no válida.');
  for (const [key, value] of Object.entries(policy)) integer(value, key, ['http', 'stream', 'delayMs'].includes(key) ? 0 : 1, ['http', 'stream'].includes(key) ? 20 : 2147483647);
  const controller = new AbortController();
  const combined = signal ? AbortSignal.any([signal, controller.signal]) : controller.signal;
  let attempts = 0;
  const timer = timeoutMs === null ? undefined : setTimeout(() => controller.abort(executionError('GLOBAL_TIMEOUT', 'Se agotó el plazo global de ejecución.')), timeoutMs);
  return Object.freeze({
    id: randomUUID(), signal: combined, retry: Object.freeze(policy),
    reserve() {
      combined.throwIfAborted();
      if (attempts >= maxCalls) {
        const error = executionError('CALL_BUDGET_EXCEEDED', 'Se agotó el presupuesto global de llamadas.');
        controller.abort(error); throw error;
      }
      return ++attempts;
    },
    get attempts() { return attempts; },
    abort: (reason = executionError('CANCELLED', 'Ejecución cancelada.')) => controller.abort(reason),
    dispose: () => clearTimeout(timer),
  });
}

/** FIFO cancelable; las plazas solo se liberan cuando termina su propietario. */
export function createSemaphore(limit) {
  integer(limit, 'maxConcurrency', 1, 64);
  let active = 0;
  const queue = [];
  function drain() {
    while (active < limit && queue.length) {
      const item = queue.shift();
      item.signal?.removeEventListener('abort', item.abort);
      if (item.signal?.aborted) { item.reject(item.signal.reason); continue; }
      active++;
      let released = false;
      item.resolve(() => { if (!released) { released = true; active--; drain(); } });
    }
  }
  async function acquire(signal) {
    signal?.throwIfAborted();
    return new Promise((resolve, reject) => {
      const item = { resolve, reject, signal };
      item.abort = () => { const index = queue.indexOf(item); if (index >= 0) queue.splice(index, 1); reject(signal.reason); };
      signal?.addEventListener('abort', item.abort, { once: true });
      queue.push(item); drain();
    });
  }
  return Object.freeze({ async run(action, signal) { const release = await acquire(signal); try { signal?.throwIfAborted(); return await action(); } finally { release(); } } });
}

export async function retryPause(policy, count, signal) {
  await delay(Math.min(policy.delayMs * 2 ** (count - 1), 5000), undefined, { signal });
}
