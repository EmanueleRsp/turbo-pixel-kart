// Battute dei rivali, consigli e nomi delle mosse: le funzioni che le leggono. Le parole sono di ciascun gioco e stanno in lines-own.js.
import { ADVICE, LINES, NAMES } from './lines-own.js';

export { FAREWELL } from './lines-own.js';

/** `level` 2: la rivincita. Prima della gara tutte le battute in fila, dopo una sola. */
export function linesOf(rival, when, level = 1) {
  const l = LINES[rival]?.[when];
  if (!l) return [];
  const v = l[Math.min(level, l.length) - 1];
  return Array.isArray(v) ? [...v] : [v];
}

/** Che cosa dire a chi ha perso: il punto debole e come si evita la mossa che fa più male. */
export const adviceOf = (rival) => ADVICE[rival] || '';
/** Come si chiamano le sue mosse nel riepilogo. */
export const moveNames = (rival) => NAMES[rival] || {};
