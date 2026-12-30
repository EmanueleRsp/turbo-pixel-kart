import test from 'node:test';
import assert from 'node:assert/strict';
import { MODE } from '../../shared/constants.js';
import { Rng } from '../../shared/math.js';
import { quipFor, QUIP_IDS } from '../../shared/progress/quip.js';

const row = (rank, o = {}) => ({ idx: rank - 1, name: `P${rank}`, bot: rank > 2, rank, finished: true, ticks: 5000 + rank * 40, late: null, laps: [1600, 1650, 1700], coins: 5, hitsTaken: 2, hitsBy: {}, itemsUsed: 3, drifts: [1, 1, 1], falls: 0, rankLastLap: rank, worstRank: Math.min(8, rank + 2), score: 0, out: false, ...o });
const outcome = (rows, o = {}) => ({ id: 'g1', mode: MODE.RACE, items: true, complete: true, ticks: 5100, rows, ...o });
const eight = (o = {}, mine = 1) => outcome(Array.from({ length: 8 }, (_, i) => row(i + 1, i + 1 === mine ? { bot: false, ...o } : { bot: true })));
const idOf = (o, idx) => quipFor(o, idx)?.id;

test('la targhetta racconta il fatto più raro della gara', () => {
  const close = eight(); close.rows[1].ticks = close.rows[0].ticks + 3; close.rows[1].bot = false;
  assert.deepEqual(quipFor(close, 0), { id: 'pelo', title: 'Per un pelo', text: 'Vittoria per 0,05 secondi' }); assert.equal(idOf(close, 1), 'beffa');
  assert.equal(idOf(eight({ worstRank: 8 }), 0), 'rimonta'); assert.equal(quipFor(eight({ worstRank: 8 }), 0).text, 'Dall\'8° al 1° posto');
  assert.equal(idOf(eight({ rankLastLap: 1 }, 5), 4), 'sfuggita'); assert.equal(idOf(eight({ hitsTaken: 9 }, 5), 4), 'calamita');
  assert.deepEqual(quipFor(eight({ hitsTaken: 4, hitsBy: { 6: 3, 2: 1 } }, 5), 4), { id: 'mirino', title: 'Preso di mira', text: 'P7: 3 colpi, tutti a te' });
  assert.equal(idOf(eight({ falls: 4 }, 5), 4), 'tuffi'); assert.equal(idOf(eight({ drifts: [0, 0, 0] }, 5), 4), 'dritto'); assert.equal(idOf(eight({}, 8), 7), 'panorama');
});

test('dopo la bandiera vale il tempo registrato, e chi non è arrivato ha la sua battuta o niente', () => {
  const o = eight({ finished: false, ticks: null, late: 30 }, 5); o.rows[3].ticks = 5128; assert.equal(idOf(o, 4), 'beffa');
  o.rows[4].late = null; assert.equal(quipFor(o, 4), null);
  // Nell'eliminazione chi esce non ha un tempo, ma la sua battuta sì.
  o.rows[4].out = 1; assert.equal(idOf(o, 4), 'uscita'); o.rows[4].out = 2; assert.equal(idOf(o, 4), 'mezzo');
});

test('mai per i bot, nelle prove a tempo o in una gara interrotta; stessa gara, stessa frase', () => {
  const o = eight(); assert.equal(quipFor(o, 3), null); assert.equal(quipFor({ ...o, mode: MODE.TRIAL }, 0), null); assert.equal(quipFor({ ...o, complete: false }, 0), null); assert.equal(quipFor(o, 99), null);
  assert.deepEqual(quipFor(o, 0), quipFor(structuredClone(o), 0));
});

test('in battaglia si parla di palloncini', () => {
  const o = (mine, r) => ({ ...eight({ laps: [], ticks: null, finished: false, ...mine }, r), mode: MODE.BATTLE });
  assert.equal(idOf(o({ score: 6 }, 3), 2), 'spilli'); assert.equal(idOf(o({}, 1), 0), 'vittoria'); assert.equal(idOf(o({ hitsTaken: 0 }, 4), 3), 'intatto'); assert.equal(idOf(o({ out: true }, 8), 7), 'panorama');
});

test('ogni combinazione dà una frase breve e intera', () => {
  const rng = new Rng(9), rnd = (n) => rng.int(n), seen = new Set();
  for (let i = 0; i < 4000; i++) {
    const rank = 1 + rnd(8), battle = i % 4 === 0;
    const o = eight({ hitsTaken: rnd(10), hitsBy: rnd(3) ? {} : { [rank % 8]: 1 + rnd(6) }, worstRank: Math.max(rank, 1 + rnd(8)), rankLastLap: 1 + rnd(8), falls: rnd(5), coins: rnd(50), drifts: rnd(3) ? [rnd(9), rnd(9), rnd(14)] : [0, 0, 0], itemsUsed: rnd(4), score: rnd(9), laps: [1700, 1600, 1600 + rnd(80)] }, rank);
    if (battle) o.mode = MODE.BATTLE; o.id = `g${i}`; if (rnd(4) === 0 && rank < 8) o.rows[rank].ticks = o.rows[rank - 1].ticks + rnd(7);
    const q = quipFor(o, rank - 1); assert.ok(q); seen.add(q.id);
    assert.ok(q.title.length <= 18 && q.text.length <= 42, `${q.title}: ${q.text}`); assert.doesNotMatch(q.text, /undefined|NaN|Infinity|null/);
  }
  assert.ok(seen.size > QUIP_IDS.length * 0.7, [...seen].join());
});
