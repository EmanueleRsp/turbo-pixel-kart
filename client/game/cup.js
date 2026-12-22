// Stato di una coppa: quattro gare, punti, spareggi, trofeo. Puro e provato in Node.
import { CUPS, POINTS } from '/shared/constants.js';
import { gridLast } from './setup.js';

export function createCup({ cupId, cls, drivers }) {
  const cup = CUPS.find((c) => c.id === cupId) || CUPS[0];
  const rows = new Map(drivers.map((d) => [d.id, { driver: d, points: 0, gained: 0, places: [], prevPos: 0 }]));
  let raceN = 0;

  // A pari punti conta il miglior piazzamento, poi quello più recente.
  const best = (r) => (r.places.length ? Math.min(...r.places) : 99);
  const cmp = (a, b) => b.points - a.points || best(a) - best(b) || (a.places.at(-1) ?? 99) - (b.places.at(-1) ?? 99);
  const standings = () => [...rows.values()].sort(cmp);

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
    /** Trofeo del miglior umano, o null fuori dal podio. Le stelle premiano gli ori quasi perfetti. */
    trophy() {
      const list = standings(), i = list.findIndex((r) => !r.driver.bot);
      if (i < 0 || i > 2) return null;
      const max = POINTS[0] * cup.tracks.length, p = list[i].points;
      const stars = i > 0 ? 0 : p >= max ? 3 : p >= max - 6 ? 2 : p >= max - 12 ? 1 : 0;
      return { rank: i + 1, stars, points: p, driver: list[i].driver };
    },
  };
}
