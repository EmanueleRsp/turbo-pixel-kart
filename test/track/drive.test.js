// Guida simulata con la fisica vera: un pilota elementare che segue la traiettoria deve chiudere due giri di ogni pista,
// a ogni cilindrata e col kart più lento e più veloce, senza cadere né restare bloccato.
import { LEGGERO, PILOTI } from '../own.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { BASE_SPEED, CC, TRACKS } from '../../shared/constants.js';
import { angleDiff, clamp } from '../../shared/math.js';
import { getTrack, surfAt } from '../../shared/track/index.js';
import { createKart, dropRespawn, kartMaxSpeed, stepKart } from '../../shared/sim/kart.js';
import { relocate, sectorOf, updateLap } from '../../shared/sim/progress.js';

const SLOW = { char: LEGGERO, body: 'bolla' }, FAST = { char: PILOTI[2], body: 'freccia' };

export function drive(id, cc, who, { mirror = false, laps = 2, from = null } = {}) {
  const track = getTrack(id, { mirror }), out = { falls: [], walls: 0, laps: [], glide: 0, cuts: 0 };
  const race = { config: { cc, mode: 'race' }, track, karts: [], tick: 0, finishOrder: [], emit(type, d) { if (type === 'fall') out.falls.push(Math.round(race.karts[0].s)); if (type === 'wall') out.walls++; } };
  const k = createKart({ id: 'x', name: 'x', bot: false, ...who }, 0, race), n = track.line.length;
  race.karts.push(k);
  if (from) { k.x = from.x; k.y = from.y; k.ang = from.ang; relocate(track, k); k.lap = 1; k.cp = sectorOf(track, k.s); }
  let last = 0, idle = 0;
  for (race.tick = 1; race.tick < 60 * 150 && out.laps.length < laps; race.tick++) {
    // Guarda ~0,3 s avanti, rallenta se la traiettoria lo consiglia, in picchiata solo quando sotto c'è strada.
    const v = Math.max(120, k.speed), look = track.line[(k.seg + Math.round(v * 0.3 / 16) + 1) % n];
    let vMax = 1;
    for (let j = 1; j < 14; j++) vMax = Math.min(vMax, track.line[(k.seg + j) % n].speed + j * 0.012);
    const err = angleDiff(Math.atan2(look.y - k.y, look.x - k.x), k.ang), cruise = BASE_SPEED * CC[cc].speed;
    const over = k.speed > cruise * vMax * (cc === 200 ? 0.86 : 1.08);
    stepKart(race, k, { steer: clamp(err * 3.2, -1, 1), accel: !over, brake: over && k.speed > cruise * vMax * 1.15, drift: false, item: false, look: false, aim: k.gliding && cc >= 150 && ![3, 4].includes(surfAt(track, k.x + k.vx * 0.5, k.y + k.vy * 0.5)) ? 1 : 0 });
    if (updateLap(race, k) === 'cut') { out.cuts++; dropRespawn(race, k, { lift: true }); }
    if (k.gliding) out.glide++;
    if (k.lap > 1 && k.lap - 1 > out.laps.length) { out.laps.push((race.tick - last) / 60); last = race.tick; }
    idle = k.speed < 15 && !k.respawnT ? idle + 1 : 0;
    if (idle > 240) { out.stuck = [k.x | 0, k.y | 0]; break; }
  }
  out.s = k.s; out.ticks = race.tick; out.max = kartMaxSpeed(race, k);
  return out;
}

if (process.env.VERBOSO) for (const { id } of TRACKS) for (const cc of [50, 100, 150, 200]) for (const [n, w] of [['lento', SLOW], ['veloce', FAST]]) {
  const r = drive(id, cc, w);
  console.log(id.padEnd(9), cc, n.padEnd(6), 'giri', r.laps.map((l) => l.toFixed(1)).join(' '), 'cadute', r.falls.join(','), 'muri', r.walls, 'planata', r.glide, r.cuts ? 'TAGLI ' + r.cuts : '', r.stuck ? 'BLOCCATO ' + r.stuck : '');
}

for (const { id } of TRACKS) test(`${id}: due giri con la fisica vera`, () => {
  for (const cc of [50, 100, 150]) for (const who of [SLOW, FAST]) for (const mirror of [false, true]) {
    const r = drive(id, cc, who, { mirror });
    assert.equal(r.laps.length, 2, `${id} ${cc}cc ${who.char}: ${JSON.stringify(r)}`);
    assert.equal(r.falls.length, 0, `${id} ${cc}cc ${who.char}: cadute a ${r.falls}`);
    assert.equal(r.cuts, 0);
  }
  const r = drive(id, 200, FAST);
  assert.equal(r.laps.length, 2, `${id} 200cc: ${JSON.stringify(r)}`);
});

for (const { id } of TRACKS) test(`${id}: da ogni punto di rientro, da fermi, si riparte senza cadere`, () => {
  const t = getTrack(id);
  for (const g of t.gaps) for (const s of [g.sRamp - 200, g.sRamp - 20, g.s0 + g.len / 2, g.s0 + g.len + 5]) {
    const r = drive(id, 50, SLOW, { from: t.respawnAt(s), laps: 1 });
    assert.equal(r.falls.length, 0, `${id}: rientro da ${s | 0}, cadute a ${r.falls}`);
    assert.equal(r.laps.length, 1, `${id}: ${JSON.stringify(r)}`);
  }
});
