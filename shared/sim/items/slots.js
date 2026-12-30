// I due slot: assegnazione, roulette, consumo. Lo slot 0 è quello che il pulsante usa.
// Un oggetto tenuto dietro, in orbita o a raffica occupa lo slot 0 finché non è finito.
import { ITEMS } from '../../constants.js';
import { pickItem, recoveryFrac } from './odds.js';
import { CHARGES, ROULETTE, ROULETTE_MIN, ROULETTE_STOP, T } from './tuning.js';
import { kartState } from './state.js';

export const chargesOf = (id) => CHARGES[id] || ITEMS[id].charges;
export const slotReady = (k, i) => (k.items[i] && !(k.roulette[i] > 0) ? k.items[i] : null);

export function putItem(k, id, spin, charges = chargesOf(id)) {
  const i = !k.items[0] ? 0 : !k.items[1] ? 1 : -1;
  if (i < 0) return false;
  k.items[i] = { id, charges };
  k.roulette[i] = spin;
  return true;
}
export const giveRolling = (k, id) => putItem(k, id, ROULETTE);

/** Toglie lo slot 0 e fa avanzare il secondo, roulette compresa. */
function shiftSlots(k) {
  k.items[0] = k.items[1]; k.roulette[0] = k.roulette[1];
  k.items[1] = null; k.roulette[1] = 0;
}

export function endDeployed(race, k) {
  const ks = kartState(race, k);
  k.held = null; k.orbit = null;
  ks.fireT = 0; ks.ottoT = 0; k.pepperT = 0;
}
/** Consuma una carica dello slot 0; all'ultima libera lo slot. */
export function spend(race, k) {
  const s = k.items[0];
  if (s && --s.charges > 0) return;
  dropFirst(race, k);
}
export function dropFirst(race, k) {
  endDeployed(race, k);
  shiftSlots(k);
}
/** Perde tutto: slot, roulette, scudi e raffiche (fulmine). */
export function loseItems(race, k) {
  endDeployed(race, k);
  k.items[0] = k.items[1] = null;
  k.roulette[0] = k.roulette[1] = 0;
}

/** Lo slot 0 è impegnato: non si può rubare né sostituire. */
export function isDeployed(race, k) {
  const ks = kartState(race, k), s = k.items[0];
  return !!(k.held || k.orbit || k.pepperT > 0 || ks.fireT > 0
    || (s && s.id === 'boomerang' && race.entities.some((e) => e.type === 'boomerang' && e.owner === k.idx && !e.dead)));
}

/**
 * L'ampolla cambia l'oggetto in mano: ne esce un altro, pescato come se si fosse più avanti, così perderlo costa sempre qualcosa.
 * Ciò che è già in uso (tripli in orbita, raffiche, boomerang in volo) e la scatola che gira ancora non si toccano.
 */
export function swapItem(race, k) {
  const old = k.items[0];
  if (!old || k.roulette[0] > 0) return;
  k.held = null;
  if (isDeployed(race, k)) return;
  k.items[0] = null; // corona e fulmine sono unici: quello che si perde non deve contare come ancora in mano
  const frac = recoveryFrac(race, k) * 0.5;
  let id = old.id;
  for (let i = 0; i < 12 && id === old.id; i++) id = pickItem(race, frac);
  k.items[0] = { id, charges: chargesOf(id) };
  k.roulette[0] = T.furto;
  race.emit('itemSwap', { k: k.idx, item: id });
}

export function tickRoulette(race, k) {
  for (let i = 0; i < 2; i++) {
    if (!(k.roulette[i] > 0)) continue;
    if (!k.items[i]) k.roulette[i] = 0;
    else if (--k.roulette[i] === 0) race.emit('itemGot', { k: k.idx, item: k.items[i].id, slot: i });
  }
}
/** Il pulsante premuto mentre gira la ferma in anticipo. */
export function stopRoulette(k) {
  if (k.roulette[0] > ROULETTE_STOP && ROULETTE - k.roulette[0] >= ROULETTE_MIN) k.roulette[0] = ROULETTE_STOP;
}

/** Riallinea scudi e raffiche allo slot 0 se qualcun altro ha tolto l'oggetto (caduta, fine gara). */
export function reconcile(race, k) {
  const ks = kartState(race, k), s = k.items[0], id = s && s.id;
  if (k.held && k.held.id !== id) k.held = null;
  if (k.orbit && (k.orbit.id !== id || !(k.orbit.n > 0))) k.orbit = null;
  if (ks.fireT > 0 && id !== 'fuoco') ks.fireT = 0;
  if (k.pepperT > 0 && id !== 'peperoneoro') k.pepperT = 0;
  if (!s && k.items[1]) shiftSlots(k);
}
