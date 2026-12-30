// Trofei di coppa: che cosa spetta a un piazzamento e quale dei due è migliore. E l'ordine di classifica, uguale da soli e in LAN.
import { POINTS } from '../constants.js';

/** Punti che si possono lasciare per strada e avere ancora tre, due o una stella. */
export const STAR_LOSS = Object.freeze([0, 6, 12]);

/** Trofeo per la posizione finale, o null fuori dal podio. Le stelle premiano gli ori quasi perfetti. */
export function trophyOf(place, points, races) {
  if (!(place >= 1 && place <= 3)) return null;
  const max = POINTS[0] * races;
  return { rank: place, stars: place > 1 ? 0 : STAR_LOSS.filter((n) => points >= max - n).length, points };
}

export const betterTrophy = (t, old) => !old || t.rank < old.rank
  || (t.rank === old.rank && (t.stars > old.stars || (t.stars === old.stars && t.points > old.points)));

const best = (r) => (r.places.length ? Math.min(...r.places) : 99);
/** Ordine di classifica di due righe {points, places}: a pari punti il miglior piazzamento, poi il più recente. */
export const compareCup = (a, b) => b.points - a.points || best(a) - best(b) || (a.places.at(-1) ?? 99) - (b.places.at(-1) ?? 99);

/**
 * Il posto in coppa di una persona dipende ancora da chi è in pista? `rows`: [{id, points, places}] prima di questa gara; `order`: [id] come
 * dice la tabella d'arrivo; `racing`: Set di chi deve ancora arrivare; `people`: [id]. Basta provare ciascuno al primo e all'ultimo dei posti
 * rimasti: in mezzo non può succedere altro.
 */
export function cupUndecided(rows, order, racing, people, quit = new Set()) {
  if (!racing.size) return false;
  if (people.some((id) => racing.has(id))) return true;
  const first = order.findIndex((id) => racing.has(id)), last = order.findLastIndex((id) => racing.has(id));
  const add = (r, i) => (i < 0 ? r : { points: r.points + (quit.has(r.id) ? 0 : POINTS[i] || 0), places: [...r.places, i + 1] });
  const ends = rows.map((r) => { const i = order.indexOf(r.id), on = racing.has(r.id); return { id: r.id, on, top: add(r, on ? first : i), low: add(r, on ? last : i) }; });
  const rivals = ends.filter((r) => r.on);
  return ends.some((p) => people.includes(p.id) && rivals.some((r) => Math.sign(compareCup(r.top, p.top)) !== Math.sign(compareCup(r.low, p.low))));
}
