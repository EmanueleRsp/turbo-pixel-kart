import test from 'node:test';
import assert from 'node:assert/strict';
import { TICK } from '../../shared/constants.js';
import { createRace } from '../../shared/sim/race.js';
import { ALONE_TICKS, cutOf, knockoutLaps, lastSafe } from '../../shared/sim/rules/knockout.js';
import { createTally } from '../../shared/progress/tally.js';
import { raceCoins } from '../../shared/progress/coins.js';
import { addToStats, newStats } from '../../shared/progress/stats.js';
import { players } from '../net/helpers.js';

const race = (n, over = {}) => createRace({ trackId: 'prato', cc: 150, seed: 5, players: players(n, over.humans || 0), rules: { knockout: true }, ...over });
/** Porta `k` a un passo dal chiudere il suo giro `lap`, senza correre davvero. */
const toLine = (r, k, lap) => { const L = r.track.length, p = r.track.respawnAt(L - 20); Object.assign(k, { x: p.x, y: p.y, z: 0, ang: p.ang, vx: Math.cos(p.ang) * 380, vy: Math.sin(p.ang) * 380, speed: 380, lap, cp: 7, sec: 7, s: L - 20, seg: r.track.path.length - 2, lost: false, spinT: 0, respawnT: 0, invT: 60 }); };
const start = (r) => { while (r.phase === 'countdown') r.step(); return r; };

test('i giri sono quanti ne servono perché resti uno solo', () => {
  assert.deepEqual([2, 3, 4, 5, 6, 8, 11, 12].map(knockoutLaps), [1, 1, 2, 2, 3, 4, 5, 6]);
  assert.equal(race(12, { laps: 3 }).config.laps, 6, 'il numero chiesto non conta');
  assert.equal(createRace({ trackId: 'prato', laps: 2, players: players(12) }).config.laps, 2, 'nelle altre gare sì');
});

test('gara intera: due fuori a ogni giro, classifica in ordine inverso d\'uscita', () => {
  const r = race(12), tally = createTally(r), rounds = [];
  while (!r.isOver() && r.tick < 400 * TICK) {
    const before = cutOf(r);
    r.step(); tally.step();
    const gone = r.events.filter((e) => e.type === 'eliminated');
    if (!gone.length) continue;
    rounds.push(gone.map((e) => e.k));
    assert.deepEqual(gone.map((e) => e.k), before, 'escono quelli che erano sotto la riga');
    assert.ok(gone.every((e) => e.round === rounds.length && r.karts[e.k].outRound === rounds.length));
  }
  assert.ok(r.isOver());
  assert.deepEqual(rounds.map((g) => g.length), [2, 2, 2, 2, 2, 1]);
  assert.equal(r.trackState, 3, 'dopo il terzo giro la pista resta com\'è');
  const order = r.standings(), winner = r.karts[order[0]];
  assert.ok(winner.finished && !winner.out);
  assert.deepEqual(order.slice(1), rounds.flat().sort((a, b) => r.karts[b].outRound - r.karts[a].outRound || r.karts[b].prog - r.karts[a].prog));
  const o = tally.outcome({ id: 'x', kind: 'solo', skill: 'normale' });
  assert.ok(o.complete); assert.deepEqual(o.rows.map((x) => x.out), [null, 6, 5, 5, 4, 4, 3, 3, 2, 2, 1, 1]);
  assert.ok(raceCoins(o, order[11]).total > 0, 'anche chi esce al primo taglio prende qualcosa');
  assert.ok(raceCoins(o, order[0]).place > raceCoins(o, order[5]).place);
});

test('si lotta fino alla riga: il primo che passa non elimina nessuno, il taglio arriva con l\'ultimo che si salva', () => {
  const r = start(race(4, { humans: 1 })), L = r.track.length, out = () => r.karts.filter((k) => k.out).map((k) => k.idx), run = (n) => { for (let i = 0; i < n; i++) r.step(); };
  // Il primo passa; gli altri tre sono ancora lontani, coi due dietro vicini tra loro.
  r.karts.forEach((k, i) => { if (i) { const p = r.track.respawnAt(L * (0.5 - i * 0.05)); Object.assign(k, { x: p.x, y: p.y, ang: p.ang, lap: 1, cp: 3, sec: 3, s: L * (0.5 - i * 0.05), seg: Math.floor(r.track.path.length * (0.5 - i * 0.05)) }); } });
  toLine(r, r.karts[0], 1); run(30);
  assert.equal(r.karts[0].lap, 2); assert.deepEqual(out(), [], 'il primo ha chiuso il giro e corrono ancora tutti'); assert.equal(r.rule.round, 0);
  const safe = lastSafe(r); assert.notEqual(safe.idx, 0);
  // Chi era sotto la riga la supera prima del traguardo: si salva lui.
  const late = r.karts[cutOf(r)[0]]; toLine(r, late, 1); run(30);
  assert.ok(late.lap === 2 && !late.out); assert.equal(out().length, 2); assert.ok(out().includes(safe.idx), 'fuori chi si è fatto superare'); assert.equal(r.rule.round, 1);
});

test('chi è fuori non corre, non prende nulla e non torna; le statistiche contano la sua gara', () => {
  const r = start(race(4, { humans: 1 })), tally = createTally(r), me = r.karts[0];
  toLine(r, r.karts[2], 1); toLine(r, r.karts[1], 1); r.karts[3].prog = 10; me.prog = 20; me.rank = 4;
  for (let i = 0; i < 30 && !me.out; i++) { r.step(); tally.step(); }
  assert.ok(me.out); assert.equal(me.outRound, 1);
  assert.deepEqual([...cutOf(r)].length, 1, 'ne restano due: uno solo è in bilico');
  const at = [me.x, me.y];
  for (let i = 0; i < 60; i++) { r.setInput(0, { accel: true, item: true }); r.step(); tally.step(); }
  assert.deepEqual([me.x, me.y], at);
  while (!r.isOver() && r.tick < 200 * TICK) { r.step(); tally.step(); }
  assert.ok(r.isOver());
  const o = tally.outcome({ id: 'y', kind: 'solo', people: [{ idx: 0, seat: 0, account: null }] }), s = addToStats(newStats(), o, 0);
  assert.deepEqual([s.races, s.wins, s.knockouts], [1, 0, { n: 1, w: 0 }]);
});

test('uscita l\'ultima persona: da soli si va fino in fondo, con endAlone si chiude dopo poco', () => {
  for (const endAlone of [false, true]) {
    const r = start(race(6, { humans: 1, endAlone })), me = r.karts[0];
    Object.assign(me, { out: true, outRound: 1 }); r.rule.round = 1;
    for (let i = 0; i < ALONE_TICKS + 5; i++) r.step();
    assert.equal(r.isOver(), endAlone);
    if (endAlone) assert.equal(r.standings().at(-1), 0);
  }
});

test('istantanea a metà gara: riparte identica', () => {
  const a = race(8); for (let i = 0; i < 45 * TICK; i++) a.step();
  assert.ok(a.rule.round >= 1);
  const b = race(8); b.applySnapshot(JSON.parse(JSON.stringify(a.snapshot())));
  for (let i = 0; i < 20 * TICK; i++) { a.step(); b.step(); }
  assert.deepEqual(b.snapshot(), a.snapshot());
});
