// La guida sulle piste vere: percorribili a ogni cilindrata, ricomparse senza trappole, muri invalicabili nella mischia.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENAS, CELL, GRID, SURF, TRACKS } from '../../shared/constants.js';
import { Rng } from '../../shared/math.js';
import { applyBoost, dropRespawn } from '../../shared/sim/kart.js';
import { getTrack } from '../../shared/track/index.js';
import { ctl, makeRace, pilot, place, toGo, wallDepth } from './helpers.js';

const peaceful = (t) => ({ ...t, hazards: [] });

for (const { id } of TRACKS) {
  test(`${id}: tre giri a ogni cilindrata, normale e specchiata`, (ctx) => {
    for (const cc of [50, 100, 150, 200]) {
      const r = toGo(makeRace(peaceful(getTrack(id, { mirror: cc === 100 })), { cc })), k = r.karts[0];
      let n = 0, falls = 0;
      while (!k.finished && n++ < 9000) { r.setInput(0, pilot(r, k, { drift: false })); r.step(); falls += r.events.filter((e) => e.type === 'fall').length; }
      assert.ok(k.finished, `${cc}cc: non arriva (giro ${k.lap}, s ${Math.round(k.s)})`);
      assert.ok(falls <= 1, `${cc}cc: ${falls} cadute`);
      assert.equal(k.lapTimes.length, 3);
      ctx.diagnostic(`${cc}cc ${k.lapTimes.map((t) => (t / 60).toFixed(1)).join(' ')} s`);
    }
  });

  test(`${id}: da ogni punto di ricomparsa si riparte senza ricadere`, () => {
    const t = peaceful(getTrack(id)), r = toGo(makeRace(t, { cc: 50 })), k = r.karts[0];
    for (let s = 0; s < t.length; s += 90) {
      k.safeS = s; k.respawnT = 0; k.lost = false; k.cutT = 0;
      dropRespawn(r, k, { lift: true });
      for (let i = 0; i < 330; i++) {
        r.setInput(0, pilot(r, k, { drift: false })); r.step();
        // Il progresso è finto: qui conta solo la strada, non il controllo dei settori.
        k.cp = k.sec; k.lost = false; k.cutT = 0; k.finished = false; r.phase = 'racing';
        assert.ok(!r.events.some((e) => e.type === 'fall'), `ricade ripartendo da ${s}`);
      }
      assert.ok(k.speed > 100, `fermo ripartendo da ${s}`);
    }
  });
}

test('ogni scorciatoia dichiarata lascia valido il giro', () => {
  const skip = new Set([SURF.VOID, SURF.WATER, SURF.RAMP, SURF.GLIDE]); // i salti qui non si guidano: si passa oltre
  for (const { id } of TRACKS) for (const mirror of [false, true]) {
    const t = peaceful(getTrack(id, { mirror })), L = t.length, P = t.path, n = P.length;
    const near = ([x, y]) => P.reduce((b, p, i) => (Math.hypot(p.x - x, p.y - y) < Math.hypot(P[b].x - x, P[b].y - y) ? i : b), 0) * L / n;
    t.shortcuts.forEach((c, ci) => {
      const r = toGo(makeRace(t)), k = r.karts[0];
      const step = (x, y, ang) => { if (!skip.has(t.surf[Math.floor(y / CELL) * GRID + Math.floor(x / CELL)])) { place(k, x, y, ang); r.step(); assert.equal(k.respawnT, 0, `${id} ${ci}: riportato indietro`); } };
      const road = (from, to) => { for (let s = from; s <= to; s += 10) { const p = P[Math.round((s / L) * n) % n]; step(p.x, p.y, p.ang); } };
      road(L - 60, L + near(c.pts[0]));
      for (let i = 1; i < c.pts.length; i++) for (let q = 0; q < 4; q++) {
        const [a, b] = [c.pts[i - 1], c.pts[i]];
        step(a[0] + (b[0] - a[0]) * q / 4, a[1] + (b[1] - a[1]) * q / 4, Math.atan2(b[1] - a[1], b[0] - a[0]));
      }
      road(L + near(c.pts[c.pts.length - 1]), 2 * L + 60);
      assert.equal(k.lapTimes.length, 1, `${id} ${ci}`);
    });
  }
});

for (const { id } of [...TRACKS, ...ARENAS]) {
  test(`${id}: mischia a 200cc col turbo, nessun muro attraversato`, () => {
    const t = getTrack(id), r = toGo(makeRace(t, { cc: 200, n: 12, laps: 99 })), rng = new Rng(11), noise = r.karts.map(() => 0);
    let worst = 0;
    for (let n = 0; n < 3600; n++) {
      for (const k of r.karts) {
        if (n % 20 === 0) noise[k.idx] = rng.next() < 0.4 ? rng.range(-1.6, 1.6) : 0;
        if (n % 90 === 0) applyBoost(r, k, 'pepper');
        const i = t.arena ? ctl({ accel: true, drift: noise[k.idx] > 1 }) : pilot(r, k);
        r.setInput(k.idx, { ...i, steer: i.steer + noise[k.idx] });
      }
      r.step();
      for (const k of r.karts) {
        assert.ok(Number.isFinite(k.x + k.y + k.z + k.vx + k.vy + k.ang));
        if (k.respawnT > 0) continue;
        assert.notEqual(t.surf[Math.floor(k.y / CELL) * GRID + Math.floor(k.x / CELL)], SURF.WALL, `nel muro in ${k.x},${k.y}`);
        worst = Math.max(worst, wallDepth(t, k));
      }
    }
    assert.ok(worst <= 3, `penetrazione ${worst}`);
  });
}
