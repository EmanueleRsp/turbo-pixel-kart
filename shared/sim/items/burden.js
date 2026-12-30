// Ciò che un kart si porta addosso senza averlo in mano: cassa sulla testa, bolla scudo, nuvola. Campi del kart, tutti numeri:
// crateT (tick che mancano allo scoppio), crateN (saltelli che servono ancora; 0 = nessuna cassa), shieldT, cloudT.
import { BLAST, CRATE_HOPS, POWER, T } from './tuning.js';
import { absorbHit, isUntouchable } from '../kart.js';
import { isJuggernaut, kartState } from './state.js';
import { explode } from './spawn.js';
import { swapItem } from './slots.js';
import { POW, setPow } from './power.js';
import { reveal } from './veil.js';

const TICKS = new Set([120, 60, 30, 15]); // rintocchi dell'orologio, sempre più fitti

/** La cassa salta in testa a chi la tocca. Chi ne ha già una, o è invulnerabile, la rompe e basta. Quella potente (`pow`)
 * scoppia subito e risparmia solo chi la tiene dietro di sé, non chi ripassa sulla propria. */
export function stickCrate(race, k, by, pow = false) {
  if (pow && !isUntouchable(k)) {
    explode(race, k.x, k.y, k.z, { owner: by, item: 'cassa', r: BLAST.cassa, pow, spare: k.idx === by ? -1 : by });
    return true;
  }
  if (isUntouchable(k) || k.crateN > 0 || absorbHit(race, k, by, 'cassa')) return false;
  k.crateT = T.cassa; k.crateN = CRATE_HOPS;
  kartState(race, k).crateBy = by;
  reveal(k);
  race.emit('crateOn', { k: k.idx, by });
  return true;
}

/** La nuvola dell'ampolla: rallenta e cambia l'oggetto in mano. */
export function cloudOver(race, k, by, pow = false) {
  if (isUntouchable(k) || absorbHit(race, k, by, 'ampolla')) return false;
  const long = pow ? Math.round(T.nuvola * POWER.nuvola) : T.nuvola;
  if (long >= k.cloudT) { k.cloudT = long; setPow(k, POW.nuvola, pow); } // una nuvola normale non accorcia quella potente
  reveal(k);
  race.emit('cloudOn', { k: k.idx, by });
  swapItem(race, k);
  return true;
}

function freeCrate(race, k) {
  k.crateT = 0; k.crateN = 0;
  race.emit('crateOff', { k: k.idx });
}

/** Un passo di ciò che si ha addosso, dopo che stepKart ha dato i suoi eventi e i timer sono scesi. */
export function stepBurden(race, k) {
  if (isJuggernaut(k)) { // stella e razzo spazzano via tutto
    k.cloudT = 0;
    if (k.crateN > 0) freeCrate(race, k);
    return;
  }
  if (!(k.crateN > 0)) return;
  if (race.events.some((e) => e.type === 'hop' && e.k === k.idx)) {
    if (--k.crateN <= 0) { freeCrate(race, k); return; }
    race.emit('crateShake', { k: k.idx, left: k.crateN });
  }
  if (k.crateT > 0) {
    if (TICKS.has(k.crateT)) race.emit('crateTick', { k: k.idx, n: k.crateT / 60 });
    return;
  }
  k.crateN = 0;
  explode(race, k.x, k.y, k.z, { owner: kartState(race, k).crateBy, item: 'cassa', r: BLAST.cassa });
}
