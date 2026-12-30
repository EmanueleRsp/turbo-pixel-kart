// Battaglia a squadre: niente danni tra compagni con nessun oggetto, punteggio, vittoria, partenza e rete.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENAS, ITEMS, ITEM_IDS, TEAMS } from '../../shared/constants.js';
import { createRace } from '../../shared/sim/race.js';
import { applyBoost, hitKart } from '../../shared/sim/kart.js';
import { leadingTeam, mates, startSlot, teamScores } from '../../shared/sim/teams.js';
import { getTrack } from '../../shared/track/index.js';
import { createTally } from '../../shared/progress/tally.js';
import { addToStats, newStats } from '../../shared/progress/stats.js';
import { players } from '../net/helpers.js';
import { ctl, makeRace, openField, place, toGo } from './helpers.js';

const arena = openField(), sides = (...t) => t.map((team) => ({ team }));
/** Una battaglia in campo aperto: `t` dice la squadra di ciascuno. */
function fight(...t) {
  const r = makeRace(arena, { mode: 'battle', n: t.length, rules: { teams: true }, players: players(t.length, t.length).map((p, i) => ({ ...p, ...sides(...t)[i] })) });
  return toGo(r);
}
const hit = (r, k, by, item = 'disco') => { k.invT = 0; k.spinT = 0; return hitKart(r, k, 'spin', { by, item }); };

test('tra compagni nessun colpo vale; da soli sì, e contro gli altri come sempre', () => {
  const r = fight(0, 0, 1), [a, b, c] = r.karts;
  assert.ok(mates(a, b) && !mates(a, a) && !mates(a, c));
  assert.equal(hit(r, b, 0), false); assert.equal(b.balloons, 5);
  assert.equal(hit(r, a, 0), true); assert.equal(a.balloons, 4); assert.deepEqual(teamScores(r), [0, 0], 'colpirsi da soli non dà punti a nessuno');
  assert.equal(hit(r, c, 0), true); assert.equal(hit(r, c, 1), true);
  r.step();
  assert.deepEqual(r.rule.score, [2, 0]); assert.equal(leadingTeam(r), 0);
});

test('nessun oggetto fa danno a un compagno, e contro un avversario gli stessi oggetti funzionano', () => {
  const working = new Set();
  for (const id of ITEM_IDS) for (const foe of [false, true]) {
    // Chi usa l'oggetto ha l'altro una volta davanti e una volta alle spalle, così si provano lanci e lasciti.
    for (const [ahead, aim] of [[90, 0], [-70, -1], [40, 0]]) {
      const r = fight(0, foe ? 1 : 0, 1, 1), [a, b, c, d] = r.karts;
      place(a, 2000, 2000, 0, 0); place(b, 2000 + ahead, 2000, 0, 0); place(c, 3600, 3600, 0, 0); place(d, 3700, 3600, 0, 0);
      for (const k of r.karts) k.invT = 0;
      a.items = [{ id, charges: ITEMS[id].charges || 1 }, null];
      for (let i = 0; i < 300; i++) {
        r.setInput(0, ctl({ item: i % 12 < 5, aim, accel: ahead > 0 && i > 20 }));
        r.step();
        for (const e of r.events) {
          const on = (e.type === 'itemHit' || e.type === 'balloonLost' || e.type === 'crateOn' || e.type === 'cloudOn' || e.type === 'ink') && e.k === 1 && e.by === 0, stolen = e.type === 'steal' && e.from === 1;
          if (!on && !stolen) continue;
          if (foe) working.add(id); else assert.fail(`${id}: ${e.type} su un compagno`);
        }
      }
      if (!foe) assert.equal(b.balloons, 5, `${id} ha tolto un palloncino a un compagno`);
    }
  }
  assert.ok(working.size >= 12, `contro gli avversari colpiscono: ${[...working].join(', ')}`);
});

test('urti tra compagni: ci si spinge, ma stella e peperoncino non feriscono', () => {
  for (const arm of [(r, a) => applyBoost(r, a, 'pepper'), (r, a) => { a.starT = 300; }]) {
    const r = fight(0, 0, 1), [a, b] = r.karts;
    place(a, 2000, 2000, 0, 300); place(b, 2045, 2000, 0, 0); a.invT = b.invT = 0;
    arm(r, a);
    for (let i = 0; i < 30; i++) { r.setInput(0, ctl({ accel: true })); r.step(); }
    assert.equal(b.balloons, 5); assert.ok(b.x > 2046, 'la spinta resta');
  }
});

test('quel che lancia un compagno passa oltre senza sprecarsi', () => {
  const r = fight(0, 0, 1), [a, b, c] = r.karts;
  place(a, 2000, 2000, 0, 0); place(b, 2090, 2000, 0, 0); place(c, 2260, 2000, 0, 0);
  for (const k of r.karts) k.invT = 0;
  a.items = [{ id: 'disco', charges: 1 }, null];
  for (let i = 0; i < 90; i++) { r.setInput(0, ctl({ item: i < 5 })); r.step(); }
  assert.equal(b.balloons, 5); assert.equal(c.balloons, 4, 'colpisce chi sta dietro al compagno');
});

test('si chiude quando resta in piedi una squadra sola; vincono i punti e poi i palloncini', () => {
  const r = fight(0, 1, 0, 1), [a, b, c, d] = r.karts;
  for (let i = 0; i < 5; i++) hit(r, b, 0);
  r.step(); assert.equal(r.isOver(), false, 'la Luna ha ancora un kart');
  for (let i = 0; i < 2; i++) hit(r, a, 3);
  for (let i = 0; i < 5; i++) hit(r, d, -1, 'buccia');
  r.step();
  assert.ok(r.isOver()); assert.deepEqual(r.rule.score, [5, 2]);
  assert.deepEqual(r.finishOrder.map((i) => r.karts[i].team), [0, 0, 1, 1]);
  assert.equal(r.finishOrder[0], 0); assert.equal(c.rank, 2, 'chi non ha segnato vince con la sua squadra');
  const s = fight(0, 1, 0, 1); hit(s, s.karts[0], -1, 'buccia'); assert.equal(leadingTeam(s), 1, 'a pari punti conta chi ha più palloncini');
});

test('due squadre complete, sempre in divisa e ai due lati di ogni arena', () => {
  for (const { id } of ARENAS) {
    const r = createRace({ trackId: id, cc: 100, seed: 3, rules: { teams: true }, players: players(12).map((p) => ({ ...p, paint: 'oro', color: '#123456' })) });
    assert.equal(r.config.mode, 'battle'); assert.ok(r.karts.every((k) => k.color === TEAMS[k.team].color)); assert.ok(r.config.players.every((p) => p.paint === ''));
    const at = r.karts.map((k) => `${Math.round(k.x)},${Math.round(k.y)}`); assert.equal(new Set(at).size, 12, 'un posto a testa');
    const mean = (t, key) => r.karts.filter((k) => k.team === t).reduce((n, k) => n + k[key], 0) / 6;
    assert.ok(Math.hypot(mean(0, 'x') - mean(1, 'x'), mean(0, 'y') - mean(1, 'y')) > 250, id);
    assert.equal(startSlot({ players: players(3) }, getTrack(id).starts, 2), 2, 'senza squadre resta l\'ordine della griglia');
  }
});

test('battaglia intera tra bot: nessun colpo amico, ripetibile, e la statistica conta la vittoria di squadra', () => {
  const play = () => {
    const r = createRace({ trackId: 'cratere', cc: 150, seed: 77, rules: { teams: true }, players: players(12, 2).map((p, i) => ({ ...p, bot: true, team: i < 6 ? 0 : 1 })) }), tally = createTally(r);
    let hits = 0;
    while (!r.isOver()) {
      r.step(); tally.step();
      for (const e of r.events) if (e.type === 'itemHit' && e.by >= 0 && e.by !== e.k) { hits++; assert.notEqual(r.karts[e.by].team, r.karts[e.k].team); }
    }
    return { r, tally, hits };
  };
  const { r, tally, hits } = play(), again = play();
  assert.ok(hits > 15); assert.deepEqual(again.r.finishOrder, r.finishOrder); assert.deepEqual(again.r.rule, r.rule);
  assert.deepEqual(r.rule.score, teamScores(r));
  const last = r.finishOrder[5], o = tally.outcome({ id: 'x', kind: 'solo', people: [{ idx: last, seat: 0, account: null }] });
  assert.equal(o.rows.find((x) => x.idx === last).team, r.karts[r.finishOrder[0]].team);
  Object.assign(o.rows.find((x) => x.idx === last), { bot: false, drove: 1e6 });
  assert.deepEqual(addToStats(newStats(), o, last).battles, { n: 1, w: 1 }, 'vince tutta la squadra');
});

test('un\'istantanea a metà battaglia riprende uguale', () => {
  const cfg = { trackId: 'cortile', cc: 100, seed: 9, rules: { teams: true }, players: players(8) }, a = createRace(cfg), b = createRace(cfg);
  for (let i = 0; i < 1500; i++) a.step();
  b.applySnapshot(JSON.parse(JSON.stringify(a.snapshot())));
  for (let i = 0; i < 600; i++) { a.step(); b.step(); }
  assert.deepEqual(b.rule, a.rule); assert.deepEqual(b.karts.map((k) => [k.x, k.y, k.balloons, k.team]), a.karts.map((k) => [k.x, k.y, k.balloons, k.team]));
});
