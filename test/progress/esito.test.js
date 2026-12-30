import { IO, PILOTI } from '../own.js';
import '../menu/loader.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { MODE, CHARACTERS, KARTS, SHINY } from '../../shared/constants.js';
import { createRace } from '../../shared/sim/race.js';
import { initBot, thinkBot } from '../../shared/sim/ai.js';
import { createTally, drove } from '../../shared/progress/tally.js';
import { newStats, cleanStats, addToStats, MAX_DUELS } from '../../shared/progress/stats.js';
import { shinyTile, shinyWorth, SHINY_TRACKS } from '../../shared/progress/shiny.js';
import { trophyOf, betterTrophy } from '../../shared/progress/cups.js';
import { hashCode } from '../../shared/hash.js';
const { createSave } = await import('../../client/game/save.js');
const { applyOutcome } = await import('../../client/game/rewards.js');

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) }; };
const A = 'aaaaaaaaaaaaaaaa', B = 'bbbbbbbbbbbbbbbb';
const players = (n, humans) => Array.from({ length: n }, (_, i) => ({ id: i < humans ? `g${i + 1}` : `b${i}`, name: `P${i}`, char: CHARACTERS[i % CHARACTERS.length].id, body: KARTS[i % KARTS.length].id, bot: i >= humans, skill: 0.6 }));

/** Una gara vera in cui le persone guidano come un bot, ma coi comandi di una persona. `each`: interviene a ogni tick. */
function play(config, { each = () => {}, ticks = 60 * 400 } = {}) {
  const race = createRace({ trackId: 'prato', mode: MODE.RACE, cc: 150, seed: 11, items: true, ...config }), tally = createTally(race), seen = [], ghosts = race.karts.filter((k) => !k.bot);
  for (const k of ghosts) initBot(race, k);
  for (let i = 0; i < ticks && !race.isOver(); i++) {
    each(race);
    for (const k of ghosts) if (!k.bot && !k.finished) race.setInput(k.idx, thinkBot(race, k));
    race.step(); tally.step(); seen.push(...race.events.map((e) => ({ ...e, open: !race.karts[e.k]?.finished || e.type === 'finish' })));
  }
  return { race, tally, seen };
}

test('esito di una gara vera: conteggi, tempi e righe in ordine d\'arrivo', () => {
  const { race, tally, seen } = play({ players: players(8, 2), waitAll: true });
  const o = tally.outcome({ id: 'gara-1', kind: 'schermo', skill: 'normale', people: [{ idx: 0, seat: 0, account: A, name: 'Lia' }, { idx: 1, seat: 1, account: null }] });
  assert.equal(o.complete, true); assert.deepEqual([o.trackId, o.cc, o.laps, o.items, o.skill, o.kind, o.context, o.rules], ['prato', 150, 3, true, 'normale', 'schermo', null, null]);
  assert.deepEqual(o.rows.map((r) => r.idx), race.standings()); assert.deepEqual(o.rows.map((r) => r.rank), [1, 2, 3, 4, 5, 6, 7, 8]);
  const lia = o.rows.find((r) => r.idx === 0), other = o.rows.find((r) => r.idx === 1);
  assert.deepEqual([lia.name, lia.account, lia.tag, lia.seat, lia.bot, lia.drove, lia.finished], ['Lia', A, hashCode(A), 0, false, 1, true]);
  assert.deepEqual([other.name, other.account, other.tag, other.seat], ['P1', null, null, 1]); assert.ok(o.rows.filter((r) => r.bot).every((r) => r.drove === 0 && r.seat === -1));
  for (const r of o.rows) {
    const mine = seen.filter((e) => e.k === r.idx && e.open), k = race.karts[r.idx];
    if (r.finished) { assert.equal(r.laps.length, 3); assert.equal(r.ticks, r.laps.reduce((a, b) => a + b)); assert.equal(r.ticks, k.finishTick - race.goTick); } else assert.equal(r.ticks, null);
    assert.equal(r.coins, mine.filter((e) => e.type === 'coin').reduce((s, e) => s + (e.coin === undefined ? e.n ?? 1 : 1), 0)); assert.equal(r.falls, mine.filter((e) => e.type === 'fall').length);
    assert.equal(r.itemsUsed, mine.filter((e) => e.type === 'itemUse').length); assert.equal(r.hitsTaken, mine.filter((e) => e.type === 'itemHit').length);
    assert.equal(r.drifts.reduce((a, b) => a + b), mine.filter((e) => e.type === 'miniTurbo').length); assert.ok(Object.values(r.hitsBy).reduce((a, b) => a + b, 0) <= r.hitsTaken);
    assert.ok(r.worstRank >= r.rank); if (r.finished) assert.ok(r.rankLastLap >= 1 && r.rankLastLap <= 8);
  }
  assert.ok(o.rows.some((r) => r.coins > 0) && o.rows.some((r) => r.hitsTaken > 0) && o.rows.some((r) => r.itemsUsed > 0), 'la prova non è vuota');
  assert.deepEqual(JSON.parse(JSON.stringify(o)), o, 'solo dati semplici: viaggia in rete');
});

test('contare non cambia la gara, e quanto si è guidato si misura', () => {
  const config = { trackId: 'prato', mode: MODE.RACE, cc: 100, seed: 3, items: true, players: players(6, 0) }, a = createRace(config), b = createRace(config), t = createTally(b);
  for (let i = 0; i < 1500; i++) { a.step(); b.step(); t.step(); } assert.deepEqual(a.snapshot(), b.snapshot());
  assert.equal(t.outcome({ id: 'x', kind: 'solo' }).complete, false, 'a metà gara non è finita');
  const { tally } = play({ players: players(4, 2), waitAll: true }, { each: (r) => { if (r.tick === r.goTick + 600) r.setBot(1, true); } });
  const o = tally.outcome({ id: 'y', kind: 'lan', people: [{ idx: 0, seat: -1, account: A }, { idx: 1, seat: -1, account: B }] }), left = o.rows.find((r) => r.idx === 1);
  assert.equal(left.bot, false); assert.ok(left.drove < 0.3, String(left.drove)); assert.equal(drove(left), false); assert.equal(drove(o.rows.find((r) => r.idx === 0)), true);
  assert.equal(addToStats(newStats(), o, 1).races, 0, 'ha guidato il computer'); assert.equal(addToStats(newStats(), o, 0).lanRaces, 0, 'e chi resta non ha avuto un avversario');
});

const row = (idx, over = {}) => ({ idx, id: `x${idx}`, name: `P${idx}`, account: null, tag: null, char: IO, body: 'moto', bot: true, team: null, seat: -1, rank: idx + 1, finished: true, ticks: 5000, laps: [1, 2, 3], drove: 0, coins: 4, rankLastLap: null, cup: null, ...over });
const me = (over = {}) => row(0, { account: A, tag: hashCode(A), bot: false, seat: 0, drove: 1, rank: 1, ...over });
const outcome = (rows, over = {}) => ({ v: 1, id: 'g-1', kind: 'solo', mode: MODE.RACE, rules: null, trackId: 'neon', cc: 150, laps: 3, skill: 'difficile', ticks: 5200, complete: true, context: null, rows, ...over });
const bots = (n) => Array.from({ length: n }, (_, i) => row(i + 1));
const rival = (idx, over = {}) => row(idx, { bot: false, drove: 1, tag: hashCode(B), name: 'Bea', ...over });

test('statistiche: gare, vittorie, preferiti, pista, rimonta', () => {
  let s = addToStats(newStats(), outcome([me({ rankLastLap: 6 }), ...bots(5)]), 0);
  assert.deepEqual([s.races, s.wins, s.podiums, s.ticks, s.coins, s.lanRaces], [1, 1, 1, 5000, 4, 0]); assert.deepEqual(s.byChar, { [IO]: { n: 1, w: 1 } }); assert.deepEqual(s.byTrack, { neon: { n: 1, w: 1, sum: 1 } }); assert.deepEqual(s.comeback, { from: 6, trackId: 'neon' });
  s = addToStats(s, outcome([me({ rank: 4, rankLastLap: 9, char: PILOTI[1] }), ...bots(5)], { trackId: 'prato' }), 0);
  assert.deepEqual([s.races, s.wins, s.podiums, s.comeback.from], [2, 1, 1, 6], 'si rimonta solo vincendo'); assert.deepEqual(s.byTrack.prato, { n: 1, w: 0, sum: 4 });
  const same = addToStats(s, outcome([me(), ...bots(3)], { complete: false }), 0); assert.equal(same, s, 'una gara abbandonata non conta');
  const alone = addToStats(s, outcome([me()], { mode: MODE.TRIAL }), 0); assert.deepEqual([alone.races, alone.wins, alone.ticks, alone.coins], [2, 1, 15000, 12]); assert.equal(addToStats(s, outcome([me()]), 0).wins, 1, 'da soli non si vince');
  const b = addToStats(s, outcome([me(), ...bots(3)], { mode: MODE.BATTLE, trackId: 'cortile' }), 0); assert.deepEqual([b.battles, b.races, b.byTrack.cortile], [{ n: 1, w: 1 }, 2, undefined]);
  const k = addToStats(s, outcome([me({ finished: false, rank: 3 }), ...bots(3)], { rules: { knockout: true } }), 0); assert.deepEqual([k.knockouts, k.races], [{ n: 1, w: 0 }, 3]);
  const team = addToStats(s, outcome([me({ rank: 3, team: 1 }), row(1, { rank: 1, team: 1 }), row(2, { rank: 2, team: 0 })], { mode: MODE.BATTLE, rules: { teams: true } }), 0); assert.equal(team.battles.w, 1, 'vince la squadra');
  assert.deepEqual(cleanStats(JSON.parse(JSON.stringify(k))), k); assert.deepEqual(cleanStats(null), newStats()); assert.deepEqual(cleanStats({ races: 'x', duels: { 'k!': { name: 1 } }, comeback: { from: 1 } }), newStats());
});

test('scontri diretti: per account, anche in LAN, senza contare gli ospiti, i compagni e chi non ha guidato', () => {
  const lan = (rows) => outcome(rows, { kind: 'lan' });
  let s = addToStats(newStats(), lan([me(), rival(1), ...[row(2), row(3)]]), 0);
  assert.deepEqual([s.lanRaces, s.lanWins, s.duels], [1, 1, { [hashCode(B)]: { name: 'Bea', w: 1, l: 0 } }]);
  s = addToStats(s, lan([me({ rank: 5 }), rival(1, { name: 'Bea nuova' }), rival(2, { tag: null }), rival(3, { tag: 'kaltro', drove: 0.2 }), rival(4, { tag: hashCode(A) })]), 0);
  assert.deepEqual(s.duels, { [hashCode(B)]: { name: 'Bea nuova', w: 1, l: 1 } }); assert.deepEqual([s.lanRaces, s.lanWins], [2, 1]);
  assert.deepEqual(addToStats(newStats(), outcome([me({ team: 0 }), rival(1, { team: 0 }), rival(2, { team: 1, tag: 'kb' })], { mode: MODE.BATTLE, rules: { teams: true } }), 0).duels, { kb: { name: 'Bea', w: 1, l: 0 } });
  for (let i = 0; i < MAX_DUELS + 5; i++) { s = addToStats(s, lan([me(), rival(1, { tag: `k${i}` })]), 0); if (i === 20) s = addToStats(s, lan([me(), rival(1, { tag: 'k0' })]), 0); }
  const kept = Object.keys(s.duels); assert.equal(kept.length, MAX_DUELS); assert.ok(kept.includes('k0'), 'chi si è rivisto resta'); assert.ok(!kept.includes(hashCode(B)) && !kept.includes('k1'));
});

test('caselle shiny: solo vittorie vere su quelle piste, contro sette Difficili', () => {
  const win = (over = {}, mine = {}, foes = bots(7)) => shinyTile(outcome([me(mine), ...foes], over), 0);
  assert.deepEqual(win(), { char: IO, trackId: 'neon' }); assert.deepEqual(win({ cc: 200, laps: 5 }), { char: IO, trackId: 'neon' }); assert.equal(SHINY_TRACKS.length, 12);
  for (const [what, got] of Object.entries({
    lenta: win({ cc: 100 }), corta: win({ laps: 2 }), facili: win({ skill: 'normale' }), pochi: win({}, {}, bots(6)), seconda: win({}, { rank: 2 }), 'non finita': win({ complete: false }), battaglia: win({ mode: MODE.BATTLE }),
    'non è una pista': win({ trackId: 'cortile' }), 'ha guidato il computer': win({}, { drove: 0.4 }), eliminazione: win({ rules: { knockout: true } }),
  })) assert.equal(got, null, what);
  const person = (i, over) => rival(i, over);
  assert.ok(win({}, {}, [...bots(5), person(6), person(7)]), 'una persona vale come un Difficile'); assert.equal(win({}, {}, [...bots(5), person(6), person(7, { finished: false, quit: true })]), null); assert.equal(win({}, {}, [...bots(5), person(6), person(7, { drove: 0.5 })]), null);
  assert.ok(win({ skill: 'facile' }, {}, Array.from({ length: 7 }, (_, i) => person(i + 1))), 'tutte persone');
});

test('prima del via si sa se la gara può valere una casella', () => {
  const ok = { trackId: 'neon', cc: 150, laps: 3, people: 1, bots: 7, skill: 'difficile' }, worth = (o) => shinyWorth({ ...ok, ...o });
  assert.ok(worth()); assert.ok(worth({ cc: 200, laps: 5, bots: 11 })); assert.ok(worth({ people: 3, bots: 5 })); assert.ok(worth({ people: 8, bots: 0, skill: 'facile' }), 'tutte persone');
  for (const bad of [{ cc: 100 }, { laps: 2 }, { bots: 6 }, { skill: 'normale' }, { people: 7, bots: 5, skill: 'facile' }, { trackId: 'cortile', mode: MODE.BATTLE }, { mode: MODE.TRIAL }, { rules: { knockout: true } }]) assert.equal(worth(bad), false, JSON.stringify(bad));
});

test('l\'esito si registra una volta sola, a ciascuno il suo', () => {
  const s = createSave(memory()), lia = s.active.code, bea = s.create({ name: 'Bea' }), rows = (a, b) => [me({ account: a, tag: hashCode(a) }), rival(1, { account: b, tag: b && hashCode(b), seat: 1, char: PILOTI[1] }), ...bots(8).slice(1)];
  const o = outcome(rows(lia, bea), { kind: 'schermo', id: 'uno', context: { cup: { id: 'saetta', cls: '150', race: 4, last: true } } });
  o.rows[0].cup = { place: 1, points: 57 }; o.rows[1].cup = { place: 3, points: 40 };
  const got = applyOutcome(s, o);
  assert.deepEqual(got.map((g) => [g.account, g.seat]), [[lia, 0], [bea, 1]]);
  assert.deepEqual(got[0].items, [{ kind: 'shiny', id: 'neon', char: IO, n: 1, total: 12 }, { kind: 'coppa', id: 'saetta:150', n: 1, total: 2 }, { kind: 'monete', id: 'gara', n: 14, total: 14, picked: 4, place: 10 }, { kind: 'monete', id: 'coppa:saetta:150', n: 20, total: 34 }]);
  assert.deepEqual(got[1].items.map((i) => [i.kind, i.id, i.n]), [['coppa', 'saetta:150', 3], ['monete', 'gara', 12], ['monete', 'coppa:saetta:150', 5]]); assert.deepEqual(s.account(bea).wallet, { coins: 17, earned: 17, paid: { 'coppa:saetta:150': 5 } });
  assert.deepEqual(s.account(lia).trophies['saetta:150'], { rank: 1, stars: 2, points: 57 }); assert.equal(s.account(bea).trophies['saetta:150'].rank, 3);
  assert.deepEqual([s.account(lia).stats.wins, s.account(bea).stats.wins, s.account(bea).stats.races], [1, 0, 1]); assert.equal(s.account(bea).stats.duels[hashCode(lia)].l, 1);
  const twice = applyOutcome(s, o); assert.deepEqual(twice.map((g) => g.items), [[], []]); assert.equal(s.account(lia).stats.races, 1);
  assert.deepEqual(applyOutcome(s, { ...o, id: 'due' }).map((g) => g.items.map((i) => i.id)), [['gara'], ['gara']], 'la casella e la coppa già prese non si ripetono, la gara nuova si paga'); assert.equal(s.account(lia).stats.races, 2); assert.deepEqual(s.account(lia).shiny, { [IO]: ['neon'] });

  const guest = applyOutcome(s, outcome([me({ account: null, tag: null }), ...bots(7)], { id: 'tre' })); assert.equal(guest[0].items[0].kind, 'shiny', 'l\'ospite vede ciò che avrebbe preso'); assert.equal(s.accounts.length, 2);
  assert.deepEqual(applyOutcome(s, outcome([rival(1), me({ account: 'c'.repeat(16) }), ...bots(3)], { id: 'quattro', kind: 'lan' })), [], 'account di altri computer'); assert.deepEqual(applyOutcome(s, null), []); assert.deepEqual(applyOutcome(s, { complete: true, rows: 4 }), []);
  const lanCup = { ...o, id: 'cinque', kind: 'lan', context: { cup: { id: 'saetta', cls: '200', race: 4, last: true } } }; applyOutcome(s, lanCup); assert.equal(s.account(lia).trophies['saetta:200'], undefined, 'le coppe in LAN non danno trofei');
  for (let i = 0; i < 40; i++) applyOutcome(s, { ...o, id: `serie-${i}` }); assert.equal(s.account(lia).seen.length, 32); assert.equal(s.account(lia).stats.races, 43);
});

test('trofei e impronte', () => {
  assert.deepEqual([trophyOf(1, 60, 4), trophyOf(1, 54, 4).stars, trophyOf(1, 48, 4).stars, trophyOf(1, 47, 4).stars, trophyOf(2, 60, 4).stars, trophyOf(4, 40, 4), trophyOf(0, 1, 4)], [{ rank: 1, stars: 3, points: 60 }, 2, 1, 0, 0, null, null]);
  assert.ok(betterTrophy({ rank: 1, stars: 0, points: 1 }, { rank: 2, stars: 0, points: 50 })); assert.ok(!betterTrophy({ rank: 1, stars: 1, points: 50 }, { rank: 1, stars: 1, points: 50 }));
  const all = new Set(Array.from({ length: 20000 }, (_, i) => hashCode(`codice${i}`))); assert.equal(all.size, 20000); assert.match(hashCode(''), /^k[a-z0-9]+$/); assert.equal(SHINY.foes, 7);
});
