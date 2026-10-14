import { integer } from '../runtime/execution.js';

export const sameModel = (left, right) => left.provider === right.provider && left.model === right.model;
export function modelPolicy(candidates, fallback, resolve, tools) {
  const source = candidates ?? [{ ...fallback, rigor: ['simple', 'medium', 'high'], economy: 'unknown', costRank: 0 }];
  if (!Array.isArray(source) || !source.length || source.length > 100) throw new Error('La política necesita candidatos permitidos.');
  const seen = new Set();
  return Object.freeze(source.map((candidate) => {
    const selected = resolve(candidate, { tools });
    const id = JSON.stringify([selected.provider, selected.model]);
    if (seen.has(id)) throw new Error('Candidato de modelo duplicado.'); seen.add(id);
    if (!Array.isArray(candidate.rigor) || !candidate.rigor.length || candidate.rigor.some((value) => !['simple', 'medium', 'high'].includes(value))) throw new Error('Perfil de rigor no válido.');
    if (!['free', 'included', 'metered', 'unknown'].includes(candidate.economy ?? 'unknown')) throw new Error('Perfil económico no válido.');
    integer(candidate.costRank ?? 0, 'costRank');
    return Object.freeze({ provider: selected.provider, model: selected.model, rigor: Object.freeze([...candidate.rigor]), economy: candidate.economy ?? 'unknown', costRank: candidate.costRank ?? 0 });
  }));
}

/** La IA determina rigor; la política de la aplicación fija elegibilidad y preferencias. */
export function chooseModel(candidates, rigor, explicit, exclude) {
  if (!['simple', 'medium', 'high'].includes(rigor)) throw new Error('Rigor de tarea no válido.');
  if (explicit) {
    const found = candidates.find((item) => sameModel(item, explicit));
    if (!found) throw new Error('El modelo explícito no está permitido para este agente.');
    return { provider: found.provider, model: found.model };
  }
  const rank = { free: 0, included: 1, metered: 2, unknown: 3 };
  const excluded = exclude ? (Array.isArray(exclude) ? exclude : [exclude]) : [];
  const options = candidates.filter((item) => item.rigor.includes(rigor) && !excluded.some((previous) => sameModel(item, previous)));
  options.sort((left, right) => rank[left.economy] - rank[right.economy] || left.costRank - right.costRank);
  if (!options.length) throw new Error('No hay modelo elegible para el rigor y los permisos de esta tarea.');
  return { provider: options[0].provider, model: options[0].model };
}
