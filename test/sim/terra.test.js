// Una terra di prova: costruzione, giro libero, varchi e birilli.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { GRID, MODE, PHASE, SURF, TICK } from '../../shared/constants.js';
import { createRace } from '../../shared/sim/race.js';
import { getTrack } from '../../shared/track/index.js';
import { LAND_DEFS } from '../../shared/track/defs/lands.js';
import { RING, hush, toyFlight } from '../../shared/sim/rules/roam.js';

const ID = 'terraprova';
const square = (x0, y0, x1, y1) => [[x0, y0], [(x0 + x1) / 2, y0], [x1, y0], [x1, (y0 + y1) / 2], [x1, y1], [(x0 + x1) / 2, y1], [x0, y1], [x0, (y0 + y1) / 2]];
before(() => {
  LAND_DEFS[ID] = {
    name: 'Terra di prova', theme: 'prato', outline: square(1200, 1200, 2900, 2900), rim: { tex: 'fence', h: 26 },
    roads: [{ pts: [[1500, 2050], [2600, 2050]], hw: 60 }, { circle: [2050, 2050, 180] }],
    terrain: [{ circle: [2050, 1500, 120], surf: SURF.WATER }],
    regions: [{ id: 'neve', theme: 'ghiaccio', mood: 'notte', circle: [2500, 2500, 260] }],
    groves: [{ kinds: ['albero'], n: 30, solid: true }],
    portals: [{ id: 'uno', kind: 'pista', at: [1500, 2050, 0], nook: 'fence' }],
    doors: [{ to: 'altrove', at: [2600, 2050, Math.PI] }],
    spawn: [2050, 2150, -Math.PI / 2], toys: [{ kind: 'cono', at: [[2050, 1960]] }],
  };
});
after(() => { delete LAND_DEFS[ID]; });
const roam = (at, n = 1, extra = {}) => createRace({ trackId: ID, mode: MODE.ROAM, items: false, rules: { roam: { land: ID, at } }, players: Array.from({ length: n }, (_, i) => ({ name: `P${i}`, char: 'x', body: 'x' })), ...extra });
const drive = (race, ticks, input) => { const out = []; for (let i = 0; i < ticks; i++) { race.karts.forEach((k) => race.setInput(k.idx, typeof input === 'function' ? input(k, i) : input)); race.step(); out.push(...race.events); } return out; };

test('una terra è un\'arena con zone, varchi e punti di rientro sulle strade', () => {
  const t = getTrack(ID);
  assert.ok(t.arena && t.land);
  assert.equal(t.gates.length, 2);
  assert.ok(t.region[Math.floor(2500 / 4) * GRID + Math.floor(2500 / 4)] === 1, 'zona');
  assert.ok(t.edge[Math.floor(2050 / 4) * GRID + Math.floor(1300 / 4)] === 0, 'sul prato non c\'è riga di bordo');
  assert.ok(t.starts.length >= 1);
  for (const s of t.starts) assert.equal(t.surf[Math.floor(s.y / 4) * GRID + Math.floor(s.x / 4)], SURF.ROAD);
  const trees = t.scenery.filter((o) => o.kind === 'albero');
  assert.ok(trees.length > 5, `${trees.length} alberi`);
  for (const o of trees) for (const g of t.gates) assert.ok(Math.hypot(g.x - o.x, g.y - o.y) > 100);
});

test('si parte subito, dal punto chiesto, e non finisce mai', () => {
  const r = roam({ x: 1700, y: 2050, ang: 0 });
  assert.equal(r.phase, PHASE.RACING);
  assert.equal(r.karts[0].x, 1700);
  drive(r, 30, { accel: true });
  assert.ok(r.karts[0].x > 1710);
  drive(r, 20 * TICK, {});
  assert.equal(r.isOver(), false);
});

test('un punto salvato che non va bene porta all\'ingresso', () => {
  for (const at of [{ x: 2050, y: 1500, ang: 0 }, { x: 100, y: 100, ang: 0 }, { x: -50, y: 9000, ang: 0 }]) {
    const k = roam(at).karts[0];
    assert.deepEqual([k.x, k.y], [2050, 2150]);
  }
});

test('vicino a un varco il pulsante lo apre, altrove suona il clacson', () => {
  const r = roam({ x: 1560, y: 2050, ang: 0 });
  drive(r, 2, {});
  assert.equal(r.rule.near[0], 0);
  const seen = drive(r, 3, (k, i) => ({ item: i > 0 })).map((e) => e.type);
  assert.deepEqual(seen.filter((t) => t === 'portal' || t === 'honk'), ['portal']);
  const far = roam({ x: 2050, y: 2050, ang: 0 });
  assert.deepEqual(drive(far, 3, (k, i) => ({ item: i > 0 })).map((e) => e.type).filter((t) => t === 'portal' || t === 'honk'), ['honk']);
  const door = roam({ x: 2560, y: 2050, ang: 0 });
  assert.deepEqual(drive(door, 3, (k, i) => ({ item: i > 0 })).filter((e) => e.type === 'door').map((e) => [e.k, e.n]), [[0, 0]]);
});

test('chi torna con il pulsante ancora premuto non riapre il varco', () => {
  assert.ok(!drive(roam({ x: 1560, y: 2050, ang: 0 }), 20, { item: true }).some((e) => e.type === 'portal'));
});

const opened = (events) => events.filter((e) => e.type === 'portal' || e.type === 'door').map((e) => [e.type, e.k, e.n]);
/** Arriva in fondo da lontano: chi parte già davanti a un varco lo trova spento. */
const arrive = (x, n = 1, extra = {}) => {
  const r = createRace({ trackId: ID, mode: MODE.ROAM, items: false, rules: { roam: { land: ID, at: { x: 1900, y: 2050, ang: Math.PI }, ...extra } }, players: Array.from({ length: n }, (_, i) => ({ name: `P${i}`, char: 'x', body: 'x' })) });
  Object.assign(r.karts[0], { x, y: 2050 });
  return r;
};

test('chi si ferma davanti a un varco carica l\'anello e viene preso una volta sola', () => {
  const r = arrive(1580);
  let n = 0;
  while (!opened(r.events).length && n < 3 * TICK) { r.step(); n++; }
  assert.ok(n >= 0.8 * TICK && n <= 1.5 * TICK, `${n / TICK} s`);
  assert.deepEqual(opened(r.events), [['portal', 0, 0]]);
  assert.deepEqual(opened(drive(r, 10 * TICK, {})), [], 'chiusa la scelta, il varco non riprende nessuno');
  assert.equal(r.rule.ring[0], 0);
  // Il tasto apre anche un varco spento.
  assert.equal(opened(drive(r, 2, (k, i) => ({ item: i > 0 }))).length, 1);
  // Ci si allontana, si torna: si riaccende.
  r.karts[0].x = 1900; drive(r, 2, {}); r.karts[0].x = 1580;
  assert.equal(opened(drive(r, 2 * TICK, {})).length, 1);
});

test('chi torna da una prova trova il varco spento finché non se ne allontana', () => {
  const r = roam({ ...getTrack(ID).portals[0].stand });
  assert.deepEqual(opened(drive(r, 5 * TICK, {})), []);
  r.karts[0].x = 1500 + RING.away + 5; r.step(); r.karts[0].x = 1590;
  assert.equal(opened(drive(r, 2 * TICK, {})).length, 1);
});

test('allontanarsi annulla l\'anello e il suono lo segue', () => {
  const r = arrive(1580), beats = drive(r, 45, {}).filter((e) => e.type === 'ring').map((e) => e.s);
  assert.deepEqual(beats, [0, 1, 2, 3]);
  assert.ok(r.rule.ring[0] > 0.6);
  r.karts[0].x = 1800;
  assert.deepEqual(opened(drive(r, 30, {})), []);
  assert.equal(r.rule.ring[0], 0);
});

/** Passa davanti al varco a `v`, alla distanza `far`, senza cambiare andatura. Ritorna l'anello più pieno, 1 se si è stati presi. */
function pass(v, far) {
  const r = arrive(1900), k = r.karts[0];
  let top = 0;
  for (let y = -200; y < 200; y += v / TICK) { Object.assign(k, { x: 1500 + far, y: 2050 + y, ang: Math.PI / 2, vx: 0, vy: v }); r.step(); top = Math.max(top, r.rule.ring[0], opened(r.events).length); }
  return top;
}
test('chi passa davanti senza rallentare non viene preso, chi rallenta sì', () => {
  for (const far of [50, 60, 80, 100]) for (const v of [160, 220, 300]) assert.ok(pass(v, far) < 0.3, `${v} a ${far}: ${pass(v, far)}`);
  assert.equal(pass(70, 70), 1);
});

test('chi ci guida dentro a tutto gas viene preso anche se non è al centro', () => {
  for (const [i, x, dir] of [[0, 1760, Math.PI], [1, 2340, 0]]) for (const off of [-35, 0, 35]) {
    const r = arrive(1900), k = r.karts[0];
    Object.assign(k, { x, y: 2050 + off, ang: dir, vx: Math.cos(dir) * 260, vy: 0 });
    let n = 0;
    while (!opened(r.events).length && n++ < 4 * TICK) { r.setInput(0, { accel: true }); r.step(); }
    assert.deepEqual(opened(r.events), [[i ? 'door' : 'portal', 0, 0]], `varco ${i}, scarto ${off}`);
  }
});

/** Davanti a un varco a (dx, dy) dal suo centro, col muso verso `ang` e a `v`: si tengono premuti `input`. Ritorna i tick che ci vogliono, o null. */
function hold(dx, dy, ang, v, input, secs = 3) {
  const r = arrive(1900), k = r.karts[0];
  Object.assign(k, { x: 1500 + dx, y: 2050 + dy, ang, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, speed: v });
  for (let n = 1; n <= secs * TICK; n++) { r.setInput(0, typeof input === 'function' ? input(n) : input); r.step(); if (opened(r.events).length) return n; }
  return null;
}
test('un varco prende da ogni lato, a chi si ferma e a chi ci va dentro', () => {
  for (let q = 0; q < 8; q++) {
    const a = (q / 8) * Math.PI * 2, x = Math.cos(a) * 85, y = Math.sin(a) * 85;
    assert.ok(hold(x, y, a + Math.PI, 0, {}) <= 1.5 * TICK, `fermo a ${q * 45}°`);
    assert.ok(hold(x, y, a + Math.PI, 250, { accel: true }) <= 1.6 * TICK, `dentro da ${q * 45}°`);
  }
});

test('il freno con cui ci si ferma trattiene lì davanti; ripreso, o sterzando, fa retromarcia e il varco lascia andare', () => {
  assert.ok(hold(95, 0, Math.PI, 150, { brake: true }) <= 1.8 * TICK);
  assert.equal(hold(70, 0, Math.PI, 0, { brake: true }), null);
  assert.equal(hold(95, 0, Math.PI, 150, (n) => ({ brake: true, steer: n > 25 ? 1 : 0 })), null);
});

test('chi cerca di andarsene non viene preso, nemmeno se è lento', () => {
  assert.equal(hold(60, 0, 0, 0, { accel: true }), null, 'gas col muso in fuori');
  assert.equal(hold(70, 0, Math.PI, 100, { accel: true, steer: 1 }), null, 'gira lì davanti e riparte');
  assert.equal(hold(40, 0, Math.PI - 0.4, 60, { accel: true, steer: -1 }), null, 'già dentro la bocca, ma sterza via');
  // Contro qualcosa di fianco al varco: il kart è fermo, il gas no.
  const r = arrive(1900), k = r.karts[0];
  for (let n = 0; n < 4 * TICK; n++) { Object.assign(k, { x: 1570, y: 2110, ang: Math.PI / 2, vx: 0, vy: 0 }); r.setInput(0, { accel: true }); r.step(); assert.equal(r.rule.ring[0], 0); }
});

test('dopo una pausa il varco lì davanti è spento, gli altri no', () => {
  const r = arrive(1580); drive(r, 50, {});
  assert.ok(r.rule.ring[0] > 0.7);
  hush(r);
  assert.deepEqual([r.rule.ring[0], r.rule.spent[0]], [0, [true, false]]);
  assert.deepEqual(opened(drive(r, 5 * TICK, {})), []);
});

test('un varco chiuso non tira, ma col tasto risponde', () => {
  const r = arrive(1580, 1, { shut: [0] });
  assert.deepEqual(drive(r, 5 * TICK, {}).filter((e) => e.type === 'ring' || e.type === 'portal'), []);
  assert.equal(r.rule.near[0], 0, 'la scheda dice perché');
  assert.equal(opened(drive(r, 2, (k, i) => ({ item: i > 0 }))).length, 1);
});

test('un cono travolto vola e poi torna al suo posto', () => {
  const r = roam({ x: 2050, y: 2060, ang: -Math.PI / 2 });
  assert.equal(drive(r, 60, { accel: true }).filter((e) => e.type === 'toy').length, 1);
  assert.ok(r.rule.toys[0]);
  drive(r, 60, { accel: true });
  r.karts[0].x = 1400; r.karts[0].y = 2700; r.karts[0].vx = r.karts[0].vy = 0;
  drive(r, 8 * TICK, {});
  assert.equal(r.rule.toys[0], null);
  assert.equal(toyFlight({ x: 0, y: 0 }, { vx: 100, vy: 0 }, 2), null);
  for (let t = 0; t < 1.5; t += 0.05) assert.ok(toyFlight({ x: 0, y: 0 }, { vx: 100, vy: 0 }, t).z >= 0);
});

test('stessi comandi danno lo stesso giro', () => {
  const go = () => { const r = roam({ x: 1800, y: 2050, ang: 0 }); drive(r, 200, (k, i) => ({ accel: true, steer: Math.sin(i / 20) })); return JSON.stringify(r.snapshot()); };
  assert.equal(go(), go());
});
