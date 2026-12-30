import { IO, PILOTI } from '../own.js';
import '../menu/loader.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { MEDALS, MEDAL_CC, MODE, TRACKS } from '../../shared/constants.js';
import { FEATS, featOf, newFeats, titleName, featsDone } from '../../shared/progress/feats.js';
import { medalFor, medalOf, medalTimes, medalCount } from '../../shared/progress/medals.js';
import { newStats, favorite, tracksByPlace, rivalries } from '../../shared/progress/stats.js';
const { newAccount, cleanAccount } = await import('../../client/game/account.js');
const { rewardsFor } = await import('../../client/game/rewards.js');

const row = (idx, over = {}) => ({ idx, id: `p${idx}`, name: `P${idx}`, account: null, tag: null, char: IO, body: 'classico', bot: true, team: null, seat: -1, rank: idx + 1, finished: true, ticks: 5000 + idx, late: null, laps: [1700, 1700, 1600], out: null, score: 0, drove: 0, coins: 0, hitsTaken: 0, hitsBy: {}, itemsUsed: 1, drifts: [3, 2, 1], falls: 0, rankLastLap: idx + 1, worstRank: idx + 3, letters: 0, crates: null, crystals: null, cup: null, ...over });
/** Gara di otto col posto 0 a una persona; `me` cambia la sua riga, `rest` quelle degli altri. */
const race = (over = {}, me = {}, rest = () => ({})) => ({
  v: 1, id: 'x', kind: 'solo', mode: MODE.RACE, rules: null, trackId: 'prato', cc: 150, mirror: false, laps: 3, items: true, skill: 'difficile', ticks: 5000, complete: true, context: null,
  rows: Array.from({ length: 8 }, (_, i) => row(i, i ? rest(i) : { bot: false, drove: 1, seat: 0, ...me })), ...over,
});
const feats = (o, account = newAccount({ name: 'Lia' })) => newFeats(account, o, 0);

test('dodici imprese con titoli diversi, e più della metà si fanno anche solo in LAN', () => {
  assert.equal(FEATS.length, 12); assert.equal(new Set(FEATS.map((f) => f.id)).size, 12); assert.equal(new Set(FEATS.map((f) => f.name)).size, 12);
  assert.ok(FEATS.filter((f) => f.lan).length >= 6); assert.ok(FEATS.every((f) => /[.]$/.test(f.text) && f.name.length <= 14)); assert.equal(titleName('nulla'), ''); assert.equal(titleName('fulmine'), 'Fulmine');
});

test('una gara vinta come tante non dà imprese; ogni impresa scatta con la sua condizione e solo con quella', () => {
  assert.deepEqual(feats(race()), []);
  const cases = {
    equilibrista: [race({ trackId: 'stelle' }), race({ trackId: 'stelle' }, { falls: 1 })],
    pacifista: [race({}, { itemsUsed: 0 }), race({ items: false }, { itemsUsed: 0 })],
    capofila: [race({}, { worstRank: 1 }), race({ skill: 'normale' }, { worstRank: 1 })],
    rimonta: [race({}, { worstRank: 6 }), race({}, { worstRank: 5 })],
    fulmine: [race({ cc: 200 }), race({ cc: 200, laps: 1 })],
    scintilla: [race({ cc: 50, skill: 'facile' }, { drifts: [0, 0, 6] }), race({ laps: 7 }, { drifts: [0, 0, 9] })],
    enplein: [race({ context: { cup: { id: 'saetta', cls: '150', race: 4, last: true } } }, { cup: { place: 1, points: 60 } }), race({ context: { cup: { id: 'saetta', cls: '150', race: 4, last: true } } }, { cup: { place: 1, points: 57 } })],
    flagello: [race({ mode: MODE.BATTLE }, {}, (i) => (i < 6 ? { hitsBy: { 0: 1 } } : {})), race({ mode: MODE.BATTLE }, {}, (i) => (i < 5 ? { hitsBy: { 0: 9 } } : {}))],
    padrone: [race({ kind: 'lan', cc: 50, skill: 'facile' }, {}, (i) => (i < 4 ? { bot: false, drove: 1 } : {})), race({ kind: 'lan' }, {}, (i) => (i < 4 ? { bot: false, drove: i < 3 ? 1 : 0.4 } : {}))],
  };
  for (const [id, [yes, no]] of Object.entries(cases)) {
    assert.deepEqual(feats(yes), [id], id); assert.deepEqual(feats(no), [], `${id}: non basta`);
    // Tutte quelle segnate «lan» scattano anche in una gara in rete, contro persone.
    if (featOf(id).lan) assert.ok(feats({ ...yes, kind: 'lan' }).includes(id), `${id} in LAN`);
    assert.deepEqual(newFeats({ ...newAccount({}), feats: { [id]: true } }, yes, 0), [], 'una volta sola');
  }
  assert.deepEqual(feats(race({ cc: 200 }, { drove: 0.5 })), [], 'ha guidato il computer'); assert.deepEqual(feats(race({ cc: 200, complete: false })), []); assert.deepEqual(feats(race({ cc: 200, rules: { knockout: true } })), []);
  assert.deepEqual(feats({ ...race({ cc: 200 }), rows: race().rows.slice(0, 6) }), [], 'pochi avversari');
});

test('le imprese dell\'account: maestro, ori, finale del Giro, coppa perfetta già in bacheca', () => {
  const a = newAccount({ name: 'Lia' }), all = (n) => Object.fromEntries(TRACKS.map((t) => [t.id, n]));
  assert.deepEqual(feats(race(), { ...a, medals: { prato: 4 } }), ['allievo']); assert.deepEqual(feats(race(), { ...a, medals: all(3) }), ['cronometro']); assert.deepEqual(feats(race(), { ...a, medals: { ...all(3), neon: 2 } }), []);
  assert.deepEqual(feats(race(), { ...a, giro: { final: 1 } }), ['campione']); assert.deepEqual(feats(race(), { ...a, giro: { final: 0 } }), []);
  assert.deepEqual(feats(race(), { ...a, trophies: { 'saetta:150': { rank: 1, stars: 3, points: 60 } } }), ['enplein']); assert.deepEqual(feats(race(), { ...a, trophies: { 'saetta:50': { rank: 1, stars: 3, points: 60 }, 'saetta:200': { rank: 1, stars: 2, points: 57 } } }), []);
});

test('soglie delle medaglie: una serie per pista, dalla più facile, e il maestro va battuto', () => {
  for (const { id } of TRACKS) {
    const t = medalTimes(id); assert.equal(t.length, MEDALS.length, id); t.forEach((v, i) => assert.ok(Number.isInteger(v) && (!i || v < t[i - 1]), `${id}: soglie in ordine`));
    assert.deepEqual([t[0] + 1, ...t, t[3] - 1].map((v) => medalFor(id, v)), [0, 1, 2, 3, 3, 4], id);
  }
  assert.deepEqual([medalFor('nulla', 10), medalFor('prato', 0), medalFor('prato', NaN), medalFor('prato', null)], [0, 0, 0, 0]);
});

test('la medaglia si vince solo con una prova intera a 150cc; si tiene la migliore', () => {
  const [, silver, gold] = medalTimes('prato'), run = (ticks, over = {}) => ({ ...race({ mode: MODE.TRIAL, cc: MEDAL_CC, items: false, skill: null, ...over }), rows: [row(0, { bot: false, drove: 1, seat: 0, ticks })] });
  assert.equal(medalOf(run(gold), 0), 3);
  for (const over of [{ cc: 100 }, { mirror: true }, { laps: 1 }, { mode: MODE.RACE }, { complete: false }, { rules: { crates: true } }, { context: { event: 'reliquia:prato' } }]) assert.equal(medalOf(run(gold, over), 0), 0, JSON.stringify(over));
  const a = newAccount({ name: 'Lia' }), first = rewardsFor(a, run(silver), run(silver).rows[0]);
  assert.deepEqual(first.change.medals, { prato: 2 }); assert.deepEqual(first.items.find((i) => i.kind === 'medaglia'), { kind: 'medaglia', id: 'prato', n: 2, total: 4 });
  const b = { ...a, ...first.change }, worse = rewardsFor(b, run(silver + 1), run(silver + 1).rows[0]), best = rewardsFor(b, run(1), run(1).rows[0]);
  assert.equal(worse.change.medals, undefined); assert.deepEqual(best.change.medals, { prato: 4 }); assert.deepEqual(best.change.feats, { allievo: true }, 'battere il maestro è anche un\'impresa');
  assert.deepEqual(best.items.find((i) => i.kind === 'impresa'), { kind: 'impresa', id: 'allievo', n: 1, total: 12 }); assert.deepEqual(medalCount({ prato: 4, neon: 1, bosco: 1, boh: 3 }), [2, 0, 0, 1]);
  assert.equal(featsDone(cleanAccount({ feats: { allievo: true, inventata: true } })).length, 1);
});

test('preferiti, piste e scontri diretti si leggono dalle statistiche', () => {
  const s = { ...newStats(), byChar: { [IO]: { n: 3, w: 0 }, [PILOTI[1]]: { n: 3, w: 2 }, [PILOTI[5]]: { n: 1, w: 1 } }, byTrack: { prato: { n: 2, w: 1, sum: 4 }, neon: { n: 1, w: 1, sum: 1 }, bosco: { n: 4, w: 0, sum: 32 } }, duels: { ka: { name: 'Ada', w: 1, l: 0 }, kb: { name: 'Bea', w: 2, l: 3 }, kc: { name: 'Ciro', w: 0, l: 1 } } };
  assert.equal(favorite(s.byChar), PILOTI[1]); assert.equal(favorite({}), ''); assert.deepEqual(tracksByPlace(s).map((t) => [t.id, t.place]), [['neon', 1], ['prato', 2], ['bosco', 8]]);
  assert.deepEqual(rivalries(s).map((d) => d.name), ['Bea', 'Ciro', 'Ada'], 'a pari sfide viene prima la più recente');
});

test('in compagnia la ricevuta mostra il testo più lungo che ci sta, e il titolo si legge sempre', async () => {
  const { receiptOf, receiptText } = await import('../../client/ui/receipt.js');
  const [line] = receiptOf([{ kind: 'impresa', id: 'equilibrista', n: 1, total: 12 }]), at = (n) => receiptText(line, (s) => s.length <= n);
  assert.deepEqual([99, 40, 20, 3].map(at), ['Obiettivo raggiunto: il titolo «Equilibrista» è tuo', 'Obiettivo raggiunto: Equilibrista', 'Equilibrista', 'Equilibrista']);
  const [coins] = receiptOf([{ kind: 'monete', id: 'gara', n: 27, total: 40, picked: 20, place: 7 }]); assert.equal(receiptText(coins, () => true), '20 raccolte, 7 per il posto'); assert.equal(receiptText(coins, () => false), '');
});

test('la ricevuta somma tutte le monete della gara, dice da dove vengono e il totale è quello del portamonete', async () => {
  const { receiptOf, receiptText, cupPay } = await import('../../client/ui/receipt.js');
  const race = { kind: 'monete', id: 'gara', n: 30, total: 30, picked: 20, place: 10 }, prize = (id, n, total) => ({ kind: 'monete', id, n, total }), line = (...items) => receiptOf(items)[0];
  const one = line(race, prize('ignoto:prato', 5, 35)); assert.deepEqual([one.coins, one.total, one.text], [35, 35, '20 raccolte, 10 per il posto, 5 di premio'], 'anche un premio che nessuno ha nominato');
  assert.equal(receiptText(one, (s) => s.length < 30), 'di cui 5 di premio'); assert.equal(receiptText(one, () => false), '', 'se non ci sta niente resta la somma, che è quella giusta');
  const two = line(race, prize('ignoto:prato', 5, 35), prize('ignoto:bosco', 10, 45)); assert.deepEqual([two.coins, two.total, two.text], [45, 45, '20 raccolte, 10 per il posto, 15 di premio']);
  const alone = line(prize('ignoto:prato', 5, 12)); assert.deepEqual([alone.coins, alone.total, alone.text], [5, 12, '5 di premio']);
  // Il trofeo di coppa lo racconta il podio, che viene dopo: qui né le sue monete né un totale che lo anticipa.
  const cup = { kind: 'coppa', id: 'saetta:150', n: 1, total: 2 }, won = [cup, race, prize('coppa:saetta:150', 20, 50)], before = line(...won);
  assert.deepEqual([before.coins, before.total, before.text], [30, 30, '20 raccolte, 10 per il posto']); assert.deepEqual([cupPay(won).n, cupPay(won).total], [20, 50]);
  const both = line(cup, race, prize('coppa:saetta:150', 20, 50), prize('ignoto:prato', 5, 55)); assert.deepEqual([both.coins, both.total], [35, 35]);
  // Una coppa vinta un'altra volta e pagata solo adesso non ha un podio che la dica.
  const late = line(race, prize('coppa:abisso:50', 20, 50)); assert.deepEqual([late.coins, late.total, late.text], [50, 50, '20 raccolte, 10 per il posto, 20 per la coppa']); assert.equal(cupPay([race]), undefined);
});
