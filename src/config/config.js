import { validateMcpConfig } from '../mcp/registry.js';

/** @typedef {{provider: string, model: string}} ModelSelection */
/** @typedef {{enabled: boolean, adapter?: {getModel: Function}, models?: Object<string, {text: boolean, tools: boolean}>, validation?: 'real'|'simulated'|'pending'}} ProviderEntry */
/** @typedef {{model?: string, providers?: Object<string, ProviderEntry>, defaultModel?: ModelSelection, filesRoot: string, apiKey?: string, modelProvider?: object, maxTurns?: number, timeoutMs?: number, logPath?: string, onEvent?: Function, secrets?: string[]}} CoreConfig */

/** @param {CoreConfig} config */
export function validateConfig(config) {
  if (!config || typeof config !== 'object') throw new Error('Falta la configuración del núcleo.');
  const { model, filesRoot, apiKey, modelProvider, providers, defaultModel, maxTurns = 8, timeoutMs = 60000, logPath, onEvent, secrets = [], skills } = config;
  if (!providers && (typeof model !== 'string' || !model.trim())) throw new Error('Debes indicar un modelo explícito.');
  if (typeof filesRoot !== 'string' || !filesRoot.trim()) throw new Error('Debes indicar una carpeta de archivos.');
  if (!providers && !modelProvider && (typeof apiKey !== 'string' || !apiKey.trim())) throw new Error('Falta GEMINI_API_KEY. Configúrala fuera del código.');
  if (modelProvider && typeof modelProvider.getModel !== 'function') throw new Error('El proveedor no implementa getModel.');
  if (!Number.isSafeInteger(maxTurns) || maxTurns < 1 || maxTurns > 100) throw new Error('maxTurns debe estar entre 1 y 100.');
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 2147483647) throw new Error('timeoutMs no es válido.');
  if (logPath !== undefined && (typeof logPath !== 'string' || !logPath.trim())) throw new Error('logPath no es válido.');
  if (onEvent !== undefined && typeof onEvent !== 'function') throw new Error('onEvent debe ser una función.');
  if (!Array.isArray(secrets) || secrets.some((value) => typeof value !== 'string')) throw new Error('secrets debe ser una lista de valores a redactar.');
  if (skills !== undefined && (!skills || typeof skills !== 'object' || Array.isArray(skills))) throw new Error('La configuración de Skills no es válida.');
  const mcp = validateMcpConfig(config.mcp);
  return Object.freeze({ model, filesRoot, apiKey, modelProvider, providers, defaultModel, maxTurns, timeoutMs, logPath, onEvent, secrets: [...secrets], skills, mcp });
}
