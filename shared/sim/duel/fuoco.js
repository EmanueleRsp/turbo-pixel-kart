// Il repertorio del fuoco: davanti si lascia dietro una scia di fuoco, dietro soffia tre palle di fuoco. Poi resta senza fiato: niente turbo.
// Nel duello la mossa grossa taglia la strada con la scia, o soffia cinque palle; senza turbo ci resta nella pausa tra una serie e l'altra, e finché è senza fiato.
import { cruise, SPEED } from '../items/tuning.js';
import { spawn } from '../items/spawn.js';
import { tire, winded } from './index.js';
import { clamp } from '../../math.js';
import { keepLane, laneOf, laneSpot, lineUp, stalk } from './steer.js';

const TRAIL_T = 78, TRAIL_GAP = 6, TRAIL_LIFE = 5 * 60, TRAIL_R = 11;
const BALLS = [0, -0.11, 0.11], BALL_GAP = 15;

/** Verso dove sarà `foe`; con `lane` verso quella corsia, che la tenga o no. */
function blow(race, k, foe, off, lane = null) {
  const v = Math.max(cruise(race) * SPEED.fuoco, k.speed + 150), t = Math.hypot(foe.x - k.x, foe.y - k.y) / v;
  const to = lane === null ? { x: foe.x + foe.vx * t * 0.8, y: foe.y + foe.vy * t * 0.8 } : laneSpot(race, foe, lane, t);
  const ang = Math.atan2(to.y - k.y, to.x - k.x) + off, c = Math.cos(ang), s = Math.sin(ang);
  spawn(race, 'fuoco', { x: k.x + c * 26, y: k.y + s * 26, z: Math.max(0, k.z) + 8, vx: c * v, vy: s * v, vz: 40, ang, owner: k.idx, n: 0 });
  race.emit('itemUse', { k: k.idx, item: 'fuoco', back: false });
}

const trail = (race, k) => { if (k.duel.runT % TRAIL_GAP === 0 && k.onGround) spawn(race, 'scia', { x: k.x - Math.cos(k.ang) * 26, y: k.y - Math.sin(k.ang) * 26, r: TRAIL_R, ttl: TRAIL_LIFE, owner: k.idx }); };
/** Palle di fuoco all'indietro, ai due lati di chi segue: tenendo la corsia passano di fianco. */
function spit(race, k) {
  for (const s of [-1, 1]) {
    const a = k.ang + Math.PI + s * 0.2, c = Math.cos(a), n = Math.sin(a);
    spawn(race, 'fuoco', { x: k.x + c * 26, y: k.y + n * 26, z: 8, vx: c * 180, vy: n * 180, vz: 40, ang: a, owner: k.idx, n: 0 });
  }
  race.emit('itemUse', { k: k.idx, item: 'fuoco', back: true });
}
/** Tutte nella corsia in cui era chi è davanti alla partenza della prima: ci si sposta una volta e basta. */
const balls = (offs) => ({
  reach: 900, time: BALL_GAP * offs.length, wind: stalk(2),
  start(race, k, foe) { k.duel.aim = laneOf(race, foe); },
  run(race, k, foe) { if (k.duel.runT % BALL_GAP === 0) blow(race, k, foe, offs[offs.length - k.duel.runT / BALL_GAP], k.duel.aim); },
});
const front = {
  reach: 900, time: 60, wind: stalk(2),
  run(race, k) { keepLane(k, k.ai.off, 0); trail(race, k); },
};
/** La scia grossa attraversa la strada: il varco è dalla parte da cui è partita. */
const sweep = {
  start(race, k) { spit(race, k); k.duel.aim = -Math.sign(k.ai.off || 1); },
  run(race, k) { keepLane(k, clamp(k.ai.off + k.duel.aim * 2, -110, 110), 2); trail(race, k); },
};
const duel = {
  top: [[0.2, 0.75], [0.6, 1.16], [0.95, 1.24]], chase: [[0.2, 0.04], [0.6, 0.1], [0.95, 0.07]], wear: 0.017,
  moves: 3, gap: 45, rest: 150, tired: { t: 130, pace: 0.6 },
  front: { ...front, big: { ...front, time: 72, ...sweep } }, back: { ...balls(BALLS), big: balls([0, -0.14, 0.14, -0.05, 0.05]) },
  weak: (race, k) => winded(k),
  drive(race, k, input) { if (winded(k)) { k.boostT = 0; k.boostMul = 1; k.boostKind = null; input.drift = false; } },
};

export const fuoco = Object.freeze({
  front: {
    every: 8 * 60, reach: 620, time: TRAIL_T,
    wind: (race, k, foe) => lineUp(race, k, foe, 1.6),
    run(race, k) {
      if (k.duel.runT % TRAIL_GAP || !k.onGround) return;
      spawn(race, 'scia', { x: k.x - Math.cos(k.ang) * 26, y: k.y - Math.sin(k.ang) * 26, r: TRAIL_R, ttl: TRAIL_LIFE, owner: k.idx });
    },
    end: (race, k) => tire(race, k, 150, 0.94),
  },
  back: {
    every: 8 * 60, reach: 640, time: BALL_GAP * BALLS.length,
    run(race, k, foe) { if (k.duel.runT % BALL_GAP === 0) blow(race, k, foe, BALLS[BALLS.length - k.duel.runT / BALL_GAP]); },
    end: (race, k) => tire(race, k, 210, 0.93),
  },
  weak: (race, k) => k.duel.weakT > 0,
  drive(race, k, input) {
    if (!(k.duel.weakT > 0)) return;
    k.boostT = 0; k.boostMul = 1; k.boostKind = null;
    input.drift = false;
  },
  duel,
  // Rivincita: ogni scia si porta dietro due palle di fuoco.
  rematch: { ...duel, moves: 4, rest: 190, front: { ...front, start: spit } },
});
