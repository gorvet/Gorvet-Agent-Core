import { lstat, realpath, readdir, open } from 'node:fs/promises';
import path from 'node:path';

export const skillError = (code, message) => Object.assign(new Error(message), { code });
export const inside = (root, target) => { const rel = path.relative(root, target); return rel === '' || (!rel.startsWith(`..${path.sep}`) && rel !== '..' && !path.isAbsolute(rel)); };
const reserved = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i;

export function relativeParts(value) {
  if (typeof value !== 'string' || !value || path.posix.isAbsolute(value) || path.win32.isAbsolute(value)) throw skillError('UNSAFE_PATH', 'Se requiere una ruta relativa del paquete.');
  const normalized = value.replaceAll('\\', '/').replace(/^\.\//, '');
  const parts = normalized.split('/');
  if (parts.some((part) => !part || part === '.' || part === '..' || /[:<>"|?*\x00-\x1f]/.test(part) || /[. ]$/.test(part) || reserved.test(part))) throw skillError('UNSAFE_PATH', 'La ruta contiene componentes no permitidos.');
  return parts;
}

/** Package containment is checked again at use time; it is not a subprocess sandbox. */
export async function packagePath(root, relative, kind) {
  const canonical = await realpath(root);
  const target = path.join(canonical, ...relativeParts(relative));
  const resolved = await realpath(target);
  if (!inside(canonical, resolved)) throw skillError('UNSAFE_PATH', 'La ruta sale del paquete autorizado.');
  const stat = await lstat(resolved);
  if (kind === 'file' && !stat.isFile() || kind === 'directory' && !stat.isDirectory()) throw skillError('INVALID_RESOURCE', 'El recurso no tiene el tipo esperado.');
  return resolved;
}

export async function readLimited(root, relative, maxBytes, signal) {
  signal?.throwIfAborted();
  const target = await packagePath(root, relative, 'file');
  const handle = await open(target, 'r');
  try {
    if ((await handle.stat()).size > maxBytes) throw skillError('RESOURCE_LIMIT', 'El recurso supera el límite configurado.');
    // Read only the permitted amount even if another process grows the file.
    const buffer = Buffer.alloc(maxBytes + 1);
    let length = 0;
    while (length < buffer.length) {
      signal?.throwIfAborted();
      const { bytesRead } = await handle.read(buffer, length, buffer.length - length, null);
      if (!bytesRead) break;
      length += bytesRead;
    }
    if (length > maxBytes) throw skillError('RESOURCE_LIMIT', 'El recurso supera el límite configurado.');
    return buffer.subarray(0, length);
  } finally { await handle.close(); }
}

/** Reject links on installation; keep ordinary package files byte-for-byte. */
export async function walkPackage(root, { maxFiles, maxPackageBytes }, visit) {
  let count = 0, bytes = 0;
  async function walk(directory, prefix = '') {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const rel = prefix + entry.name;
      relativeParts(rel);
      const target = path.join(directory, entry.name);
      const stat = await lstat(target);
      if (stat.isSymbolicLink()) throw skillError('UNSAFE_PATH', 'No se instalan enlaces simbólicos ni junctions.');
      if (++count > maxFiles) throw skillError('PACKAGE_LIMIT', 'Demasiados archivos en el paquete.');
      if (stat.isDirectory()) { await visit?.(rel, target, stat); await walk(target, `${rel}/`); }
      else if (stat.isFile()) {
        bytes += stat.size;
        if (bytes > maxPackageBytes) throw skillError('PACKAGE_LIMIT', 'El paquete supera el tamaño configurado.');
        await visit?.(rel, target, stat);
      } else throw skillError('INVALID_PACKAGE', 'El paquete contiene un archivo especial no admitido.');
    }
  }
  await walk(root);
}
