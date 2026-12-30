// I bot a 200cc: frenano prima delle curve, girano attorno ai buchi e atterrano sulla strada, senza diventare lenti.
// Un giro solo sulle piste e negli stati dove una volta cadevano e sbattevano di più. Le misure complete: tools/sim-races.mjs --cc=200.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TICK } from '../../shared/constants.js';
import { courseOf } from '../../shared/sim/ai/course.js';
import { createRace } from '../../shared/sim/race.js';
import { trackStates } from '../../shared/track/index.js';
import { gridOf, run } from './helpers.js';

/** Tre gare di un giro → cadute e urti a gara, secondi del sesto arrivato. */
function lap(id, state) {
  const t = trackStates(id)[state - 1], out = { falls: 0, walls: 0, time: 0 };
  for (let seed = 1; seed <= 3; seed++) {
    const race = createRace({ trackId: id, cc: 200, seed, laps: 1, items: false, players: gridOf({ skill: 0.88 }) }, { states: [t, t, t] });
    run(race, 90 * TICK, () => { for (const e of race.events) if (e.type === 'fall') out.falls += 1 / 3; else if (e.type === 'wall') out.walls += 1 / 3; });
    out.time += (race.karts[race.finishOrder[5]].finishTick - race.goTick) / TICK / 3;
  }
  return out;
}

// [pista, giro, cadute, urti, secondi]: al massimo, in media a gara.
for (const [id, state, falls, walls, time] of [['fabbrica', 1, 0, 6, 30], ['bosco', 3, 0.7, 2, 30], ['rovine', 2, 0.7, 2, 30], ['prato', 2, 0.7, 2, 30]]) test(`${id}, giro ${state}: a 200cc si guida pulito e svelto`, () => {
  const r = lap(id, state), seen = JSON.stringify(r);
  assert.ok(r.falls <= falls, `cadute: ${seen}`);
  assert.ok(r.walls <= walls, `urti: ${seen}`);
  assert.ok(r.time <= time, `tempo: ${seen}`);
});

test('fino a 150cc i bot guidano sui binari di sempre', () => {
  const [t] = trackStates('bosco');
  for (const cc of [50, 100, 150]) assert.equal(courseOf(t, cc), courseOf(t));
  assert.notEqual(courseOf(t, 200), courseOf(t));
});
