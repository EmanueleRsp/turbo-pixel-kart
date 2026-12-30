// Il repertorio delle banane, di un rivale prepotente. Davanti starnazza, sterza chi le sta addosso e lascia una buccia; dietro carica a testa bassa. In curva va larghissima.
// Nel duello semina bucce e starnazza alla fine di ogni serie; in curva va larga solo mentre riprende fiato.
import { absorbHit, applyBoost, hitKart, isUntouchable } from '../kart.js';
import { wrapAngle } from '../../math.js';
import { launch } from '../items/launch.js';
import { tire, winded } from './index.js';
import { shove } from './shove.js';
import { bend, chase, goWide, lineUp, stalk } from './steer.js';
import { spawn } from '../items/spawn.js';

const HONK_R = 210, HONK_POW = 170, HONK_TURN = 0.3;
const RUSH_T = 84, RUSH_R = 36;
const TIGHT = 1.15, PEEL_LIFE = 8 * 60;

/** Di traverso rispetto alla marcia di chi la subisce: dalla parte in cui già si trova. */
function honk(race, k) {
  for (const o of race.karts) {
    const dx = o.x - k.x, dy = o.y - k.y;
    if (o === k || isUntouchable(o) || dx * dx + dy * dy > HONK_R ** 2 || absorbHit(race, o, k.idx, 'megafono')) continue;
    const s = dy * Math.cos(k.ang) - dx * Math.sin(k.ang) >= 0 ? 1 : -1;
    const dir = shove(race, o, -Math.sin(o.ang) * s, Math.cos(o.ang) * s, HONK_POW) * s;
    o.ang = wrapAngle(o.ang + HONK_TURN * dir);
    race.emit('rivalHit', { k: o.idx, by: k.idx, item: 'megafono' });
  }
}

/** Tre bucce a ventaglio alle spalle: il varco è tra l'una e l'altra. */
function fan(race, k) {
  for (const s of [-1, 0, 1]) {
    const a = k.ang + Math.PI + s * 0.75;
    spawn(race, 'buccia', { x: k.x + Math.cos(a) * 28, y: k.y + Math.sin(a) * 28, z: 6, vx: Math.cos(a) * 190, vy: Math.sin(a) * 190, vz: 90, ang: a, state: 'volo', owner: k.idx, ttl: PEEL_LIFE });
  }
}
const drop = (race, k) => { launch(race, k, 'buccia', -1); race.entities.at(-1).ttl = PEEL_LIFE; };
const rush = {
  reach: 480, time: RUSH_T, wind: stalk(2),
  start: (race, k) => applyBoost(race, k, 'pepper', k.duel.runT),
  run(race, k, foe) {
    chase(race, k, foe, 0.4);
    if (isUntouchable(foe) || Math.hypot(foe.x - k.x, foe.y - k.y) > RUSH_R || Math.abs(foe.z - k.z) > 20) return;
    hitKart(race, foe, 'spin', { by: k.idx, item: 'carica' });
    k.duel.runT = 1; k.boostT = 0;
  },
};
const front = {
  reach: 900, time: 31, wind: stalk(2),
  run(race, k) { if (k.duel.runT % 30 === 1) drop(race, k); },
};
const honkFan = { ...front, time: 14, start: honk, run(race, k) { if (k.duel.runT === 2) fan(race, k); } };
const duel = {
  top: [[0.2, 0.86], [0.6, 1.1], [0.95, 1.21]], chase: [[0.2, 0.02], [0.6, 0.1], [0.95, 0.02]], wear: 0.03,
  moves: 3, gap: 45, rest: 150, tired: { t: 150, pace: 0.55 },
  front: { ...front, big: honkFan }, back: { ...rush, big: { ...rush, time: 110 } },
  weak: (race, k) => k.duel.weakT > 0 || puffed(race, k),
  drive(race, k) { if (puffed(race, k)) goWide(race, k, 105, 5); },
};

export const banane = Object.freeze({
  front: {
    every: 7.5 * 60, reach: 560, time: 14,
    start: honk,
    run(race, k) { if (k.duel.runT === 2) launch(race, k, 'buccia', -1); },
  },
  back: {
    every: 8 * 60, reach: 700, time: RUSH_T,
    wind: (race, k, foe) => lineUp(race, k, foe, 3),
    start: (race, k) => applyBoost(race, k, 'pepper', RUSH_T),
    run(race, k, foe) {
      lineUp(race, k, foe, 2);
      if (isUntouchable(foe) || Math.hypot(foe.x - k.x, foe.y - k.y) > RUSH_R || Math.abs(foe.z - k.z) > 20) return;
      hitKart(race, foe, 'spin', { by: k.idx, item: 'carica' });
      k.duel.runT = 1; k.boostT = 0;
    },
    end: (race, k) => tire(race, k, 130, 0.92),
  },
  weak: (race, k) => k.duel.weakT > 0 || wide(race, k),
  drive(race, k) { if (wide(race, k)) goWide(race, k, 105, 5); },
  duel,
  // Rivincita: starnazza a ogni mossa, e una mossa in più per serie.
  rematch: { ...duel, moves: 4, rest: 200, front: honkFan },
});
const wide = (race, k) => !k.duel.runT && k.onGround && k.ai.rail === 0 && Math.abs(bend(race, k)) > TIGHT;
const puffed = (race, k) => winded(k) && wide(race, k);
