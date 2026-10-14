import { appendFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const sensitiveKey = /api.?key|authorization|password|secret|signature|credential|(?:access|refresh|id)[_-]?token|^token$/i;

export function createSanitizer(secrets = []) {
  const values = secrets.filter((value) => typeof value === 'string' && value.length > 0);
  function clean(value, depth = 0) {
    if (depth > 12) return '[limitado]';
    if (value instanceof Error) return clean({ name: value.name, code: value.code, message: value.message }, depth + 1);
    if (typeof value === 'string') {
      for (const secret of values) value = value.split(secret).join('[redactado]');
      value = value.replace(/Bearer\s+[^\s"']+/gi, 'Bearer [redactado]');
      return value.length > 2048 ? `${value.slice(0, 2048)}[limitado]` : value;
    }
    if (Array.isArray(value)) return value.slice(0, 100).map((item) => clean(item, depth + 1));
    if (value && typeof value === 'object') {
      return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, sensitiveKey.test(key) ? '[redactado]' : clean(item, depth + 1)]));
    }
    return value;
  }
  return clean;
}

/** Escritura secuencial; un error de registro no queda oculto. */
export function createEventSink({ logPath, onEvent, secrets = [] } = {}) {
  const clean = createSanitizer(secrets);
  let pending = Promise.resolve();
  let closed = false;
  return {
    emit(event) {
      if (closed) throw new Error('El registro está cerrado.');
      const safe = clean({ timestamp: new Date().toISOString(), ...event });
      pending = pending.then(async () => {
        if (logPath) {
          await mkdir(path.dirname(path.resolve(logPath)), { recursive: true });
          await appendFile(logPath, `${JSON.stringify(safe)}\n`, { encoding: 'utf8', mode: 0o600 });
        }
        await onEvent?.(safe);
      });
      return pending;
    },
    async close() { closed = true; await pending; },
    clean,
  };
}
