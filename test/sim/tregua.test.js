// Meno botte a catena: la tregua dopo un colpo, gli urti attutiti nel gruppo, i bot che risparmiano solo chi è in tregua.
import { IO } from '../own.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { MODE } from '../../shared/constants.js';
import { hitKart } from '../../shared/sim/kart.js';
import { putItem } from '../../shared/sim/items/slots.js';
import { handleButton } from '../../shared/sim/items/use.js';
import { collide } from '../../shared/sim/items/collide.js';
import { spawn } from '../../shared/sim/items/spawn.js';
import { createRace } from '../../shared/sim/race.js';
import { NET_SKILLS } from '../../shared/net/protocol.js';
import { watchWeapons } from '../../tools/weapon-watch.mjs';
import { GAS, ctl, makeRace, openField, place, toGo } from './helpers.js';

const FIELD = openField();
const race = (n = 3, o = {}) => toGo(makeRace(FIELD, { n, items: true, ...o }));
const apart = (r) => r.karts.forEach((k, i) => place(k, 1200, 1200 + i * 300, 0));
const step = (r, n, cmd = {}) => { const e = []; for (let i = 0; i < n; i++) { r.karts.forEach((k) => r.setInput(k.idx, cmd[k.idx] ?? ctl())); r.step(); e.push(...r.events); } return e; };
/** Colpito e di nuovo padrone dei comandi. */
function recovered(r, k) { apart(r); hitKart(r, k, 'spin', {}); step(r, k.spinT); assert.equal(k.spinT, 0); return k; }

test('nel gruppo la tregua dura quattro secondi da quando si riparte; in due, da soli e in battaglia due come prima', () => {
  for (const [n, mode, want] of [[3, MODE.RACE, 240], [12, MODE.RACE, 240], [2, MODE.RACE, 120], [1, MODE.TRIAL, 120], [6, MODE.BATTLE, 120]]) {
    const r = race(n, { mode }), k = recovered(r, r.karts[0]);
    assert.ok(Math.abs(k.invT - want) <= 1, `${n} kart, ${mode}: ${k.invT}`);
    assert.equal(hitKart(r, k, 'spin', {}), false);
  }
});

test('in tregua ci si attraversa: niente urto e nessuno perde velocità; finita, ci si tampona di nuovo', () => {
  const meet = (invT, n = 3) => {
    const r = race(n), [a, b] = r.karts;
    apart(r); a.invT = invT;
    place(a, 2000, 2000, 0, 60); place(b, 1960, 2000, 0, 380);
    const e = step(r, 20, { 0: GAS, 1: GAS });
    return { bumps: e.filter((x) => x.type === 'bump').length, v: b.speed, ahead: b.x > a.x };
  };
  const truce = meet(200), open = meet(0), duel = meet(110, 2);
  assert.equal(truce.bumps, 0);
  assert.ok(truce.ahead && truce.v > 330, JSON.stringify(truce));
  assert.ok(open.bumps > 0 && open.v < truce.v - 80, JSON.stringify(open));
  assert.ok(duel.bumps > 0, 'a tu per tu ci si urta sempre');
});

test('chi si ritrova addosso a un altro alla fine della tregua si è già scostato piano, senza scatti', () => {
  const r = race(), [a, b] = r.karts;
  apart(r); a.invT = 60;
  place(a, 2000, 2000, 0); place(b, 2000, 2006, 0);
  let jump = 0, y = b.y;
  step(r, 1);
  for (let i = 0; i < 90; i++) { y = b.y; step(r, 1); jump = Math.max(jump, Math.abs(b.y - y)); }
  assert.ok(Math.abs(b.y - a.y) >= 25, `distanza ${Math.abs(b.y - a.y)}`);
  assert.ok(jump < 3, `scatto di ${jump}`);
});

test('chi attacca in tregua rinuncia alla parte lunga, chi scappa o si difende la tiene', () => {
  const use = (id) => {
    const r = race(), k = recovered(r, r.karts[0]);
    putItem(k, id, 0);
    step(r, 1, { 0: ctl({ item: true }) }); step(r, 2);
    return k.invT;
  };
  for (const id of ['disco', 'buccia', 'megafono', 'pianta']) assert.ok(use(id) <= 120, `${id}: ${use(id)}`);
  for (const id of ['peperone', 'molla', 'moneta']) assert.ok(use(id) > 220, `${id}: ${use(id)}`);
});

test('farsi colpire apposta non conviene mai', () => {
  const run = (hit) => {
    const r = race(4), k = r.karts[0];
    apart(r); place(k, 600, 2000, 0, 380); k.coins = 10;
    if (hit) hitKart(r, k, 'spin', {});
    step(r, 300, { 0: GAS });
    return k.x;
  };
  assert.ok(run(false) - run(true) > 250, `${run(false) - run(true)} unità`);
});

test('gli oggetti lanciati contro chi è in tregua si perdono e non fanno danno', () => {
  const r = race(), k = recovered(r, r.karts[0]);
  spawn(r, 'disco', { x: k.x + 40, y: k.y, vx: -400, vy: 0, owner: 1, n: 0, t: 60 });
  const e = step(r, 20);
  assert.ok(!e.some((x) => x.type === 'itemHit'));
  assert.ok(!r.entities.some((x) => x.type === 'disco'));
});

test('nel gruppo un urto spinge un po’ meno che a tu per tu', () => {
  const shove = (n) => {
    const r = race(n), [a, b] = r.karts;
    apart(r); place(a, 2000, 2000, 0, 300); place(b, 2000, 2030, 0, 300); a.vy = 120; b.vy = -120;
    const e = step(r, 4);
    return { pow: Math.max(...e.filter((x) => x.type === 'bump').map((x) => x.pow)), vy: b.vy };
  };
  const pack = shove(3), duel = shove(2);
  assert.ok(pack.pow < duel.pow && pack.vy < duel.vy && pack.vy > 0, JSON.stringify([pack, duel]));
});

test('lo scudo di un bot ferisce chi lo sfiora come quello di una persona; chi è in tregua invece passa senza ferire', () => {
  const brush = (bot, carry, invT = 0) => {
    const r = race(), [a, b] = r.karts;
    apart(r); a.bot = bot; a.invT = invT;
    if (carry === 'held') { putItem(a, 'disco', 0); a.held = { id: 'disco' }; } else { putItem(a, 'disco3', 0); a.orbit = { id: 'disco3', n: 3, phase: 0 }; }
    for (let i = 0; i < 40 && !b.spinT; i++) {
      place(a, 2000, 2000, 0); place(b, carry === 'held' ? 1968 : 2000, carry === 'held' ? 2000 : 2036, 0);
      collide(r); if (a.orbit) a.orbit.phase += 0.2;
    }
    return b.spinT > 0;
  };
  for (const carry of ['held', 'orbit']) for (const bot of [true, false]) {
    assert.equal(brush(bot, carry), true, `${bot ? 'bot' : 'persona'}, ${carry}`);
    assert.equal(brush(bot, carry, 200), false, `in tregua, ${carry}`);
  }
});

test('la bolla scudo di chi è in tregua non fa sbandare e non si consuma', () => {
  const ram = (invT) => {
    const r = race(), [a, b] = r.karts;
    apart(r); place(a, 2000, 2000, 0); place(b, 2010, 2000, 0); a.shieldT = 200; a.invT = invT;
    step(r, 1);
    return [b.spinT > 0, a.shieldT > 0];
  };
  assert.deepEqual(ram(0), [true, false]);
  assert.deepEqual(ram(100), [false, true]);
});

test('dopo il fulmine nel gruppo c’è la stessa tregua; a tu per tu si resta schiacciabili', () => {
  for (const [n, want] of [[3, 240], [2, 8]]) {
    const r = race(n), k = r.karts[0];
    apart(r); hitKart(r, k, 'zap', {});
    assert.equal(k.invT - k.spinT, want);
    assert.ok(k.shrinkT > 0);
  }
});

test('il fulmine risparmia chi è in tregua: né rimpicciolito né derubato dell’oggetto; a tu per tu no', () => {
  for (const [n, spared] of [[3, true], [2, false]]) {
    const r = race(n), [a, b] = r.karts;
    apart(r); a.invT = 200; a.rank = 1; b.rank = n; putItem(a, 'stella', 0); putItem(b, 'fulmine', 0);
    handleButton(r, b, ctl({ item: true }));
    assert.deepEqual([a.shrinkT > 0, a.items[0]?.id], spared ? [false, 'stella'] : [true, undefined], `${n} kart`);
  }
});

/** Un bot dietro a un bersaglio perfetto: dopo quanti tick gli tira il disco? `truce`: per quanti tick il bersaglio è in tregua. */
function patience({ skill, truce = 0, seed = 3, n = 3 }) {
  const r = createRace({ trackId: 'prato', mode: 'race', cc: 150, seed, items: true, players: Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P', char: IO, body: 'classico', bot: i === 1, skill })) });
  toGo(r);
  const at = (i) => r.track.path[i % r.track.path.length], [a, b] = r.karts;
  putItem(b, 'disco', 0);
  for (let t = 0; t < 60 * 60; t++) {
    // Tenuti fermi in fila sul rettilineo: conta solo quando il bot si decide.
    for (const [k, i] of [[b, 30], [a, 40], ...r.karts.slice(2).map((c) => [c, 200])]) place(k, at(i).x, at(i).y, at(i).ang, 200);
    a.invT = Math.max(0, truce - t); b.invT = 0;
    r.step();
    if (r.events.some((e) => e.type === 'itemUse' && e.k === 1)) return t;
  }
  return Infinity;
}
const average = (o) => [1, 2, 3, 4, 5, 6].reduce((s, seed) => s + patience({ ...o, seed }) / 6, 0);

test('con un buon tiro i bot si decidono in pochi secondi, i Facili un po’ dopo', () => {
  const hard = average({ skill: 0.88 }), easy = average({ skill: 0.25 });
  assert.ok(hard > 240 && hard < 400, `difficile ${hard}`);
  assert.ok(easy > hard + 30 && easy < 480, `facile ${easy}, difficile ${hard}`);
  assert.ok(average({ skill: 0.88, n: 2 }) < 120, 'a tu per tu non aspettano');
});

test('i bot risparmiano chi è in tregua, e solo finché dura', () => {
  for (const seed of [1, 2, 3]) {
    const t = patience({ skill: 0.88, truce: 420, seed });
    assert.ok(t >= 419 && t < 540, `${t}`);
  }
});

test('in gara i bot di ogni livello usano davvero le armi, e in pochi secondi', () => {
  for (const { id, value } of NET_SKILLS) {
    const r = createRace({ trackId: 'neon', mode: 'race', cc: 150, laps: 3, seed: 77, items: true, players: Array.from({ length: 12 }, (_, i) => ({ id: 'p' + i, name: 'P', char: IO, body: 'classico', bot: true, skill: value })) });
    const weapons = watchWeapons(r);
    while (!r.isOver() && r.tick < 300 * 60) { r.step(); weapons.step(); }
    // Di solito sono due su tre. Il resto non è sprecato: scudi che hanno parato, furti e fulmini.
    const { used, lost, left } = weapons.done(), share = used.length / (used.length + lost + left);
    assert.ok(used.length > 7 && share > 0.35, `${id}: ${used.length} usate su ${used.length + lost + left}`);
    used.sort((a, b) => a - b);
    assert.ok(used[used.length >> 1] < 9 * 60, `${id}: metà entro ${used[used.length >> 1]} tick`);
  }
});
