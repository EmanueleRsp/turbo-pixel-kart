// Il Giro resta alla portata di chi lo gioca: poche corse per prova, larghe di maniche. La misura vera la dà tools/giro-sim.mjs.
import '../menu/loader.mjs';
import { BOSS } from '../own.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createDriver } from '../../tools/drivers.mjs';
const { CHARACTERS, FREE_KARTS, GIRO_CLASSES, LANDS, RIVALS, TICK, TRACKS } = await import('/shared/constants.js');
const { createRace } = await import('/shared/sim/race.js');
const { relicClock } = await import('/shared/sim/rules/crates.js');
const { eventConfig, relicTimes } = await import('/shared/giro/events.js');
const [B1, B2, B3, BF] = BOSS;

const OWN = { principiante: 50, medio: 100, bravo: 150 };
function run(id, level, seed, more = {}, { cc = OWN[level], losses = 0, ...how } = {}) {
  const config = { ...eventConfig(id, { cc, players: [{ id: 'g1', name: 'P', char: CHARACTERS[(seed * 5) % CHARACTERS.length].id, body: FREE_KARTS[seed % FREE_KARTS.length].id }], seed: seed * 7919, losses }), ...more };
  const race = createRace(config), me = config.players.findIndex((p) => !p.bot), drive = createDriver(level, race, me, seed, how);
  for (let i = 0; i < 420 * TICK && !race.isOver(); i++) { drive(); race.step(); }
  return { race, k: race.karts[me], won: race.standings()[0] === me };
}
const times = (n, f) => Array.from({ length: n }, (_, i) => f(i + 1));

for (const level of Object.keys(OWN)) {
  test(`${level}: lo zaffiro si prende spesso, il platino di rado`, () => {
    const all = TRACKS.flatMap(({ id }) => times(3, (seed) => { const { race, k } = run(`reliquia:${id}`, level, seed, { seed }), clock = relicClock(race, k); return relicTimes(id, race.config.cc).filter((t) => k.finished && clock <= t).length; }));
    const share = (n) => all.filter((g) => g >= n).length / all.length;
    assert.ok(share(1) >= 0.55, `zaffiro ${share(1)}`); assert.ok(share(3) <= (level === 'bravo' ? 0.6 : 0.15), `platino ${share(3)}`);
    if (level === 'bravo') assert.ok(share(2) >= 0.6, `oro ${share(2)}`);
  });
  test(`${level}: i cristalli non sono né regalati né impossibili`, () => {
    for (const { id } of LANDS) { const ok = times(12, (seed) => run(`cristalli:${id}`, level, seed).race.rule.left === 0).filter(Boolean).length; assert.ok(ok >= 3, `${id}: ${ok} su 12`); }
  });
  test(`${level}: coi cristalli chi ha imparato il giro ce la fa quasi sempre`, () => {
    for (const { id } of LANDS) { const ok = times(12, (seed) => run(`cristalli:${id}`, level, seed, {}, { knows: true }).race.rule.left === 0).filter(Boolean).length; assert.ok(ok >= 7, `${id}: ${ok} su 12`); }
  });
  test(`${level}: ogni boss si batte, di rado al primo colpo, e riprovando sempre più spesso`, () => {
    const wins = (losses) => RIVALS.map(({ id }) => times(12, (seed) => run(id === BF ? `finale:${BF}` : `rivale:${id}`, level, seed, {}, { losses }).won).filter(Boolean).length), sum = (a) => a.reduce((x, y) => x + y, 0);
    const first = wins(0), later = wins(8); assert.ok(sum(first) >= 5 && sum(first) <= (level === 'principiante' ? 40 : 34), `al primo tentativo ${first} su 12`);   // a 50cc chi comincia vince più spesso anche i boss dei mondi alti
    assert.ok(later.every((n) => n >= 3) && sum(later) >= 20 && sum(later) > sum(first), `dopo otto sconfitte ${later} su 12`);
  });
}

test('cilindrate: la rivincita chiede sempre più del finale', () => { for (const p of GIRO_CLASSES) assert.ok(p.rematch > p.rival); });

test('200cc: per chi è bravo lo zaffiro si prende spesso, il platino di rado, e i cristalli sono possibili', () => {
  const at = { cc: 200 }, all = TRACKS.flatMap(({ id }) => times(2, (seed) => { const { race, k } = run(`reliquia:${id}`, 'bravo', seed, { seed }, at), clock = relicClock(race, k); return relicTimes(id, 200).filter((t) => k.finished && clock <= t).length; }));
  const share = (n) => all.filter((g) => g >= n).length / all.length; assert.ok(share(1) >= 0.7, `zaffiro ${share(1)}`); assert.ok(share(3) <= 0.6, `platino ${share(3)}`);
  for (const { id } of LANDS) { const ok = times(24, (seed) => run(`cristalli:${id}`, 'bravo', seed, {}, at).race.rule.left === 0).filter(Boolean).length; assert.ok(ok >= 5, `${id}: ${ok} su 24`); }
});

test('150cc e 200cc: chi è bravo trova i boss impegnativi, circa metà dei primi tentativi vinti', () => {
  for (const cc of [150, 200]) {
    const all = RIVALS.flatMap(({ id }) => times(16, (seed) => run(id === BF ? `finale:${BF}` : `rivale:${id}`, 'bravo', seed, {}, { cc }).won)), share = all.filter(Boolean).length / all.length;
    assert.ok(share >= 0.28 && share <= 0.72, `${cc}cc: ${share}`);
  }
});

test('50cc: chi comincia vince quasi sempre le gare, ma non tutte', () => {
  const all = TRACKS.flatMap(({ id }) => times(6, (seed) => run(`trofeo:${id}`, 'principiante', seed).won)), share = all.filter(Boolean).length / all.length;
  assert.ok(share >= 0.6 && share <= 0.92, `${share}`);
});
