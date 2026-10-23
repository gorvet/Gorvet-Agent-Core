import test from 'node:test';
import assert from 'node:assert/strict';
import { OAuth2Client } from 'google-auth-library';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { createGmailServer } from '../examples/gmail/server.js';
import { authenticateDesktop } from '../examples/gmail/auth.js';
import { GMAIL_SCOPE } from '../examples/gmail/client.js';

test('Gmail MCP expone solo consultas, limita argumentos y oculta errores', async (t) => {
  const resources = [];
  const server = createGmailServer({ async request(resource) { resources.push(resource); if (resource === 'profile') throw new Error('private-token'); return { messages: [] }; } });
  const client = new Client({ name: 'test', version: '1' });
  const [one, two] = InMemoryTransport.createLinkedPair();
  await server.connect(one); await client.connect(two);
  t.after(async () => { await client.close(); await server.close(); });
  assert.deepEqual((await client.listTools()).tools.map((item) => item.name), ['get_profile', 'search_emails', 'read_email']);
  const result = await client.callTool({ name: 'search_emails', arguments: { query: 'in:inbox & from:person@example.com', maxResults: 3 } });
  assert.ok(!result.isError);
  assert.equal(resources[0], 'messages?q=in%3Ainbox+%26+from%3Aperson%40example.com&maxResults=3');
  const failed = await client.callTool({ name: 'get_profile', arguments: {} });
  assert.equal(failed.isError, true); assert.doesNotMatch(JSON.stringify(failed), /private-token/);
  const invalid = await client.callTool({ name: 'search_emails', arguments: { query: '', maxResults: 11 } });
  assert.equal(invalid.isError, true); assert.equal(resources.length, 2);
  const traversal = await client.callTool({ name: 'read_email', arguments: { id: '../profile' } });
  assert.equal(traversal.isError, true); assert.equal(resources.length, 2);
  await client.callTool({ name: 'read_email', arguments: { id: 'abcdef1234' } });
  assert.equal(resources.at(-1), 'messages/abcdef1234?format=metadata');
});

test('Google OAuth usa PKCE/state de SDK y rechaza callback ajeno antes del canje', async () => {
  const client = new OAuth2Client({ clientId: 'test.apps.googleusercontent.com', clientSecret: 'test' });
  let exchange, redirect;
  client.getToken = async (options) => { exchange = options; return { tokens: { refresh_token: 'test-only', scope: GMAIL_SCOPE } }; };
  const tokens = await authenticateDesktop({ installed: {}, client, async open(value) {
    const url = new URL(value);
    assert.equal(url.origin, 'https://accounts.google.com');
    assert.equal(url.searchParams.get('scope'), GMAIL_SCOPE);
    assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
    assert.ok(url.searchParams.get('code_challenge'));
    redirect = url.searchParams.get('redirect_uri');
    assert.equal(new URL(redirect).hostname, '127.0.0.1');
    const wrong = new URL(redirect); wrong.searchParams.set('state', 'wrong'); wrong.searchParams.set('code', 'wrong');
    assert.equal((await fetch(wrong)).status, 400); assert.equal(exchange, undefined);
    const good = new URL(redirect); good.searchParams.set('state', url.searchParams.get('state')); good.searchParams.set('code', 'accepted');
    assert.equal((await fetch(good)).status, 200);
  } });
  assert.equal(tokens.refresh_token, 'test-only');
  assert.equal(exchange.code, 'accepted'); assert.ok(exchange.codeVerifier.length >= 43);
  await assert.rejects(fetch(redirect));
});

test('Google OAuth cancelado cierra loopback sin canjear códigos', async () => {
  const controller = new AbortController();
  let redirect;
  await assert.rejects(authenticateDesktop({ installed: {}, signal: controller.signal, async open(value) {
    redirect = new URL(value).searchParams.get('redirect_uri');
    controller.abort(new DOMException('Cancelado', 'AbortError'));
  } }), { name: 'AbortError' });
  await assert.rejects(fetch(redirect));
});
