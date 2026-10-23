import { createHash } from 'node:crypto';
import { MCPServerStdio, MCPServerStreamableHttp, mcpToFunctionTool } from '@openai/agents';

function fail(code, message) { return Object.assign(new Error(message), { code }); }
function nameFor(server, tool) {
  const readable = `mcp_${server}__${tool}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 47);
  return `${readable}_${createHash('sha256').update(JSON.stringify([server, tool])).digest('hex').slice(0, 16)}`;
}

export function validateMcpConfig(input) {
  if (input === undefined) return undefined;
  if (!input || typeof input !== 'object' || Array.isArray(input) || !input.servers || typeof input.servers !== 'object' || Array.isArray(input.servers)) throw fail('MCP_CONFIG', 'Configura mcp.servers como un objeto.');
  const result = { servers: {} };
  for (const [id, value] of Object.entries(input.servers)) {
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(id) || !value || typeof value !== 'object') throw fail('MCP_CONFIG', 'Servidor MCP no válido.');
    const { type, allowedTools, timeoutMs = 10000, enabled = true } = value;
    if (!['stdio', 'streamable-http'].includes(type) || typeof enabled !== 'boolean' || !Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 2147483647) throw fail('MCP_CONFIG', 'Transporte o tiempo MCP no válido.');
    if (!Array.isArray(allowedTools) || allowedTools.some((name) => typeof name !== 'string' || !name) || new Set(allowedTools).size !== allowedTools.length) throw fail('MCP_CONFIG', 'Cada servidor necesita allowedTools explícitas y sin duplicados.');
    const config = { type, enabled, allowedTools: [...allowedTools], timeoutMs };
    if (type === 'stdio') {
      if (typeof value.command !== 'string' || !value.command || (value.args !== undefined && (!Array.isArray(value.args) || value.args.some((arg) => typeof arg !== 'string'))) || (value.cwd !== undefined && typeof value.cwd !== 'string')) throw fail('MCP_CONFIG', 'Comando MCP no válido.');
      if (value.env !== undefined && (!value.env || typeof value.env !== 'object' || Array.isArray(value.env) || Object.values(value.env).some((v) => typeof v !== 'string'))) throw fail('MCP_CONFIG', 'Entorno MCP no válido.');
      Object.assign(config, { command: value.command, args: [...(value.args ?? [])], cwd: value.cwd, env: { ...value.env } });
    } else {
      let url;
      try { url = new URL(value.url); } catch { throw fail('MCP_CONFIG', 'URL MCP no válida.'); }
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.hash) throw fail('MCP_CONFIG', 'URL MCP no válida.');
      if (value.headers !== undefined && (!value.headers || typeof value.headers !== 'object' || Array.isArray(value.headers) || Object.values(value.headers).some((v) => typeof v !== 'string'))) throw fail('MCP_CONFIG', 'Cabeceras MCP no válidas.');
      Object.assign(config, { url: url.href, headers: { ...value.headers } });
    }
    Object.defineProperty(result.servers, id, { value: config, enumerable: true });
  }
  return result;
}

export function mcpSecrets(config) {
  return Object.values(config?.servers ?? {}).flatMap((item) => {
    const headers = Object.entries(item.headers ?? {}).flatMap(([name, value]) => {
      const bearer = /^(?:proxy-)?authorization$/i.test(name) ? /^\s*Bearer[ \t]+(\S+)[ \t]*$/i.exec(value) : null;
      return bearer ? [value, bearer[1]] : [value];
    });
    return [...Object.values(item.env ?? {}), ...headers, ...(item.url ? [item.url] : [])];
  });
}

/** Los transportes y la conversión de esquemas pertenecen al SDK público. */
export function createMcpRegistry(config, { register, invoke }) {
  const entries = new Map(Object.entries(config.servers).map(([id, settings]) => [id, { settings, status: 'disconnected', tools: [], queue: Promise.resolve() }]));
  let closed = false;
  const get = (id) => {
    const entry = entries.get(id);
    if (!entry || !entry.settings.enabled) throw fail('MCP_PERMISSION_DENIED', 'Servidor MCP no autorizado.');
    return entry;
  };
  function serialize(entry, fn) {
    const pending = entry.queue.then(fn);
    entry.queue = pending.catch(() => {});
    return pending;
  }
  async function disconnect(entry) {
    entry.status = 'disconnected';
    const server = entry.server;
    entry.server = undefined;
    entry.tools = [];
    try { await server?.close(); } catch { throw fail('MCP_CLOSE_FAILED', 'No se pudo cerrar el servidor MCP.'); }
  }
  return Object.freeze({
    listServers: () => [...entries].map(([id, entry]) => ({ id, type: entry.settings.type, enabled: entry.settings.enabled, status: entry.status })),
    listTools: () => [...entries.values()].flatMap((entry) => entry.tools.map((item) => ({ ...item }))),
    async connect(id) {
      if (closed) throw fail('MCP_CLOSED', 'MCP está cerrado.');
      const entry = get(id);
      return serialize(entry, async () => {
        if (closed) throw fail('MCP_CLOSED', 'MCP está cerrado.');
        if (entry.status === 'connected') return entry.tools.map((item) => ({ ...item }));
        const settings = entry.settings;
        const common = { name: id, cacheToolsList: false, timeout: settings.timeoutMs, clientSessionTimeoutSeconds: settings.timeoutMs / 1000, maxListPages: 16, errorFunction: null, logger: { debug() {}, info() {}, warn() {}, error() {} } };
        const server = settings.type === 'stdio'
          ? new MCPServerStdio({ ...common, command: settings.command, args: settings.args, cwd: settings.cwd, env: settings.env })
          : new MCPServerStreamableHttp({ ...common, url: settings.url, requestInit: { headers: settings.headers }, reconnectionOptions: { maxRetries: 0 } });
        entry.status = 'connecting';
        try {
          await server.connect();
          const discovered = await server.listTools();
          const permitted = discovered.filter((item) => settings.allowedTools.includes(item.name));
          if (new Set(discovered.map((item) => item.name)).size !== discovered.length || settings.allowedTools.some((name) => !permitted.some((item) => item.name === name))) throw fail('MCP_DISCOVERY_FAILED', 'El servidor no ofrece las herramientas configuradas.');
          const proxy = {
            name: id, useStructuredContent: true, errorFunction: null,
            async callToolResult(name, args, meta, options) {
              if (closed || entry.status !== 'connected' || entry.server !== server) throw fail('MCP_DISCONNECTED', 'El servidor MCP está desconectado.');
              if (!settings.allowedTools.includes(name)) throw fail('MCP_PERMISSION_DENIED', 'Herramienta MCP no autorizada.');
              let result;
              try { result = await server.callToolResult(name, args, meta, options); }
              catch (error) {
                if (options?.signal?.aborted) throw options.signal.reason;
                throw fail('MCP_CALL_FAILED', 'La petición MCP falló o superó su tiempo permitido.');
              }
              options?.signal?.throwIfAborted();
              if (result.isError) throw fail('MCP_REMOTE_ERROR', 'La herramienta MCP devolvió un error.');
              return result;
            },
          };
          const tools = permitted.map((item) => {
            const name = nameFor(id, item.name);
            const converted = mcpToFunctionTool(item, proxy, false, { toolNameOverride: name, errorFunction: null });
            const original = converted.invoke;
            converted.invoke = (context, input, details) => invoke({ server: id, name, execute: (signal) => original(context, input, { ...details, signal }) });
            return { converted, descriptor: { server: id, tool: item.name, name } };
          });
          if (closed) throw fail('MCP_CLOSED', 'MCP está cerrado.');
          entry.server = server;
          entry.tools = tools.map((item) => item.descriptor);
          for (const item of tools) register(item.descriptor.name, item.converted);
          entry.status = 'connected';
          return entry.tools.map((item) => ({ ...item }));
        } catch (error) {
          try { await server.close(); } catch {}
          entry.status = 'disconnected'; entry.server = undefined; entry.tools = [];
          if (error?.code === 'MCP_DISCOVERY_FAILED' || error?.code === 'MCP_CLOSED') throw error;
          throw fail('MCP_CONNECT_FAILED', 'No se pudo conectar al servidor MCP.');
        }
      });
    },
    async disconnect(id) { const entry = get(id); return serialize(entry, () => disconnect(entry)); },
    async close() {
      closed = true;
      await Promise.all([...entries.values()].map((entry) => serialize(entry, () => disconnect(entry))));
    },
  });
}
