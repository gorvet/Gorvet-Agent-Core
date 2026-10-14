/** Registro por instancia: no activa transportes ni decide prioridades. */
export function createProviderRegistry(entries, defaultModel) {
  if (!entries || typeof entries !== 'object' || Array.isArray(entries)) throw new Error('providers debe ser un registro.');
  const providers = new Map();
  for (const [id, entry] of Object.entries(entries)) {
    if (!/^[a-z][a-z0-9_-]*$/.test(id) || !entry || typeof entry.enabled !== 'boolean') throw new Error('Configuración de proveedor no válida.');
    if (entry.enabled && typeof entry.adapter?.getModel !== 'function') throw new Error(`Falta el adaptador de ${id}.`);
    const models = new Map();
    for (const [name, capabilities] of Object.entries(entry.models ?? {})) {
      if (!name.trim() || typeof capabilities?.text !== 'boolean' || typeof capabilities?.tools !== 'boolean') throw new Error(`Capacidades no válidas para ${id}.`);
      models.set(name, Object.freeze({ text: capabilities.text, tools: capabilities.tools }));
    }
    const validation = entry.validation ?? 'pending';
    if (!['real', 'simulated', 'pending'].includes(validation)) throw new Error('Estado de validación no válido.');
    providers.set(id, { enabled: entry.enabled, adapter: entry.adapter, models, validation });
  }
  function resolve(selection = defaultModel, { tools = false } = {}) {
    if (!selection || typeof selection.provider !== 'string' || typeof selection.model !== 'string') throw new Error('Indica proveedor y modelo explícitos.');
    const entry = providers.get(selection.provider);
    if (!entry?.enabled) throw new Error(`Proveedor desconocido o desactivado: ${selection.provider}.`);
    const capabilities = entry.models.get(selection.model);
    if (!capabilities) throw new Error(`Modelo no autorizado para ${selection.provider}.`);
    if (!capabilities.text || (tools && !capabilities.tools)) throw new Error('El modelo no tiene las capacidades requeridas.');
    return Object.freeze({ provider: selection.provider, model: selection.model, adapter: entry.adapter });
  }
  const selected = resolve(defaultModel);
  return Object.freeze({
    resolve,
    defaultModel: Object.freeze({ provider: selected.provider, model: selected.model }),
    list: () => [...providers].map(([provider, entry]) => ({ provider, enabled: entry.enabled, validation: entry.validation, models: [...entry.models].map(([model, capabilities]) => ({ model, ...capabilities })) })),
  });
}
