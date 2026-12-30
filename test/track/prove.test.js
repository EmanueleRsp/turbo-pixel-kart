// Lettere, casse e cristalli delle prove: dove stanno, e che si prendano davvero in ogni stato della pista con la fisica vera.
import { IO } from '../own.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENAS, CELL, CRYSTALS, GRAVITY, GRID, LETTERS, MODE, NO_INPUT, PACE, SURF, TRACKS, WORLD } from '../../shared/constants.js';
import { getTrack, surfAt, trackStates } from '../../shared/track/index.js';
import { rampTo } from '../../shared/track/arena.js';
import { courseOf, lateral, projectOn } from '../../shared/sim/ai/course.js';
import { createRace } from '../../shared/sim/race.js';
import { runCrystals } from '../../tools/crystal-driver.mjs';
import { runTrial } from '../../tools/trial-driver.mjs';

const STOP = new Set([SURF.WALL, SURF.VOID, SURF.WATER, SURF.RAMP, SURF.GLIDE]), AROUND = [[0, 0], [18, 0], [-18, 0], [0, 18], [0, -18]];
const EASY = 45;       // scostamento minimo dalla traiettoria: oltre la portata di chi la segue senza pensarci
const cell = (x, y) => Math.floor(y / CELL) * GRID + Math.floor(x / CELL);
const free = (t, p) => AROUND.every(([dx, dy]) => !STOP.has(surfAt(t, p.x + dx, p.y + dy))) && t.scenery.every((o) => !o.solid || Math.hypot(o.x - p.x, o.y - p.y) > o.r + 20);
const apart = (list) => Math.min(...list.flatMap((a, i) => list.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.y - b.y))));

for (const { id } of TRACKS) test(`${id}: tre lettere e le casse, ferme al loro posto nei tre stati e fuori dalla traiettoria facile`, () => {
  const states = trackStates(id), [base] = states;
  assert.deepEqual(base.letters.map((l) => l.ch), LETTERS);
  assert.ok(base.crates.length >= 16 && base.crates.length <= 20, `${base.crates.length} casse`);
  assert.deepEqual([...new Set(base.crates.map((c) => c.s))].sort(), [1, 2, 3]);
  assert.ok(apart(base.crates) > 100, `due casse a ${Math.round(apart(base.crates))}`);
  const along = base.letters.map((l) => base.along[cell(l.x, l.y)] / base.length);
  assert.ok(along[1] - along[0] > 0.15 && along[2] - along[1] > 0.15, `lettere sparse lungo il giro, nell'ordine: ${along.map((v) => v.toFixed(2))}`);
  for (const t of new Set(states)) {
    assert.deepEqual(t.letters, base.letters); assert.deepEqual(t.crates, base.crates);
    const [road] = courseOf(t).rails;
    for (const [what, p] of [...t.letters.map((l) => [l.ch, l]), ...t.crates.map((c, i) => [`cassa ${i}`, c])]) {
      const at = `${what} in ${p.x},${p.y}, stato ${t.state}`;
      assert.ok(t.edge[cell(p.x, p.y)] > 0 || t.along[cell(p.x, p.y)] > 0, `${at}: fuori da strada e scorciatoie`);
      assert.ok(free(t, p), `${at}: su un muro, un vuoto o una rampa`);
      const i = projectOn(road, p.x, p.y), d = lateral(road, i, p.x, p.y), off = Math.hypot(p.x - road.x[i], p.y - road.y[i]) > t.path[i].hw;
      assert.ok(off || Math.abs(d - road.dl[i]) >= EASY, `${at}: a ${Math.round(Math.abs(d - road.dl[i]))} dalla traiettoria`);
    }
  }
  const mirror = getTrack(id, { mirror: true });
  assert.deepEqual(mirror.letters.map((l) => [WORLD - l.x, l.y, l.ch]), base.letters.map((l) => [l.x, l.y, l.ch]));
  assert.deepEqual(mirror.crates.map((c) => c.s), base.crates.map((c) => c.s));
});

for (const { id } of TRACKS) test(`${id}: in ogni stato una persona simulata prende tutte le lettere e rompe tutte le casse`, () => {
  for (const t of new Set(trackStates(id))) for (const rules of [{ letters: true }, { crates: true }]) {
    let missing = null;
    for (let seed = 1; seed <= 20 && missing?.length !== 0; seed++) {
      const { done } = runTrial({ track: id, rules, seed, skill: 0.95, states: [t, t, t] });
      missing = done.map((d, i) => (d ? -1 : i)).filter((i) => i >= 0 && (!missing || missing.includes(i)));
    }
    assert.deepEqual(missing, [], `stato ${t.state}, ${Object.keys(rules)[0]}`);
  }
});

const AWAY = 120, AHEAD = 220;     // da una partenza o da un rientro: quanto stanno lontane le casse, e quanta strada libera c'è davanti
const DEADLY = new Set([SURF.VOID, SURF.WATER]);
/** Partenze, più i posti in cui si torna davvero cadendo in ogni punto pericoloso dell'arena. */
function spawns(t) {
  const list = new Map(t.starts.map((s) => [`${s.x},${s.y}`, s]));
  for (let y = 8; y < WORLD; y += 16) for (let x = 8; x < WORLD; x += 16) if (DEADLY.has(surfAt(t, x, y))) { const p = t.respawnAt(0, x, y); list.set(`${p.x},${p.y}`, p); }
  return [...list.values()];
}
for (const { id } of ARENAS) test(`${id}: venti cristalli distanti tra loro; casse lontane da partenze e rientri, mai sopra a qualcosa`, () => {
  const t = getTrack(id), crates = [...t.tnt, ...t.unstable], from = spawns(t);
  assert.equal(t.crystals.length, CRYSTALS); assert.ok(apart(t.crystals) > 150);
  for (const p of t.crystals) {
    if (!p.z) assert.ok(free(t, p) && t.edge[cell(p.x, p.y)] > 0, `${p.x},${p.y}`);
    else { const r = rampTo(t, p); assert.ok(r, `${p.x},${p.y}: nessuna rampa ci porta`); assert.ok(p.z > 15 && p.z < (r.power / PACE) ** 2 / (2 * GRAVITY), `${p.x},${p.y}: quota ${p.z}`); }
  }
  for (const c of [...crates, ...t.gifts]) assert.ok(free(t, c) && t.edge[cell(c.x, c.y)] > 14, `cassa in ${c.x},${c.y}`);
  for (const g of t.gifts) assert.ok(['peperone', 'bomba'].includes(g.item));
  for (const c of crates) {
    assert.ok(t.crystals.every((p) => p.z || Math.hypot(p.x - c.x, p.y - c.y) > 45), `cassa sul cristallo in ${c.x},${c.y}`);
    for (const s of from) {
      const dx = c.x - s.x, dy = c.y - s.y, f = dx * Math.cos(s.ang) + dy * Math.sin(s.ang), l = Math.abs(dy * Math.cos(s.ang) - dx * Math.sin(s.ang));
      assert.ok(Math.hypot(dx, dy) >= AWAY && !(f > 0 && f < AHEAD && l < 40), `cassa ${c.x},${c.y} a ridosso di ${s.x},${s.y}`);
    }
  }
});

test('darsena: con la scatola del turbo davanti alla rampa larga si prende il cristallo e si arriva di là, a ogni cilindrata', () => {
  const t = getTrack('darsena');
  for (const cc of [50, 100, 150]) for (const side of [0, 1]) {
    const p = t.crystals[side], r = rampTo(t, p), dir = Math.cos(r.ang), g = t.gifts.find((q) => q.item === 'peperone' && Math.abs(q.x - r.x) < 160);
    assert.ok(g && Math.abs(g.y - r.y) < 20, 'la scatola sta sulla rincorsa');
    let ok = 0;
    for (let wait = 0; wait < 420; wait += 60) {     // la medusa va e viene: si salta quando non c'è
      const race = createRace({ trackId: 'darsena', mode: MODE.CRYSTALS, cc, seed: 1, items: false, rules: { crystals: { seconds: 60 } }, players: [{ id: 'g1', name: 'P', char: IO, body: 'classico' }] }), [k] = race.karts;
      while (race.phase !== 'racing' || race.tick - race.goTick < wait) race.step();
      Object.assign(k, { x: g.x - dir * 50, y: g.y, z: 0, ang: r.ang, vx: 0, vy: 0, speed: 0 });
      let fell = false;
      for (let i = 0; i < 150; i++) { race.setInput(0, { ...NO_INPUT, accel: true, item: !!k.items[0] && i % 4 === 0 }); race.step(); fell ||= race.events.some((e) => e.type === 'fall'); }
      if (race.rule.got[side] && !fell) ok++;
    }
    assert.ok(ok >= 4, `${cc}cc, cristallo ${side}: ${ok} su 7`);
  }
});

test('cristalli: più si va avanti, più casse; nella prima arena niente instabili', () => {
  const [a, b, c] = ARENAS.map(({ id }) => getTrack(id)), air = (t) => t.crystals.filter((p) => p.z).length;
  assert.equal(a.unstable.length, 0); assert.ok(b.unstable.length && c.unstable.length);
  assert.ok(a.tnt.length > 0 && a.tnt.length < b.tnt.length); assert.ok(b.tnt.length + b.unstable.length <= c.tnt.length + c.unstable.length);
  for (const t of [a, b, c]) assert.ok(air(t) >= 3);
});

for (const { id } of ARENAS) test(`${id}: i cristalli si prendono tutti anche senza oggetti`, () => {
  for (const cc of [50, 100, 150]) assert.equal(runCrystals({ track: id, cc, seconds: 240, barren: true }).left, 0, `${cc}cc`);
  const mirror = getTrack(id, { mirror: true }), t = getTrack(id);
  for (const key of ['crystals', 'tnt', 'unstable', 'gifts']) assert.deepEqual(mirror[key].map((p) => ({ ...p, x: WORLD - p.x })), t[key]);
});
