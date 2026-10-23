import os from 'node:os';
import path from 'node:path';
import { lstat, mkdir, stat } from 'node:fs/promises';
import { createCore } from '../runtime/core.js';
import { createProtectedStore } from '../auth/protected-store.js';
import { diagnoseCoreConfig } from '../config/diagnostics.js';

const reserved = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
function identifier(value) { return typeof value === 'string' && /^[a-z][a-z0-9_-]{0,63}$/.test(value) && !reserved.test(value); }
function failure(code, message, issues) { return Object.assign(new Error(message), { code, ...(issues ? { issues } : {}) }); }

async function checkDirectoryChain(target) {
  for (let current = target; ; current = path.dirname(current)) {
    try {
      const stat = await lstat(current);
      if (!stat.isDirectory() || stat.isSymbolicLink()) throw failure('APP_STORAGE_UNSAFE', 'Las rutas de la aplicación no pueden contener enlaces ni archivos.');
    } catch (error) { if (error.code !== 'ENOENT') throw error; }
    if (current === path.dirname(current)) break;
  }
}

/** Namespace de desarrollo; no es un sandbox del sistema operativo. */
export function createApplicationContext({ appId, dataRoot = path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), '.local', 'share'), 'GorvetAgentCore', 'apps') } = {}) {
  if (!identifier(appId)) throw failure('APP_ID_INVALID', 'appId debe usar minúsculas, números, guiones y empezar por una letra; no admite nombres reservados.');
  if (typeof dataRoot !== 'string' || !path.isAbsolute(dataRoot) || dataRoot.includes('\0')) throw failure('APP_STORAGE_INVALID', 'dataRoot debe ser una ruta absoluta.');
  const root = path.join(path.resolve(dataRoot), appId);
  const paths = Object.freeze({ root, filesRoot: path.join(root, 'files'), logPath: path.join(root, 'logs', 'events.jsonl'), skillsRoot: path.join(root, 'packages'), skillDataRoot: path.join(root, 'skill-data'), sessionsRoot: path.join(root, 'sessions') });
  async function prepare(target = root) {
    await checkDirectoryChain(target);
    await mkdir(target, { recursive: true });
    await checkDirectoryChain(target);
  }
  function configuration(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) return { config: input, errors: [] };
    const errors = [];
    for (const field of ['filesRoot', 'logPath']) if (input[field] !== undefined) errors.push({ code: 'APP_PATH_MANAGED', field, message: 'Esta ruta la gestiona el contexto de aplicación.' });
    const config = { ...input, filesRoot: paths.filesRoot, logPath: paths.logPath };
    if (input.skills && typeof input.skills === 'object' && !Array.isArray(input.skills)) {
      for (const field of ['installRoot', 'dataRoot']) if (input.skills[field] !== undefined) errors.push({ code: 'APP_PATH_MANAGED', field: `skills.${field}`, message: 'Esta ruta la gestiona el contexto de aplicación.' });
      try { config.skills = { ...structuredClone(input.skills), installRoot: paths.skillsRoot, dataRoot: paths.skillDataRoot }; }
      catch { errors.push({ code: 'SKILLS_CONFIG_INVALID', field: 'skills', message: 'La configuración de Skills debe contener datos serializables.' }); }
    }
    return { config, errors };
  }
  return Object.freeze({
    appId, paths,
    diagnose(input) {
      const prepared = configuration(input);
      const report = diagnoseCoreConfig(prepared.config);
      const errors = [...prepared.errors, ...report.errors];
      return { ok: errors.length === 0, errors };
    },
    async createCore(input) {
      const prepared = configuration(input);
      const errors = [...prepared.errors, ...diagnoseCoreConfig(prepared.config).errors];
      if (errors.length) throw failure('APP_CONFIG_INVALID', 'La configuración de la aplicación no está lista. Revisa issues.', errors);
      const directories = [root, paths.filesRoot, path.dirname(paths.logPath), ...(prepared.config.skills ? [paths.skillsRoot, paths.skillDataRoot] : [])];
      for (const directory of directories) await checkDirectoryChain(directory);
      // El archivo de registro existente tampoco puede redirigir la escritura.
      try { const stat = await lstat(paths.logPath); if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1) throw failure('APP_STORAGE_UNSAFE', 'El registro no puede ser un enlace ni un archivo especial.'); }
      catch (error) { if (error.code !== 'ENOENT') throw error; }
      for (const source of prepared.config.skills?.roots ?? []) {
        try { if (!(await stat(source)).isDirectory()) throw new Error(); }
        catch { throw failure('APP_CONFIG_INVALID', 'No se puede abrir una carpeta de Skills.', [{ code: 'SKILLS_ROOT_UNAVAILABLE', field: 'skills.roots', message: 'Comprueba que las carpetas de Skills existen y son accesibles.' }]); }
      }
      for (const directory of directories) await prepare(directory);
      return createCore(prepared.config);
    },
    async createSessionStore(connectionId) {
      if (!identifier(connectionId)) throw failure('APP_CONNECTION_INVALID', 'Indica un identificador de conexión válido.');
      const storageRoot = path.join(paths.sessionsRoot, connectionId);
      await prepare(storageRoot);
      const store = await createProtectedStore({ appId, storageRoot });
      return Object.freeze({
        directory: store.directory,
        async locked(action, options) { await checkDirectoryChain(store.directory); return store.locked(action, options); },
      });
    },
  });
}
