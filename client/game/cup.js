// Stato di una coppa: quattro gare, punti, spareggi, trofeo. Puro e provato in Node.
import { CUPS, POINTS } from '/shared/constants.js';
import { compareCup, cupUndecided, trophyOf } from '/shared/progress/cups.js';
import { gridLast } from './setup.js';

/** Dalla tabella d'arrivo: gli id in ordine, e quelli di chi è ancora in pista. */
export const finishers = (out) => out.rows.map((r) => r.id);
export const racingIds = (out) => out.rows.filter((r) => r.racing).map((r) => r.id);

/** `cup` (facoltativa): una coppa {id, name, tracks} che non sta nella tabella, come quelle delle gemme. */
export function createCup({ cupId, cup = CUPS.find((c) => c.id === cupId) || CUPS[0], cls, drivers }) {
  const rows = new Map(drivers.map((d) => [d.id, { driver: d, points: 0, gained: 0, places: [], prevPos: 0 }]));
  let raceN = 0;

  const standings = () => [...rows.values()].sort(compareCup);

  return {
    cup, cls,
    get raceN() { return raceN; },
    get done() { return raceN >= cup.tracks.length; },
    get trackId() { return cup.tracks[Math.min(raceN, cup.tracks.length - 1)]; },
    /** Prima gara: umani in fondo. Poi la griglia segue la classifica. */
    grid() { return raceN === 0 ? gridLast(drivers) : standings().map((r) => r.driver); },
    /** `ids`: piloti in ordine d'arrivo. */
    addResults(ids) {
      standings().forEach((r, i) => { r.prevPos = raceN === 0 ? -1 : i; });
      ids.forEach((id, i) => {
        const r = rows.get(id);
        if (!r) return;
        r.gained = POINTS[i] || 0; r.points += r.gained; r.places.push(i + 1);
      });
      raceN++;
    },
    standings,
    /**
     * La gara appena corsa come la vuole l'esito, senza ancora sommarla (`ids` come in addResults): {cup: {id, cls, race, last}, table}.
     * `table` è la classifica finale {id: {place, points}}, solo all'ultima gara.
     */
    closing(ids) {
      const race = raceN + 1, last = race >= cup.tracks.length;
      const after = [...rows.values()].map((r) => { const i = ids.indexOf(r.driver.id); return i < 0 ? { ...r } : { ...r, points: r.points + (POINTS[i] || 0), places: [...r.places, i + 1] }; });
      return { cup: { id: cup.id, cls, race, last }, table: last ? Object.fromEntries(after.sort(compareCup).map((r, i) => [r.driver.id, { place: i + 1, points: r.points }])) : null };
    },
    /** Classifica come sta adesso, per l'esito: {id: {place, points}}. */
    table() { return Object.fromEntries(standings().map((r, i) => [r.driver.id, { place: i + 1, points: r.points }])); },
    /** All'ultima gara il posto finale di una persona dipende ancora da chi deve arrivare? Fino ad allora il trofeo non si assegna. `racing`: [id]. */
    undecided(ids, racing) {
      return raceN + 1 >= cup.tracks.length && cupUndecided([...rows.values()].map((r) => ({ ...r, id: r.driver.id })), ids, new Set(racing), drivers.filter((d) => !d.bot).map((d) => d.id));
    },
    /** Trofeo del miglior umano, o null fuori dal podio. */
    trophy() {
      const list = standings(), i = list.findIndex((r) => !r.driver.bot), t = i < 0 ? null : trophyOf(i + 1, list[i].points, cup.tracks.length);
      return t && { ...t, driver: list[i].driver };
    },
  };
}
