import http from 'node:http';
import { randomBytes, randomUUID, createHash, timingSafeEqual } from 'node:crypto';
import { spawn } from 'node:child_process';
import { createLocalJWKSet, jwtVerify } from 'jose';
import { createProtectedStore } from './protected-store.js';
import { failure, httpFailure } from '../providers/protocol.js';

const ISSUER = 'https://auth.openai.com';
const RESOURCE = 'https://api.openai.com/v1';
const SCOPES = ['openid', 'profile', 'email', 'offline_access', 'resource.invoke', 'chatgpt.tokens.use.direct'];
const permission = (session) => ['resource.invoke', 'chatgpt.tokens.use.direct'].every((scope) => session?.scopes?.includes(scope));
const equal = (left, right) => typeof left === 'string' && typeof right === 'string' && Buffer.byteLength(left) === Buffer.byteLength(right) && timingSafeEqual(Buffer.from(left), Buffer.from(right));
const clientValid = (id) => typeof id === 'string' && /^oaiapp_[A-Za-z0-9_-]+$/.test(id);

export function openSystemBrowser(url) {
  if (process.platform !== 'win32') throw new Error('El inicio de sesión local requiere Windows en esta etapa.');
  if (new URL(url).origin !== ISSUER) throw new Error('Origen de autorización no válido.');
  return new Promise((resolve, reject) => {
    const child = spawn('rundll32.exe', ['url.dll,FileProtocolHandler', url], { windowsHide: true, stdio: 'ignore' });
    child.on('error', () => reject(new Error('No se pudo abrir el navegador del sistema.')));
    child.on('close', (code) => code === 0 ? resolve() : reject(new Error('El navegador no pudo abrir el inicio de sesión.')));
  });
}

/** Una sesión por aplicación. Nunca lee credenciales de Codex ni del navegador. */
export async function createChatGPTAuth({ appId, appName = 'Gorvet Agent Core', storageRoot, openBrowser = openSystemBrowser, fetchImpl = fetch } = {}) {
  if (typeof appName !== 'string' || !appName.trim() || appName.length > 100) throw new Error('Nombre de aplicación no válido.');
  const store = await createProtectedStore({ appId, storageRoot });
  async function request(url, options = {}) {
    const signal = options.signal ? AbortSignal.any([options.signal, AbortSignal.timeout(30000)]) : AbortSignal.timeout(30000);
    try { return await fetchImpl(url, { ...options, signal, redirect: 'error' }); }
    catch { signal.throwIfAborted(); throw failure('AUTH_NETWORK_ERROR', 'No se pudo contactar con la autorización oficial de ChatGPT.'); }
  }
  async function discovery(signal) {
    const response = await request(`${ISSUER}/.well-known/openid-configuration`, { signal });
    if (!response.ok) throw httpFailure(response.status);
    const data = await response.json();
    if (data.issuer !== ISSUER || new URL(data.jwks_uri).origin !== ISSUER) throw failure('INVALID_ISSUER', 'La configuración OIDC no es la oficial.');
    return data;
  }
  async function identity(token, clientId, { nonce, subject, signal } = {}) {
    try {
      const config = await discovery(signal);
      const response = await request(config.jwks_uri, { signal });
      if (!response.ok) throw new Error('JWKS no disponible.');
      const { payload } = await jwtVerify(token, createLocalJWKSet(await response.json()), { issuer: ISSUER, audience: clientId, algorithms: ['RS256', 'ES256'], requiredClaims: ['sub', 'iat', 'exp', ...(nonce ? ['nonce'] : [])] });
      if (!payload.sub || (nonce && !equal(payload.nonce, nonce)) || (subject && payload.sub !== subject)) throw new Error('Identidad o nonce no válidos.');
      return { subject: payload.sub, email: typeof payload.email === 'string' ? payload.email : undefined };
    } catch { signal?.throwIfAborted(); throw failure('INVALID_IDENTITY', 'La identidad OAuth no superó la validación de firma, issuer, audience, expiración, nonce o cuenta.'); }
  }
  async function exchange(fields, signal) {
    const response = await request(`${ISSUER}/api/accounts/oauth/token`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ ...fields, resource: RESOURCE }), signal });
    if (!response.ok) {
      let code; try { code = (await response.json()).error; } catch { /* No propagar contenido remoto. */ }
      throw failure(code === 'invalid_grant' ? 'AUTH_RELOGIN_REQUIRED' : 'AUTH_TOKEN_ERROR', `No se pudo obtener la sesión de ChatGPT (HTTP ${response.status}).`);
    }
    const tokens = await response.json();
    if (tokens.token_type?.toLowerCase() !== 'bearer' || typeof tokens.access_token !== 'string' || !tokens.access_token || !Number.isFinite(tokens.expires_in) || tokens.expires_in <= 0) throw failure('INVALID_TOKEN_RESPONSE', 'La autorización devolvió una sesión no válida.');
    return tokens;
  }
  function sessionTokens(tokens, previous = {}) {
    return { ...previous, access_token: tokens.access_token, refresh_token: tokens.refresh_token ?? previous.refresh_token, id_token: tokens.id_token ?? previous.id_token,
      expiresAt: Date.now() + tokens.expires_in * 1000, scopes: typeof tokens.scope === 'string' ? tokens.scope.split(/\s+/).filter(Boolean) : previous.scopes ?? [] };
  }
  const statusOf = (record) => ({ connected: Boolean(record?.access_token), inferenceAuthorized: Boolean(record?.access_token && permission(record)), ...(record?.subject ? { account: record.email ?? record.subject } : {}), ...(record?.expiresAt ? { expiresAt: new Date(record.expiresAt).toISOString() } : {}), storage: store.directory });

  async function signIn({ signal, timeoutMs = 180000, newAccount = false } = {}) {
    if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 600000) throw new Error('Tiempo de autorización no válido.');
    return store.locked(async ({ load, save }) => {
      let record = await load() ?? { hostId: `urn:uuid:${randomUUID()}` };
      if (newAccount) {
        if (record.access_token || record.refresh_token) throw failure('DISCONNECT_FIRST', 'Desconecta la cuenta activa antes de elegir otra.');
        record = { hostId: record.hostId };
      }
      await save(record);
      const state = randomBytes(32).toString('base64url');
      const nonce = randomBytes(32).toString('base64url');
      const verifier = randomBytes(32).toString('base64url');
      const combined = signal ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]) : AbortSignal.timeout(timeoutMs);
      let consumed = false;
      let resolveCallback, rejectCallback;
      const callback = new Promise((resolve, reject) => { resolveCallback = resolve; rejectCallback = reject; });
      // Evita un rechazo no observado si el navegador falla antes de esperar el callback.
      callback.catch(() => {});
      const server = http.createServer((req, res) => {
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
        const url = new URL(req.url, 'http://127.0.0.1');
        if (req.method !== 'GET' || url.pathname !== '/auth/callback') { res.writeHead(404).end('Ruta no disponible.'); return; }
        if (!equal(url.searchParams.get('state'), state)) { res.writeHead(400).end('Estado de autorización no válido.'); return; }
        if (consumed) { res.writeHead(409).end('Código ya recibido.'); return; }
        consumed = true;
        if (url.searchParams.has('error')) { res.writeHead(400).end('Autorización no concedida.'); rejectCallback(failure('AUTH_DENIED', 'No se concedió la autorización de ChatGPT.')); return; }
        const issued = url.searchParams.get('client_id') ?? record.clientId;
        const code = url.searchParams.get('code');
        if (!code || !clientValid(issued) || (record.clientId && issued !== record.clientId)) { res.writeHead(400).end('Registro de cliente no válido.'); rejectCallback(failure('INVALID_CLIENT', 'El callback no contiene el cliente oficial esperado.')); return; }
        res.writeHead(200).end('Autorización recibida. Puedes volver a la terminal.');
        resolveCallback({ code, clientId: issued });
      });
      server.requestTimeout = 5000;
      server.headersTimeout = 5000;
      const abort = () => rejectCallback(combined.reason);
      combined.addEventListener('abort', abort, { once: true });
      try {
        combined.throwIfAborted();
        await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
        const redirect = `http://127.0.0.1:${server.address().port}/auth/callback`;
        const url = new URL(`${ISSUER}/api/accounts/authorize`);
        url.search = new URLSearchParams({ client_id: record.clientId ?? 'dynamic_agent_client', ...(record.clientId ? {} : { agent_name_hint: appName }), ext_agent_host_id: record.hostId, response_type: 'code', redirect_uri: redirect, scope: SCOPES.join(' '), resource: RESOURCE, state, nonce, code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256' }).toString();
        await openBrowser(url.href);
        const result = await callback;
        const tokens = await exchange({ grant_type: 'authorization_code', client_id: result.clientId, code: result.code, code_verifier: verifier, redirect_uri: redirect }, combined);
        if (!tokens.id_token) throw failure('INVALID_IDENTITY', 'Falta el ID token de la cuenta autorizada.');
        const account = await identity(tokens.id_token, result.clientId, { nonce, subject: record.subject, signal: combined });
        combined.throwIfAborted();
        record = { hostId: record.hostId, clientId: result.clientId, ...account, ...sessionTokens(tokens) };
        await save(record);
        return statusOf(record);
      } finally {
        combined.removeEventListener('abort', abort);
        server.closeAllConnections();
        if (server.listening) await new Promise((resolve) => server.close(resolve));
      }
    }, { signal });
  }

  async function getAccessToken({ signal } = {}) {
    return store.locked(async ({ load, save }) => {
      let record = await load();
      if (!record?.access_token) throw failure('AUTH_RELOGIN_REQUIRED', 'Inicia sesión con ChatGPT para continuar.');
      if (!permission(record)) throw failure('PLAN_USAGE_NOT_AUTHORIZED', 'La cuenta no concedió permiso para usar su plan. La identidad por sí sola no permite inferencia.');
      if (record.expiresAt > Date.now() + 60000) return record.access_token;
      if (!record.refresh_token) throw failure('AUTH_RELOGIN_REQUIRED', 'La sesión caducó. Inicia sesión de nuevo.');
      try {
        const tokens = await exchange({ grant_type: 'refresh_token', client_id: record.clientId, refresh_token: record.refresh_token }, signal);
        if (tokens.id_token) await identity(tokens.id_token, record.clientId, { subject: record.subject, signal });
        record = sessionTokens(tokens, record);
        await save(record);
        if (!permission(record)) throw failure('PLAN_USAGE_NOT_AUTHORIZED', 'La renovación no conservó el permiso de uso del plan.');
        return record.access_token;
      } catch (error) {
        if (['AUTH_RELOGIN_REQUIRED', 'INVALID_IDENTITY'].includes(error.code)) await save({ hostId: record.hostId, clientId: record.clientId, subject: record.subject, email: record.email });
        throw error;
      }
    }, { signal });
  }

  async function catalogFor(token, signal) {
    const response = await request(`${RESOURCE}/models`, { headers: { Authorization: `Bearer ${token}` }, signal });
    if (!response.ok) throw httpFailure(response.status);
    const catalog = await response.json();
    if (!Array.isArray(catalog.models)) throw failure('INVALID_CATALOG', 'El catálogo OAuth no tiene el formato oficial esperado.');
    return catalog.models.filter((model) => model.visibility === 'list' && typeof model.slug === 'string').map((model) => ({ model: model.slug, displayName: model.display_name ?? model.slug }));
  }
  async function listModels({ signal } = {}) {
    return catalogFor(await getAccessToken({ signal }), signal);
  }
  async function authorizeModel(model, { signal } = {}) {
    // El catálogo y la inferencia usan exactamente la misma credencial de cuenta.
    const token = await getAccessToken({ signal });
    if (!(await catalogFor(token, signal)).some((item) => item.model === model)) throw failure('MODEL_NOT_AUTHORIZED', 'El modelo no figura en el catálogo de la cuenta autorizada.');
    return token;
  }

  async function disconnect({ signal } = {}) {
    return store.locked(async ({ load, save }) => {
      const record = await load();
      if (!record) return { connected: false, remoteRevoked: true };
      let remoteRevoked = !record.refresh_token && !record.access_token;
      try {
        if (!remoteRevoked) {
          const config = await discovery(signal);
          if (config.revocation_endpoint && new URL(config.revocation_endpoint).origin === ISSUER) {
            const response = await request(config.revocation_endpoint, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token: record.refresh_token ?? record.access_token, token_type_hint: record.refresh_token ? 'refresh_token' : 'access_token', client_id: record.clientId }), signal });
            remoteRevoked = response.ok;
          }
        }
      } catch { /* La retirada local debe funcionar incluso sin conexión. */ }
      await save({ hostId: record.hostId, clientId: record.clientId, subject: record.subject, email: record.email });
      return { connected: false, remoteRevoked, ...(!remoteRevoked ? { message: 'Sesión local retirada. No se pudo confirmar la revocación remota; revisa las aplicaciones conectadas en la configuración de ChatGPT.' } : {}) };
    }, { signal });
  }
  return Object.freeze({ signIn, getAccessToken, listModels, authorizeModel, disconnect, status: () => store.locked(async ({ load }) => statusOf(await load())) });
}
