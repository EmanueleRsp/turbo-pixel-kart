// Il repertorio delle bolle: davanti sporca la vista e lascia bolle, dietro ne soffia una fila in avanti. Sul bagnato vola, sull'asciutto va largo e scivola.
// Nel duello l'inchiostro arriva solo con la mossa grossa, e scivola solo mentre riprende fiato.
import { SURF, TICK } from '../../constants.js';
import { isUntouchable } from '../kart.js';
import { cruise } from '../items/tuning.js';
import { spawn } from '../items/spawn.js';
import { slideTo } from './entities.js';
import { tire, winded } from './index.js';
import { bend, goWide, laneOf, laneSpot, stalk } from './steer.js';

const INK = 200, GAP = 14, LIFE = 6 * 60, R = 13, FLIGHT = 72, FAN = 14;
const TIGHT = 0.85, WET = new Set([SURF.SHALLOW, SURF.MUD, SURF.ICE]);

function bubble(race, k, ang, v, dist) {
  const c = Math.cos(ang), s = Math.sin(ang);
  spawn(race, 'bolla', { x: k.x + c * dist, y: k.y + s * dist, z: 6, vx: c * v, vy: s * v, ang, r: R, ttl: LIFE, owner: k.idx });
}

function ink(race, k, foe) {
  if (isUntouchable(foe)) return;
  foe.inkT = Math.max(foe.inkT, INK);
  race.emit('ink', { k: foe.idx, by: k.idx });
}
/** Bolle una dopo l'altra alle spalle, a zigzag. */
const wake = (n) => ({
  reach: 900, time: GAP * n, wind: stalk(2),
  run(race, k) { if (k.duel.runT % GAP === 0) bubble(race, k, k.ang + Math.PI - (k.duel.runT / GAP % 2 ? 1 : -1) * 0.9, 90, 28); },
});
/** Una fila di bolle verso chi è davanti, a ventaglio attorno alla corsia in cui era alla partenza della prima. */
const volley = (n) => ({
  reach: 900, time: GAP * n, wind: stalk(2),
  start(race, k, foe) { k.duel.aim = laneOf(race, foe); },
  run(race, k, foe) {
    if (k.duel.runT % GAP) return;
    const { ang, v } = slideTo(k, laneSpot(race, foe, k.duel.aim + (k.duel.runT / GAP - (n + 1) / 2) * FAN, FLIGHT / TICK), FLIGHT);
    bubble(race, k, ang, v, 28);
  },
});
const duel = {
  top: [[0.2, 0.78], [0.6, 1.18], [0.95, 1.25]], chase: [[0.2, 0.04], [0.6, 0.08], [0.95, 0]], wear: 0.025,
  moves: 3, gap: 45, rest: 150, tired: { t: 150, pace: 0.55 },
  front: { ...wake(3), big: { ...wake(5), start: ink } }, back: { ...volley(3), big: volley(5) },
  weak: (race, k) => k.duel.weakT > 0 || puffed(race, k),
  drive(race, k, input) { if (puffed(race, k)) bolle.drive(race, k, input); },
};

export const bolle = Object.freeze({
  front: {
    every: 9 * 60, reach: 640, time: GAP * 4,
    start: ink,
    run(race, k) {
      if (k.duel.runT % GAP) return;
      const side = k.duel.runT / GAP % 2 ? 1 : -1;
      bubble(race, k, k.ang + Math.PI - side * 0.9, 90, 28);
    },
  },
  back: {
    every: 8 * 60, reach: 640, time: GAP * 4,
    run(race, k, foe) {
      if (k.duel.runT % GAP) return;
      const n = k.duel.runT / GAP - 2.5, v = Math.max(cruise(race) * 1.9, k.speed + 260), d = Math.hypot(foe.x - k.x, foe.y - k.y);
      bubble(race, k, Math.atan2(foe.y + (foe.vy * d) / v - k.y, foe.x + (foe.vx * d) / v - k.x) + n * 0.07, v, 28);
    },
    end: (race, k) => tire(race, k, 120, 0.94),
  },
  weak: (race, k) => k.duel.weakT > 0 || slides(race, k),
  drive(race, k, input) {
    if (!slides(race, k)) return;
    goWide(race, k, 105, 5);
    input.steer += Math.sin(race.tick * 0.16) * 0.3;
  },
  duel,
  // Rivincita: inchiostro a ogni mossa.
  rematch: { ...duel, moves: 4, rest: 190, front: { ...wake(4), start: ink } },
});
const slides = (race, k) => k.onGround && k.ai.rail === 0 && !WET.has(k.surf) && Math.abs(bend(race, k)) > TIGHT;
const puffed = (race, k) => winded(k) && slides(race, k);
