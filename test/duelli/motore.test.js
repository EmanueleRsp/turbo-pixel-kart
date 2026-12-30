// Il motore dei duelli con un rivale finto: preavvisi, serie e pause, punto debole, tregua, elastico.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CHARACTERS, KARTS } from '../../shared/constants.js';
import { createRace } from '../../shared/sim/race.js';
import { CAST } from '../../shared/sim/duel/cast.js';
import { CUE, SPRINT, tether } from '../../shared/sim/duel/index.js';
import { laneOf, laneSpot, roomy } from '../../shared/sim/duel/steer.js';
import { courseOf } from '../../shared/sim/ai/course.js';
import { hitKart } from '../../shared/sim/kart.js';

const char = CHARACTERS[0].id, body = KARTS[0].id;
const move = { time: 40 }, far = { ...move, reach: 1e5 };
const duel = {
  top: [[0.2, 0.8], [0.8, 0.98]], chase: [[0.2, 0.1], [0.8, 0.1]], wear: 0.02,
  moves: 3, gap: 60, rest: 200, tired: { t: 90, pace: 0.8 }, front: { ...far, big: { ...far, time: 50 } }, back: { ...far, big: { ...far, time: 50 } },
};
CAST.finto = { front: { ...move, every: 300 }, back: { ...move, every: 300 }, duel, rematch: { ...duel, moves: 4 } };
const make = (over = {}, me = {}, seed = 7, items = true) => createRace({
  trackId: 'prato', cc: 100, seed, items, rules: { duel: { rival: 'finto', level: 1, ...over } },
  players: [{ id: 'r', char, body, bot: true, skill: 0.6, rival: 'finto' }, { id: 'g', char, body, bot: true, skill: 0.6, ...me }],
});
function run(race, ticks, each = () => {}) {
  const seen = [];
  for (let i = 0; i < ticks && !race.isOver(); i++) { race.step(); each(race); for (const e of race.events) if (e.type.startsWith('rival')) seen.push({ ...e, tick: race.tick }); }
  return seen;
}

test('ogni mossa è annunciata almeno un secondo prima, anche nella rivincita', () => {
  for (const level of [1, 2]) {
    const seen = [7, 8].flatMap((seed) => run(make({ level }, {}, seed), 4500));
    let cue = null, moves = 0;
    for (const e of seen) {
      if (e.type === 'rivalCue') cue = e;
      if (e.type === 'rivalMove') { moves++; assert.ok(cue && cue.move === e.move && e.tick - cue.tick >= 60, `preavviso di ${e.tick - cue?.tick} tick`); cue = null; }
    }
    assert.ok(moves >= 2, `solo ${moves} mosse`);
  }
  assert.ok(CUE >= 60);
});

test('conta quante volte e con che cosa il rivale ha preso ciascuno', () => {
  const race = make();
  while (race.phase === 'countdown') race.step();
  race.karts[1].invT = 0;
  duel.weak = (r, k) => { if (!k.duel.struck[1]) hitKart(r, r.karts[1], 'spin', { by: 0, item: 'prova' }); return false; };
  race.step(); race.step(); delete duel.weak;
  assert.deepEqual(race.karts[0].duel.struck, { 1: { prova: 1 } });
});

test('un colpo durante il preavviso annulla la mossa', () => {
  const race = make();
  let hit = false;
  for (let i = 0; i < 4000 && !hit; i++) { race.step(); if (race.karts[0].duel.cueT > 20) { race.karts[0].invT = 0; hitKart(race, race.karts[0], 'spin', { by: 1 }); hit = true; } }
  assert.ok(hit); race.step();
  assert.equal(race.karts[0].duel.cueT, 0); assert.equal(race.karts[0].duel.move, '');
});

test('le mosse vanno a serie: l\'ultima è quella grossa, poi una pausa; nella rivincita la serie è più lunga', () => {
  for (const [level, long] of [[1, 3], [2, 4]]) {
    let big = 0, pauses = 0, was = 0;
    run(make({ level }), 6000, (r) => {
      const d = r.karts[0].duel;
      if (d.move) assert.equal(d.big, d.turn === long - 1, 'solo l\'ultima è grossa');
      if (r.events.some((e) => e.type === 'rivalMove')) big += d.big;
      if (d.restT > was) { pauses++; assert.equal(d.turn, 0, 'la pausa viene a serie finita'); }
      was = d.restT;
    });
    assert.ok(big >= 2 && pauses >= 2, `${big} serie intere, ${pauses} pause`);
  }
});

test('resta senza fiato, e da lì in poi va un po\' più piano, solo se la serie è stata schivata: chi è in tregua non ha schivato niente', () => {
  const tired = (hits, spared) => {
    if (hits) duel.front.start = duel.back.start = (r, k, foe) => { foe.invT = 0; hitKart(r, foe, 'spin', { by: k.idx, item: 'prova' }); };
    const race = make({}, {}, 7, false), { base } = race.karts[0].duel, weak = run(race, 5000, (r) => { if (spared) r.karts[1].invT = 60; }).filter((e) => e.type === 'rivalWeak').length;
    delete duel.front.start; delete duel.back.start; assert.ok(Math.abs(race.karts[0].duel.base - base * 0.98 ** weak) < 1e-9); return weak;
  };
  assert.ok(tired(false) >= 2); assert.equal(tired(true), 0); assert.equal(tired(false, true), 0);
  // Un colpo partito con l'ultima mossa arriva dopo: vale come preso, e il rivale non resta senza fiato.
  let late = 0; const race = make({}, {}, 7, false);
  duel.weak = (r, k) => { if (k.duel.judgeT === 20) { late++; r.karts[1].invT = 0; hitKart(r, r.karts[1], 'spin', { by: 0, item: 'prova' }); } return false; };
  const weak = run(race, 5000).filter((e) => e.type === 'rivalWeak').length; delete duel.weak;
  assert.ok(late >= 2); assert.equal(weak, 0);
});

test('chi è stato colpito ha una tregua che si allunga a ogni colpo; un rivale robusto si riprende prima e non si ferma due volte di fila', () => {
  const race = make(), [r, g] = race.karts, truces = [];
  duel.tough = { stun: 0.5, guard: 240 };
  while (race.phase === 'countdown') race.step();
  for (let n = 0; n < 2; n++) {
    duel.weak = (q) => { if (g.duelTest !== n) { g.duelTest = n; g.invT = 0; hitKart(q, g, 'spin', { by: 0, item: 'prova' }); } return false; };
    race.step(); truces.push(g.invT);
  }
  assert.ok(truces[0] >= 150 && truces[1] > truces[0], truces.join());
  duel.weak = (q) => { if (!r.duelTest) { r.duelTest = 1; r.invT = 0; hitKart(q, r, 'spin', { by: 1, item: 'disco' }); } return false; };
  const plain = make(); while (plain.phase === 'countdown') plain.step(); hitKart(plain, plain.karts[1], 'spin', {});
  race.step(); delete duel.weak; delete duel.tough;
  assert.ok(r.spinT <= plain.karts[1].spinT * 0.5 + 1); assert.ok(r.invT >= 240);
});

test('elastico: davanti aspetta, dietro recupera fino a un tetto; niente rimonta mentre riposa né alla fine', () => {
  const race = make(), k = race.karts[0], lap = race.track.lapUnit;
  k.prog = lap;
  assert.ok(Math.abs(tether(race, k, 710) + 0.25) < 1e-9 && tether(race, k, 900) < -0.35 && tether(race, k, 9000) === tether(race, k, 5000)); assert.equal(tether(race, k, 300), 0);
  assert.ok(tether(race, k, -200) > 0 && tether(race, k, -200) < tether(race, k, -5000)); assert.ok(Math.abs(tether(race, k, -5000) - 0.1) < 1e-9);
  k.duel.restT = 10; assert.equal(tether(race, k, -5000), 0); k.duel.restT = 0;
  k.prog = (race.config.laps - SPRINT / 2) * lap; assert.equal(tether(race, k, -5000), 0); assert.ok(tether(race, k, 2000) < 0);
  k.prog = lap; assert.ok(tether(race, k, -5000) > 0); race.karts[1].prog = (race.config.laps - SPRINT / 2) * lap; assert.equal(tether(race, k, -5000), 0, 'conta anche dov\'è chi è davanti');
});

test('più forte del solito: va di più, recupera di più e supera il tetto; all\'ultimo giro si lascia staccare prima di aspettare', () => {
  const plain = make(), strong = make(), rule = { push: 0.05, hold: 900 }, race = createRace({ ...strong.config, rules: { duel: { ...strong.config.rules.duel, ...rule } } });
  const [a, b] = [plain, race].map((r) => r.karts[0]), lap = race.track.lapUnit; a.prog = b.prog = lap;
  assert.ok(Math.abs(b.duel.base - a.duel.base * 1.05) < 1e-9); assert.ok(b.duel.cap > a.duel.cap); assert.ok(tether(race, b, -5000) > tether(plain, a, -5000));
  assert.equal(tether(race, b, 900), tether(plain, a, 900), 'fino all\'ultimo giro aspetta come sempre');
  a.prog = b.prog = (race.config.laps - 0.9) * lap; assert.equal(tether(race, b, 1200), 0); assert.ok(tether(plain, a, 1200) < 0 && tether(race, b, 3000) < 0);
});

test('più agguerrito: attacca più spesso e a serie più lunghe, ma il preavviso è lo stesso; più calmo: più di rado', () => {
  const go = (fury) => { const { config } = make({}, {}, 7, false), race = createRace({ ...config, rules: { duel: { ...config.rules.duel, fury } } }), cues = []; let from = 0;
    for (let i = 0; i < 4000; i++) { race.step(); for (const e of race.events) { if (e.type === 'rivalCue') from = race.tick; if (e.type === 'rivalMove') cues.push(race.tick - from); } } return cues; };
  const calm = go(-0.3), plain = go(0), wild = go(0.3);
  assert.ok(wild.length > plain.length && plain.length > calm.length, [wild.length, plain.length, calm.length].join()); assert.equal(new Set([...calm, ...plain, ...wild]).size, 1);
});

test('la pausa lascia sempre il tempo di giudicare la serie, e senza fiato non recupera', () => {
  const { config } = make({}, {}, 7, false), race = createRace({ ...config, rules: { duel: { ...config.rules.duel, fury: 0.9 } } }), [r] = race.karts; let weak = 0, pauses = 0, was = 0;
  for (let i = 0; i < 5000 && !race.isOver(); i++) {
    race.step(); const d = r.duel; if (d.restT > was) { pauses++; assert.ok(d.restT >= 74 && d.judgeT >= 74, `${d.restT} ${d.judgeT}`); } was = d.restT;
    if (d.weakT > 0) { weak++; assert.ok(tether(race, r, -400) <= 0, `tick ${race.tick}`); }
  }
  assert.ok(pauses > 1 && weak > 0, `${pauses} pause, ${weak} tick senza fiato`);
});

test('l\'avviso «è senza fiato» parte ogni volta, anche se nella pausa era già debole', () => {
  CAST.stanco = { ...CAST.finto, duel: { ...duel, weak: (race, k) => k.duel.restT > 0 } };
  const { config } = make({}, {}, 7, false), race = createRace({ ...config, players: config.players.map((p) => (p.rival ? { ...p, rival: 'stanco' } : p)), rules: { duel: { ...config.rules.duel, rival: 'stanco' } } }), [r] = race.karts;
  let tired = 0, told = 0, was = 0;
  for (let i = 0; i < 5000 && !race.isOver(); i++) { race.step(); if (r.duel.weakT > was) tired++; was = r.duel.weakT; told += race.events.filter((e) => e.type === 'rivalWeak' && e.t > 0).length; }
  delete CAST.stanco; assert.ok(tired > 0); assert.equal(told, tired);
});

test('chi attacca da dietro guarda se c\'è posto dove arriva il colpo, e la corsia di chi lo riceve si ritrova più avanti sulla strada', () => {
  const race = make(), [r, g] = race.karts, [road] = courseOf(race.track).rails, wide = (i) => road.hi[i] - road.lo[i];
  g.speed = r.speed = 300; g.seg = 40; g.prog = 1000; r.prog = 500;
  assert.ok(roomy(race, r, g));
  const { lo, hi } = road, at = 40 + Math.round((300 * 1.4) / road.step), was = [lo[at], hi[at]];
  assert.ok(wide(at) > 110); lo[at] = -30; hi[at] = 30; assert.equal(roomy(race, r, g), false); [lo[at], hi[at]] = was;
  const n = 40 + Math.round(300 / road.step), p = laneSpot(race, g, 25, 1); assert.ok(Math.abs(laneOf(race, { ...p, seg: n }) - 25) < 1);
});

test('il punto debole si annuncia e finisce; il rivale non prende oggetti; stessa gara, stesso esito', () => {
  const race = make(), seen = run(race, 5000, (r) => assert.equal(r.karts[0].items.filter(Boolean).length, 0));
  assert.ok(seen.some((e) => e.type === 'rivalWeak'));
  const again = make(); run(again, 5000);
  assert.deepEqual(JSON.parse(JSON.stringify(again.karts)), JSON.parse(JSON.stringify(race.karts)));
});

test('in una gara normale il rivale usa la mossa più di rado e non ha andatura propria', () => {
  const bots = Array.from({ length: 6 }, (_, i) => ({ id: `b${i}`, char, body, bot: true, skill: 0.6 }));
  const race = createRace({ trackId: 'prato', cc: 100, seed: 7, items: true, players: [{ id: 'r', char, body, bot: true, skill: 0.6, rival: 'finto' }, ...bots] });
  const moves = run(race, 6000).filter((e) => e.type === 'rivalMove');
  assert.ok(moves.length >= 1 && moves.length <= 8, `${moves.length} mosse`);
  assert.equal(race.karts[0].duel.base, 0);
  assert.ok(race.karts.slice(1).every((k) => !k.duel));
});
