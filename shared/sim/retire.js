// Uscire di gara prima della fine: l'eliminazione, e il ritiro di chi in rete non c'è più o ha smesso di giocare.
import { TICK } from '../constants.js';
import { clearBurden } from './kart.js';

/** Quanto il kart di chi si è scollegato resta in pista, fermo, prima di essere ritirato. */
export const GONE_TICKS = 20 * TICK;
/** Quanto può stare fermo, in una gara, chi è collegato ma non gioca più; da metà in poi lo si avvisa. */
export const IDLE_TICKS = 20 * TICK;

/** Toglie il kart dalla pista e azzera tutto ciò che aveva addosso. */
export function takeOut(race, k) {
  k.out = true; k.outTick = race.tick;
  k.held = k.orbit = null; k.items = [null, null]; k.roulette = [0, 0]; k.wrongWay = false;
  k.vx = k.vy = k.vz = k.speed = 0;
  k.drift = 0; k.driftLv = 0; k.boostT = k.starT = k.bulletT = k.inkT = k.pepperT = k.plantT = k.ghostT = k.shrinkT = 0; clearBurden(k);
  k.awayT = 0;
}

/** Ritirato: fuori dalla gara, in fondo alla classifica e senza punti. Chi è già arrivato, o già eliminato, tiene il suo posto. */
export function retire(race, idx) {
  const k = race.karts[idx];
  if (!k || k.out || k.finished || race.phase === 'finished') return false;
  takeOut(race, k);
  k.quit = true;
  race.emit('eliminated', { k: idx, quit: true });
  return true;
}

/** I ritirati in fondo, l'ultimo che ha lasciato prima degli altri; il resto dell'ordine non cambia. */
export function sinkRetired(race, order) {
  const { karts } = race;
  if (!karts.some((k) => k.quit)) return order;
  return [...order.filter((i) => !karts[i].quit), ...order.filter((i) => karts[i].quit).sort((a, b) => karts[b].outTick - karts[a].outTick || a - b)];
}
