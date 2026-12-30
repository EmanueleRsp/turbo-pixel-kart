import test from 'node:test';
import assert from 'node:assert/strict';
import { MODE, COIN_PAY, CUP_PAY, ONCE_PAY } from '../../shared/constants.js';
import { raceCoins, dues, settle, FULL_ARENA } from '../../shared/progress/coins.js';

const row = (idx, over = {}) => ({ idx, rank: idx + 1, coins: 0, laps: [900, 900, 900], ...over });
const race = (n, mine = {}, over = {}) => ({ mode: MODE.RACE, complete: true, ticks: 6000, rows: [row(0, mine), ...Array.from({ length: n - 1 }, (_, i) => row(i + 1))], ...over });
const pay = (...a) => raceCoins(race(...a), 0);

test('la gara paga raccolte e posto, col tetto, in ogni modalità con avversari', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 8].map((rank) => pay(8, { rank }).place), [10, 8, 7, 6, 5, 5]);
  assert.deepEqual(pay(8, { coins: 13 }), { picked: 13, place: 10, total: 23 }); assert.equal(pay(8, { coins: 44 }).picked, COIN_PAY.cap);
  assert.equal(pay(3, { coins: 4 }).place, 5, 'con uno o due avversari il posto vale il minimo'); assert.equal(pay(4).place, 10);
  assert.deepEqual(pay(8, { coins: 30, laps: [900] }), { picked: 7, place: 3, total: 10 }, 'un giro solo vale un terzo'); assert.equal(pay(8, { coins: 60, laps: [1, 1, 1, 1, 1] }).total, 30, 'cinque giri non più di tre');
  assert.equal(pay(8, { coins: 9, laps: [] }).total, 0, 'chi non chiude un giro non prende nulla'); assert.equal(pay(8, { coins: 9 }, { complete: false }).total, 0);
  assert.equal(raceCoins(race(8), 99).total, 0, 'chi non c\'era');
});

test('da soli rende meno della metà di una gara', () => {
  for (const mode of [MODE.RACE, MODE.TRIAL]) assert.deepEqual(pay(1, { coins: 30 }, { mode }), { picked: COIN_PAY.aloneCap, place: 0, total: COIN_PAY.aloneCap });
  assert.ok(pay(1, { coins: 99 }).total < pay(8, { coins: 20, rank: 8 }).total / 2);
});

test('battaglia: niente giri, conta quanto è durata', () => {
  const battle = (ticks, n = 6) => pay(n, { coins: 6, laps: [] }, { mode: MODE.BATTLE, ticks });
  assert.deepEqual(battle(FULL_ARENA * 2), { picked: 6, place: 10, total: 16 }); assert.equal(battle(FULL_ARENA / 2).place, 5); assert.ok(battle(120).total <= 1);
});

test('i premi una volta sola: si paga ciò che manca, e la differenza quando si migliora', () => {
  const account = { wallet: { coins: 7, earned: 40, paid: {} }, trophies: { 'saetta:150': { rank: 3 }, 'abisso:50': { rank: 1 } }, giro: { trophies: { prato: true, neon: false }, tokens: { prato: 1 }, crystals: { bosco: 1 }, relics: { prato: { grade: 2 } }, gems: { rossa: 1 } } };
  const due = dues(account), sum = CUP_PAY[2] + CUP_PAY[0] + ONCE_PAY.trophy + 2 * ONCE_PAY.token + 2 * ONCE_PAY.relic + ONCE_PAY.gem;
  assert.deepEqual(Object.keys(due).sort(), ['coppa:abisso:50', 'coppa:saetta:150', 'gemma:rossa', 'gettone:bosco', 'gettone:prato', 'reliquia:prato', 'trofeo:prato']);
  const { wallet } = settle(account); assert.deepEqual([wallet.coins, wallet.earned], [7 + sum, 40 + sum]); assert.deepEqual(wallet.paid, due); assert.deepEqual(account.wallet.paid, {}, 'non tocca chi gli si passa');
  assert.deepEqual(settle({ ...account, wallet }), { wallet, paid: [] });
  const better = settle({ ...account, wallet, trophies: { ...account.trophies, 'saetta:150': { rank: 1 } }, giro: { ...account.giro, relics: { prato: { grade: 3 } } } });
  assert.deepEqual(better.paid, [{ id: 'coppa:saetta:150', n: 15 }, { id: 'reliquia:prato', n: 5 }]);
  assert.equal(dues({ ...account, giro: { relics: { prato: { grade: 1e6 } } } })['reliquia:prato'], 15, 'un grado che qui non esiste vale come il migliore');
  assert.deepEqual(settle({ wallet, trophies: {} }).paid, [], 'un salvataggio senza campagna');
});
