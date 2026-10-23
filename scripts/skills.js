import { createSkillStore } from '../src/index.js';

const [command, root, source] = process.argv.slice(2);
try {
  if (!root || !['install', 'list'].includes(command) || command === 'install' && !source) throw new Error('Uso: node scripts/skills.js install <carpeta-destino> <carpeta-o-zip> | list <carpeta-destino>');
  const store = await createSkillStore({ installRoot: root });
  const result = command === 'install' ? await store.install(source) : { packages: store.listPackages(), skills: store.list(), diagnostics: store.diagnostics() };
  console.log(JSON.stringify(result, null, 2));
} catch (error) { console.error(JSON.stringify({ code: error.code ?? 'SKILLS_ERROR', message: error.message })); process.exitCode = 1; }
