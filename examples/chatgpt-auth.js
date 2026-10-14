import { createChatGPTAuth } from '../src/index.js';
import { authOptions } from './provider-config.js';

try {
  const command = process.argv[2];
  if (!['login', 'status', 'models', 'logout'].includes(command)) throw new Error('Usa login, status, models o logout.');
  const auth = await createChatGPTAuth(authOptions());
  let result;
  if (command === 'login') {
    console.log('Continuar con ChatGPT: se abrirá el navegador para autorizar Gorvet Agent Core.');
    console.log('El uso depende de los permisos y límites de tu plan; iniciar sesión no garantiza inferencia.');
    const controller = new AbortController();
    const cancel = () => controller.abort(new DOMException('Inicio de sesión cancelado.', 'AbortError'));
    process.once('SIGINT', cancel);
    try { result = await auth.signIn({ signal: controller.signal, newAccount: process.argv.includes('--new-account') }); }
    finally { process.removeListener('SIGINT', cancel); }
    if (result.inferenceAuthorized) console.log('Estás usando tu plan de ChatGPT. Gestionar uso: https://chatgpt.com/settings/usage');
  } else if (command === 'status') result = await auth.status();
  else if (command === 'models') result = await auth.listModels();
  else result = await auth.disconnect();
  console.log(JSON.stringify(result, null, 2));
  if (command === 'login' && !result.inferenceAuthorized) process.exitCode = 2;
} catch (error) {
  console.error(`${error.code ?? error.name}: ${error.message}`);
  process.exitCode = 1;
}
