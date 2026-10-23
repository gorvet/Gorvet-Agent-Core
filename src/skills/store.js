import { mkdir, readdir, realpath, rm } from 'node:fs/promises';
import path from 'node:path';
import { inspectPackage, exists } from './formats.js';
import { installPackage } from './install.js';
import { packagePath, readLimited, relativeParts, skillError, inside } from './paths.js';
import { executeScript, defaultInterpreters } from './process.js';
import { createSemaphore } from '../runtime/execution.js';

const defaults = Object.freeze({ maxResourceBytes: 4 * 1024 * 1024, maxPackageBytes: 256 * 1024 * 1024, maxArchiveBytes: 64 * 1024 * 1024, maxFiles: 10000, scriptTimeoutMs: 60000, maxOutputBytes: 1024 * 1024 });
const summary = ({ id, name, description, plugin, metadata }) => ({ id, name, description, plugin, ...(metadata.compatibility ? { compatibility: metadata.compatibility } : {}) });
function skillRelative(skill, relative) {
  if (typeof relative !== 'string' || !relative || path.posix.isAbsolute(relative) || path.win32.isAbsolute(relative)) throw skillError('UNSAFE_PATH', 'Se requiere una ruta relativa de recurso.');
  const parts = relative.replaceAll('\\', '/').split('/');
  for (const part of parts) if (part !== '..' && part !== '.') relativeParts(part);
  const target = path.resolve(skill.root, ...parts);
  if (!inside(skill.packageRoot, target)) throw skillError('UNSAFE_PATH', 'El recurso sale del paquete de la Skill.');
  return path.relative(skill.packageRoot, target).split(path.sep).join('/');
}

export function validateSkillConfig({ roots = [], installRoot, dataRoot, scripts = {}, limits: overrides = {} } = {}) {
  if (!Array.isArray(roots) || roots.some((root) => typeof root !== 'string' || !root.trim())) throw skillError('INVALID_CONFIG', 'roots debe contener carpetas de Skills o complementos.');
  if (!scripts || typeof scripts !== 'object' || Array.isArray(scripts) || scripts.enabled !== undefined && typeof scripts.enabled !== 'boolean') throw skillError('INVALID_CONFIG', 'La política de scripts no es válida.');
  if (!overrides || typeof overrides !== 'object' || Object.keys(overrides).some((key) => !(key in defaults))) throw skillError('INVALID_CONFIG', 'Límites de Skills no válidos.');
  const limits = { ...defaults, ...overrides };
  for (const value of Object.values(limits)) if (!Number.isSafeInteger(value) || value < 1 || value > 2147483646) throw skillError('INVALID_CONFIG', 'Los límites deben ser enteros positivos finitos.');
  const interpreters = { ...defaultInterpreters, ...scripts.interpreters };
  for (const [extension, command] of Object.entries(interpreters)) if (!extension.startsWith('.') || !Array.isArray(command) || !command.length || command.some((value) => typeof value !== 'string' || !value || value.includes('\0'))) throw skillError('INVALID_CONFIG', 'Los intérpretes deben ser listas de ejecutable y argumentos.');
  if (scripts.env !== undefined && (!scripts.env || typeof scripts.env !== 'object' || Array.isArray(scripts.env) || Object.values(scripts.env).some((value) => typeof value !== 'string'))) throw skillError('INVALID_CONFIG', 'El entorno de scripts debe ser un mapa de textos.');
  for (const value of [installRoot, dataRoot]) if (value !== undefined && (typeof value !== 'string' || !value.trim())) throw skillError('INVALID_CONFIG', 'Las rutas de instalación y datos deben ser textos no vacíos.');
  if (scripts.enabled && !dataRoot && !installRoot) throw skillError('INVALID_CONFIG', 'Configura dataRoot o installRoot para los scripts.');
  const scriptEnv = { ...scripts.env };
  return { roots, installRoot, dataRoot, scripts, limits, interpreters, scriptEnv };
}

export async function createSkillStore(options = {}) {
  let { roots, installRoot, dataRoot, scripts, limits, interpreters, scriptEnv } = validateSkillConfig(options);
  if (installRoot) { await mkdir(installRoot, { recursive: true }); installRoot = await realpath(installRoot); }
  dataRoot = dataRoot ?? (installRoot && path.join(installRoot, 'data'));
  if (scripts.enabled && !dataRoot) throw skillError('INVALID_CONFIG', 'Configura dataRoot o installRoot para los scripts.');
  if (dataRoot) { await mkdir(dataRoot, { recursive: true }); dataRoot = await realpath(dataRoot); }
  const sources = roots.map((root) => path.resolve(root));
  const catalog = new Map();
  let packages = [], diagnostics = [];
  const semaphore = createSemaphore(1);
  const scriptSemaphore = createSemaphore(1);

  async function refresh() {
    const discovered = new Map();
    const nextPackages = [], nextDiagnostics = [];
    const locations = [...sources];
    if (installRoot) for (const category of ['skills', 'plugins']) if (await exists(path.join(installRoot, category))) locations.push(await packagePath(installRoot, category, 'directory'));
    const seen = new Set();
    async function load(root, direct) {
      root = await realpath(root);
      if (seen.has(root)) return;
      seen.add(root);
      if (await exists(path.join(root, 'plugin.json')) || await exists(path.join(root, 'SKILL.md'))) {
        try {
          const item = await inspectPackage(root, limits);
          if (nextPackages.some((value) => value.type === item.type && value.name === item.name)) throw skillError('DUPLICATE_PACKAGE', `Paquete duplicado: ${item.name}.`);
          for (const skill of item.skills) {
            if (discovered.has(skill.id)) throw skillError('DUPLICATE_SKILL', `Skill duplicada: ${skill.id}.`);
            discovered.set(skill.id, skill);
          }
          nextPackages.push({ type: item.type, name: item.name, root: item.root, skills: item.skills.map((skill) => skill.id), ...(item.manifest ? { manifest: item.manifest } : {}), diagnostics: item.diagnostics });
          nextDiagnostics.push(...item.diagnostics.map((diagnostic) => ({ package: item.name, ...diagnostic })));
        } catch (error) { if (direct || error.code?.startsWith('DUPLICATE_')) throw error; nextDiagnostics.push({ code: 'INVALID_PACKAGE', root, message: error.message }); }
      } else if (direct) {
        for (const entry of await readdir(root, { withFileTypes: true })) {
          if (entry.name.startsWith('.')) continue;
          if (entry.isDirectory() || entry.isSymbolicLink()) {
            const child = await packagePath(root, entry.name, 'directory');
            await load(child, false);
          }
        }
      }
    }
    for (const root of locations) await load(root, true);
    catalog.clear(); for (const [id, skill] of discovered) catalog.set(id, skill);
    packages = nextPackages; diagnostics = nextDiagnostics;
    return api.list();
  }

  function get(id) {
    const skill = catalog.get(id);
    if (!skill) throw skillError('SKILL_NOT_FOUND', `Skill no disponible: ${id}.`);
    return skill;
  }

  async function authorizedPath(skill, relative, authorizedSkills = [skill.id]) {
    const target = await packagePath(skill.packageRoot, skillRelative(skill, relative), 'file');
    if (!Array.isArray(authorizedSkills)) throw skillError('INVALID_CONFIG', 'Las Skills autorizadas deben ser una lista.');
    const permitted = authorizedSkills.map(get).filter((item) => item.packageRoot === skill.packageRoot);
    const packageSkills = [...catalog.values()].filter((item) => item.packageRoot === skill.packageRoot);
    let belongsToSkill = packageSkills.some((item) => inside(item.root, target));
    if (skill.plugin && await exists(path.join(skill.packageRoot, 'skills'))) {
      const skillsRoot = await packagePath(skill.packageRoot, 'skills', 'directory');
      belongsToSkill ||= inside(skillsRoot, target);
    }
    if (belongsToSkill && !permitted.some((item) => inside(item.root, target))) {
      throw skillError('SKILL_PERMISSION_DENIED', 'El destino pertenece a una Skill no asignada a esta tarea.');
    }
    return target;
  }

  const api = Object.freeze({
    list: () => [...catalog.values()].map(summary),
    listPackages: () => structuredClone(packages),
    diagnostics: () => structuredClone(diagnostics),
    async refresh() { return semaphore.run(refresh); },
    async install(source) { return semaphore.run(async () => {
      const result = await installPackage(path.resolve(source), installRoot, limits);
      try { await refresh(); return result; }
      catch (error) { if (inside(installRoot, result.root)) await rm(result.root, { recursive: true, force: true }); throw error; }
    }); },
    describe: (id) => summary(get(id)),
    expand(ids = [], plugins = []) {
      if (!Array.isArray(ids) || !Array.isArray(plugins)) throw skillError('INVALID_CONFIG', 'Skills y complementos deben ser listas.');
      const result = new Set(ids);
      for (const name of plugins) {
        const item = packages.find((entry) => entry.type === 'plugin' && entry.name === name);
        if (!item) throw skillError('PLUGIN_NOT_FOUND', `Complemento no disponible: ${name}.`);
        for (const id of item.skills) result.add(id);
      }
      for (const id of result) get(id);
      return [...result];
    },
    async activate(id, { signal } = {}) {
      const skill = get(id);
      const relative = path.relative(skill.packageRoot, path.join(skill.root, 'SKILL.md')).split(path.sep).join('/');
      return { ...summary(skill), root: skill.root, packageRoot: skill.packageRoot, instructions: new TextDecoder('utf-8', { fatal: true }).decode(await readLimited(skill.packageRoot, relative, limits.maxResourceBytes, signal)) };
    },
    async listResources(id, { signal } = {}) {
      const skill = get(id), result = [];
      let entries = 0;
      async function walk(directory, prefix = '') {
        signal?.throwIfAborted();
        for (const entry of await readdir(directory, { withFileTypes: true })) {
          if (++entries > limits.maxFiles) throw skillError('RESOURCE_LIMIT', 'Demasiados recursos en el paquete.');
          const relative = prefix + entry.name;
          const target = await packagePath(skill.packageRoot, path.relative(skill.packageRoot, path.join(directory, entry.name)).split(path.sep).join('/'));
          if (entry.isDirectory()) await walk(target, `${relative}/`);
          else result.push(relative);
        }
      }
      await walk(skill.root);
      return { skill: id, files: result };
    },
    async readResource(id, relative, { encoding = 'auto', signal, authorizedSkills } = {}) {
      const skill = get(id);
      const target = await authorizedPath(skill, relative, authorizedSkills);
      const resource = path.relative(skill.packageRoot, target).split(path.sep).join('/');
      const buffer = await readLimited(skill.packageRoot, resource, limits.maxResourceBytes, signal);
      if (!['auto', 'utf8', 'base64'].includes(encoding)) throw skillError('INVALID_ENCODING', 'Codificación de recurso no válida.');
      let content;
      if (encoding !== 'base64') {
        try { content = new TextDecoder('utf-8', { fatal: true }).decode(buffer); if (encoding === 'auto' && content.includes('\0')) content = undefined; }
        catch { if (encoding === 'utf8') throw skillError('INVALID_ENCODING', 'El recurso no contiene texto UTF-8.'); }
      }
      return { skill: id, path: relative, absolutePath: await packagePath(skill.packageRoot, resource, 'file'), bytes: buffer.length, encoding: content === undefined ? 'base64' : 'utf8', content: content ?? buffer.toString('base64') };
    },
    async runScript(id, relative, args = [], { signal, authorizedSkills } = {}) {
      if (!scripts.enabled) throw skillError('SCRIPT_PERMISSION_DENIED', 'La aplicación no ha habilitado scripts de Skills.');
      const skill = get(id);
      if (!Array.isArray(args) || args.length > 256 || args.some((arg) => typeof arg !== 'string' || arg.includes('\0') || arg.length > 32768)) throw skillError('INVALID_ARGUMENTS', 'Los argumentos del script no son válidos.');
      const script = await authorizedPath(skill, relative, authorizedSkills);
      const persistent = path.join(dataRoot, `${skill.plugin ? 'plugin' : 'skill'}-${skill.plugin ?? skill.name}`);
      await mkdir(persistent, { recursive: true });
      const env = {};
      // Keep executable discovery and OS essentials, never inherit provider credentials.
      const baseNames = new Set(['path', 'systemroot', 'windir', 'comspec', 'pathext', 'temp', 'tmp', 'home', 'userprofile', 'lang', 'lc_all']);
      for (const [key, value] of Object.entries(process.env)) if (baseNames.has(key.toLowerCase())) env[key] = value;
      for (const [key, value] of Object.entries(scriptEnv)) if (!['plugin_root', 'plugin_data', 'skill_root'].includes(key.toLowerCase())) env[key] = value;
      Object.assign(env, { PLUGIN_ROOT: skill.packageRoot, PLUGIN_DATA: persistent, SKILL_ROOT: skill.root });
      return scriptSemaphore.run(() => executeScript({ script, args, cwd: skill.root, env, interpreters, timeoutMs: limits.scriptTimeoutMs, maxOutputBytes: limits.maxOutputBytes, signal }), signal);
    },
  });
  await refresh();
  return api;
}
