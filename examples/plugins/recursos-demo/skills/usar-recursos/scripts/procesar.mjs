import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';

const text = await readFile(path.join(process.env.SKILL_ROOT, 'references/ejemplo.txt'), 'utf8');
const image = await readFile(path.join(process.env.SKILL_ROOT, 'assets/diagrama.svg'));
const result = { text: text.trim(), imageBytes: image.length, imageSha256: createHash('sha256').update(image).digest('hex') };
const output = path.join(process.env.PLUGIN_DATA, 'resultado.json');
await writeFile(output, JSON.stringify(result, null, 2), 'utf8');
console.log(JSON.stringify({ ...result, output }));
