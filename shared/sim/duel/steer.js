// Guida dei rivali: dove si mettono sulla strada. Agiscono sulla corsia del bot, quindi restano sempre nella fascia percorribile.
import { approach, clamp } from '../../math.js';
import { along, courseOf, lateral } from '../ai/course.js';

const CAREFUL = 1200;             // entro questa distanza da un ostacolo mobile un rivale guarda la strada, non l'avversario
const ROOM = 110;                // fascia percorribile che basta a passare di fianco a un ostacolo
const HOLD = 12;                 // tick per cui il bot non sceglie da sé un'altra corsia
const railOf = (race, k) => { const { rails } = courseOf(race.track, race.config.cc); return rails[k.ai.rail] || rails[0]; };

/** Radianti che restano nella curva in cui si è o si sta entrando, col segno (positivo = destra). */
export function bend(race, k, ahead = 0.25) {
  const r = railOf(race, k), i = k.ai.i + Math.round((Math.max(0, k.speed) * ahead) / r.step);
  return r.arc[r.closed ? ((i % r.n) + r.n) % r.n : clamp(i, 0, r.n - 1)] || 0;
}

/** C'è posto per scansarsi dove cadrà una mossa annunciata adesso? Conta la strada di chi la riceve o, se `foe` è dietro e ci arriva dopo, quella del rivale. Nelle strettoie aspetta. */
export function roomy(race, k, foe) {
  const front = foe.prog < k.prog, r = front ? railOf(race, k) : courseOf(race.track, race.config.cc).rails[0], from = front ? k.ai.i : foe.seg, v = front ? k.speed : foe.speed;
  const at = (s) => { const i = from + Math.round((v * s) / r.step); return r.closed ? ((i % r.n) + r.n) % r.n : clamp(i, 0, r.n - 1); };
  return [1.1, 1.4, 1.7, 2, 2.3].every((s) => r.hi[at(s)] - r.lo[at(s)] > ROOM);
}

/** Tiene la corsia a `off` unità dalla traiettoria, spostandosi di `rate` unità a tick. */
export function keepLane(k, off, rate = 3) {
  k.ai.want = off; k.ai.think = HOLD;
  k.ai.off = approach(k.ai.off, off, rate);
}
/** All'esterno della curva in corso: lascia libera la corda. */
export const goWide = (race, k, off = 105, rate = 4) => keepLane(k, -Math.sign(bend(race, k)) * off, rate);

/** Si mette sulla corsia di un avversario. */
export function lineUp(race, k, foe, rate = 4) {
  const r = railOf(race, k), i = clamp(k.ai.i, 0, r.n - 1);
  keepLane(k, clamp(lateral(r, i, foe.x, foe.y) - r.dl[i], -110, 110), rate);
}

/** Come lineUp, ma misura l'avversario dov'è lui: vale anche da lontano e in curva. Davanti a un ostacolo mobile torna a scegliere il bot, che lo sa evitare. */
export function chase(race, k, foe, rate) {
  const { rails: [road] } = courseOf(race.track, race.config.cc), r = railOf(race, k), i = clamp(k.ai.i, 0, r.n - 1);
  if (r.movers.some((m) => { const d = along(r, i, m.i); return d + m.to > -30 && d + m.from < CAREFUL; })) return;
  keepLane(k, clamp(lateral(road, foe.seg, foe.x, foe.y) - r.dl[i], -110, 110), rate);
}
/** Corsia di un kart: quanto sta di lato rispetto al centro della strada. */
export const laneOf = (race, k) => lateral(courseOf(race.track, race.config.cc).rails[0], k.seg, k.x, k.y);
/** Il punto della strada in cui sarà un avversario tra `t` secondi, se tiene la corsia `lane`: vale anche in curva. */
export function laneSpot(race, foe, lane, t) {
  const { rails: [r] } = courseOf(race.track, race.config.cc), n = foe.seg + Math.round((Math.max(0, foe.speed) * t) / r.step), i = r.closed ? n % r.n : Math.min(n, r.n - 1), l = clamp(lane, r.lo[i], r.hi[i]);
  return { x: r.x[i] + r.nx[i] * l, y: r.y[i] + r.ny[i] * l };
}
/** Per il preavviso di una mossa: segue la corsia dell'avversario e smette `lock` tick prima di colpire, così cambiarla all'ultimo serve. */
export const stalk = (rate, lock = 28) => (race, k, foe) => { if (k.duel.cueT > lock) chase(race, k, foe, rate); };
