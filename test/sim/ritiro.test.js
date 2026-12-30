// Ritiro e ultimi arrivi: chi esce va in fondo, chi vince resta primo, e gli ultimi hanno un tempo limite.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MODE, POINTS, TICK } from '../../shared/constants.js';
import { addPoints } from '../../shared/net/roster.js';
import { SnapshotDecoder, SnapshotEncoder } from '../../shared/net/codec.js';
import { cupUndecided } from '../../shared/progress/cups.js';
import { createTally, drove, strongFoes } from '../../shared/progress/tally.js';
import { raceCoins } from '../../shared/progress/coins.js';
import { LAST_CALL, arrivalOrder, lastCall, stillOut } from '../../shared/sim/arrival.js';
import { createRace } from '../../shared/sim/race.js';
import { retire } from '../../shared/sim/retire.js';
import { players } from '../net/helpers.js';

const start = (over = {}, n = 6, humans = 2) => { const r = createRace({ trackId: 'prato', cc: 100, seed: 5, players: players(n, humans).map((p, i) => ({ ...p, bot: i >= humans })), ...over }); while (r.phase === 'countdown') r.step(); return r; };
const steps = (r, n) => { for (let i = 0; i < n; i++) r.step(); };
const arrive = (r, i) => { const k = r.karts[i]; k.finished = true; k.finishTick = r.tick; k.lapTimes = [r.tick - r.goTick]; r.finishOrder.push(i); };

test('ritirato: ultimo anche se era davanti, fuori dalla pista, e chi si ritira dopo sta davanti a chi è uscito prima', () => {
  const r = start({}, 6, 3); steps(r, 120); r.karts[0].prog = 99999; assert.equal(retire(r, 0), true); assert.equal(r.standings().at(-1), 0);
  steps(r, 30); assert.deepEqual([r.karts[0].rank, r.karts[0].out, r.karts[0].quit], [6, true, true]); assert.equal(r.karts[0].speed, 0);
  retire(r, 1); assert.deepEqual(r.standings().slice(-2), [1, 0]); assert.equal(retire(r, 1), false, 'una volta sola');
  arrive(r, 2); assert.equal(retire(r, 2), false, 'chi è arrivato tiene il suo posto'); steps(r, 1); assert.equal(r.isOver(), true, 'non si aspetta chi è fuori');
  assert.deepEqual(arrivalOrder(r).slice(-2), [1, 0]); assert.ok(stillOut(r).every((k) => !k.quit)); assert.equal(arrivalOrder(r)[0], 2);
});

test('usciti tutti, la gara si chiude; chi è scollegato alla bandiera non è rientrato in tempo', () => {
  const r = start(); retire(r, 0); steps(r, 1); assert.equal(r.isOver(), false); retire(r, 1); steps(r, 1); assert.equal(r.isOver(), true);
  const q = start(); q.karts[1].gone = true; arrive(q, 0); steps(q, LAST_CALL + 1); assert.equal(q.isOver(), true); assert.equal(q.karts[1].quit, true); assert.equal(q.standings().at(-1), 1);
});

test('gli ultimi hanno 30 secondi dalla prima persona arrivata, e tutti ne vedono il conto', () => {
  const r = start(); steps(r, 60); assert.equal(lastCall(r), null); arrive(r, 4); assert.equal(lastCall(r), null, 'un bot arrivato non fa partire il conto');
  arrive(r, 0); assert.equal(lastCall(r), LAST_CALL); steps(r, 5 * TICK); assert.equal(lastCall(r), 25 * TICK);
  // Lo stesso conto esce da ciò che viaggia in rete.
  const seen = new SnapshotDecoder().decode(new SnapshotEncoder().keyframe(r)); assert.equal(lastCall({ ...seen, config: r.config }), 25 * TICK);
  steps(r, 25 * TICK - 1); assert.equal(r.isOver(), false); steps(r, 1); assert.equal(r.isOver(), true); assert.equal(lastCall(r), null); assert.equal(r.karts[1].quit, false, 'chi correva ancora tiene il posto che aveva in pista');
  for (const over of [{ waitAll: true }, { rules: { knockout: true } }, { mode: MODE.BATTLE, trackId: 'cortile' }]) { const q = start(over); arrive(q, 0); assert.equal(lastCall(q), null); }
});

test('eliminazione: chi si ritira va sotto a chi è stato eliminato, e l\'ultimo rimasto ha vinto senza finire i giri', () => {
  const r = start({ rules: { knockout: true } }, 4, 4); steps(r, 60); retire(r, 3); steps(r, 1); assert.equal(r.isOver(), false); retire(r, 1); retire(r, 0); steps(r, 1);
  assert.equal(r.isOver(), true); assert.equal(r.standings()[0], 2); assert.equal(r.standings().at(-1), 3);
});

test('una persona ancora in pista allo scadere dei 30 secondi vale come avversario; chi si ritira no', () => {
  const foes = (quits) => {
    const r = start({ cc: 150 }, 3, 3), tally = createTally(r), go = (n) => { for (let i = 0; i < n; i++) { r.step(); tally.step(); } };
    go(60); arrive(r, 0); arrive(r, 2); go(10); if (quits) retire(r, 1); go(LAST_CALL); assert.equal(r.isOver(), true);
    const o = tally.outcome({ id: 'x', kind: 'lan' }); return strongFoes(o, o.rows.find((x) => x.idx === 0), 'difficile');
  };
  assert.equal(foes(false), 2); assert.equal(foes(true), 1);
});

test('niente punti né monete a chi si ritira, e in coppa il suo posto non tiene in sospeso nulla', () => {
  const list = ['a', 'b', 'c'].map((id) => ({ id, name: id, char: 'x', body: 'classico' })), table = addPoints([], [list[0], list[1], { ...list[2], quit: true }]);
  assert.deepEqual(table.map((x) => [x.id, x.points]), [['a', POINTS[0]], ['b', POINTS[1]], ['c', 0]]);
  const rows = [{ id: 'a', points: 0, places: [] }, { id: 'c', points: POINTS[0] - 1, places: [2] }];
  assert.equal(cupUndecided(rows, ['a', 'b', 'c'], new Set(['b']), ['c'], new Set(['c'])), false);
  const r = start(), tally = createTally(r); for (let i = 0; i < 300; i++) { r.step(); tally.step(); } r.karts[0].coins = 9; retire(r, 0); r.step(); tally.step(); arrive(r, 1); r.step(); tally.step();
  const o = tally.outcome({ id: 'x', kind: 'lan' }), row = o.rows.find((x) => x.idx === 0); assert.equal(row.quit, true); assert.equal(row.rank, 6); assert.equal(drove(row), false); assert.equal(raceCoins(o, 0).total, 0);
});
