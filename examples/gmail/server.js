import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { gmailRequest } from './client.js';

export function createGmailServer({ request = gmailRequest } = {}) {
  const server = new McpServer({ name: 'gorvet-gmail-readonly', version: '0.1.0' });
  const annotations = { readOnlyHint: true, destructiveHint: false, openWorldHint: true };
  function register(name, description, inputSchema, action) {
    server.registerTool(name, { description, inputSchema, annotations }, async (args, extra) => {
      try {
        const data = await action(args, extra.signal);
        return { content: [{ type: 'text', text: JSON.stringify(data) }] };
      } catch { return { isError: true, content: [{ type: 'text', text: 'Consulta Gmail fallida. Revisa la conexión y el inicio de sesión.' }] }; }
    });
  }
  register('get_profile', 'Consulta el perfil de la cuenta Gmail autorizada.', {}, (_, signal) => request('profile', { signal }));
  register('search_emails', 'Busca hasta diez mensajes sin modificarlos; devuelve sus identificadores.', { query: z.string().max(2000), maxResults: z.number().int().min(1).max(10) }, ({ query, maxResults }, signal) => request(`messages?${new URLSearchParams({ q: query, maxResults: String(maxResults) })}`, { signal }));
  register('read_email', 'Lee cabeceras y fragmento de un mensaje; no descarga adjuntos ni lo marca como leído.', { id: z.string().regex(/^[a-zA-Z0-9_-]{1,256}$/) }, ({ id }, signal) => request(`messages/${id}?format=metadata`, { signal }));
  return server;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await createGmailServer().connect(new StdioServerTransport());
}
