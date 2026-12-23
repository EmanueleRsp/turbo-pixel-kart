// Dal punto da raggiungere ai comandi: sterzo calcolato sul modello di kart.js, con o senza derapata.
import { angleDiff, clamp } from '../../math.js';
import { DRIFT_YAW, cruiseSpeed, groundGrip, handlingOf } from '../kart.js';

const YAW_GAIN = 6.5;                       // prontezza nel portare il muso dove serve
const { base: DRIFT_BASE, span: DRIFT_SPAN } = DRIFT_YAW;
// Curvatura che il bot conta di chiudere derapando: poco meno della derapata stretta.
const DRIFT_CORNER = 0.93 * (DRIFT_BASE + DRIFT_SPAN);

/**
 * Sterzo per portare la *velocità* (non il muso) verso (x,y). La velocità segue il muso in ritardo secondo la tenuta:
 * si punta quindi il muso un po' più dentro, tanto più quanto il fondo è scivoloso.
 * `out`: {steer, turn (rad/s richiesti), err (angolo dal muso), need (sterzo non limitato)}
 */
export function aimAt(race, k, x, y, out) {
  const v = Math.hypot(k.vx, k.vy), dx = x - k.x, dy = y - k.y, L = Math.hypot(dx, dy) || 1, to = Math.atan2(dy, dx);
  const err = angleDiff(to, k.ang), cruise = cruiseSpeed(race, k), hand = handlingOf(race, k);
  out.err = err; out.drift = 0;
  if (v < 60 || k.speed < 30) { // quasi fermo: conta solo il muso
    out.turn = err * 3; out.steer = out.need = clamp(err * 3, -1, 1);
    return out;
  }
  const course = Math.atan2(k.vy, k.vx), alpha = clamp(angleDiff(to, course), -1.4, 1.4);
  const turn = (2 * v * Math.sin(alpha)) / L, rolling = k.onGround || k.hopT > 0;
  const grip = !rolling ? (k.gliding ? 3.2 : 1.6) : groundGrip(k, k.drift !== 0);
  const heading = course + clamp(turn / grip, -0.75, 0.75);
  const yaw = turn + YAW_GAIN * angleDiff(heading, k.ang) * (k.drift ? 0.7 : 1);
  if (k.drift) out.need = (yaw / (hand * Math.min(1, v / (cruise * 0.45))) * k.drift - DRIFT_BASE) / DRIFT_SPAN * k.drift;
  else out.need = yaw / yawRate(race, k, v, hand, cruise);
  out.turn = turn;
  out.steer = clamp(out.need, -1, 1);
  return out;
}

/** Imbardata a sterzo pieno senza derapare, nello stato attuale. */
function yawRate(race, k, v, hand, cruise) {
  if (k.gliding) return 0.95 * hand;
  const w = hand * (2.35 - 0.8 * Math.min(1, v / cruise)) * Math.min(1, v / 70);
  return k.onGround ? w : w * (k.hopT > 0 ? 1.15 : 0.45);
}

/** Velocità a cui si chiude una curva di curvatura `c`, sterzando e basta oppure derapando. */
export function cornerSpeed(race, k, c, drifting) {
  const hand = handlingOf(race, k), cruise = cruiseSpeed(race, k), curve = Math.max(1e-4, Math.abs(c));
  const byYaw = drifting ? (DRIFT_CORNER * hand) / curve : (2.3 * hand) / (curve + (0.8 * hand) / cruise);
  const slide = 0.62 * groundGrip(k, drifting); // la tenuta limita quanto in fretta può girare la velocità
  return Math.min(drifting ? byYaw : Math.max(byYaw, 0), slide / curve);
}
