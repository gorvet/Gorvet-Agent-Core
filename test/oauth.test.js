import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile, readdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { generateKeyPair, exportJWK, SignJWT } from 'jose';
import { createChatGPTAuth } from '../src/auth/chatgpt-auth.js';
import { createProtectedStore } from '../src/auth/protected-store.js';

const ISSUER = 'https://auth.openai.com';
const scope = 'openid profile email offline_access resource.invoke chatgpt.tokens.use.direct';
const win = { skip: process.platform !== 'win32' ? 'La protección DPAPI es específica de Windows.' : false };
const { privateKey, publicKey } = await generateKeyPair('RS256');
const jwk = { ...await exportJWK(publicKey), kid: 'fixture', use: 'sig', alg: 'RS256' };

async function fixture(t, { kind = 'valid', granted = scope, expires = 3600 } = {}) {
  const storageRoot = await mkdtemp(path.join(os.tmpdir(), 'gorvet-oauth-'));
  t.after(() => rm(storageRoot, { recursive: true, force: true }));
  const calls = [];
  let attempt, tokenCalls = 0;
  let callbackStatus;
  const fetchImpl = async (url, options = {}) => {
    const uri = new URL(url); calls.push(uri.pathname);
    if (uri.pathname === '/.well-known/openid-configuration') return Response.json({ issuer: ISSUER, jwks_uri: `${ISSUER}/jwks`, revocation_endpoint: `${ISSUER}/revoke` });
    if (uri.pathname === '/jwks') return Response.json({ keys: [jwk] });
    if (uri.pathname === '/revoke') return new Response(null, { status: 200 });
    if (uri.pathname === '/v1/models') return Response.json({ models: [{ slug: 'account-fixture', display_name: 'Fixture', visibility: 'list' }, { slug: 'hidden', visibility: 'hide' }] });
    assert.equal(uri.href, `${ISSUER}/api/accounts/oauth/token`);
    const form = new URLSearchParams(options.body); tokenCalls++;
    assert.equal(form.get('client_id'), 'oaiapp_fixture');
    assert.equal(form.get('resource'), 'https://api.openai.com/v1');
    assert.equal(form.has('client_secret'), false);
    assert.equal(form.get('redirect_uri'), attempt.searchParams.get('redirect_uri'));
    assert.equal(createHash('sha256').update(form.get('code_verifier')).digest('base64url'), attempt.searchParams.get('code_challenge'));
    if (kind === 'reused-code') return Response.json({ error: 'invalid_grant' }, { status: 400 });
    const signingKey = kind === 'signature' ? (await generateKeyPair('RS256')).privateKey : privateKey;
    const idToken = await new SignJWT({ nonce: kind === 'nonce' ? 'wrong' : attempt.searchParams.get('nonce'), email: 'fixture@example.invalid' })
      .setProtectedHeader({ alg: 'RS256', kid: 'fixture' }).setIssuer(kind === 'issuer' ? 'https://wrong.invalid' : ISSUER)
      .setAudience(kind === 'audience' ? 'oaiapp_wrong' : 'oaiapp_fixture').setSubject(kind === 'subject' ? 'different' : 'fixture-user')
      .setIssuedAt().setExpirationTime(kind === 'expired' ? Math.floor(Date.now() / 1000) - 10 : '5m').sign(signingKey);
    return Response.json({ token_type: 'Bearer', access_token: 'fixture-access-credential', refresh_token: 'fixture-refresh-credential', id_token: idToken, expires_in: expires, scope: granted });
  };
  const openBrowser = async (url) => {
    attempt = new URL(url);
    assert.equal(attempt.origin, ISSUER);
    assert.equal(attempt.searchParams.get('code_challenge_method'), 'S256');
    assert.ok(attempt.searchParams.get('nonce').length >= 40);
    assert.ok(attempt.searchParams.get('state').length >= 40);
    assert.equal(attempt.searchParams.get('resource'), 'https://api.openai.com/v1');
    const callback = new URL(attempt.searchParams.get('redirect_uri'));
    assert.equal(callback.hostname, '127.0.0.1'); assert.equal(callback.pathname, '/auth/callback');
    callback.search = new URLSearchParams({ state: kind === 'state' ? 'wrong' : attempt.searchParams.get('state'), code: 'single-use-fixture', client_id: kind === 'client' ? 'dynamic_agent_client' : 'oaiapp_fixture' }).toString();
    if (kind === 'denied') callback.searchParams.set('error', 'access_denied');
    callbackStatus = (await fetch(callback)).status;
    if (kind === 'duplicate') assert.equal((await fetch(callback)).status, 409);
  };
  const options = { appId: 'test', storageRoot, fetchImpl, openBrowser };
  const auth = await createChatGPTAuth(options);
  return { auth, options, storageRoot, calls, get attempt() { return attempt; }, get tokenCalls() { return tokenCalls; }, get callbackStatus() { return callbackStatus; } };
}

test('OAuth oficial: PKCE, loopback, cliente emitido, DPAPI y reinicio conservan sesión y host', win, async (t) => {
  const f = await fixture(t, { kind: 'duplicate' });
  const status = await f.auth.signIn();
  assert.equal(status.connected, true); assert.equal(status.inferenceAuthorized, true);
  await assert.rejects(f.auth.signIn({ newAccount: true }), { code: 'DISCONNECT_FIRST' });
  assert.equal(f.attempt.searchParams.get('client_id'), 'dynamic_agent_client');
  const host = f.attempt.searchParams.get('ext_agent_host_id');
  assert.match(host, /^urn:uuid:/);
  const encrypted = await readFile(path.join(f.storageRoot, 'test', 'session.dpapi'));
  for (const value of ['fixture-access-credential', 'fixture-refresh-credential', 'fixture@example.invalid']) assert.ok(!encrypted.includes(Buffer.from(value)));
  const again = await createChatGPTAuth(f.options);
  assert.equal((await again.status()).account, 'fixture@example.invalid');
  assert.equal(await again.getAccessToken(), 'fixture-access-credential');
  assert.deepEqual(await again.listModels(), [{ model: 'account-fixture', displayName: 'Fixture' }]);
  assert.equal(await again.authorizeModel('account-fixture'), 'fixture-access-credential');
  await assert.rejects(again.authorizeModel('not-in-catalog'), { code: 'MODEL_NOT_AUTHORIZED' });
  await again.signIn();
  assert.equal(f.attempt.searchParams.get('client_id'), 'oaiapp_fixture');
  assert.equal(f.attempt.searchParams.has('agent_name_hint'), false);
  assert.equal(f.attempt.searchParams.get('ext_agent_host_id'), host);
  assert.equal(f.tokenCalls, 2);
  assert.deepEqual(await again.disconnect(), { connected: false, remoteRevoked: true });
  const before = f.calls.length;
  await assert.rejects(again.getAccessToken(), { code: 'AUTH_RELOGIN_REQUIRED' });
  assert.equal(f.calls.length, before);
  assert.deepEqual(await readdir(path.join(f.storageRoot, 'test')), ['session.dpapi']);
});

for (const kind of ['state', 'nonce', 'signature', 'issuer', 'audience', 'expired', 'client', 'reused-code', 'denied']) test(`OAuth rechaza ${kind} sin guardar credenciales`, win, async (t) => {
  const f = await fixture(t, { kind });
  const controller = new AbortController();
  // State incorrecto deja el listener disponible para el callback legítimo; se cancela desde fuera.
  const timer = kind === 'state' ? setInterval(() => { if (f.callbackStatus) controller.abort(); }, 50) : undefined;
  try { await assert.rejects(f.auth.signIn({ signal: controller.signal, timeoutMs: 15000 })); }
  finally { clearInterval(timer); }
  assert.equal((await f.auth.status()).connected, false);
  if (['state', 'client', 'denied'].includes(kind)) assert.equal(f.tokenCalls, 0);
});

test('Free/Plus se aceptan por permisos efectivos; identidad sola no autoriza catálogo ni inferencia', win, async (t) => {
  const f = await fixture(t, { granted: 'openid profile email' });
  const status = await f.auth.signIn();
  assert.equal(status.connected, true); assert.equal(status.inferenceAuthorized, false);
  const before = f.calls.length;
  await assert.rejects(f.auth.getAccessToken(), { code: 'PLAN_USAGE_NOT_AUTHORIZED' });
  await assert.rejects(f.auth.listModels(), { code: 'PLAN_USAGE_NOT_AUTHORIZED' });
  assert.equal(f.calls.length, before);
});

test('OAuth rechaza cambio de identidad en reautorización y conserva la cuenta validada', win, async (t) => {
  const f = await fixture(t);
  await f.auth.signIn();
  const store = await createProtectedStore(f.options);
  await store.locked(async ({ load, save }) => { const record = await load(); await save({ ...record, subject: 'original-other-user' }); });
  await assert.rejects(f.auth.signIn(), { code: 'INVALID_IDENTITY' });
  const record = await store.locked(({ load }) => load());
  assert.equal(record.subject, 'original-other-user');
  assert.equal(record.access_token, 'fixture-access-credential');
});

function child(script, args) {
  return new Promise((resolve, reject) => {
    const instance = spawn(process.execPath, ['--input-type=module', '-e', script, ...args], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '', errors = '';
    instance.stdout.on('data', (data) => { output += data; }); instance.stderr.on('data', (data) => { errors += data; });
    instance.on('error', reject); instance.on('close', (code) => code === 0 ? resolve(output) : reject(new Error(`Proceso de prueba terminó ${code}: ${errors}`)));
  });
}

test('DPAPI real: dos procesos renuevan una sola vez y persisten el refresh rotado; invalid_grant retira sesión', win, async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'gorvet-refresh-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const options = { appId: 'test', storageRoot: root };
  const store = await createProtectedStore(options);
  const seed = { hostId: 'urn:uuid:fixture', clientId: 'oaiapp_fixture', subject: 'fixture', access_token: 'expired-fixture', refresh_token: 'first-refresh', scopes: scope.split(' '), expiresAt: 0 };
  await store.locked(({ save }) => save(seed));
  let refreshes = 0, invalid = false;
  const server = http.createServer(async (req, res) => {
    let body = ''; for await (const chunk of req) body += chunk;
    const form = new URLSearchParams(body);
    assert.equal(form.get('grant_type'), 'refresh_token'); assert.equal(form.has('scope'), false);
    assert.equal(form.get('refresh_token'), 'first-refresh'); refreshes++;
    res.setHeader('Content-Type', 'application/json');
    if (invalid) { res.writeHead(400).end(JSON.stringify({ error: 'invalid_grant' })); return; }
    await new Promise((resolve) => setTimeout(resolve, 60));
    res.end(JSON.stringify({ token_type: 'Bearer', access_token: 'renewed-fixture', refresh_token: 'rotated-fixture', expires_in: 3600 }));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => { server.closeAllConnections(); server.close(resolve); }));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const moduleUrl = new URL('../src/auth/chatgpt-auth.js', import.meta.url).href;
  const script = `import {createChatGPTAuth} from ${JSON.stringify(moduleUrl)}; const auth=await createChatGPTAuth({appId:'test',storageRoot:process.argv[1],fetchImpl:(url,options)=>fetch(process.argv[2],options)}); if(await auth.getAccessToken()!=='renewed-fixture')throw Error('credencial inesperada');console.log('ok');`;
  const outputs = await Promise.all([child(script, [root, origin]), child(script, [root, origin])]);
  assert.deepEqual(outputs.map((value) => value.trim()), ['ok', 'ok']); assert.equal(refreshes, 1);
  const record = await store.locked(({ load }) => load());
  assert.equal(record.refresh_token, 'rotated-fixture');
  assert.equal(record.hostId, seed.hostId);
  invalid = true;
  await store.locked(({ save }) => save(seed));
  const auth = await createChatGPTAuth({ ...options, fetchImpl: (url, init) => fetch(origin, init) });
  await assert.rejects(auth.getAccessToken(), { code: 'AUTH_RELOGIN_REQUIRED' });
  assert.equal((await auth.status()).connected, false);
  const count = refreshes;
  await assert.rejects(auth.getAccessToken()); assert.equal(refreshes, count);
});

test('almacén OAuth rechaza rutas en repositorio y bloqueo concurrente falla explícitamente', win, async (t) => {
  await assert.rejects(createProtectedStore({ appId: 'bad', storageRoot: path.resolve('.') }), /fuera/);
  const root = await mkdtemp(path.join(os.tmpdir(), 'gorvet-lock-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const store = await createProtectedStore({ appId: 'test', storageRoot: root });
  await store.locked(async () => { await assert.rejects(store.locked(() => {}, { timeoutMs: 20 }), /bloqueada/); });
});
