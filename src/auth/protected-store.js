import { spawn } from 'node:child_process';
import { mkdir, open, readFile, rename, unlink, lstat } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const repository = fileURLToPath(new URL('../../', import.meta.url));
const inside = (root, target) => { const relative = path.relative(root, target); return !relative || (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative)); };

/** DPAPI CurrentUser: el secreto viaja por stdin, nunca por argumentos. */
async function protect(operation, value, appId) {
  if (process.platform !== 'win32') throw new Error('El almacén OAuth requiere Windows DPAPI en esta etapa.');
  const script = "$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.Security; $p=[Console]::In.ReadToEnd() | ConvertFrom-Json; $b=[Convert]::FromBase64String($p.data); $e=[Text.Encoding]::UTF8.GetBytes($p.app); if($p.operation -eq 'encrypt'){$r=[Security.Cryptography.ProtectedData]::Protect($b,$e,[Security.Cryptography.DataProtectionScope]::CurrentUser)}else{$r=[Security.Cryptography.ProtectedData]::Unprotect($b,$e,[Security.Cryptography.DataProtectionScope]::CurrentUser)}; [Console]::Out.Write([Convert]::ToBase64String($r))";
  return new Promise((resolve, reject) => {
    const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    const timer = setTimeout(() => child.kill(), 15000);
    let output = '';
    child.stdout.on('data', (chunk) => { output += chunk; if (output.length > 1024 * 1024) child.kill(); });
    child.stderr.resume();
    child.on('error', () => { clearTimeout(timer); reject(new Error('No se pudo acceder a Windows DPAPI.')); });
    child.on('close', (code) => { clearTimeout(timer); if (code !== 0) reject(new Error('DPAPI no pudo proteger o abrir la sesión.')); else resolve(Buffer.from(output, 'base64')); });
    child.stdin.on('error', () => {});
    child.stdin.end(JSON.stringify({ operation, data: Buffer.from(value).toString('base64'), app: appId }));
  });
}

export async function createProtectedStore({ appId, storageRoot = process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'GorvetAgentCore') }) {
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(appId ?? '') || !storageRoot || !path.isAbsolute(storageRoot)) throw new Error('appId o carpeta de sesión no válidos.');
  const directory = path.resolve(storageRoot, appId);
  if (inside(repository, directory)) throw new Error('La sesión OAuth debe guardarse fuera del repositorio.');
  await mkdir(directory, { recursive: true });
  for (let current = directory; ; current = path.dirname(current)) {
    const stat = await lstat(current);
    if (stat.isSymbolicLink()) throw new Error('La carpeta de sesión no puede contener enlaces.');
    if (path.dirname(current) === current) break;
  }
  const filename = path.join(directory, 'session.dpapi');
  const lockname = path.join(directory, 'session.lock');
  async function load() {
    try {
      const stat = await lstat(filename);
      if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1 || stat.size > 1024 * 1024) throw new Error('Archivo de sesión no válido.');
      return JSON.parse((await protect('decrypt', await readFile(filename), appId)).toString('utf8'));
    } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
  }
  async function save(value) {
    const ciphertext = await protect('encrypt', Buffer.from(JSON.stringify(value)), appId);
    const temp = `${filename}.${randomUUID()}.tmp`;
    const handle = await open(temp, 'wx', 0o600);
    try { await handle.writeFile(ciphertext); await handle.sync(); } finally { await handle.close(); }
    try { await rename(temp, filename); } finally { await unlink(temp).catch((error) => { if (error.code !== 'ENOENT') throw error; }); }
  }
  async function locked(action, { signal, timeoutMs = 30000 } = {}) {
    const started = Date.now();
    let handle;
    while (!handle) {
      signal?.throwIfAborted();
      try { handle = await open(lockname, 'wx', 0o600); }
      catch (error) {
        if (error.code !== 'EEXIST') throw error;
        if (Date.now() - started >= timeoutMs) throw new Error('La sesión está bloqueada por otro proceso. Si terminó inesperadamente, revisa session.lock antes de retirarlo.');
        await delay(40, undefined, { signal });
      }
    }
    try { await handle.writeFile(JSON.stringify({ pid: process.pid, started: new Date().toISOString() })); return await action({ load, save }); }
    finally { await handle.close(); await unlink(lockname); }
  }
  return Object.freeze({ locked, directory });
}
