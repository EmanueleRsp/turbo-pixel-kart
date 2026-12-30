// Entità lasciate o lanciate dai rivali, oltre a quelle degli oggetti:
// tipo → { step(race, e), touch(race, e, kart) → true se si consuma, danger: quanto i bot la evitano, lying: parata da scudi e dischi, quiet: finisce in silenzio }.
// Raggio e durata li dà chi le crea con spawn(). Chi ne aggiunge una mette anche il tipo in ENTITY_TYPES.
import { DT, SURF } from '../../constants.js';
import { absorbHit, hitKart, surfOf } from '../kart.js';
import { kill } from '../items/spawn.js';

const LIFT = 165, SLOW = 0.5, RIM = 26;   // spessore dell'onda: un saltello la copre
const BUBBLE_INV = 100;
const DRAG = 0.985;                       // quanto resta della velocità, a ogni tick, di ciò che scivola

export const ENTITIES = Object.freeze({
  /** Scia di fuoco: sta dove cade e si spegne da sola. */
  scia: {
    danger: 75, quiet: true,
    touch: (race, e, k) => hitKart(race, k, 'spin', { by: e.owner, item: 'scia' }),
  },
  /** Bolla: scivola sempre più piano, passa sopra il vuoto e scoppia contro i muri. */
  bolla: {
    danger: 70, lying: true,
    step(race, e) { slide(race, e); e.z = 5 + Math.sin(e.t * 0.09 + e.eid) * 3; },
    touch: (race, e, k) => bounce(race, e, k),
  },
  /** Cuscino: lasciato cadere o tirato, striscia e si ferma; chi ci finisce sopra rimbalza e perde lo slancio. */
  cuscino: { danger: 80, lying: true, step: slide, touch: (race, e, k) => bounce(race, e, k, 0.2) },
  /** Onda del tonfo: un anello che si allarga di `vx` unità/s. Prende chi ha le ruote a terra; chi saltella ci passa sopra. */
  onda: {
    danger: 0, quiet: true,
    // `mask`: chi le è già passato dentro. Correndo può raggiungerla da dietro, ma il suo salto l'ha fatto.
    step(race, e) { e.r += e.vx * DT; for (const k of race.karts) if (Math.hypot(k.x - e.x, k.y - e.y) < e.r - RIM) e.mask |= 1 << k.idx; },
    touch(race, e, k) {
      if (!k.onGround || e.mask & (1 << k.idx)) return false;
      bounce(race, e, k);
      return false;
    },
  },
});

/** Quanta strada fa in `t` tick, per ogni unità al secondo che ha adesso, ciò che scivola. */
export const slid = (t) => (DT * (1 - DRAG ** t)) / (1 - DRAG);
/** Angolo e velocità perché ciò che scivola da `k` sia tra `t` tick in (x, y): rallenta, quindi parte forte, e si ferma più avanti. */
export function slideTo(k, { x, y }, t) {
  const dx = x - k.x, dy = y - k.y;
  return { ang: Math.atan2(dy, dx), v: Math.hypot(dx, dy) / slid(t) };
}

/** Scivola sempre più piano e finisce contro i muri. */
function slide(race, e) {
  if (!e.vx && !e.vy) return;
  const x = e.x + e.vx * DT, y = e.y + e.vy * DT;
  if (surfOf(race.track, x, y) === SURF.WALL) { kill(race, e); return; }
  e.x = x; e.y = y; e.vx *= DRAG; e.vy *= DRAG;
  if (Math.abs(e.vx) + Math.abs(e.vy) < 6) e.vx = e.vy = 0;
}

/** Solleva e frena, ma non fa perdere monete né girare su sé stessi. */
function bounce(race, e, k, keep = SLOW) {
  if (absorbHit(race, k, e.owner, e.type)) return true;
  k.vx *= keep; k.vy *= keep; k.speed *= keep;
  k.vz = LIFT; k.onGround = false; k.hopT = 0;
  k.drift = 0; k.charge = 0; k.driftLv = 0; k.boostT = 0; k.boostMul = 1; k.boostKind = null;
  k.invT = BUBBLE_INV;
  race.emit('rivalHit', { k: k.idx, by: e.owner, item: e.type });
  return true;
}
