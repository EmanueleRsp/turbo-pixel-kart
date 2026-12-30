// L'ordine d'arrivo vero. Con la bandiera la classifica si ferma (`race.standings()`: posti, premi, statistiche), ma i kart ancora in pista
// continuano fino al traguardo: qui si legge come sono arrivati davvero. Funzioni pure, uguali sul server e su ogni computer.
import { MODE, PHASE, TICK } from '../constants.js';

/** Quanto tempo hanno gli altri dall'arrivo della prima persona. */
export const LAST_CALL = 30 * TICK;

/** Di chi si aspetta l'arrivo: le persone ancora in gara, o i bot se non ce ne sono. */
export function awaited(race) { const people = race.karts.filter((k) => !k.bot && !k.out); return people.length ? people : race.karts.filter((k) => !k.out); }

/** Tick che restano agli ultimi, o null se non è il momento: si conta da quando arriva la prima persona, e solo finché ne manca qualcuna. */
export function lastCall(race) {
  if (race.phase !== PHASE.RACING || race.config.mode !== MODE.RACE || race.config.waitAll || race.config.rules?.knockout) return null;
  const list = awaited(race), first = list.reduce((t, k) => (k.finished ? Math.min(t, k.finishTick) : t), Infinity);
  return first === Infinity || list.every((k) => k.finished) ? null : Math.max(0, first + LAST_CALL - race.tick);
}

/** Dopo la bandiera si arriva ancora, uno alla volta? In battaglia, nella prova a tempo e nell'eliminazione no: lì l'ordine è già quello. */
export const trickling = (race) => race.phase === PHASE.FINISHED && race.config.mode === MODE.RACE && !race.config.rules?.knockout;

/** Chi deve ancora tagliare il traguardo a bandiera data: [kart]. */
export const stillOut = (race) => (trickling(race) ? race.karts.filter((k) => !k.finished && !k.lateTick && !k.out) : []);

/** Indici dei kart: chi è arrivato entro la bandiera, chi è arrivato dopo secondo il suo tempo, poi chi è in pista come si trova adesso. */
export function arrivalOrder(race) {
  const flag = race.standings();
  if (!trickling(race)) return flag;
  const { karts } = race, group = (k) => (k.quit ? 3 : k.finished ? 0 : k.lateTick ? 1 : 2), at = new Map(flag.map((idx, i) => [idx, i]));
  return [...flag].sort((a, b) => {
    const ka = karts[a], kb = karts[b], g = group(ka);
    return g - group(kb) || (g === 1 ? ka.lateTick - kb.lateTick : g === 2 ? kb.prog - ka.prog : 0) || at.get(a) - at.get(b);
  });
}
