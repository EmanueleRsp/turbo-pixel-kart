// Le terre del Grande Giro: ogni varco si raggiunge guidando, non c'è posto da cui non si torni, i voli arrivano dall'altra parte.
import { BOSS } from '../own.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ARENAS, CELL, CUPS, GEMS, GRID, KART_R, LANDS, MODE, SURF, TICK, TRACKS } from '../../shared/constants.js';
import { Rng, angleDiff } from '../../shared/math.js';
import { createRace } from '../../shared/sim/race.js';
import { distToPolyline } from '../../shared/track/spline.js';
import { getTrack } from '../../shared/track/index.js';
import { LAND_DEFS } from '../../shared/track/defs/lands.js';

const STEP = 8, N = GRID / STEP, SIZE = CELL * STEP, PIT = new Set([SURF.VOID, SURF.WATER]);
const at = (x, y) => Math.floor(y / SIZE) * N + Math.floor(x / SIZE), mid = (i) => [((i % N) + 0.5) * SIZE, (Math.floor(i / N) + 0.5) * SIZE];

/** Caselle in cui un kart sta largo: né vuoto, né muri, né oggetti solidi a portata. */
function openCells(t, room) {
  const free = new Uint8Array(N * N), solid = t.scenery.filter((o) => o.solid), r = Math.ceil(room / CELL);
  for (let i = 0; i < N * N; i++) {
    const [x, y] = mid(i), cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
    let ok = cx > r && cy > r && cx < GRID - r && cy < GRID - r;
    for (let b = -r; b <= r && ok; b++) for (let a = -r; a <= r; a++) { const s = t.surf[(cy + b) * GRID + cx + a]; if (PIT.has(s) || s === SURF.WALL) { ok = false; break; } }
    if (ok && solid.every((o) => Math.hypot(o.x - x, o.y - y) > o.r + room)) free[i] = 1;
  }
  return free;
}
/** Passi da ogni casella fino a `goal`, tra le caselle libere. */
function flood(free, goal) {
  const dist = new Int32Array(N * N).fill(-1);
  let edge = [goal]; dist[goal] = 0;
  while (edge.length) { const next = []; for (const i of edge) for (const d of [1, -1, N, -N, N + 1, N - 1, -N + 1, -N - 1]) { const j = i + d; if (free[j] && dist[j] < 0) { dist[j] = dist[i] + 1; next.push(j); } } edge = next; }
  return dist;
}
const race = (land, from, seed = 1) => createRace({ trackId: land, mode: MODE.ROAM, items: false, seed, rules: { roam: { land, at: from } }, players: [{ name: 'P', char: 'tigrato', body: 'bolide' }] });
const doorsFrom = (r) => r.track.portals.length;
/** Segue i passi fino alla meta; ritorna i secondi impiegati, o null se non arriva in tempo. */
function driveTo(r, dist, done, limit = 90, seen = null) {
  const k = r.karts[0];
  let stuck = 0;
  for (let i = 0; i < limit * TICK; i++) {
    if (done(k)) return i / TICK;
    let c = at(k.x, k.y);
    if (dist[c] < 0) { let best = 1e9, near = c; for (let b = -6; b <= 6; b++) for (let a = -6; a <= 6; a++) { const j = c + b * N + a; if (dist[j] >= 0 && a * a + b * b < best) { best = a * a + b * b; near = j; } } c = near; }
    for (let n = 0; n < 5; n++) for (const d of [1, -1, N, -N, N + 1, N - 1, -N + 1, -N - 1]) if (dist[c + d] >= 0 && dist[c + d] < dist[c]) { c += d; break; }
    const [x, y] = mid(c), turn = angleDiff(Math.atan2(y - k.y, x - k.x), k.ang), v = Math.hypot(k.vx, k.vy);
    // Muso contro qualcosa: si fa marcia indietro un momento, come farebbe chiunque.
    stuck = stuck > 0 ? stuck - 1 : v < 12 && i > 60 ? -(-stuck + 1) : 0;
    if (stuck < -30) stuck = 45;
    r.setInput(0, stuck > 0 ? { brake: true, steer: -Math.sign(turn) } : { accel: Math.abs(turn) < 1.1 || v < 90, brake: Math.abs(turn) > 1.4 && v > 120, steer: Math.max(-1, Math.min(1, turn * 2.2)) });
    r.step();
    if (seen) for (const e of r.events) if (e.type === 'portal' || e.type === 'door') seen.push(e.type === 'door' ? doorsFrom(r) + e.n : e.n);
  }
  return null;
}

for (const { id } of LANDS) {
  const t = getTrack(id);

  test(`${id}: ci sono tutte le prove della sua coppa, il boss, i cristalli e le porte giuste`, () => {
    const l = LANDS.find((q) => q.id === id), events = t.portals.flatMap((p) => p.events), want = [...CUPS.find((c) => c.id === l.cup).tracks.flatMap((q) => [`trofeo:${q}`, `reliquia:${q}`, `gettone:${q}`]), `rivale:${l.rival}`, `cristalli:${id}`];
    if (l === LANDS[0]) want.push(...GEMS.map((g) => `gemma:${g.id}`), `finale:${BOSS[3]}`, `rivincita:${BOSS[3]}`);
    assert.deepEqual([...events].sort(), want.sort());
    assert.deepEqual(t.doors.map((d) => d.to).sort(), LANDS.map((q) => q.id).filter((q) => q !== id).sort());
    for (const d of t.doors) assert.ok(LAND_DEFS[d.to].doors.some((b) => b.to === id), 'da ogni porta si può tornare');
    assert.equal(LAND_DEFS[id].name, l.name);
    assert.ok(![...TRACKS, ...ARENAS].some((q) => q.id === id));
  });

  test(`${id}: alberi e case non stanno sulla strada`, () => {
    const off = t.scenery.filter((o) => o.solid && t.strips.some(({ pts, hw }) => distToPolyline(pts.length > 1 ? pts : [pts[0], pts[0]], o.x, o.y) < hw + o.r - 6));
    assert.deepEqual(off.map((o) => `${o.kind} ${o.x},${o.y}`), []);
    for (const o of t.toys) assert.ok(!PIT.has(t.surf[Math.floor(o.y / CELL) * GRID + Math.floor(o.x / CELL)]), `${o.kind} ${o.x},${o.y} sta nel vuoto`);
  });

  test(`${id}: si raggiunge ogni varco guidando e davanti c'è posto per ripartire`, () => {
    const free = openCells(t, KART_R + 8), from = flood(free, at(t.spawn.x, t.spawn.y));
    t.gates.forEach((g, i) => {
      const s = at(g.stand.x, g.stand.y);
      assert.ok(from[s] >= 0, `${g.id ?? g.to}: nessuna strada`);
      const ret = race(id, g.stand), back = ret.karts[0];
      ret.step(); assert.equal(ret.rule.near[0], i, `${g.id ?? g.to}: al ritorno la scheda non ricompare`);
      assert.deepEqual([Math.round(back.x), Math.round(back.y)], [Math.round(g.stand.x), Math.round(g.stand.y)], `${g.id ?? g.to}: non si riparte da qui`);
      const r = race(id, null), time = driveTo(r, flood(free, s), () => r.rule.near[0] === i);
      assert.ok(time !== null, `${g.id ?? g.to}: non ci si arriva (fermo a ${Math.round(r.karts[0].x)}, ${Math.round(r.karts[0].y)})`);
      assert.ok(time < 45, `${g.id ?? g.to}: ${time} s sono troppi`);
    });
    for (let i = 0; i < t.gates.length; i++) for (let j = 0; j < i; j++) assert.ok(Math.hypot(t.gates[i].x - t.gates[j].x, t.gates[i].y - t.gates[j].y) > 120, 'varchi troppo vicini');
  });

  test(`${id}: chi va a un varco non è preso dagli altri, e lì gli basta fermarsi`, () => {
    const free = openCells(t, KART_R + 8), home = flood(free, at(t.spawn.x, t.spawn.y));
    t.gates.forEach((g, i) => {
      const name = g.id ?? g.to, seen = [], r = race(id, null);
      driveTo(r, flood(free, at(g.stand.x, g.stand.y)), () => r.rule.near[0] === i, 90, seen);
      assert.deepEqual(seen, [], `verso ${name}`);
      let n = 0, got = null;
      for (; n < 3 * TICK && got === null; n++) { const k = r.karts[0], v = Math.hypot(k.vx, k.vy); r.setInput(0, { brake: v > 20 }); r.step(); for (const e of r.events) if (e.type === 'portal' || e.type === 'door') got = e.type === 'door' ? doorsFrom(r) + e.n : e.n; }
      assert.equal(got, i, `${name}: fermarsi non basta`);
      assert.ok(n > 0.8 * TICK && n < 1.7 * TICK, `${name}: ${n / TICK} s`);
      // Di ritorno dalla prova: il varco tace e si riparte verso l'ingresso senza che nessun altro prenda.
      const b = race(id, g.stand), taken = [];
      for (let q = 0; q < 2 * TICK; q++) { b.step(); assert.ok(!b.events.some((e) => e.type === 'portal' || e.type === 'door'), `${name}: riprende chi torna`); }
      driveTo(b, home, (k) => Math.hypot(k.x - t.spawn.x, k.y - t.spawn.y) < 120, 90, taken);
      assert.deepEqual(taken, [], `da ${name}`);
    });
  });

  test(`${id}: da ogni lato si entra al primo colpo, e chi ci ripensa se ne va`, () => {
    const free = openCells(t, KART_R + 8);
    t.gates.forEach((g, i) => {
      for (let q = 0; q < 12; q++) {
        const a = (q / 12) * Math.PI * 2, d = Math.min(95, g.r - 10), x = g.x + Math.cos(a) * d, y = g.y + Math.sin(a) * d, where = `${g.id ?? g.to} da ${q * 30}°`;
        if (!free[at(x, y)] || Math.cos(a - g.ang) < -0.2) continue;
        const go = (input, v = 0) => {
          const r = race(id, null), k = r.karts[0], ang = a + Math.PI;
          Object.assign(k, { x, y, ang, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, speed: v });
          for (let n = 0; n < 3 * TICK; n++) { r.setInput(0, input); r.step(); for (const e of r.events) if (e.type === 'portal' || e.type === 'door') return e.type === 'door' ? doorsFrom(r) + e.n : e.n; }
          return null;
        };
        assert.equal(go({}), i, `${where}: fermarsi non basta`);
        assert.equal(go({ brake: true }, 160), i, `${where}: il freno tenuto non basta`);
        assert.equal(go({ accel: true }, 260), i, `${where}: ci si passa attraverso`);
        assert.equal(go({ brake: true }), null, `${where}: presi in retromarcia`);
      }
    });
  });

  test(`${id}: ovunque si finisca guidando a caso, si torna all'ingresso`, () => {
    const free = openCells(t, KART_R + 4), home = flood(free, at(t.spawn.x, t.spawn.y));
    for (let seed = 1; seed <= 8; seed++) {
      const r = race(id, null, seed), rng = new Rng(seed * 77);
      let input = {};
      for (let i = 0; i < 60 * TICK; i++) {
        if (i % 40 === 0) input = { accel: rng.next() < 0.9, brake: rng.next() < 0.06, steer: rng.range(-1, 1), drift: rng.next() < 0.25 };
        r.setInput(0, input); r.step();
      }
      const time = driveTo(r, home, (k) => Math.hypot(k.x - t.spawn.x, k.y - t.spawn.y) < 120 && k.respawnT === 0);
      assert.ok(time !== null, `seme ${seed}: bloccato a ${Math.round(r.karts[0].x)}, ${Math.round(r.karts[0].y)}`);
    }
  });

  test(`${id}: chi prende un volo arriva dall'altra parte`, () => {
    for (const g of t.ramps) {
      const r = race(id, { x: g.x - Math.cos(g.ang) * 240, y: g.y - Math.sin(g.ang) * 240, ang: g.ang }), k = r.karts[0];
      let fell = false, flew = false;
      for (let i = 0; i < 8 * TICK; i++) { r.setInput(0, { accel: true }); r.step(); flew ||= k.gliding || k.z > 30; fell ||= r.events.some((e) => e.type === 'fall'); if (flew && k.onGround && k.z < 1 && !fell) break; }
      assert.ok(flew && !fell, `rampa ${g.x}, ${g.y}: ${flew ? 'si cade' : 'non si decolla'} (${Math.round(k.x)}, ${Math.round(k.y)})`);
    }
  });
}
