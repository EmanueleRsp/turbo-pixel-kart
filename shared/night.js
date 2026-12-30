// Il torneo a sorpresa (nel codice «serata»): quattro prove diverse, punti sommati, piste a sorpresa. Da soli, sullo stesso schermo e in LAN è la stessa.
import { ARENAS, CUPS, MODE } from './constants.js';
import { Rng } from './math.js';

export const NIGHT_ID = 'serata';
export const NIGHT_NAME = 'Torneo a sorpresa';
/** Le prove, in quest'ordine. `rules` e `items` vanno in `config`; `text` si legge mentre la pista si carica. */
export const NIGHT = Object.freeze([
  { id: 'gara', name: 'Gara', text: 'Tutti contro tutti, tre giri, oggetti compresi.', brief: ['Tutti contro tutti, tre giri'], items: true, rules: null },
  { id: 'eliminazione', name: 'Eliminazione', text: 'A ogni giro escono gli ultimi due a tagliare il traguardo. Vince chi resta.', brief: ['Due fuori a ogni giro'], items: true, rules: { knockout: true } },
  { id: 'senzaoggetti', name: 'Senza oggetti', text: 'Tre giri senza oggetti: in pista non ci sono cubi oggetto.', brief: ['Tre giri senza oggetti'], items: false, rules: null },
  { id: 'squadre', name: 'Squadre', text: 'Le squadre si fanno in base alla classifica. Vince quella che fa più punti.', brief: ['Decise dalla classifica,', 'i punti si sommano'], items: true, rules: { teams: true } },
].map(Object.freeze));
/** Meno di quattro kart non fanno né un'eliminazione né due squadre. */
export const NIGHT_MIN = 4;
/** Kart della serata: pari, perché alla fine ci si divide in due. */
export const nightKarts = (fill, people = 0) => Math.min(12, Math.max(NIGHT_MIN, Math.ceil(Math.max(fill, people) / 2) * 2));

/** La serata come coppa, con le piste sorteggiate da `seed`: una per ogni coppa, così sono sempre diverse, e un'arena per le squadre. */
export function nightCup(seed) {
  const rng = new Rng((seed ^ 0x5e7a7a) >>> 0 || 1), cups = CUPS.map((c) => c.tracks);
  for (let i = cups.length - 1; i > 0; i--) { const j = rng.int(i + 1); [cups[i], cups[j]] = [cups[j], cups[i]]; }
  return { id: NIGHT_ID, name: NIGHT_NAME, tracks: NIGHT.map((e, i) => (e.rules?.teams ? rng.pick(ARENAS).id : rng.pick(cups[i % cups.length]))) };
}

/** Che cosa cambia nella configurazione della prova `i`. */
export function nightConfig(i) {
  const { items, rules } = NIGHT[i];
  return { items, mode: rules?.teams ? MODE.BATTLE : MODE.RACE, ...(rules ? { rules: { ...rules } } : {}) };
}
