import { createWriteStream } from 'node:fs';
import { mkdir, mkdtemp, readdir, rename, rm, copyFile, chmod, open, stat, realpath } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { Transform } from 'node:stream';
import path from 'node:path';
import yauzl from 'yauzl';
import { parseDocument } from 'yaml';
import { inspectPackage, exists } from './formats.js';
import { relativeParts, walkPackage, skillError, packagePath, readLimited, inside } from './paths.js';
import { crc32 } from './crc.js';

async function extractZip(file, root, limits) {
  if ((await stat(file)).size > limits.maxArchiveBytes) throw skillError('PACKAGE_LIMIT', 'El ZIP supera el tamaño configurado.');
  const zip = await new Promise((resolve, reject) => yauzl.open(file, { lazyEntries: true, strictFileNames: true, validateEntrySizes: true }, (error, value) => error ? reject(error) : resolve(value)));
  const names = new Set();
  let files = 0, declared = 0, actual = 0;
  try {
    await new Promise((resolve, reject) => {
      zip.on('error', reject);
      zip.on('end', resolve);
      zip.on('entry', (entry) => {
        (async () => {
          const directory = entry.fileName.endsWith('/');
          const parts = relativeParts(directory ? entry.fileName.slice(0, -1) : entry.fileName);
          const name = parts.join('/').toLowerCase();
          if (names.has(name)) throw skillError('INVALID_PACKAGE', 'El ZIP contiene rutas duplicadas.');
          names.add(name);
          const unixType = (entry.externalFileAttributes >>> 16) & 0o170000;
          if (unixType && unixType !== (directory ? 0o040000 : 0o100000)) throw skillError('UNSAFE_PATH', 'El ZIP contiene enlaces o archivos especiales.');
          if (entry.generalPurposeBitFlag & 1) throw skillError('INVALID_PACKAGE', 'No se admiten ZIP cifrados.');
          declared += entry.uncompressedSize;
          if (++files > limits.maxFiles || declared > limits.maxPackageBytes) throw skillError('PACKAGE_LIMIT', 'El ZIP supera los límites de extracción.');
          const target = path.join(root, ...parts);
          if (directory) await mkdir(target, { recursive: true });
          else {
            await mkdir(path.dirname(target), { recursive: true });
            const input = await new Promise((yes, no) => zip.openReadStream(entry, (error, stream) => error ? no(error) : yes(stream)));
            let checksum = 0;
            const limit = new Transform({ transform(chunk, encoding, callback) {
              actual += chunk.length;
              checksum = crc32(chunk, checksum);
              callback(actual > limits.maxPackageBytes ? skillError('PACKAGE_LIMIT', 'El ZIP supera el límite real de extracción.') : null, chunk);
            } });
            await pipeline(input, limit, createWriteStream(target, { flags: 'wx', mode: 0o600 }));
            if (checksum !== entry.crc32) throw skillError('INVALID_PACKAGE', 'El ZIP contiene un archivo con CRC incorrecto.');
            if (entry.externalFileAttributes >>> 16 & 0o111) await chmod(target, 0o700);
          }
          zip.readEntry();
        })().catch(reject);
      });
      zip.readEntry();
    });
  } finally { zip.close(); }
}

export async function installPackage(source, installRoot, limits) {
  if (!installRoot) throw skillError('INVALID_CONFIG', 'Configura installRoot para instalar paquetes.');
  source = await realpath(source);
  if (inside(source, installRoot)) throw skillError('UNSAFE_PATH', 'El destino de instalación no puede estar dentro del paquete de origen.');
  const staging = await mkdtemp(path.join(installRoot, '.install-'));
  let lock;
  let lockPath;
  try {
    let candidate;
    const info = await stat(source);
    if (info.isDirectory()) {
      candidate = path.join(staging, path.basename(path.resolve(source)));
      relativeParts(path.basename(candidate));
      await mkdir(candidate);
      await walkPackage(path.resolve(source), limits, async (relative, target, item) => {
        const destination = path.join(candidate, ...relativeParts(relative));
        if (item.isDirectory()) await mkdir(destination);
        else { await copyFile(target, destination); await chmod(destination, item.mode & 0o777); }
      });
    } else {
      const extraction = path.join(staging, 'contents');
      await mkdir(extraction);
      await extractZip(source, extraction, limits);
      candidate = extraction;
      if (!await exists(path.join(candidate, 'plugin.json')) && !await exists(path.join(candidate, 'SKILL.md'))) {
        const entries = await readdir(candidate, { withFileTypes: true });
        if (entries.length !== 1 || !entries[0].isDirectory()) throw skillError('INVALID_PACKAGE', 'El ZIP debe contener un paquete en la raíz o una única carpeta de paquete.');
        candidate = path.join(candidate, entries[0].name);
      } else if (await exists(path.join(candidate, 'SKILL.md')) && !await exists(path.join(candidate, 'plugin.json'))) {
        // A rootless ZIP acquires the standard skill directory name on install.
        const header = (await readLimited(candidate, 'SKILL.md', limits.maxResourceBytes)).toString('utf8').match(/^\uFEFF?---\r?\n([\s\S]*?)\r?\n---/);
        if (!header) throw skillError('INVALID_PACKAGE', 'SKILL.md no contiene YAML.');
        const name = parseDocument(header[1]).toJS({ maxAliasCount: 50 })?.name;
        if (typeof name !== 'string' || relativeParts(name).length !== 1) throw skillError('INVALID_PACKAGE', 'Nombre de Skill no válido.');
        const named = path.join(staging, name);
        await rename(candidate, named);
        candidate = named;
      }
    }
    const inspected = await inspectPackage(candidate, limits);
    relativeParts(inspected.name);
    const category = path.join(installRoot, inspected.type === 'plugin' ? 'plugins' : 'skills');
    await mkdir(category, { recursive: true });
    await packagePath(installRoot, inspected.type === 'plugin' ? 'plugins' : 'skills', 'directory');
    const destination = path.join(category, inspected.name);
    lockPath = path.join(installRoot, `.${inspected.type}-${inspected.name}.lock`);
    lock = await open(lockPath, 'wx');
    if (await exists(destination)) throw skillError('PACKAGE_EXISTS', 'El paquete ya está instalado; no se sobrescribe.');
    await rename(candidate, destination);
    return { type: inspected.type, name: inspected.name, root: destination, diagnostics: inspected.diagnostics };
  } finally {
    if (lock) { await lock.close(); await rm(lockPath, { force: true }); }
    await rm(staging, { recursive: true, force: true });
  }
}
