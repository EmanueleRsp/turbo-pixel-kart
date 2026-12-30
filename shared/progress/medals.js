// Medaglie a tempo: che cosa vale un tempo su una pista. Le soglie le calcola tools/medals.mjs con guidatori simulati.
import { MEDALS, MEDAL_CC, MODE, TRACKS } from '../constants.js';
import { MEDAL_TIMES } from '../data/medals.js';
import { drove } from './tally.js';

export const MASTER = MEDALS.length;
/** Tempi da battere in tick, dal bronzo al maestro. */
export const medalTimes = (trackId) => MEDAL_TIMES[trackId] || [];

/** 0 = niente, 1..4 = grado. Il maestro va battuto: pareggiarlo non basta. */
export function medalFor(trackId, ticks) {
  if (!(ticks > 0)) return 0;
  return medalTimes(trackId).filter((t, i) => (i + 1 === MASTER ? ticks < t : ticks <= t)).length;
}

/** Grado conquistato dalla riga `idx`: solo una prova a tempo intera, alla cilindrata delle medaglie e con la pista per il verso giusto. */
export function medalOf(outcome, idx) {
  const row = outcome.rows.find((r) => r.idx === idx);
  if (!row?.finished || !outcome.complete || !drove(row) || outcome.mode !== MODE.TRIAL || outcome.rules || outcome.context) return 0;
  if (outcome.cc !== MEDAL_CC || outcome.mirror || outcome.laps !== TRACKS.find((t) => t.id === outcome.trackId)?.laps) return 0;
  return medalFor(outcome.trackId, row.ticks);
}

/** Quante medaglie di ogni grado, dal bronzo al maestro. */
export const medalCount = (medals) => MEDALS.map((_, i) => TRACKS.filter((t) => medals[t.id] === i + 1).length);
