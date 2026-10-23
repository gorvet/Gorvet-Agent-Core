import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { OAuth2Client, CodeChallengeMethod } from 'google-auth-library';
import { GMAIL_SCOPE } from './client.js';

function openBrowser(url) {
  if (process.platform !== 'win32' || new URL(url).origin !== 'https://accounts.google.com') throw new Error('Navegador OAuth no disponible.');
  return new Promise((resolve, reject) => {
    const child = spawn('rundll32.exe', ['url.dll,FileProtocolHandler', url], { windowsHide: true, stdio: 'ignore' });
    child.once('error', reject);
    child.once('exit', (code) => code === 0 ? resolve() : reject(new Error('No se pudo abrir Google.')));
  });
}

/** SDK oficial para PKCE, URL y canje; callback limitado a loopback y state. */
export async function authenticateDesktop({ installed, signal, open = openBrowser, timeoutMs = 600000, client = new OAuth2Client({ clientId: installed.client_id, clientSecret: installed.client_secret, transporterOptions: { timeout: 10000, retry: false } }) }) {
  const { codeVerifier, codeChallenge } = await client.generateCodeVerifierAsync();
  const state = randomBytes(32).toString('base64url');
  let resolveCode, rejectCode;
  const pending = new Promise((resolve, reject) => { resolveCode = resolve; rejectCode = reject; });
  // También se observa mientras se abre el navegador, antes de esperar el callback.
  void pending.catch(() => {});
  let accepted = false;
  const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    if (req.method !== 'GET' || url.pathname !== '/oauth2callback') { res.writeHead(404).end(); return; }
    if (url.searchParams.get('state') !== state || accepted) { res.writeHead(400).end('Solicitud no válida.'); return; }
    accepted = true;
    if (url.searchParams.has('error') || !url.searchParams.get('code')) {
      res.writeHead(400).end('Autorización rechazada.'); rejectCode(new Error('Autorización rechazada.')); return;
    }
    res.end('Autorización recibida. Puedes volver a Gorvet.');
    resolveCode(url.searchParams.get('code'));
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  const redirectUri = `http://127.0.0.1:${server.address().port}/oauth2callback`;
  const combined = AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(timeoutMs)]);
  const abort = () => rejectCode(combined.reason);
  combined.addEventListener('abort', abort, { once: true });
  try {
    combined.throwIfAborted();
    await open(client.generateAuthUrl({ redirect_uri: redirectUri, access_type: 'offline', prompt: 'consent', scope: [GMAIL_SCOPE], state, code_challenge: codeChallenge, code_challenge_method: CodeChallengeMethod.S256 }));
    const code = await pending;
    combined.throwIfAborted();
    const { tokens } = await client.getToken({ code, codeVerifier, redirect_uri: redirectUri });
    combined.throwIfAborted();
    if (!tokens.refresh_token || (tokens.scope && tokens.scope.split(' ').some((scope) => scope !== GMAIL_SCOPE))) throw new Error('Google no devolvió una autorización de consulta persistente.');
    return tokens;
  } finally {
    combined.removeEventListener('abort', abort);
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
}
