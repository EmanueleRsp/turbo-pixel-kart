// Il repertorio del rullo: si gonfia e spinge via chi gli sta vicino. Nel duello, davanti semina cuscini nella corsia di chi lo segue; dietro gli rotola addosso.
// Nella rivincita la mossa grossa è un tonfo: un'onda che corre sulla strada e si evita saltellando, coi cuscini subito dopo. All'ultimo giro ha fretta.
import { TICK } from '../../constants.js';
import { absorbHit, applyBoost, isUntouchable } from '../kart.js';
import { spawn } from '../items/spawn.js';
import { slideTo } from './entities.js';
import { tire } from './index.js';
import { shove } from './shove.js';
import { chase, laneOf, laneSpot, lineUp, stalk } from './steer.js';

const BIG = 1.75, T = 80, REACH = 64, TOUCH = 48, POW = 330, KEEP = 0.72;
const NEAR = 240, SEED_GAP = 20, PILLOW_LIFE = 5 * 60, PILLOW_R = 12, FLIGHT = 72, CRUSH = 0.35;
const LEAP = 150, WAVE_V = 260, WAVE_T = 54, SOW = 80;

function start(race, k) { k.duel.size = BIG; k.duel.hit = 0; }
/** Tocca ciascuno una volta sola per gonfiata, entro `reach` unità. */
function press(race, k, reach = REACH, keep = KEEP) {
  for (const o of race.karts) {
    const dx = o.x - k.x, dy = o.y - k.y, d = Math.hypot(dx, dy);
    if (o === k || k.duel.hit & (1 << o.idx) || isUntouchable(o) || d > reach || Math.abs(o.z - k.z) > 40) continue;
    k.duel.hit |= 1 << o.idx;
    if (absorbHit(race, o, k.idx, 'gonfio')) continue;
    o.vx *= keep; o.vy *= keep; o.boostT = 0; o.boostMul = 1; o.boostKind = null;
    shove(race, o, d > 1 ? dx / d : -Math.sin(k.ang), d > 1 ? dy / d : Math.cos(k.ang), POW);
    race.emit('rivalHit', { k: o.idx, by: k.idx, item: 'gonfio' });
  }
}
function deflate(race, k) {
  if (k.duel.size > 1) { k.vx *= 0.5; k.vy *= 0.5; k.speed *= 0.5; k.boostT = 0; k.boostMul = 1; k.boostKind = null; tire(race, k, 100, 0.8); }
}

const pillow = (race, k, ang, dist, v = 0) => spawn(race, 'cuscino', {
  x: k.x + Math.cos(ang) * dist, y: k.y + Math.sin(ang) * dist, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, ang, r: PILLOW_R, ttl: PILLOW_LIFE, owner: k.idx,
});
/** Uno ogni SEED_GAP tick, alle spalle. */
const sow = (race, k) => { if (k.duel.runT % SEED_GAP === 0 && k.onGround) pillow(race, k, k.ang + Math.PI, 34); };
const front = {
  reach: 900, time: 60, start, wind: stalk(2),
  run(race, k, foe) {
    chase(race, k, foe, 1.2); press(race, k, TOUCH); sow(race, k);
  },
};
/** Da vicino rotola addosso a chi è davanti; da lontano gli tira cuscini, tutti nella corsia in cui era alla partenza del primo: ci si sposta una volta e basta. */
const back = {
  reach: 900, time: 66, wind: stalk(2),
  start(race, k, foe) { k.duel.aim = laneOf(race, foe); if (foe.prog - k.prog < NEAR) { start(race, k); applyBoost(race, k, 'mini', k.duel.runT); } },
  run(race, k, foe) {
    if (k.duel.size > 1) { chase(race, k, foe, 0.4); press(race, k, TOUCH, CRUSH); return; }
    if (k.duel.runT % SEED_GAP) return;
    const { ang, v } = slideTo(k, laneSpot(race, foe, k.duel.aim, FLIGHT / TICK), FLIGHT);
    pillow(race, k, ang, 34, v);
  },
};
/** Tonfo: spicca un salto e, quando ricade, fa partire l'onda; poi semina scattando via. */
const slam = {
  reach: 620, time: SOW + 70, wind: stalk(2),
  start(race, k) { start(race, k); k.vz = LEAP; k.onGround = false; },
  run(race, k, foe) {
    press(race, k, TOUCH);
    if (k.duel.runT <= SOW) { chase(race, k, foe, 1.2); sow(race, k); return; }
    if (!k.onGround || k.duel.runT > SOW + 50) return;
    spawn(race, 'onda', { x: k.x, y: k.y, vx: WAVE_V, r: 20, ttl: WAVE_T, owner: k.idx });
    applyBoost(race, k, 'mini', 50); k.duel.runT = SOW;
  },
};

const duel = {
  top: [[0.2, 0.765], [0.6, 1.12], [0.95, 1.19]], chase: [[0.2, 0.02], [0.6, 0.1], [0.95, 0]], wear: 0.045,
  moves: 3, gap: 35, rest: 140, tired: { t: 100, pace: 0.6 }, tough: { stun: 0.4, guard: 7 * 60 },
  haste: (race, k) => (k.lap >= race.config.laps ? 0.7 : 1),
  front: { ...front, big: { ...front, time: 100 } }, back: { ...back, big: { ...back, time: 90 } },
};

export const rullo = Object.freeze({
  /** Ultimo giro: quasi il doppio delle mosse. */
  haste: (race, k) => (k.lap >= race.config.laps ? 0.55 : 1),
  front: {
    every: 9 * 60, reach: 260, time: T, start, end: deflate,
    wind: (race, k, foe) => lineUp(race, k, foe, 2),
    run(race, k, foe) { lineUp(race, k, foe, 2.5); press(race, k); },
  },
  back: {
    every: 9 * 60, reach: 640, time: T, end: deflate,
    wind: (race, k, foe) => lineUp(race, k, foe, 3),
    start(race, k) { start(race, k); applyBoost(race, k, 'pepper', T); },
    run(race, k, foe) { lineUp(race, k, foe, 2.5); press(race, k); },
  },
  duel,
  rematch: { ...duel, top: [[0.3, 0.775], [0.7, 1.19], [1, 1.24]], chase: [[0.3, 0.02], [0.7, 0.1], [1, 0]], gap: 28, rest: 110, front: { ...front, big: slam } },
});
