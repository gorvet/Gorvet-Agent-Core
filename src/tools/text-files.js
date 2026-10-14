import { constants } from 'node:fs';
import { lstat, mkdir, open, realpath } from 'node:fs/promises';
import path from 'node:path';

const DEFAULT_LIMIT = 64 * 1024;
const reserved = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i;

function failure(code, message) {
  return Object.assign(new Error(message), { code });
}

async function statOrMissing(target) {
  try { return await lstat(target); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}

async function ensureDirectory(target) {
  const base = path.parse(target).root;
  let current = base;
  for (const segment of path.relative(base, target).split(path.sep).filter(Boolean)) {
    current = path.join(current, segment);
    let stat = await statOrMissing(current);
    if (!stat) {
      try { await mkdir(current); }
      catch (error) { if (error.code !== 'EEXIST') throw error; }
      stat = await lstat(current);
    }
    if (stat.isSymbolicLink() || !stat.isDirectory()) {
      throw failure('UNSAFE_PATH', 'La carpeta contiene un enlace o un componente no válido.');
    }
  }
}

/** Herramientas limitadas a una raíz de confianza, sin sobrescritura. */
export async function createTextFileStore({ root, maxBytes = DEFAULT_LIMIT }) {
  if (typeof root !== 'string' || !root.trim()) throw failure('INVALID_CONFIG', 'Falta la carpeta de archivos.');
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1 || maxBytes > DEFAULT_LIMIT) {
    throw failure('INVALID_CONFIG', 'El límite de archivos debe estar entre 1 y 65536 bytes.');
  }
  const absoluteRoot = path.resolve(root);
  await ensureDirectory(absoluteRoot);
  const canonicalRoot = await realpath(absoluteRoot);

  async function resolveFile(name, signal) {
    signal?.throwIfAborted();
    if (typeof name !== 'string' || !name || name.includes('\0') || path.posix.isAbsolute(name) || path.win32.isAbsolute(name)) {
      throw failure('UNSAFE_PATH', 'Usa una ruta relativa dentro de la carpeta autorizada.');
    }
    const segments = name.split(/[\\/]/);
    if (segments.some((part) => !part || part === '.' || part === '..' || /[:<>"|?*\x00-\x1f]/.test(part) || /[. ]$/.test(part) || reserved.test(part))) {
      throw failure('UNSAFE_PATH', 'La ruta contiene componentes no permitidos.');
    }
    if (!segments.at(-1).toLowerCase().endsWith('.txt')) throw failure('UNSAFE_PATH', 'Solo se permiten archivos .txt.');
    // Se comprueba también la raíz en cada operación, por si cambió desde la creación.
    await ensureDirectory(absoluteRoot);
    if (await realpath(absoluteRoot) !== canonicalRoot) throw failure('UNSAFE_PATH', 'La carpeta autorizada cambió.');
    let parent = absoluteRoot;
    for (const part of segments.slice(0, -1)) {
      parent = path.join(parent, part);
      const stat = await lstat(parent);
      if (stat.isSymbolicLink() || !stat.isDirectory()) throw failure('UNSAFE_PATH', 'No se permiten enlaces en la ruta.');
    }
    const target = path.join(parent, segments.at(-1));
    const stat = await statOrMissing(target);
    if (stat && (stat.isSymbolicLink() || !stat.isFile() || stat.nlink > 1)) {
      throw failure('UNSAFE_PATH', 'No se permiten enlaces ni archivos especiales.');
    }
    signal?.throwIfAborted();
    return { target, name: segments.join('/'), stat };
  }

  return Object.freeze({
    root: absoluteRoot,
    maxBytes,
    async create({ name, text }, { signal } = {}) {
      if (typeof text !== 'string') throw failure('INVALID_TEXT', 'El contenido debe ser texto.');
      const bytes = Buffer.byteLength(text, 'utf8');
      if (bytes > maxBytes) throw failure('FILE_TOO_LARGE', 'El texto supera el límite permitido.');
      const file = await resolveFile(name, signal);
      if (file.stat) throw failure('FILE_EXISTS', 'El archivo ya existe; no se permite sobrescribirlo.');
      const handle = await open(file.target, 'wx', 0o600);
      try {
        signal?.throwIfAborted();
        await handle.writeFile(text, { encoding: 'utf8', signal });
        return { name: file.name, bytes };
      } finally { await handle.close(); }
    },
    async read({ name }, { signal } = {}) {
      const file = await resolveFile(name, signal);
      if (!file.stat) throw failure('FILE_NOT_FOUND', 'El archivo no existe.');
      if (file.stat.size > maxBytes) throw failure('FILE_TOO_LARGE', 'El archivo supera el límite permitido.');
      const handle = await open(file.target, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
      try {
        const stat = await handle.stat();
        if (!stat.isFile() || stat.nlink > 1) throw failure('UNSAFE_PATH', 'El archivo no es válido.');
        const buffer = Buffer.alloc(maxBytes + 1);
        let length = 0;
        while (length < buffer.length) {
          signal?.throwIfAborted();
          const { bytesRead } = await handle.read(buffer, length, buffer.length - length, null);
          if (!bytesRead) break;
          length += bytesRead;
        }
        if (length > maxBytes) throw failure('FILE_TOO_LARGE', 'El archivo supera el límite permitido.');
        const text = new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, length));
        return { name: file.name, bytes: length, text };
      } finally { await handle.close(); }
    },
  });
}
