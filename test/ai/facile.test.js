// «Facile» dev'essere facile per chi comincia: lo si misura con un principiante simulato (tools/novice.mjs).
import { IO } from '../own.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CHARACTERS, FREE_KARTS, TICK, TRACKS } from '../../shared/constants.js';
import { NET_SKILLS } from '../../shared/net/protocol.js';
import { createBrain } from '../../shared/sim/ai/persona.js';
import { createRace } from '../../shared/sim/race.js';
import { createNovice } from '../../tools/novice.mjs';

const FACILE = NET_SKILLS.find((s) => s.id === 'facile').value;

/** Undici avversari come quelli dei menu e il principiante in fondo alla griglia. Restituisce il suo posto. */
function place(trackId, cc, seed) {
  const players = Array.from({ length: 11 }, (_, i) => ({ id: `b${i}`, name: '', char: CHARACTERS[(seed + i * 5) % CHARACTERS.length].id, body: FREE_KARTS[(seed + i) % FREE_KARTS.length].id, bot: true, skill: Math.max(0.05, FACILE + (i < 2 ? 0.1 : -0.16 + 0.027 * (i - 2))) }));
  const race = createRace({ trackId, cc, mode: 'race', seed, items: true, players: [...players, { id: 'g', name: '', char: IO, body: 'classico' }] }), k = race.karts[11], drive = createNovice(race, 11, seed);
  for (let i = 0; !k.finished && i < 420 * TICK; i++) { drive(); race.step(); }
  assert.ok(k.finished, `${trackId}: il principiante non arriva`);
  return race.finishOrder.indexOf(11) + 1;
}

test('un principiante contro i Facili: a 50cc di solito vince, a 100cc sale spesso sul podio', () => {
  const at = (cc) => TRACKS.filter((_, i) => i % 2 === (cc === 50 ? 0 : 1)).map((t, i) => place(t.id, cc, i + 1));
  const slow = at(50), quick = at(100);
  assert.ok(slow.filter((p) => p === 1).length >= 3 && slow.filter((p) => p <= 3).length >= 5, `50cc: ${slow}`);
  assert.ok(quick.filter((p) => p <= 3).length >= 2 && quick.filter((p) => p >= 10).length <= 2, `100cc: ${quick}`);
});

test('andatura: cresce sempre con la bravura, e sotto Normale scende in fretta', () => {
  const pace = (skill) => createBrain({ rng: { range: () => 0, next: () => 0.5 }, config: { cc: 100, mode: 'race' } }, { skill, idx: 0, seg: 0, char: IO }).pace;
  for (let s = 0.05; s < 1; s += 0.05) assert.ok(pace(s + 0.05) > pace(s), `${s}`);
  assert.ok(pace(FACILE) < pace(0.6) * 0.86, `${pace(FACILE)} contro ${pace(0.6)}`);
  assert.ok(pace(0.05) > pace(0.6) * 0.55, 'anche il più lento resta in gara');
});
