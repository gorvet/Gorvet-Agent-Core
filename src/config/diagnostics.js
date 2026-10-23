import { validateConfig } from './config.js';
import { createProviderRegistry } from '../providers/registry.js';
import { validateSkillConfig } from '../skills/store.js';

/** Inspección estática: no abre transportes, crea carpetas ni llama al modelo. */
export function diagnoseCoreConfig(input) {
  const errors = [];
  const add = (code, field, message) => errors.push({ code, field, message });
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    add('CONFIG_REQUIRED', 'config', 'Indica la configuración del núcleo.');
    return { ok: false, errors };
  }
  const text = (value) => typeof value === 'string' && Boolean(value.trim());
  if (!input.providers && !text(input.model)) add('MODEL_REQUIRED', 'model', 'Indica un modelo explícito.');
  if (!text(input.filesRoot)) add('FILES_ROOT_REQUIRED', 'filesRoot', 'Indica una carpeta de archivos.');
  if (!input.providers && !input.modelProvider && !text(input.apiKey)) add('CREDENTIAL_REQUIRED', 'apiKey', 'Configura la credencial del proveedor fuera del código.');
  if (input.modelProvider !== undefined && typeof input.modelProvider?.getModel !== 'function') add('ADAPTER_INVALID', 'modelProvider', 'El adaptador debe implementar getModel.');
  for (const [field, fallback, max] of [['maxTurns', 8, 100], ['timeoutMs', 60000, 2147483647]]) {
    const value = input[field] === undefined ? fallback : input[field];
    if (!Number.isSafeInteger(value) || value < 1 || value > max) add('LIMIT_INVALID', field, `Indica un entero entre 1 y ${max}.`);
  }
  if (input.logPath !== undefined && !text(input.logPath)) add('LOG_PATH_INVALID', 'logPath', 'Indica una ruta de registro válida.');
  if (input.onEvent !== undefined && typeof input.onEvent !== 'function') add('EVENT_HANDLER_INVALID', 'onEvent', 'onEvent debe ser una función.');
  if (input.secrets !== undefined && (!Array.isArray(input.secrets) || input.secrets.some((value) => typeof value !== 'string'))) add('SECRETS_INVALID', 'secrets', 'secrets debe contener textos para redactar.');
  if (input.skills !== undefined && (!input.skills || typeof input.skills !== 'object' || Array.isArray(input.skills))) add('SKILLS_CONFIG_INVALID', 'skills', 'Configura Skills como un objeto.');
  else if (input.skills !== undefined) {
    try { validateSkillConfig(input.skills); }
    catch { add('SKILLS_CONFIG_INVALID', 'skills', 'Revisa las carpetas, límites, entorno e intérpretes de Skills.'); }
  }
  if (errors.length) return { ok: false, errors };
  try { validateConfig(input); }
  catch (error) { add(error.code === 'MCP_CONFIG' ? 'MCP_CONFIG_INVALID' : 'CONFIG_INVALID', error.code === 'MCP_CONFIG' ? 'mcp' : 'config', 'Revisa la configuración y las herramientas permitidas.'); }
  if (input.providers) {
    try { createProviderRegistry(input.providers, input.defaultModel); }
    catch { add('PROVIDERS_CONFIG_INVALID', 'providers', 'Revisa los adaptadores habilitados, sus modelos y defaultModel.'); }
  }
  return { ok: errors.length === 0, errors };
}
