// Guida a 200cc: a quella velocità non basta alzare il gas. Si frena prima della curva, si arriva alle rampe con la velocità
// che fa atterrare sulla strada e si evitano quelle da cui si volerebbe fuori. Fino a 150cc niente di tutto questo entra in gioco.
import { GRAVITY } from '../../constants.js';
import { cruiseSpeed } from '../kart.js';
import { along } from './course.js';
import { laneAt } from './lanes.js';
import { cornerSpeed } from './wheel.js';

const BRAKE = 520, DRIFT_BRAKE = 280;  // rallentamento su cui si conta (unità/s²): meno di quello vero, così resta margine
const REACT = 0.07;                    // secondi tra vedere la curva e sentire il freno
const PUSH = 0.92;                     // la rampa porta comunque almeno a questa parte della crociera

/** Da questa rampa si atterra fuori anche arrivandoci il più piano possibile: meglio passarle accanto. */
export const tooFar = (race, k, o) => o.air > 0 && o.far < cruiseSpeed(race, k) * PUSH * o.air;
/** Ci sta, la scorciatoia? No se all'imbocco c'è una rampa che farebbe volare oltre l'ingresso. */
export const cutFits = (race, k, r) => !r.pickups.some((o) => o.air && o.i <= r.lead && Math.abs(laneAt(r, o.i, 0) - o.d) < o.half + 8 && tooFar(race, k, o));
/** C'è strada per un turbo, o si finirebbe lunghi alla prossima curva? */
export function roomToRun(race, k, r) {
  const v = cruiseSpeed(race, k) * 1.4;
  return brakingLimit(race, k, r, v, k.drift !== 0) >= v * 0.95;
}

/** La prossima rampa entro `reach` sulla corsia che si sta tenendo → {o, ds}, o null. */
function rampAhead(k, r, reach) {
  let best = null, near = reach;
  if (k.onGround) for (const o of r.pickups) {
    if (!o.air) continue;
    const ds = along(r, k.ai.i, o.i);
    if (ds >= 0 && ds < near && Math.abs(laneAt(r, o.i, k.ai.off) - o.d) <= o.half + 8) { near = ds; best = { o, ds }; }
  }
  return best;
}

/** Velocità da tenere adesso per arrivare a ogni curva e a ogni rampa qui davanti con quella giusta. */
export function brakingLimit(race, k, r, v, drifting) {
  const { ai } = k, skill = k.skill ?? 0.6, stop = k.drift ? DRIFT_BRAKE : BRAKE, reach = 60 + v * REACT + (v * v) / (2.6 * stop), sure = 0.82 + 0.08 * skill;
  let limit = Infinity, up = Infinity, down = Infinity; // in volo tra `up` e `down` non si frena e non si gira
  const ramp = rampAhead(k, r, reach);
  if (!k.onGround && !k.hopT && !k.gliding) { up = 0; down = (v * (k.vz + Math.sqrt(k.vz * k.vz + 2 * GRAVITY * Math.max(0, k.z)))) / GRAVITY; }
  else if (ramp) {
    const { o, ds } = ramp;
    up = ds; down = ds + v * o.air;
    limit = Math.sqrt(Math.max(cruiseSpeed(race, k) * PUSH, o.far / o.air) ** 2 + 2 * stop * Math.max(0, ds - v * REACT));
  }
  for (let d = 16; d < reach + (down < Infinity ? down - up : 0); d += 24) {
    if (d > up && d < down) continue;
    const j = ai.i + Math.round(d / r.step);
    if (!r.closed && j >= r.n) break;
    const i = r.closed ? j % r.n : j, c = r.curv[i], off = laneAt(r, i, ai.off) - r.dl[i];
    const bend = c / Math.max(0.5, 1 - c * off); // all'interno della traiettoria la curva è più chiusa
    const turn = cornerSpeed(race, k, bend, drifting || Math.abs(r.arc[i]) > 0.9) * sure;
    limit = Math.min(limit, Math.sqrt(turn * turn + 2 * stop * Math.max(0, d - (d > down ? down - up : 0) - v * REACT)));
  }
  return limit;
}
