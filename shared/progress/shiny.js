// Caselle degli shiny: con quel pilota, una vittoria su ognuna delle piste previste, contro avversari veri.
import { CUPS, MODE, SHINY } from '../constants.js';
import { drove, strongFoes } from './tally.js';

/** Piste da vincere, nell'ordine delle coppe. */
export const SHINY_TRACKS = Object.freeze(SHINY.cups.flatMap((id) => CUPS.find((c) => c.id === id)?.tracks || []));

/** La casella conquistata dalla riga `idx`, o null. Una persona che non si è ritirata vale come un avversario Difficile. */
export function shinyTile(outcome, idx) {
  const row = outcome.rows.find((r) => r.idx === idx);
  if (!row || !outcome.complete || outcome.mode !== MODE.RACE || outcome.rules?.knockout) return null;
  if (row.rank !== 1 || !row.finished || !drove(row) || outcome.cc < SHINY.cc || outcome.laps < SHINY.laps || !SHINY_TRACKS.includes(outcome.trackId)) return null;
  return strongFoes(outcome, row, SHINY.skill) >= SHINY.foes ? { char: row.char, trackId: outcome.trackId } : null;
}

/**
 * Una gara preparata così può dare una casella? Serve a dirlo prima del via. `people`: chi corre davvero, compreso chi chiede;
 * `bots`: quanti ne aggiunge il computer; `skill`: la loro bravura. Che le persone arrivino in fondo lo si sa solo alla fine.
 */
export function shinyWorth({ mode = MODE.RACE, rules = null, trackId, cc, laps = 3, people = 1, bots = 0, skill = null }) {
  return mode === MODE.RACE && !rules?.knockout && SHINY_TRACKS.includes(trackId) && cc >= SHINY.cc && laps >= SHINY.laps
    && people - 1 + (skill === SHINY.skill ? bots : 0) >= SHINY.foes;
}
