// Invisibilità (solo in battaglia): chi vede chi, e quando si riappare. kart.veilT: tick che mancano; POW.velo: il primo attacco non tradisce.
// Lo leggono la simulazione, i bot, il disegno e i suoni: la regola sta tutta qui.
import { mates } from '../teams.js';
import { POW, hasPow, setPow } from './power.js';

export const VEIL_END = 48;   // ultimi tick: lampeggia per tutti
export const SHIMMER = 56;    // da qui in là (circa un kart e mezzo) nemmeno il tremolio si nota

export const isVeiled = (k) => k.veilT > 0;
/** `viewer` vede `k`? Sé stessi, i compagni e chi guarda da fuori (nessun kart) lo vedono sempre. */
export const canSee = (viewer, k) => !(k.veilT > 0) || !viewer || viewer.idx === k.idx || mates(viewer, k);

/** Riappare subito. L'avviso `veilOff` lo dà stepItems a fine tick, comunque sia finita. */
export function reveal(k) { k.veilT = 0; }

/** Ha attaccato, da lontano o addosso a qualcuno: riappare, tranne la prima volta se è potenziata. */
export function attackFromVeil(k) {
  if (!(k.veilT > 0)) return;
  if (hasPow(k, POW.velo)) setPow(k, POW.velo, false);
  else reveal(k);
}
