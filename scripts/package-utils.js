import { spawn } from 'node:child_process';
import path from 'node:path';

export function npmPath() {
  const value = process.env.npm_execpath || process.argv[2];
  if (!value || path.basename(value).toLowerCase() !== 'npm-cli.js') throw new Error('Ejecuta este script mediante npm run o indica la ruta de npm-cli.js como primer argumento.');
  return value;
}

export function run(command, args, cwd, env = process.env) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '', stderr = '';
    const timer = setTimeout(() => child.kill(), 240000);
    child.stdout.on('data', (chunk) => { stdout += chunk; if (stdout.length > 4 * 1024 * 1024) child.kill(); });
    child.stderr.on('data', (chunk) => { stderr += chunk; if (stderr.length > 4 * 1024 * 1024) child.kill(); });
    child.once('error', (error) => { clearTimeout(timer); reject(error); });
    child.once('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(stdout);
      else reject(new Error(`El proceso terminó con código ${code}. ${stderr ? 'Comprueba la instalación y la conectividad del registro npm.' : ''}`));
    });
  });
}
