import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, symlink, link, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createTextFileStore } from '../src/tools/text-files.js';

async function fixture(t) {
  const base = await mkdtemp(path.join(os.tmpdir(), 'gorvet-files-'));
  t.after(() => rm(base, { recursive: true, force: true }));
  const store = await createTextFileStore({ root: path.join(base, 'allowed') });
  return { base, store };
}

test('crea y lee UTF-8; límite por bytes y rechazo de sobrescritura', async (t) => {
  const { store } = await fixture(t);
  const text = '¡Texto con ñ y tildes!';
  assert.equal((await store.create({ name: 'a.txt', text })).bytes, Buffer.byteLength(text));
  assert.equal((await store.read({ name: 'a.txt' })).text, text);
  await assert.rejects(store.create({ name: 'a.txt', text: 'otro' }), { code: 'FILE_EXISTS' });
  assert.equal((await store.read({ name: 'a.txt' })).text, text);
  await store.create({ name: 'limit.txt', text: 'a'.repeat(65536) });
  await assert.rejects(store.create({ name: 'large.txt', text: 'ñ'.repeat(32769) }), { code: 'FILE_TOO_LARGE' });
  await writeFile(path.join(store.root, 'external.txt'), 'b'.repeat(65537));
  await assert.rejects(store.read({ name: 'external.txt' }), { code: 'FILE_TOO_LARGE' });
  await assert.rejects(store.read({ name: 'missing.txt' }), { code: 'FILE_NOT_FOUND' });
});

test('rechaza escapes, rutas de Windows, ADS, nombres reservados y archivos no textuales', async (t) => {
  const { base, store } = await fixture(t);
  await writeFile(path.join(base, 'outside.txt'), 'protegido');
  const invalid = ['../outside.txt', '..\\outside.txt', path.join(base, 'outside.txt'), 'C:\\outside.txt', '/outside.txt', 'a.txt:secret', 'CON.txt', 'NUL.txt', 'a.txt.', 'a.txt ', 'sub//a.txt', 'a.json', 'a\0.txt'];
  for (const name of invalid) {
    await assert.rejects(store.create({ name, text: 'escape' }), { code: 'UNSAFE_PATH' }, name);
    await assert.rejects(store.read({ name }), { code: 'UNSAFE_PATH' }, name);
  }
  assert.equal(await readFile(path.join(base, 'outside.txt'), 'utf8'), 'protegido');
});

test('rechaza junctions incluso dentro de la raíz y raíz enlazada', async (t) => {
  const { base, store } = await fixture(t);
  const outside = path.join(base, 'outside');
  await mkdir(outside);
  await writeFile(path.join(outside, 'secret.txt'), 'protegido');
  await symlink(outside, path.join(store.root, 'escape'), process.platform === 'win32' ? 'junction' : 'dir');
  await assert.rejects(store.read({ name: 'escape/secret.txt' }), { code: 'UNSAFE_PATH' });
  await assert.rejects(store.create({ name: 'escape/new.txt', text: 'escape' }), { code: 'UNSAFE_PATH' });
  await assert.rejects(createTextFileStore({ root: path.join(store.root, 'escape', 'child') }), { code: 'UNSAFE_PATH' });
  await assert.rejects(readFile(path.join(outside, 'new.txt')), { code: 'ENOENT' });
  await assert.rejects(readFile(path.join(outside, 'child')), { code: 'ENOENT' });
});

test('rechaza hardlinks', async (t) => {
  const { base, store } = await fixture(t);
  const outside = path.join(base, 'secret.txt');
  await writeFile(outside, 'protegido');
  await link(outside, path.join(store.root, 'hard.txt'));
  await assert.rejects(store.read({ name: 'hard.txt' }), { code: 'UNSAFE_PATH' });
});

test('rechaza enlaces simbólicos de archivo', async (t) => {
  const { base, store } = await fixture(t);
  const outside = path.join(base, 'secret.txt');
  await writeFile(outside, 'protegido');
  try { await symlink(outside, path.join(store.root, 'symbolic.txt'), 'file'); }
  catch (error) {
    if (process.platform === 'win32' && error.code === 'EPERM') {
      t.skip('Windows requiere Developer Mode o privilegio para crear este enlace.');
      return;
    }
    throw error;
  }
  await assert.rejects(store.read({ name: 'symbolic.txt' }), { code: 'UNSAFE_PATH' });
  await assert.rejects(store.create({ name: 'symbolic.txt', text: 'escape' }), { code: 'UNSAFE_PATH' });
});

test('validación, subcarpeta existente, UTF-8 inválido y cancelación', async (t) => {
  const { store } = await fixture(t);
  await mkdir(path.join(store.root, 'sub'));
  await store.create({ name: 'sub/a.txt', text: '' });
  assert.equal((await store.read({ name: 'sub/a.txt' })).text, '');
  await writeFile(path.join(store.root, 'bad.txt'), Buffer.from([255]));
  await assert.rejects(store.read({ name: 'bad.txt' }), TypeError);
  await assert.rejects(createTextFileStore({ root: store.root, maxBytes: 65537 }), { code: 'INVALID_CONFIG' });
  await assert.rejects(store.create({ name: 'n.txt', text: 5 }), { code: 'INVALID_TEXT' });
  await assert.rejects(store.create({ name: 'cancel.txt', text: 'x' }, { signal: AbortSignal.abort() }), { name: 'AbortError' });
});
