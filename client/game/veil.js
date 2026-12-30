// Chi è invisibile, visto e sentito da questo schermo. La regola è in shared/sim/items/veil.js; qui si decide che cosa ne arriva a chi guarda.
import { SHIMMER, VEIL_END, canSee } from '/shared/sim/items/veil.js';

export const GONE = 0, HAZE = 1, GLASS = 2, SOLID = 3;   // niente, un tremolio, in trasparenza, normale

/** Lo vedono tutti quelli di `eyes`: i kart con i cui occhi si guarda, nessuno per chi guarda da fuori. */
export const seenBy = (eyes, k) => !(k?.veilT > 0) || eyes.every((o) => canSee(o, k));
/** Gli occhi di una vista: `view.eyes` sono indici di kart. */
export const eyesOf = (karts, view) => (view.eyes || []).map((i) => karts[i]).filter(Boolean);

let still = false;
/** «Meno scosse e lampi»: negli ultimi istanti non lampeggia, resta com'è quando il lampo è acceso. */
export function stillVeil(on) { still = !!on; }
/** Come appare `k` agli occhi di `eyes`. Negli ultimi istanti lampeggia per tutti. */
export function veilLevel(eyes, k) {
  if (!(k.veilT > 0)) return SOLID;
  const flash = k.veilT <= VEIL_END && (still || (k.veilT >> 2) & 1);
  if (seenBy(eyes, k)) return flash ? SOLID : GLASS;
  if (flash) return GLASS;
  return eyes.some((o) => !canSee(o, k) && Math.hypot(k.x - o.x, k.y - o.y) < SHIMMER) ? HAZE : GONE;
}

/** Tracce del solo passare: chi non lo vede non le vede e non le sente. Colpi, scatole prese e attacchi restano di tutti. */
const HUSHED = new Set(['hop', 'driftStart', 'driftLevel', 'miniTurbo', 'boost', 'trick', 'land', 'wall', 'slipstream', 'glideStart', 'glideEnd', 'antigravBoost', 'coin', 'powerUp',
  'shieldOn', 'shieldEnd', 'crateTick', 'crateShake', 'crateOff', 'starStart', 'starEnd', 'honk', 'steal']);
/** Oggetti che, usati, non fanno riapparire e non lasciano niente in vista: nemmeno il suono tradisce. */
const QUIET_ITEMS = new Set(['molla', 'buccia3', 'disco3', 'cacciatore3', 'otto', 'fantasma']);
export const isHushed = (e) => HUSHED.has(e.type) || (e.type === 'veilOn' && !!e.again) || (e.type === 'itemUse' && QUIET_ITEMS.has(e.item));

/** Chi gioca su questo schermo (`seats`, indici) ed è ancora in campo. In rete chi guarda soltanto non ha posti: il kart che segue non è il suo. */
export const inPlay = (karts, seats) => seats.filter((i) => karts[i] && !karts[i].out && !karts[i].finished);
/** Almeno uno di loro lo vede, oppure qui si guarda soltanto: per i suoni, che escono da casse in comune. */
export function seenHere(karts, seats, k) {
  if (!(k?.veilT > 0)) return true;
  const eyes = inPlay(karts, seats);
  return !eyes.length || eyes.some((i) => canSee(karts[i], k));
}
/** Lo vedono tutti: per ciò che è sotto gli occhi di tutti, cioè la mappa in comune e il riquadro di chi è già fuori. */
export const seenByAll = (karts, seats, k) => seenBy(inPlay(karts, seats).map((i) => karts[i]), k);
