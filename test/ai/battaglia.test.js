// I bot in battaglia: si cercano, si colpiscono, girano per l'arena e la partita finisce.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ARENAS, MODE, TICK } from '../../shared/constants.js';
import { watch } from '../../shared/sim/ai/sight.js';
import { makeRace, run, toGo } from './helpers.js';

for (const { id } of ARENAS) for (const n of [2, 4, 12]) test(`${id}, ${n} kart: la battaglia si conclude e nessuno resta contro un muro`, () => {
  const race = makeRace({ track: id, mode: MODE.BATTLE, cc: 100, n, seed: 9, skill: 0.6 });
  const still = race.karts.map(() => 0), away = race.karts.map((k) => ({ x: k.x, y: k.y, t: 0 }));
  let longest = 0, parked = 0, hits = 0;
  run(race, 260 * TICK, () => {
    hits += race.events.filter((e) => e.type === 'itemHit').length;
    if (race.phase !== 'racing') return;
    for (const k of race.karts) {
      if (k.out || k.spinT || k.respawnT || k.stallT) { still[k.idx] = 0; away[k.idx].t = race.tick; continue; }
      still[k.idx] = Math.abs(k.speed) < 25 ? still[k.idx] + 1 : 0;
      longest = Math.max(longest, still[k.idx] / TICK);
      const a = away[k.idx];
      if (Math.hypot(k.x - a.x, k.y - a.y) > 60) Object.assign(a, { x: k.x, y: k.y, t: race.tick });
      parked = Math.max(parked, (race.tick - Math.max(a.t, race.goTick)) / TICK);
    }
  });
  assert.ok(race.isOver());
  assert.ok(hits >= n, `${hits} colpi`);
  // Due bot che si spingono restano a lungo nello stesso punto: su 990 battaglie il peggiore ci sta 6,8 s, ma mai fermo.
  assert.ok(longest < 4, `fermo ${longest} s`);
  assert.ok(parked < 7, `nello stesso punto per ${parked} s`);
});

test('la stessa battaglia finisce allo stesso modo, qualunque gara si sia corsa prima', () => {
  const fight = () => run(makeRace({ track: 'darsena', mode: MODE.BATTLE, cc: 100, seed: 9 }), 60 * TICK).karts.map((k) => [k.x, k.y, k.balloons]), alone = fight();
  for (const ticks of [300, 420, 540, 660]) { run(makeRace({ track: 'laguna', seed: 3 }), ticks); assert.deepEqual(fight(), alone, `dopo ${ticks} tick di gara`); }
});

test('chi ha pochi palloncini e niente in mano si tiene lontano dai rivali', () => {
  const moods = new Set();
  for (let seed = 1; seed <= 4; seed++) run(makeRace({ track: ARENAS[0].id, mode: MODE.BATTLE, cc: 100, n: 6, seed }), 90 * TICK, (r) => { for (const k of r.karts) if (!k.out) moods.add(k.ai.mood); });
  for (const m of ['caccia', 'fuga', 'raccolta']) assert.ok(moods.has(m), `mai in ${m}: ${[...moods]}`);
});

/** Due bot faccia a faccia nel cortile, col primo che ha già scelto il secondo; `arm`: che cosa tiene in mano il primo. */
function faceOff({ gap = 260, arm = 'boomerang', n = 2, skill = 0.9 } = {}) {
  const r = toGo(makeRace({ track: ARENAS[0].id, mode: MODE.BATTLE, cc: 100, n, seed: 3, skill })), [a, b] = r.karts;
  run(r, 2); const q = r.track.nodes.find((p) => r.track.nodes.some((o) => o.y === p.y && o.x - p.x > gap)) || r.track.nodes[0];
  Object.assign(a, { x: q.x, y: q.y, ang: 0, vx: 0, vy: 0, speed: 0, invT: 0 }); Object.assign(b, { x: q.x + gap, y: q.y, ang: 0, vx: 0, vy: 0, speed: 0, invT: 0 });
  a.items = [arm && { id: arm, charges: 1 }, null]; a.roulette = [0, 0]; Object.assign(a.ai, { foe: 1, mood: 'caccia', plan: 0 });
  return r;
}

test('invisibile: il bot perde la preda, va dove l\'ha vista e poi non la sceglie più', () => {
  const r = faceOff({ gap: 420 }), [a, b] = r.karts; a.ai.hold = 0;
  watch(r, a); const at = { x: b.x, y: b.y }; b.veilT = 600; b.x += 500; b.y += 40;
  watch(r, a); assert.ok(a.ai.seekT > 0 && a.ai.foe === 1);
  const from = Math.hypot(a.x - at.x, a.y - at.y);
  for (let i = 0; i < 60; i++) { b.vx = b.vy = 0; r.step(); b.veilT = 600; }
  assert.deepEqual([Math.round(a.ai.seenX), Math.round(a.ai.seenY)], [Math.round(at.x), Math.round(at.y)]);
  assert.ok(Math.hypot(a.x - at.x, a.y - at.y) < from - 60, 'ci va');
  for (let i = 0; i < 200; i++) { r.step(); b.veilT = 600; if (i > 40) assert.ok(a.ai.foe === -1 || a.ai.eyeT > 0 || a.ai.seekT > 0, `tick ${i}: foe ${a.ai.foe}`); }
});

test('invisibile e lontano: nessun bot gli tira; da vicinissimo qualcuno se ne accorge', () => {
  const shots = (veil) => { const r = faceOff({ gap: 230, arm: 'disco' }); let n = 0; for (let i = 0; i < 90; i++) { if (veil) r.karts[1].veilT = 600; r.step(); n += r.events.filter((e) => e.type === 'itemUse' && e.k === 0 && e.item === 'disco').length; } return n; };
  assert.equal(shots(false), 1); assert.equal(shots(true), 0);
  const noticed = (skill, d) => {
    let n = 0;
    for (let s = 1; s <= 60; s++) {
      const r = faceOff({ gap: d, skill }), [a, b] = r.karts; r.rng.s = s * 7919;
      for (let i = 0; i < 48; i++) { r.tick++; b.veilT = 600; a.ai.foe = -1; watch(r, a); }
      n += a.ai.eyeT > 0;
    }
    return n;
  };
  assert.equal(noticed(1, 90), 0);
  const sharp = noticed(1, 40), dull = noticed(0, 40);
  assert.ok(sharp > 25 && sharp < 58, `bravi ${sharp}/60`); assert.ok(dull > 2 && dull < sharp, `principianti ${dull}/60`);
});

test('un bot usa l\'invisibilità quando lo puntano o prima di un agguato, non appena la trova', () => {
  const uses = (prep) => { const r = faceOff({ gap: 260, arm: null }), [a, b] = r.karts; a.items = [{ id: 'velo', charges: 1 }, null]; prep(a, b);
    for (let i = 0; i < 110; i++) { b.x = a.x + Math.cos(a.ang) * 260; b.y = a.y + Math.sin(a.ang) * 260; b.vx = b.vy = 0; b.items = b.items[0]?.id === 'disco' ? b.items : [null, null]; r.step(); if (r.events.some((e) => e.type === 'veilOn' && e.k === 0)) return true; } return false; };
  assert.equal(uses(() => {}), false, 'da sola la tiene');
  assert.equal(uses((a) => { a.items[1] = { id: 'boomerang', charges: 3 }; }), true, 'agguato');
});
