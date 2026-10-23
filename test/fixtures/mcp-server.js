import { appendFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';

export function fixtureServer() {
  const server = new McpServer({ name: 'gorvet-reference', version: '1.0.0' });
  server.registerTool('echo', { inputSchema: { text: z.string() } }, async ({ text }) => {
    if (process.env.MCP_MARKER) await appendFile(process.env.MCP_MARKER, `${text}\n`);
    return { content: [{ type: 'text', text }], structuredContent: { text, pid: process.pid, inheritedSecret: process.env.MCP_UNASSIGNED_SECRET ?? null } };
  });
  server.registerTool('failure', { inputSchema: {} }, async () => ({ isError: true, content: [{ type: 'text', text: `private-remote-error ${process.env.MCP_SECRET ?? ''}` }] }));
  server.registerTool('slow', { inputSchema: {} }, async (_, extra) => {
    if (process.env.MCP_MARKER) await appendFile(process.env.MCP_MARKER, 'slow-start\n');
    await new Promise((resolve) => {
      const timer = setTimeout(resolve, 30000);
      extra.signal.addEventListener('abort', () => { clearTimeout(timer); resolve(); }, { once: true });
    });
    return { content: [{ type: 'text', text: 'slow-end' }] };
  });
  return server;
}

export async function startHttpFixture() {
  const sessions = new Set();
  const http = createServer(async (req, res) => {
    if (req.method !== 'POST') { res.writeHead(405).end(); return; }
    const server = fixtureServer();
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    sessions.add(server);
    res.on('close', () => { sessions.delete(server); void server.close(); });
    await server.connect(transport);
    await transport.handleRequest(req, res);
  });
  await new Promise((resolve, reject) => { http.once('error', reject); http.listen(0, '127.0.0.1', resolve); });
  return {
    url: `http://127.0.0.1:${http.address().port}/mcp`,
    async close() { await Promise.all([...sessions].map((server) => server.close())); http.closeAllConnections(); await new Promise((resolve) => http.close(resolve)); },
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = fixtureServer();
  await server.connect(new StdioServerTransport());
}
