import { OAuth2Client } from 'google-auth-library';
import { createProtectedStore } from '../../src/auth/protected-store.js';

export const GMAIL_SCOPE = 'https://www.googleapis.com/auth/gmail.readonly';
export const gmailStore = () => createProtectedStore({ appId: 'gorvet-gmail-readonly' });

/** OAuth oficial; la sesión permanece cifrada con DPAPI fuera del repositorio. */
export async function gmailRequest(resource, { signal, store: suppliedStore } = {}) {
  if (!/^profile$|^messages(?:\?|\/[a-zA-Z0-9_-]{1,256}\?)/.test(resource)) throw new Error('Recurso Gmail no autorizado.');
  const store = suppliedStore ?? await gmailStore();
  return store.locked(async ({ load, save }) => {
    const session = await load();
    if (!session?.credentials?.refresh_token) throw new Error('El laboratorio requiere una sesión de desarrollo: dev:gmail:login.');
    const auth = new OAuth2Client({ clientId: session.clientId, clientSecret: session.clientSecret, transporterOptions: { timeout: 10000, retry: false } });
    auth.setCredentials(session.credentials);
    try {
      const response = await auth.request({ url: `https://gmail.googleapis.com/gmail/v1/users/me/${resource}`, method: 'GET', timeout: 10000, retry: false, signal });
      if (JSON.stringify(auth.credentials) !== JSON.stringify(session.credentials)) await save({ ...session, credentials: auth.credentials });
      return response.data;
    } catch { signal?.throwIfAborted(); throw new Error('No se pudo consultar Gmail. Revisa la conexión o vuelve a iniciar sesión.'); }
  }, { signal });
}
