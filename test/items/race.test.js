// Gara vera, con race.js e i bot: gli oggetti circolano, le istantanee riprendono identiche.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENAS, CHARACTERS, ITEM_IDS, FREE_KARTS, MODE, TRACKS } from '../../shared/constants.js';
import { createRace } from '../../shared/sim/race.js';
import { MAX_ENTITIES } from '../../shared/sim/items/tuning.js';

const players = (n) => Array.from({ length: n }, (_, i) => ({
  id: `b${i}`, name: `Bot ${i}`, char: CHARACTERS[i % CHARACTERS.length].id, body: FREE_KARTS[i % 6].id, bot: true, skill: 0.3 + (i % 5) * 0.15,
}));

test('gare di soli bot su tutte le piste e arene', () => {
  const used = {}, hit = {};
  for (const [i, t] of [...TRACKS, ...ARENAS].entries()) {
    const mode = i >= TRACKS.length ? MODE.BATTLE : MODE.RACE;
    const race = createRace({ trackId: t.id, mode, cc: 150, seed: 11 + i, items: true, players: players(12) });
    for (let n = 0; n < 60 * 150 && !race.isOver(); n++) {
      race.step();
      assert.ok(race.entities.length <= MAX_ENTITIES);
      for (const e of race.events) {
        if (e.type === 'itemUse') used[e.item] = (used[e.item] || 0) + 1;
        if (e.type === 'itemHit') hit[e.item] = (hit[e.item] || 0) + 1;
      }
    }
    for (const k of race.karts) for (const f of ['x', 'y', 'z', 'vx', 'vy', 'ang']) assert.ok(Number.isFinite(k[f]), `${t.id} ${f}`);
  }
  console.log('# usati', JSON.stringify(used));
  console.log('# a segno', JSON.stringify(hit));
  assert.ok(Object.keys(used).filter((id) => ITEM_IDS.includes(id)).length >= 20);
});

test('istantanea a metà gara: stato degli oggetti compreso, il seguito è identico', () => {
  const cfg = { trackId: 'neon', mode: MODE.RACE, cc: 150, seed: 5, items: true, players: players(12) };
  const a = createRace(cfg), b = createRace(cfg);
  for (let i = 0; i < 3600; i++) a.step();
  const snap = JSON.parse(JSON.stringify(a.snapshot()));
  assert.equal(snap.itemState.k.length, 12);
  b.applySnapshot(snap);
  for (let i = 0; i < 1800; i++) { a.step(); b.step(); }
  assert.deepEqual(b.snapshot(), a.snapshot());
});
