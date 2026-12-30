// Dopo la bandiera: la classifica resta ferma, l'ordine d'arrivo vero si completa.
import { PILOTI } from '../own.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { MODE, PHASE, TICK } from '../../shared/constants.js';
import { createRace } from '../../shared/sim/race.js';
import { initBot, thinkBot } from '../../shared/sim/ai.js';
import { arrivalOrder, stillOut, trickling } from '../../shared/sim/arrival.js';
import { compareCup, cupUndecided } from '../../shared/progress/cups.js';

const players = (n, humans) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, char: PILOTI[i % 4], body: ['classico', 'bolla'][i % 2], bot: i >= humans, skill: 0.3 + i * 0.05 }));
/** Una gara vera fino alla bandiera; `still`: indici di persone che non toccano i comandi. */
function run(config, { humans = 1, n = 8, still = [] } = {}) {
  const r = createRace({ trackId: 'prato', mode: MODE.RACE, cc: 150, laps: 1, seed: 5, items: false, players: players(n, humans), ...config });
  for (let i = 0; i < humans; i++) initBot(r, r.karts[i]);
  for (let t = 0; t < 400 * TICK && !r.isOver(); t++) { for (let i = 0; i < humans; i++) if (!still.includes(i) && !r.karts[i].finished) r.setInput(i, thinkBot(r, r.karts[i])); r.step(); }
  assert.ok(r.isOver());
  return r;
}
const timeOf = (k) => (k.finished ? k.finishTick : k.lateTick);

test('ordine d\'arrivo: prima chi c\'era alla bandiera, poi chi arriva col suo tempo, poi chi è in pista', () => {
  const r = run({}), flag = r.standings(), before = flag.filter((i) => r.karts[i].finished);
  assert.ok(trickling(r)); assert.ok(stillOut(r).length > 1, 'servono kart ancora in pista');
  for (let t = 0, last = -1; stillOut(r).length && t < 90 * TICK; t++) {
    r.step();
    const order = arrivalOrder(r), in1 = order.filter((i) => timeOf(r.karts[i])), left = stillOut(r).length;
    if (left === last) continue;
    last = left;
    assert.deepEqual(order.slice(0, before.length), before, 'chi era arrivato non si muove'); assert.deepEqual([...order].sort((a, b) => a - b), r.karts.map((k) => k.idx));
    assert.deepEqual(order.slice(0, in1.length), in1, 'chi è arrivato sta davanti a chi corre ancora');
    for (let i = 1; i < in1.length; i++) assert.ok(timeOf(r.karts[in1[i]]) >= timeOf(r.karts[in1[i - 1]]), 'tempi crescenti');
    const rest = order.slice(in1.length); for (let i = 1; i < rest.length; i++) assert.ok(r.karts[rest[i - 1]].prog >= r.karts[rest[i]].prog, 'in pista vale chi è più avanti');
  }
  assert.equal(stillOut(r).length, 0, 'alla fine arrivano tutti'); assert.deepEqual(r.standings(), flag, 'la classifica della bandiera resta');
});

test('una persona fuori tempo non resta ferma in pista: al traguardo la porta il computer', () => {
  const r = run({}, { humans: 2, n: 4, still: [1] }), slow = r.karts[1];
  assert.equal(slow.finished, false); assert.equal(slow.bot, false);
  for (let t = 0; t < 90 * TICK && !slow.lateTick; t++) r.step();
  assert.ok(slow.lateTick > 0); assert.equal(slow.bot, false); assert.equal(arrivalOrder(r).at(-1), 1);
});

test('in battaglia, nella prova a tempo e a eliminazione non arriva più nessuno', () => {
  const race = (config) => ({ phase: PHASE.FINISHED, config: { mode: MODE.RACE, ...config }, karts: [{ idx: 0, prog: 1 }, { idx: 1, prog: 9, lateTick: 4 }], standings: () => [0, 1] });
  assert.deepEqual(arrivalOrder(race({})), [1, 0]);
  for (const c of [{ mode: MODE.BATTLE }, { mode: MODE.TRIAL }, { rules: { knockout: true } }]) { assert.deepEqual(arrivalOrder(race(c)), [0, 1]); assert.equal(stillOut(race(c)).length, 0); }
  assert.deepEqual(arrivalOrder({ ...race({}), phase: PHASE.RACING }), [0, 1], 'prima della bandiera è la classifica');
});

test('coppa in bilico: solo se chi è in pista può ancora passare davanti a una persona', () => {
  const row = (id, points, ...places) => ({ id, points, places }), order = ['g1', 'b1', 'b2', 'b3'], rows = (b3) => [row('g1', 30, 1, 1), row('b1', 0, 9), row('b2', 0, 9), row('b3', b3, 2, 2)];
  const open = (b3, racing) => cupUndecided(rows(b3), order, new Set(racing), ['g1']);   // g1 arriva primo: 45
  assert.equal(open(36, ['b2', 'b3']), true, 'terzo 46, quarto 45'); assert.equal(open(36, ['b3']), false, 'il posto rimasto è uno solo');
  assert.equal(open(30, ['b2', 'b3']), false, 'non ci arriva in nessun caso'); assert.equal(open(40, ['b2', 'b3']), false, 'è davanti comunque');
  assert.equal(open(36, []), false); assert.equal(cupUndecided(rows(0), order, new Set(['g1', 'b1']), ['g1']), true, 'deve arrivare la persona stessa');
  // Le due prove agli estremi valgono per ogni ordine possibile.
  let hits = 0;
  for (let s = 1; s < 400; s++) {
    const rnd = (n) => (Math.imul(s + 7, 2654435761 ^ (n * 40503)) >>> 9) % 37, all = ['g1', 'b1', 'b2', 'b3'].map((id, i) => row(id, rnd(i), 1 + rnd(i + 9) % 6));
    const place = (ids) => all.map((r) => { const i = ids.indexOf(r.id); return { id: r.id, points: r.points + [15, 12, 10, 9][i], places: [...r.places, i + 1] }; }).sort(compareCup).findIndex((r) => r.id === 'g1');
    const seen = new Set([['b1', 'b2', 'b3'], ['b1', 'b3', 'b2'], ['b2', 'b1', 'b3'], ['b2', 'b3', 'b1'], ['b3', 'b1', 'b2'], ['b3', 'b2', 'b1']].map((l) => place(['g1', ...l])));
    if (seen.size > 1) { hits++; assert.equal(cupUndecided(all, ['g1', 'b1', 'b2', 'b3'], new Set(['b1', 'b2', 'b3']), ['g1']), true, `seme ${s}`); }
  }
  assert.ok(hits > 10);
});
