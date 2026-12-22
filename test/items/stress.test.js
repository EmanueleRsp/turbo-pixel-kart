// Gare lunghe con uso casuale: nessuna eccezione, nessun NaN, nessuna entità persa, stesso seme = stesso stato.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ITEMS, ITEM_IDS, MODE } from '../../shared/constants.js';
import { Rng } from '../../shared/math.js';
import { MAX_ENTITIES } from '../../shared/sim/items/tuning.js';
import { spawn } from '../../shared/sim/items/spawn.js';
import { giveRandomItem } from '../../shared/sim/items.js';
import { arena, makeRace, run, setInput, stadium } from './helpers.js';

function finite(v, path) {
  if (typeof v === 'number') assert.ok(Number.isFinite(v), `non finito: ${path}`);
  else if (v && typeof v === 'object') for (const k in v) finite(v[k], `${path}.${k}`);
}
const STATE = ['tick', 'phase', 'karts', 'entities', 'nextEid', 'itemState', 'finishOrder'];
const save = (r) => JSON.stringify([r.rng.s, ...STATE.map((k) => r[k])]);
function load(r, text) {
  const [s, ...vals] = JSON.parse(text);
  r.rng.s = s;
  STATE.forEach((k, i) => { r[k] = vals[i]; });
}

/** Guida approssimativa e pulsante a caso, da un generatore separato da quello della gara. */
function drive(r, dice, everyItem) {
  for (const k of r.karts) {
    const old = r.inputs[k.idx] || {};
    let steer = dice.range(-0.4, 0.4);
    if (!r.track.arena) {
      const p = r.track.path[(k.seg + 8) % r.track.path.length], a = Math.atan2(p.y - k.y, p.x - k.x) - k.ang;
      steer += Math.max(-1, Math.min(1, Math.atan2(Math.sin(a), Math.cos(a)) * 2));
    } else steer = Math.sin(r.tick / 70 + k.idx);
    setInput(r, k.idx, {
      accel: dice.next() > 0.05, steer, item: dice.next() < 0.08 ? !old.item : old.item, aim: dice.int(3) - 1, drift: dice.next() < 0.01,
    });
    if (dice.next() < 0.01) {
      if (everyItem) { const id = dice.pick(ITEM_IDS), s = k.items[0] ? 1 : 0; if (!k.items[s] && !k.out) { giveRandomItem(r, k); if (k.items[s]) k.items[s] = { id, charges: { boomerang: 3, fuoco: 10, otto: 8 }[id] || ITEMS[id].charges }; } }
      else giveRandomItem(r, k);
    }
  }
}

function check(r) {
  assert.ok(r.entities.length <= MAX_ENTITIES, `entità ${r.entities.length}`);
  for (const e of r.entities) assert.ok(!e.dead && e.ttl > 0);
  for (const k of r.karts) {
    if (k.orbit) { assert.equal(k.orbit.n, k.items[0].charges); assert.ok(k.orbit.n > 0); }
    if (k.held) assert.equal(k.held.id, k.items[0].id);
    if (!k.items[0]) assert.equal(k.items[1], null, 'il secondo slot avanza sempre');
    for (const s of k.items) if (s) assert.ok(s.charges > 0 && ITEMS[s.id]);
  }
}

const WORLDS = [
  ['muri', () => ({ track: stadium() })],
  ['vuoto e buca', () => ({ track: stadium({ outside: 'void', gap: true }) })],
  ['battaglia', () => ({ track: arena(), mode: MODE.BATTLE, balloons: 500 })],
];
for (const [name, opts] of WORLDS) {
  test(`dieci minuti di caos: ${name}`, () => {
    const r = makeRace({ n: 12, seed: 99, cc: 200, ...opts() }), dice = new Rng(5), types = new Set();
    let peak = 0;
    for (let i = 0; i < 36000; i++) {
      drive(r, dice, true);
      r.step(); r.log.length = 0;
      check(r);
      peak = Math.max(peak, r.entities.length);
      for (const e of r.entities) types.add(e.type);
      if (i % 50 === 0) { finite(r.karts, 'karts'); finite(r.entities, 'entities'); finite(r.itemState, 'itemState'); }
    }
    assert.ok(types.size >= (name === 'battaglia' ? 8 : 9), [...types].join());
    // Senza più nessuno che usa oggetti, tutto si esaurisce da sé.
    for (const k of r.karts) { k.items = [null, null]; k.ghostT = 0; k.starT = 9999; setInput(r, k.idx, {}); }
    run(r, 3700);
    assert.equal(r.entities.length, 0);
    assert.ok(peak > 8, `picco ${peak}`);
    console.log(`# ${name}: picco di ${peak} entità`);
  });

  test(`determinismo e ripresa da istantanea: ${name}`, () => {
    const mk = () => makeRace({ n: 12, seed: 4, ...opts() });
    const a = mk(), b = mk(), da = new Rng(8), db = new Rng(8);
    const go = (r, d, n) => { for (let i = 0; i < n; i++) { drive(r, d, false); r.step(); } };
    go(a, da, 2500); go(b, db, 2500);
    assert.equal(save(a), save(b));
    const c = mk(), dc = new Rng(1); dc.s = da.s;
    load(c, save(a)); c.inputs = structuredClone(a.inputs);
    assert.equal(save(c), save(a));
    go(a, da, 1500); go(c, dc, 1500);
    assert.equal(save(c), save(a));
  });
}

test('con le probabilità vere non ci sono mai due dischi blu o due fulmini', () => {
  const r = makeRace({ n: 12, seed: 21 }), dice = new Rng(3);
  let blue = 0;
  for (let i = 0; i < 20000; i++) {
    drive(r, dice, false); r.step(); r.log.length = 0;
    for (const id of ['corona', 'fulmine']) {
      const n = r.karts.filter((k) => k.items.some((s) => s?.id === id)).length + r.entities.filter((e) => e.type === id).length;
      assert.ok(n <= 1, `${n} ${id}`);
      if (id === 'corona' && n) blue++;
    }
  }
  assert.ok(blue > 0);
});

test('costo: 12 kart e tante entità restano ben sotto il millisecondo a tick', () => {
  const r = makeRace({ n: 12, seed: 6 }), dice = new Rng(2);
  for (let i = 0; i < 2000; i++) { drive(r, dice, true); r.step(); r.log.length = 0; }
  const t = performance.now();
  for (let i = 0; i < 3000; i++) { drive(r, dice, true); r.step(); r.log.length = 0; }
  const ms = (performance.now() - t) / 3000;
  assert.ok(ms < 1, `${ms.toFixed(3)} ms`);
  console.log(`# ${ms.toFixed(3)} ms a tick`);
});

test('limite di entità: si sacrificano le bucce più vecchie, mai la corona', () => {
  const r = makeRace({ n: 1 });
  spawn(r, 'corona', { x: 1500, y: 1000, state: 'volo', p: 30, ox: 0, oy: 0 });
  for (let i = 0; i < MAX_ENTITIES + 30; i++) spawn(r, 'buccia', { x: 1200 + i * 10, y: 1050, state: 'terra' });
  r.step();
  assert.ok(r.entities.length <= MAX_ENTITIES);
  assert.equal(r.entities[0].type, 'corona');
  assert.ok(r.entities[1].eid > 25);
});
