// Le scorciatoie provate con la fisica vera: un peperoncino speso lì rende più che in strada; quelle "da turbo" senza turbo non regalano nulla.
import { IO } from '../own.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { TRACKS } from '../../shared/constants.js';
import { angleDiff, clamp } from '../../shared/math.js';
import { trackStates } from '../../shared/track/index.js';
import { resample } from '../../shared/track/spline.js';
import { applyBoost, createKart, stepKart } from '../../shared/sim/kart.js';
import { relocate, sectorOf, updateLap } from '../../shared/sim/progress.js';

const mod = (a, n) => ((a % n) + n) % n;

/** Tick impiegati da 250 unità prima dell'imbocco a 150 oltre l'uscita, per la strada o per la scorciatoia. */
function time(track, cut, how, cc) {
  const out = { falls: 0, cuts: 0 }, race = { config: { cc, mode: 'race' }, track, karts: [], finishOrder: [], emit(t) { if (t === 'fall') out.falls++; } };
  const k = createKart({ id: 'x', name: 'x', bot: false, char: IO, body: 'classico' }, 0, race), n = track.path.length, L = track.length;
  race.karts.push(k);
  const i0 = Math.round((mod(cut.s0 - 250, L) / L) * n) % n, a = track.line[i0], b = track.line[(i0 + 1) % n];
  k.x = a.x; k.y = a.y; k.ang = Math.atan2(b.y - a.y, b.x - a.x); k.lap = 1;
  k.vx = Math.cos(k.ang) * 280; k.vy = Math.sin(k.ang) * 280; k.speed = 280;
  relocate(track, k); k.cp = sectorOf(track, k.s);
  // Rotta: traiettoria fino a poco prima dell'imbocco, poi la scorciatoia, poi di nuovo la traiettoria.
  let route = [];
  const line = (s0, len) => { for (let s = 0; s < len; s += 16) { const p = track.line[Math.round((mod(s0 + s, L) / L) * n) % n]; route.push([p.x, p.y]); } };
  const skip = mod(cut.s1 - cut.s0, L);
  if (how.startsWith('strada')) line(cut.s0 - 250, skip + 600);
  else { line(cut.s0 - 250, 40); route.push(...cut.pts); line(cut.s1 + 170, 300); } // ci si prepara all'imbocco e si rientra largo
  route = resample(route, 16);
  let j = 0, boosted = false;
  const goal = mod(cut.s1 + 150, L);
  for (let t = 1; t < 1200; t++) {
    // Inseguimento: il punto di rotta più vicino tra i prossimi, più ~0,25 s di anticipo.
    let best = j, bd = Infinity;
    for (let q = j; q < Math.min(route.length, j + 14); q++) { const d = Math.hypot(route[q][0] - k.x, route[q][1] - k.y); if (d < bd) { bd = d; best = q; } }
    j = best;
    const aimAt = route[Math.min(route.length - 1, j + 2 + Math.round(k.speed * 0.2 / 16))];
    if (how.endsWith('turbo') && !boosted && Math.hypot(cut.pts[0][0] - k.x, cut.pts[0][1] - k.y) < 60) { boosted = true; applyBoost(race, k, 'pepper'); }
    const err = angleDiff(Math.atan2(aimAt[1] - k.y, aimAt[0] - k.x), k.ang);
    stepKart(race, k, { steer: clamp(err * 3, -1, 1), accel: Math.abs(err) < 0.7, brake: Math.abs(err) > 0.9 && k.speed > 150, drift: false, item: false, look: false, aim: 0 });
    if (updateLap(race, k) === 'cut') out.cuts++;
    if (t > 60 && mod(k.s - goal, L) < 200) return { ...out, t };
  }
  return { ...out, t: Infinity, x: k.x | 0, y: k.y | 0 };
}

for (const { id } of TRACKS) for (const track of new Set(trackStates(id))) test(`${id}, giro ${track.state}: scorciatoie`, () => {
  track.shortcuts.forEach((c, i) => {
    const road = time(track, c, 'strada', 100), plain = time(track, c, 'senza', 100), boost = time(track, c, 'turbo', 100), roadBoost = time(track, c, 'strada turbo', 100);
    if (process.env.VERBOSO) console.log(id, track.state, c.id ?? i, c.needsBoost ? 'turbo' : 'libera', 'strada', road.t, 'strada+turbo', roadBoost.t, 'senza', plain.t, 'turbo', boost.t, 'cadute', plain.falls + boost.falls, 'tagli', plain.cuts + boost.cuts, plain.x ?? '', plain.y ?? '', boost.x ?? '', boost.y ?? '');
    assert.equal(plain.falls + boost.falls + plain.cuts + boost.cuts, 0, `${id} ${i}: ${JSON.stringify([plain, boost])}`);
    assert.ok(boost.t < roadBoost.t, `${id} ${i}: turbo speso qui ${boost.t}, speso in strada ${roadBoost.t}`);
    if (c.needsBoost) assert.ok(plain.t > road.t - 24, `${id} ${i}: troppo comoda anche senza turbo (${plain.t} contro ${road.t})`);
    else assert.ok(plain.t < road.t, `${id} ${i}: non conviene (${plain.t} contro ${road.t})`);
  });
});
