import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { npmPath, run } from './package-utils.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const destination = path.join(root, 'dist');
await mkdir(destination, { recursive: true });
const output = await run(process.env.npm_node_execpath || process.execPath, [npmPath(), 'pack', '--json', '--ignore-scripts', '--pack-destination', destination], root);
const [packed] = JSON.parse(output);
console.log(JSON.stringify({ name: packed.name, version: packed.version, file: path.join(destination, packed.filename), files: packed.files.length }, null, 2));
