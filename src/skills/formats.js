import path from 'node:path';
import { readdir, lstat, realpath } from 'node:fs/promises';
import { parseDocument } from 'yaml';
import { packagePath, readLimited, skillError } from './paths.js';

export const PLUGIN_SCHEMA = 'https://agent-plugins.org/schemas/1.0.0/plugin.schema.json';
const object = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const validName = (name, periods = false) => typeof name === 'string' && name.length >= 1 && name.length <= 64 && (periods ? /^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/ : /^[\p{Ll}\p{Lo}\p{N}](?:[\p{Ll}\p{Lo}\p{N}-]*[\p{Ll}\p{Lo}\p{N}])?$/u).test(name) && !name.includes('--') && !name.includes('..');
const invalid = (message) => { throw skillError('INVALID_PACKAGE', message); };
export async function exists(target) { try { await lstat(target); return true; } catch (error) { if (error.code === 'ENOENT') return false; throw error; } }

export async function parseSkill(root, { boundary = root, maxResourceBytes }, namespace) {
  const relative = path.relative(boundary, path.join(root, 'SKILL.md')).split(path.sep).join('/');
  const bytes = await readLimited(boundary, relative, maxResourceBytes);
  const source = new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^\uFEFF/, '');
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)([\s\S]*)$/.exec(source);
  if (!match) invalid('SKILL.md requiere metadatos YAML entre delimitadores ---.');
  const document = parseDocument(match[1], { uniqueKeys: true });
  if (document.errors.length) invalid(`YAML de Skill no válido: ${document.errors[0].message}`);
  const metadata = document.toJS({ maxAliasCount: 50 });
  if (!object(metadata) || !validName(metadata.name) || metadata.name !== path.basename(root)) invalid('El nombre de la Skill debe coincidir con su carpeta y cumplir Agent Skills.');
  if (typeof metadata.description !== 'string' || !metadata.description.trim() || metadata.description.length > 1024) invalid('La descripción de la Skill debe contener entre 1 y 1024 caracteres.');
  if (metadata.compatibility !== undefined && (typeof metadata.compatibility !== 'string' || !metadata.compatibility.length || metadata.compatibility.length > 500)) invalid('compatibility no cumple Agent Skills.');
  for (const key of ['license', 'allowed-tools']) if (metadata[key] !== undefined && typeof metadata[key] !== 'string') invalid(`${key} debe ser texto.`);
  if (metadata.metadata !== undefined && (!object(metadata.metadata) || Object.values(metadata.metadata).some((value) => typeof value !== 'string'))) invalid('metadata debe ser un mapa de textos.');
  return { id: namespace ? `${namespace}:${metadata.name}` : metadata.name, name: metadata.name, description: metadata.description, metadata, root: await realpath(root), packageRoot: await realpath(boundary), plugin: namespace ?? null };
}

function parseManifest(source, diagnostics) {
  const manifest = JSON.parse(source);
  if (!object(manifest) || manifest.$schema !== PLUGIN_SCHEMA || !validName(manifest.name, true)) invalid('plugin.json requiere el $schema de Agent Plugins 1.0.0 y un nombre válido.');
  const permitted = new Set(['$schema', 'name', 'version', 'description', 'author', 'homepage', 'repository', 'license', 'keywords', 'extensions']);
  const clean = {};
  for (const [key, value] of Object.entries(manifest)) {
    if (!permitted.has(key)) { diagnostics.push({ code: 'UNKNOWN_MANIFEST_FIELD', field: key }); continue; }
    if (key === 'extensions') {
      if (!object(value)) diagnostics.push({ code: 'IGNORED_EXTENSIONS' });
      else { clean[key] = value; if (Object.keys(value).length) diagnostics.push({ code: 'UNSUPPORTED_EXTENSIONS', namespaces: Object.keys(value) }); }
      continue;
    }
    if (key === 'author') {
      if (!object(value) || Object.entries(value).some(([field, item]) => !['name', 'email', 'url'].includes(field) || typeof item !== 'string')) invalid('author no es válido.');
    } else if (key === 'keywords') {
      if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) invalid('keywords debe ser una lista de textos.');
    } else if (typeof value !== 'string') invalid(`${key} debe ser texto.`);
    clean[key] = value;
  }
  return clean;
}

/** Portable manifests are validated locally, never fetched or executed. */
export async function inspectPackage(directory, limits) {
  const root = await realpath(directory);
  const diagnostics = [];
  if (await exists(path.join(root, 'plugin.json'))) {
    const manifest = parseManifest(new TextDecoder('utf-8', { fatal: true }).decode(await readLimited(root, 'plugin.json', limits.maxResourceBytes)).replace(/^\uFEFF/, ''), diagnostics);
    const skills = [];
    if (await exists(path.join(root, 'skills'))) {
      try {
        const skillRoot = await packagePath(root, 'skills', 'directory');
        for (const entry of (await readdir(skillRoot, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
          try {
            const child = await packagePath(root, `skills/${entry.name}`, 'directory');
            if (await exists(path.join(child, 'SKILL.md'))) skills.push(await parseSkill(child, { ...limits, boundary: root }, manifest.name));
          } catch (error) { diagnostics.push({ code: 'INVALID_SKILL', skill: entry.name, message: error.message }); }
        }
      } catch (error) { diagnostics.push({ code: 'INVALID_SKILLS_COMPONENT', message: error.message }); }
    }
    if (await exists(path.join(root, 'mcp.json'))) diagnostics.push({ code: 'UNSUPPORTED_COMPONENT', component: 'mcp', message: 'MCP se conserva; su ejecución corresponde a la etapa 05.' });
    return { type: 'plugin', name: manifest.name, root, manifest, skills, diagnostics };
  }
  if (await exists(path.join(root, 'SKILL.md'))) {
    const skill = await parseSkill(root, limits);
    return { type: 'skill', name: skill.name, root, skills: [skill], diagnostics };
  }
  throw skillError('INVALID_PACKAGE', 'La carpeta no contiene SKILL.md ni un plugin.json portable.');
}
