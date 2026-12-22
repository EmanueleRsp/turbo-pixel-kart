// I bot in battaglia: si cercano, si colpiscono, girano per l'arena e la partita finisce.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ARENAS, MODE, TICK } from '../../shared/constants.js';
import { makeRace, run } from './helpers.js';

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
  assert.ok(longest < 4, `fermo ${longest} s`);
  assert.ok(parked < 6, `nello stesso punto per ${parked} s`);
});

test('chi ha pochi palloncini e niente in mano si tiene lontano dai rivali', () => {
  const moods = new Set();
  for (let seed = 1; seed <= 4; seed++) run(makeRace({ track: ARENAS[0].id, mode: MODE.BATTLE, cc: 100, n: 6, seed }), 90 * TICK, (r) => { for (const k of r.karts) if (!k.out) moods.add(k.ai.mood); });
  for (const m of ['caccia', 'fuga', 'raccolta']) assert.ok(moods.has(m), `mai in ${m}: ${[...moods]}`);
});
