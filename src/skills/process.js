import { spawn, execFile } from 'node:child_process';
import path from 'node:path';
import { skillError } from './paths.js';

export const defaultInterpreters = Object.freeze({
  '.js': [process.execPath], '.mjs': [process.execPath], '.cjs': [process.execPath],
  '.py': ['python'], '.sh': ['bash'], '.ps1': ['pwsh', '-NoProfile', '-File'],
});

/** Kill the process tree; never interpolate model text into shell commands. */
function terminate(child) {
  if (!child.pid) return;
  if (process.platform === 'win32') {
    execFile('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true }, () => { child.kill('SIGKILL'); });
  } else {
    try { process.kill(-child.pid, 'SIGKILL'); } catch { child.kill('SIGKILL'); }
  }
}

export async function executeScript({ script, args, cwd, env, interpreters, timeoutMs, maxOutputBytes, signal }) {
  signal?.throwIfAborted();
  const interpreter = interpreters[path.extname(script).toLowerCase()];
  if (!interpreter) throw skillError('UNSUPPORTED_INTERPRETER', 'Configura un intérprete para este tipo de script.');
  return new Promise((resolve, reject) => {
    let bytes = 0, failure;
    const stdout = [], stderr = [];
    const child = spawn(interpreter[0], [...interpreter.slice(1), script, ...args], { cwd, env, shell: false, windowsHide: true, detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'] });
    const stop = (reason) => { if (failure) return; failure = reason; terminate(child); };
    const abort = () => stop(signal.reason ?? skillError('ABORTED', 'Script cancelado.'));
    const timer = setTimeout(() => stop(skillError('SCRIPT_TIMEOUT', 'El script superó el plazo configurado.')), timeoutMs);
    const collect = (target) => (chunk) => {
      bytes += chunk.length;
      if (bytes > maxOutputBytes) stop(skillError('SCRIPT_OUTPUT_LIMIT', 'La salida del script supera el límite configurado.'));
      else target.push(chunk);
    };
    child.stdout.on('data', collect(stdout)); child.stderr.on('data', collect(stderr));
    signal?.addEventListener('abort', abort, { once: true });
    if (signal?.aborted) abort();
    child.on('error', (error) => { failure ??= skillError('SCRIPT_START_FAILED', `No se pudo iniciar el intérprete: ${error.code ?? 'error'}.`); });
    child.on('close', (code, terminationSignal) => {
      clearTimeout(timer); signal?.removeEventListener('abort', abort);
      if (failure) { reject(failure); return; }
      const result = { exitCode: code, signal: terminationSignal, stdout: Buffer.concat(stdout).toString('utf8'), stderr: Buffer.concat(stderr).toString('utf8') };
      if (code !== 0) { reject(Object.assign(skillError('SCRIPT_FAILED', `El script terminó con código ${code}.`), { result })); return; }
      resolve(result);
    });
  });
}
