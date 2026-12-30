// Dalla gara vera al portamonete: si corrono le prove con una persona simulata e si guarda che cosa resta nell'account.
import { IO } from '../own.js';
import '../menu/loader.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { runCrystals } from '../../tools/crystal-driver.mjs';
import { runTrial } from '../../tools/trial-driver.mjs';
const { createSave } = await import('../../client/game/save.js');
const { applyOutcome } = await import('../../client/game/rewards.js');
const { receiptOf } = await import('../../client/ui/receipt.js');
const { createCup } = await import('../../client/game/cup.js');
const { GEMS, LANDS, ONCE_PAY, TICK } = await import('/shared/constants.js');
const { createRace } = await import('/shared/sim/race.js');
const { initBot, thinkBot } = await import('/shared/sim/ai.js');
const { createTally } = await import('/shared/progress/tally.js');
const { crystalSeconds, eventConfig, gemCup, relicTimes } = await import('/shared/giro/events.js');
const { newGiro } = await import('/shared/giro/rules.js');

const ME = { id: 'g1', name: 'Uno', char: IO, body: 'classico', skill: 1 };
const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k) }; };
let n = 0;
/** Corre `config` fino in fondo; `each(race)` a ogni tick. → esito con la persona di `account`. */
function run(config, account, context, { each, skill = 'normale' } = {}) {
  const race = createRace(config), tally = createTally(race), idx = config.players.findIndex((p) => !p.bot), me = race.karts[idx];
  initBot(race, me);
  for (let i = 0; i < 400 * TICK && !race.isOver(); i++) {
    if (!me.finished) race.setInput(idx, thinkBot(race, me));
    each?.(race); race.step(); tally.step();
  }
  assert.ok(race.isOver(), 'la gara finisce');
  return tally.outcome({ id: `gara${++n}`, kind: 'solo', skill, context, people: [{ idx, seat: 0, account }] });
}
const setup = () => { const save = createSave(memory()); return { save, one: save.active.code }; };

test('un trofeo: il premio e le sue monete, una volta sola', () => {
  const { save, one } = setup(), id = 'trofeo:prato';
  // Avversari quasi fermi: qui si prova la strada del premio, non quanto è dura.
  const config = eventConfig(id, { cc: 50, players: [ME], seed: 5 }); config.players.forEach((p) => { if (p.bot) p.skill = 0; });
  let o = run({ ...config, items: false }, one, { event: id }), got = applyOutcome(save, o);
  assert.equal(o.rows.find((r) => !r.bot).rank, 1);
  const a = save.account(one), [{ items }] = got;
  assert.deepEqual(a.giro.trophies, { prato: true }); assert.deepEqual(items.filter((i) => i.kind === 'trofeo'), [{ kind: 'trofeo', id: 'prato', n: 1, total: 4 }]);
  assert.equal(items.find((i) => i.id === id && i.kind === 'monete').n, ONCE_PAY.trophy); assert.equal(a.wallet.paid[id], ONCE_PAY.trophy);
  assert.ok(receiptOf(items).some((l) => /^Trofeo di /.test(l.text)));
  assert.deepEqual(applyOutcome(save, o).map((g) => g.items), [[]], 'lo stesso esito non paga due volte');
  o = { ...o, id: 'altra' }; got = applyOutcome(save, o);
  assert.deepEqual(got[0].items.map((i) => i.id), ['gara'], 'rifarla paga solo la gara');
  assert.deepEqual(applyOutcome(save, { ...o, id: 'rete', kind: 'lan' }).flatMap((g) => g.items.filter((i) => i.kind === 'trofeo')), []);
});

test('una reliquia corsa davvero: le casse fermano il tempo e il grado viene dal cronometro', () => {
  const { save, one } = setup(), id = 'reliquia:laguna', cc = 100, { trackId, rules } = eventConfig(id, { players: [ME] });
  let tally = null;
  runTrial({ track: trackId, rules, cc, skill: 0.9, seed: 2, each: (race) => { tally ??= createTally(race); tally.step(); } });
  const o = tally.outcome({ id: 'reliquia', kind: 'solo', context: { event: id }, people: [{ idx: 0, seat: 0, account: one }] }), { crates, ticks } = o.rows[0];
  assert.ok(crates.broken >= 14); assert.ok(crates.ticks < ticks - 20 * TICK, `${crates.ticks} contro ${ticks}`);
  const grade = relicTimes('laguna', cc).filter((t) => crates.ticks <= t).length; assert.ok(grade >= 1);
  applyOutcome(save, o);
  assert.deepEqual(save.account(one).giro.relics.laguna, { grade, ticks: crates.ticks, times: { [cc]: crates.ticks } }); assert.equal(save.account(one).wallet.paid[id], ONCE_PAY.relic * grade);
});

test('i cristalli: nel tempo dato si prendono tutti, senza si perde e conta come sconfitta', () => {
  for (const l of LANDS) { const cc = 100, runs = [1, 2, 3, 4, 5, 6].map((seed) => runCrystals({ track: l.arena, cc, seed, seconds: crystalSeconds(l.id, 'normale') }).left); assert.ok(runs.filter((r) => r === 0).length >= 2, `${l.arena}: ${runs}`); }
  const { save, one } = setup(), id = 'cristalli:terracasa', config = eventConfig(id, { players: [ME] });
  let o = run({ ...config, rules: { crystals: { seconds: 2 } } }, one, { event: id });
  applyOutcome(save, o); assert.deepEqual([save.account(one).giro.crystals, save.account(one).giro.losses], [{}, { [id]: 1 }]);
  o = run(config, one, { event: id }, { each: (race) => { const i = race.rule.got.indexOf(false); if (i >= 0) { const { x, y, z = 0 } = race.track.crystals[i]; Object.assign(race.karts[0], { x, y, z, vx: 0, vy: 0, vz: 0, spinT: 0, onGround: !z }); } } });
  assert.equal(o.rows[0].crystals, 20); applyOutcome(save, o);
  assert.deepEqual([save.account(one).giro.crystals, save.account(one).giro.losses, save.account(one).wallet.paid['gettone:terracasa']], [{ terracasa: true }, {}, ONCE_PAY.token]);
});

test('una gemma: quattro gare come una coppa, il premio alla fine e nessun trofeo di coppa', () => {
  const { save, one } = setup(), id = 'gemma:rossa', first = eventConfig(id, { players: [ME], seed: 3 }), cup = createCup({ cup: gemCup('rossa'), cls: String(first.cc), drivers: first.players });
  const g = GEMS.find((e) => e.id === 'rossa');
  for (let r = 0; r < 4; r++) {
    assert.equal(cup.done, false); assert.equal(cup.trackId, g.tracks[r]);
    const config = eventConfig(id, { players: [ME], seed: r + 1, race: cup.raceN, drivers: cup.grid() }); assert.equal(config.trackId, g.tracks[r]); assert.equal(config.players.length, 12);
    // Si guarda la contabilità della coppa, non la guida: l'ordine d'arrivo lo si dà a mano, con la persona sempre prima.
    const order = [...config.players].sort((a, b) => a.bot - b.bot), last = r === 3; cup.addResults(order.map((p) => p.id));
    const table = cup.done ? cup.table() : null;
    const rows = order.map((p, i) => ({ idx: config.players.indexOf(p), id: p.id, char: p.char, body: p.body, bot: p.bot, seat: p.bot ? -1 : 0, account: p.bot ? null : one, drove: p.bot ? 0 : 1, rank: i + 1, finished: true, ticks: 6000 + i, laps: [2000, 2000, 2000 + i], coins: 0, letters: 0, crates: null, crystals: null, cup: table?.[p.id] || null, hitsBy: {}, drifts: [0, 0, 0], worstRank: i + 1 }));
    const got = applyOutcome(save, { v: 1, id: `gemma${r}`, kind: 'solo', mode: config.mode, rules: null, trackId: config.trackId, cc: config.cc, laps: 3, items: true, skill: 'normale', ticks: 6000, complete: true, context: { event: id, cup: { id: cup.cup.id, cls: cup.cls, race: cup.raceN, last: cup.done } }, rows });
    assert.deepEqual(got[0].items.filter((i) => i.kind !== 'monete').map((i) => `${i.kind}:${i.id}`), last ? ['gemma:rossa', 'kart:carrello'] : []);
  }
  const a = save.account(one);
  assert.deepEqual([a.giro.gems, a.trophies, a.wallet.paid[id]], [{ rossa: true }, {}, ONCE_PAY.gem]);
});

test('fuori dalla campagna il Giro non si tocca, e nel salvataggio torna com\'era', () => {
  const { save, one } = setup();
  assert.equal(save.account(one).giro, null);
  save.update(one, () => ({ giro: { ...newGiro(), cc: 150, trophies: { neon: true, finta: true } } }));
  assert.equal(save.account(one).giro.cc, 150);
});
