// Le quattro piste della Coppa Saetta: durata, cadute e cambi a ogni giro in gare vere di soli bot; e la terza scintilla della derapata
// alla portata di chi guida bene, cioè almeno due punti da cui si tiene fino all'ultimo livello restando sull'asfalto, a 100 e a 150cc.
import { IO } from '../own.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { BASE_SPEED, CC, CUPS, SURF, TRACKS } from '../../shared/constants.js';
import { angleDiff, clamp } from '../../shared/math.js';
import { getTrack, surfAt, trackStates } from '../../shared/track/index.js';
import { distToPolyline } from '../../shared/track/spline.js';
import { createKart, stepKart } from '../../shared/sim/kart.js';
import { relocate, sectorOf } from '../../shared/sim/progress.js';
import { runLab } from '../../tools/track-lab.mjs';

const tracks = CUPS.find((c) => c.id === 'saetta').tracks, SEEDS = [11, 12, 13, 14, 15, 16];
const median = (l) => [...l].sort((a, b) => a - b)[l.length >> 1];

const OFF = new Set([SURF.OFFROAD, SURF.MUD, SURF.WALL, SURF.VOID, SURF.WATER]);

/** Livello raggiunto derapando dal campione `i` verso `dir`, seguendo la strada con lo sterzo finché si resta sull'asfalto. */
function hold(track, cc, i, dir, body) {
  const race = { config: { cc, mode: 'race' }, track, karts: [], tick: 0, finishOrder: [], emit() {} };
  const k = createKart({ id: 'x', name: 'x', bot: false, char: IO, body }, 0, race), n = track.path.length, p = track.path[i], v = BASE_SPEED * CC[cc].speed;
  race.karts.push(k);
  Object.assign(k, { x: p.x, y: p.y, ang: p.ang, vx: Math.cos(p.ang) * v, vy: Math.sin(p.ang) * v, speed: v, lap: 1, coins: 0 });
  relocate(track, k); k.cp = sectorOf(track, k.s);
  let best = 0;
  for (let t = 0; t < 200; t++) {
    const q = track.path[(k.seg + 9) % n], err = angleDiff(Math.atan2(q.y - k.y, q.x - k.x), Math.atan2(k.vy, k.vx));
    stepKart(race, k, { steer: t < 14 ? dir : clamp(err * 5, -1, 1), accel: true, brake: false, drift: true, item: false, look: false, aim: 0 });
    race.tick++;
    best = Math.max(best, k.driftLv);
    if (best === 3) return 3;
    if (k.respawnT > 0 || (t > 20 && !k.drift) || OFF.has(surfAt(track, k.x, k.y))) break;
  }
  return best;
}

/** Punti della pista (frazione di giro) da cui si arriva alla terza scintilla. */
function thirdSparks(track, cc, body = 'classico') {
  const out = [];
  for (let i = 0; i < track.path.length; i += 6) for (const dir of [-1, 1]) if (hold(track, cc, i, dir, body) === 3) { out.push(+(i / track.path.length).toFixed(2)); break; }
  return out;
}

if (process.env.VERBOSO) for (const { id } of TRACKS) for (const cc of [100, 150]) console.log(id.padEnd(9), cc, thirdSparks(getTrack(id), cc).join(' '));

for (const id of tracks) test(`${id}: terza scintilla raggiungibile`, () => {
  for (const cc of [100, 150]) assert.ok(thirdSparks(getTrack(id), cc).length >= 2, `${id} ${cc}cc: ${thirdSparks(getTrack(id), cc)}`);
});

for (const track of tracks) test(`${track}: gara da 95-110 s a 150cc, poche cadute, tre giri diversi`, () => {
  const races = SEEDS.map((seed) => runLab({ track, cc: 150, mirror: false, seed })), slow = runLab({ track, cc: 100, mirror: false, seed: 14 });
  const mid = median(races.flatMap((r) => r.times));
  assert.ok(mid > 92 && mid < 113, `mediana ${mid.toFixed(1)} s`);   // sei gare sole: qualche secondo di gioco attorno all'obiettivo
  assert.ok(races.reduce((a, r) => a + r.falls.length, 0) / races.length / 12 < 2); assert.ok(slow.falls.length / 12 < 1);
  for (const r of [...races, slow]) { assert.equal(r.finished, 12); assert.deepEqual(r.stuck, []); assert.deepEqual(r.changes, [2, 3]); }
  assert.equal(new Set(trackStates(track)).size, 3);
});

test('a ogni giro scatole e monete accese stanno su un fondo buono e fuori dagli ostacoli fermi', () => {
  for (const id of tracks) for (const t of trackStates(id)) for (const b of [...t.boxes, ...t.coins]) if (!b.off) {
    assert.ok(!OFF.has(surfAt(t, b.x, b.y)) || t.shortcuts.some((c) => c.surf === SURF.OFFROAD && distToPolyline(c.pts, b.x, b.y) < c.hw), `${id} stato ${t.state}: ${b.x | 0},${b.y | 0} su ${surfAt(t, b.x, b.y)}`);
    for (const o of t.scenery) if (o.solid) assert.ok(Math.hypot(o.x - b.x, o.y - b.y) > o.r + 6, `${id} stato ${t.state}: dentro ${o.kind}`);
  }
});
