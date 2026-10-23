import { authenticateDesktop } from './auth.js';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { gmailStore } from './client.js';

try {
  const supplied = process.argv[2] ?? process.env.GMAIL_OAUTH_CLIENT_FILE;
  if (!supplied) throw new Error('Laboratorio de desarrollo: configura GMAIL_OAUTH_CLIENT_FILE o usa npm run dev:gmail:login -- C:/ruta/credentials.json. Este comando no es el flujo de conexión del usuario final.');
  const keyfilePath = path.resolve(supplied);
  const { installed } = JSON.parse(await readFile(keyfilePath, 'utf8'));
  if (!installed?.client_id || !installed?.client_secret || installed.auth_uri !== 'https://accounts.google.com/o/oauth2/auth' || installed.token_uri !== 'https://oauth2.googleapis.com/token') throw new Error('El archivo debe ser un cliente OAuth oficial de Google de tipo escritorio.');
  const store = await gmailStore();
  console.log('Se abrirá Google para autorizar consultas de Gmail.');
  const credentials = await authenticateDesktop({ installed });
  await store.locked(({ save }) => save({ clientId: installed.client_id, clientSecret: installed.client_secret, credentials }));
  console.log('Sesión Gmail guardada y cifrada con Windows DPAPI.');
} catch (error) {
  console.error(error?.message?.startsWith('Laboratorio de desarrollo:') || error?.message?.startsWith('El archivo debe') ? error.message : 'No se pudo autorizar el laboratorio Gmail. Revisa la configuración de desarrollo y la conexión.');
  process.exitCode = 1;
}
