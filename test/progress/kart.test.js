// I kart da vincere: come si ricavano da ciò che un account ha fatto, e il Girevole dopo trenta gare in LAN.
import '../menu/loader.mjs';
import { BOSS, IO } from '../own.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { KARTS } from '../../shared/constants.js';
import { newStats } from '../../shared/progress/stats.js';
const { kartsOf } = await import('../../client/game/own.js');
const { rewardsFor } = await import('../../client/game/rewards.js');
const { newAccount } = await import('../../client/game/account.js');
const { receiptOf } = await import('../../client/ui/receipt.js');
const [B1, B2, B3, BF] = BOSS;

const with_ = (over) => ({ ...newAccount({ name: 'Anna' }), ...over }), lan = (n) => with_({ stats: { ...newStats(), races: n, lanRaces: n } });
const row = (idx, over = {}) => ({ idx, name: `P${idx}`, rank: idx + 1, bot: false, drove: 1, char: IO, body: 'classico', tag: `t${idx}`, finished: true, ticks: 6000 + idx, laps: [2000, 2000, 2000], out: null, coins: 0, hitsBy: {}, drifts: [0, 0, 0], team: null, account: null, cup: null, ...over });
const outcome = (over = {}, ...rows) => ({ v: 1, id: 'x-1', kind: 'lan', mode: 'race', trackId: 'prato', cc: 100, complete: true, ticks: 6000, rules: null, context: null, rows, ...over });

test('un kart da vincere è di chi ha fatto ciò che dice il suo cartellino', () => {
  assert.deepEqual(kartsOf(null), []); assert.deepEqual(kartsOf(newAccount()), []);
  assert.deepEqual(kartsOf(with_({ giro: { rivals: { [B1]: true, [B2]: true }, final: 0, gems: {} } })), ['tinozza', 'fornace']);
  assert.deepEqual(kartsOf(with_({ giro: { rivals: {}, final: 1, gems: { rossa: true } } })), ['rullo', 'carrello']);
  assert.deepEqual(kartsOf(with_({ giro: { rivals: { [B1]: 'sì' }, final: null, gems: { verde: true } } })), []);
  assert.deepEqual([kartsOf(lan(29)), kartsOf(lan(30)), kartsOf(lan(31))], [[], ['girevole'], ['girevole']]);
  assert.ok(KARTS.filter((k) => k.unlock).every((k) => ['rivale', 'finale', 'gemma', 'lan'].includes(k.unlock.kind)), 'nessun kart senza un modo per vincerlo');
});

test('Girevole: arriva con la trentesima gara in LAN finita con qualcuno, una volta sola', () => {
  const won = (n, o) => rewardsFor(lan(n), o, o.rows[0]).items.filter((i) => i.kind === 'kart'), good = outcome({}, row(0), row(1));
  assert.deepEqual(won(29, good), [{ kind: 'kart', id: 'girevole', n: 1 }]); assert.deepEqual(won(28, good), []); assert.deepEqual(won(30, good), [], 'chi ce l\'ha non lo rivince');
  assert.deepEqual(won(29, outcome({}, row(0), row(1, { bot: true }))), [], 'coi soli bot non conta'); assert.deepEqual(won(29, outcome({ kind: 'solo' }, row(0), row(1))), [], 'sullo stesso schermo nemmeno');
  assert.deepEqual(won(29, outcome({ rules: { knockout: true } }, row(0, { finished: false, ticks: null, laps: [2000], out: 1 }), row(1))).length, 1, 'anche uscendo da un\'eliminazione la gara è finita');
  assert.ok(receiptOf(won(29, good)).some((l) => /Girevole/.test(l.text)));
});
