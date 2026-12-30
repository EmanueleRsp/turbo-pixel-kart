import { LEGGERO, PESANTE } from '../own.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { CELL, GRID, SURF } from '../../shared/constants.js';
import { Rng } from '../../shared/math.js';
import { applyBoost } from '../../shared/sim/kart.js';
import { GAS, ctl, loopTrack, makeRace, openField, paintSegment, place, player, stadium, toGo, wallDepth } from './helpers.js';

const step = (r, n, fn = () => GAS) => { const e = []; for (let i = 0; i < n; i++) { r.karts.forEach((k) => r.setInput(k.idx, fn(k, i))); r.step(); e.push(...r.events); } return e; };

/** Recinto con dentro muri sottili in ogni direzione, angoli acuti, una fessura e pali solidi. */
function cage() {
  const t = openField();
  for (const s of [[1500, 1500, 2600, 1500], [2600, 1500, 2600, 2600], [2600, 2600, 1500, 2600], [1500, 2600, 1500, 1500],
    [1700, 1700, 2100, 1900], [2100, 1900, 1750, 2050], [2300, 1600, 2340, 2300], [1600, 2300, 2000, 2350], [2000, 2374, 1650, 2480], [2440, 2350, 2590, 2500]]) paintSegment(t, ...s, 4, SURF.WALL);
  t.scenery.push({ kind: 'albero', x: 2200, y: 2400, scale: 1, solid: true, r: 14 }, { kind: 'albero', x: 2230, y: 1750, scale: 1, solid: true, r: 20 });
  return t;
}

test('comandi a caso a 200cc col turbo: nessun muro attraversato né penetrato, nessuno incastrato', () => {
  const t = cage();
  for (let seed = 1; seed <= 6; seed++) {
    const r = toGo(makeRace(t, { cc: 200, n: 8, seed })), rng = new Rng(seed * 97), cmd = r.karts.map(() => ctl());
    r.karts.forEach((k, i) => place(k, 1560 + (i % 4) * 40, 1560 + (i >> 2) * 40, rng.range(-3, 3)));
    const still = r.karts.map(() => 0);
    let worst = 0;
    for (let n = 0; n < 6000; n++) {
      r.karts.forEach((k, i) => {
        if (n % 25 === 0) cmd[i] = ctl({ steer: rng.range(-1, 1), accel: rng.next() < 0.9, brake: rng.next() < 0.12, drift: rng.next() < 0.4 });
        if (n % 60 === 0) applyBoost(r, k, 'pepper');
        // Chi si è infilato in una punta deve poterne uscire con la sola retromarcia.
        r.setInput(i, still[i] > 60 ? ctl({ brake: true }) : cmd[i]);
      });
      r.step();
      for (const k of r.karts) {
        assert.ok(k.x > 1500 && k.x < 2600 && k.y > 1500 && k.y < 2600, `uscito dal recinto: ${k.x},${k.y}`);
        assert.notEqual(t.surf[Math.floor(k.y / CELL) * GRID + Math.floor(k.x / CELL)], SURF.WALL);
        worst = Math.max(worst, wallDepth(t, k));
        still[k.idx] = Math.hypot(k.vx, k.vy) < 3 ? still[k.idx] + 1 : 0;
        assert.ok(still[k.idx] < 120, `incastrato in ${k.x},${k.y}`);
      }
    }
    assert.ok(worst <= 3, `penetrazione ${worst}`);
  }
});

test('la perdita di velocità cresce con l’angolo e di fronte si rimbalza', () => {
  const t = openField(); paintSegment(t, 1000, 2000, 3000, 2000, 6, SURF.WALL);
  const after = (deg) => {
    const r = toGo(makeRace(t, { cc: 150 })), k = r.karts[0], a = (deg * Math.PI) / 180;
    place(k, 2000 - Math.cos(a) * 90, 1976 - Math.sin(a) * 90, a, 350);
    const e = step(r, Math.ceil(90 / 350 * 60) + 3, () => ctl({}));
    return { v: Math.hypot(k.vx, k.vy), vy: k.vy, hits: e.filter((x) => x.type === 'wall') };
  };
  const g = after(12), m = after(45), h = after(90);
  assert.ok(g.v > m.v && m.v > h.v, `${g.v} ${m.v} ${h.v}`);
  assert.ok(g.v > 170, 'di striscio si perde poco');
  assert.ok(h.vy < 0 && h.hits.length >= 1 && h.hits[0].pow > 0.8);
});

test('muro diagonale: scivola via senza impuntarsi', () => {
  const t = openField(); paintSegment(t, 1000, 1000, 3000, 2300, 6, SURF.WALL);
  const r = toGo(makeRace(t, { cc: 150 })), k = r.karts[0], a = Math.atan2(1300, 2000);
  place(k, 1500, 1260, a + 0.25, 350);
  let slowest = 999;
  step(r, 150, () => { slowest = Math.min(slowest, Math.hypot(k.vx, k.vy)); return ctl({ accel: true, steer: 0.4 }); });
  assert.ok(slowest > 200, `minima ${slowest}`);
});

test('urto tra kart: il pesante sposta il leggero, la quantità di moto non cresce dal nulla', () => {
  const r = toGo(makeRace(openField(), { cc: 150, players: [player(0, { char: PESANTE, body: 'carro' }), player(1, { char: LEGGERO, body: 'bolla' })] }));
  const [a, b] = r.karts;
  place(a, 2000, 2000, 0.6, 300); place(b, 2000, 2034, -0.6, 300);
  const e = step(r, 6);
  assert.ok(e.some((x) => x.type === 'bump' && x.k === 0 && x.k2 === 1 && x.pow > 0));
  assert.ok(Math.abs(b.vy) > Math.abs(a.vy) || b.y - 2034 > 2000 - a.y);
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 26);
});

test('in antigravità l’urto dà il turbo a entrambi', () => {
  const r = toGo(makeRace(openField(SURF.ANTIGRAV), { cc: 150, n: 2 })), [a, b] = r.karts;
  place(a, 2000, 2000, 0.3, 300); place(b, 2000, 2040, -0.3, 300);
  const e = step(r, 20);
  assert.equal(e.filter((x) => x.type === 'antigravBoost').length, 1);
  assert.deepEqual(e.filter((x) => x.type === 'boost').map((x) => x.kind), ['spin', 'spin']);
});

test('scia: dopo circa 1,2 s dietro un kart arriva il turbo', () => {
  const r = toGo(makeRace(openField(), { cc: 150, n: 2 })), [a, b] = r.karts;
  place(a, 1000, 2000, 0, 354); place(b, 1090, 2000, 0, 354);
  let at = -1;
  for (let i = 0; i < 150 && at < 0; i++) { step(r, 1); if (r.events.some((x) => x.type === 'slipstream' && x.k === 0)) at = i; }
  assert.ok(at >= 65 && at <= 85, `tick ${at}`);
  assert.equal(b.boostT, 0);
  const s = toGo(makeRace(openField(), { cc: 150, n: 2 }));
  place(s.karts[0], 1000, 2000, 0, 354); place(s.karts[1], 1090, 2060, 0, 354);
  assert.ok(!step(s, 150).some((x) => x.type === 'slipstream'), 'di lato niente scia');
});

test('un kart rimpicciolito viene schiacciato da chi lo tocca', () => {
  const r = toGo(makeRace(openField(), { cc: 150, n: 2 })), [a, b] = r.karts;
  place(a, 2000, 2000, 0, 300); place(b, 2030, 2000, 0, 100); b.shrinkT = 300;
  const e = step(r, 10);
  assert.ok(e.some((x) => x.type === 'itemHit' && x.k === 1 && x.by === 0 && x.kind === 'squash'));
  assert.ok(b.squashT > 0 && a.spinT === 0);
});

test('kart spinti contro un muro dal gruppo non lo attraversano', () => {
  const t = loopTrack(stadium(1200, 260), { hw: 60, wall: 4 });
  const r = toGo(makeRace(t, { cc: 200, n: 12 })), rng = new Rng(5);
  let worst = 0;
  for (let n = 0; n < 4000; n++) {
    step(r, 1, (k) => ctl({ accel: true, steer: Math.max(-1, Math.min(1, Math.atan2(Math.sin(t.path[(k.seg + 6) % t.path.length].ang - k.ang), Math.cos(t.path[(k.seg + 6) % t.path.length].ang - k.ang)) * 3 + rng.range(-0.8, 0.8))) }));
    for (const k of r.karts) worst = Math.max(worst, wallDepth(t, k));
  }
  assert.ok(worst <= 3, `penetrazione ${worst}`);
});

test('col gas premuto si scivola attorno a un tronco, ma tra due tronchi vicini ci si ferma invece di vibrare', () => {
  const run = (trees) => {
    const t = openField();
    for (const [x, y] of trees) t.scenery.push({ kind: 'albero', x, y, scale: 1, solid: true, r: 16 });
    const r = toGo(makeRace(t, { cc: 100 })), k = r.karts[0];
    let quick = 0;
    place(k, 1900, 2000, 0, 60);
    step(r, 150, (_, i) => { if (i > 90) quick = Math.max(quick, Math.hypot(k.vx, k.vy)); return GAS; });
    return { x: k.x, quick };
  };
  assert.ok(run([[2000, 2000]]).x > 2016);
  const wedge = run([[2000, 1972], [2000, 2028]]);
  assert.ok(wedge.x > 1980 && wedge.x < 2000 && wedge.quick < 20, `${wedge.x}, ${wedge.quick}`);
});
