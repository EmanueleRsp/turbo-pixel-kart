// Regole delle prove: lettere da raccogliere, casse che fermano il cronometro, cristalli entro il tempo. Su piste sintetiche.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MODE, PHASE, RELIC, TICK } from '../../shared/constants.js';
import { createRace } from '../../shared/sim/race.js';
import { relicClock } from '../../shared/sim/rules/crates.js';
import { createTally } from '../../shared/progress/tally.js';
import { loopTrack, oval, openField, player, place, toGo, GAS } from './helpers.js';

const ring = (more) => ({ ...loopTrack(oval(700, 500)), letters: [], crates: [], crystals: [], ...more });
const spots = (track, list) => list.map(([i, o]) => ({ x: Math.round(track.path[i].x), y: Math.round(track.path[i].y), ...o }));
const race = (track, rules, { players = [player(0)], ...config } = {}) => createRace({ trackId: track.id, seed: 5, items: false, players, rules, ...config }, { track });
/** Porta il kart sul posto e fa passare un tick; rende gli eventi di quel tipo. */
function touch(r, k, p, type) { place(k, p.x, p.y, 0); r.step(); return r.events.filter((e) => e.type === type); }

test('lettere: le prende solo una persona, una volta sola, e finiscono nell\'esito', () => {
  const base = ring(), track = { ...base, letters: spots(base, [[20, { ch: 'T' }], [60, { ch: 'P' }], [100, { ch: 'K' }]]) };
  const r = race(track, { letters: true }, { players: [player(0), player(1, { bot: true, skill: 0.5 })] }), tally = createTally(r), [me, bot] = r.karts;
  toGo(r);
  assert.deepEqual(touch(r, bot, track.letters[0], 'letter'), [], 'il computer ci passa sopra e basta');
  place(bot, 2048, 2048, 0);
  assert.deepEqual(touch(r, me, track.letters[1], 'letter').map(({ k, ch, n }) => [k, ch, n]), [[0, 'P', 1]]);
  assert.deepEqual(touch(r, me, track.letters[1], 'letter'), []);
  me.z = 60; me.onGround = false; Object.assign(me, { x: track.letters[2].x, y: track.letters[2].y, vz: 0 }); r.step();
  assert.equal(r.rule.got[2], false, 'in volo ci si passa sopra');
  touch(r, me, track.letters[2], 'letter');
  const rows = tally.outcome({ id: 'x', kind: 'solo' }).rows;
  assert.equal(rows.find((q) => q.idx === 0).letters, 2); assert.equal(rows.find((q) => q.idx === 1).letters, 0);
});

test('casse: il cronometro si ferma per i secondi scritti sopra, che si sommano; rotte tutte tolgono il premio', () => {
  const base = ring(), track = { ...base, crates: spots(base, [[20, { s: 1 }], [40, { s: 3 }], [60, { s: 2 }]]) }, r = race(track, { crates: true }), [k] = r.karts;
  toGo(r);
  for (let i = 0; i < 30; i++) r.step();
  assert.equal(relicClock(r, k), 30);
  assert.deepEqual(touch(r, k, track.crates[0], 'crate').map(({ s, left }) => [s, left]), [[1, 2]]);
  touch(r, k, track.crates[1], 'crate');
  const at = relicClock(r, k);
  for (let i = 0; i < 4 * TICK - 1; i++) r.step();
  assert.equal(relicClock(r, k), at, 'fermo per un secondo più tre');
  for (let i = 0; i < 10; i++) r.step();
  assert.equal(relicClock(r, k), at + 10);
  assert.equal(touch(r, k, track.crates[2], 'crate')[0].left, 0);
  assert.equal(r.rule.bonus, RELIC.allBonus);
});

test('cristalli: finisce quando sono tutti presi o quando scade il tempo', () => {
  const crystals = Array.from({ length: 4 }, (_, i) => ({ x: 1800 + i * 90, y: 2300 })), field = { ...openField(), letters: [], crates: [], crystals };
  const play = () => { const r = race(field, { crystals: { seconds: 5 } }, { mode: MODE.CRYSTALS }); return [toGo(r), createTally(r)]; };
  const [r, tally] = play();
  assert.equal(r.timeLeft, 5 * TICK);
  for (const [i, c] of crystals.entries()) assert.equal(touch(r, r.karts[0], c, 'crystal')[0].left, 3 - i);
  assert.equal(r.phase, PHASE.FINISHED);
  assert.deepEqual([tally.outcome({ id: 'x', kind: 'solo' }).rows[0].crystals, tally.outcome({ id: 'x', kind: 'solo' }).complete], [4, true]);
  for (let i = 0; i < 60; i++) r.step();   // dopo la fine il kart resta fermo e nulla si rompe
  const [late] = play();
  for (let i = 0; i < 5 * TICK; i++) late.step();
  assert.equal(late.phase, PHASE.FINISHED); assert.equal(late.rule.left, 4);
});

// --- Casse e scatole attorno ai cristalli ---------------------------------------------------------------------------------------
const maze = (more) => ({ ...openField(), letters: [], crates: [], crystals: [{ x: 1700, y: 2300 }, { x: 2300, y: 2300, z: 22 }], ...more });
const hunt = (more, players) => { const r = race(maze(more), { crystals: { seconds: 60 } }, { mode: MODE.CRYSTALS, ...(players ? { players } : {}) }); return toGo(r); };
const standing = (r, type) => r.entities.filter((e) => e.type === type && !e.dead).length;
/** Mette il kart a quota `z` sul posto, in volo, e fa passare un tick. */
const float = (r, k, p, z, over = {}) => { Object.assign(k, { x: p.x, y: p.y, z, vx: 0, vy: 0, vz: 0, onGround: false, spinT: 0, ...over }); r.step(); return r.events.filter((e) => e.type === 'crystal').length; };

test('cristalli in aria: si prendono solo volando alla quota giusta; quelli a terra solo da terra', () => {
  const r = hunt(), [k] = r.karts, [low, high] = r.track.crystals;
  assert.deepEqual(touch(r, k, high, 'crystal'), [], 'da terra non ci si arriva');
  assert.equal(float(r, k, high, 60), 0, 'troppo in alto'); assert.equal(float(r, k, high, 22, { spinT: 30 }), 0, 'chi è sbalzato da uno scoppio non prende niente');
  assert.equal(float(r, k, low, 22), 0, 'volando quelli a terra restano dove sono');
  assert.equal(float(r, k, high, 24), 1); assert.equal(touch(r, k, low, 'crystal').length, 1);
  assert.equal(r.rule.left, 0);
});

test('cassa TNT in arena: si comporta come l\'oggetto, resta addosso e si scrolla; poi non torna', () => {
  const r = hunt({ tnt: [{ x: 2000, y: 2300 }] }), [k] = r.karts;
  assert.equal(standing(r, 'cassa'), 1);
  assert.equal(touch(r, k, { x: 2000, y: 2300 }, 'crateOn').length, 1);
  assert.equal(standing(r, 'cassa'), 0); assert.ok(k.crateN > 0 && k.crateT > 0);
  for (let i = 0; i < 170 && k.crateN > 0; i++) { r.setInput(0, { drift: i % 16 === 0 }); r.step(); }
  assert.equal(k.crateN, 0, 'saltellando ci si libera'); assert.equal(k.spinT, 0);
  const late = hunt({ tnt: [{ x: 2000, y: 2300 }] });
  touch(late, late.karts[0], { x: 2000, y: 2300 }, 'crateOn');
  let hit = null;
  for (let i = 0; i < 200; i++) { late.step(); hit ??= late.events.find((e) => e.type === 'itemHit'); }
  assert.deepEqual([hit?.item, hit?.by], ['cassa', -1], 'chi non fa niente salta in aria');
  assert.equal(standing(late, 'cassa'), 0);
});

test('cassa instabile: scoppia appena la si tocca, e fa scoppiare le vicine', () => {
  const r = hunt({ unstable: [{ x: 2000, y: 2300 }, { x: 2045, y: 2300 }, { x: 2300, y: 2000 }] }), [k] = r.karts;
  place(k, 1985, 2300, 0); r.step();
  let hit = null;
  for (let i = 0; i < 30; i++) { hit ??= r.events.find((e) => e.type === 'itemHit'); r.step(); }
  assert.deepEqual([hit?.item, hit?.kind], ['instabile', 'tumble']);
  assert.equal(standing(r, 'instabile'), 1, 'salta anche quella accanto, non quella lontana');
  for (let i = 0; i < 1200; i++) r.step();
  assert.equal(standing(r, 'instabile'), 1, 'non tornano');
});

test('scatole: ognuna dà sempre lo stesso oggetto e torna; la bomba fa saltare le casse senza aspettare la miccia', () => {
  const gifts = [{ x: 1500, y: 2000, item: 'bomba' }, { x: 1500, y: 2200, item: 'peperone' }], r = hunt({ gifts, tnt: [{ x: 2060, y: 2000 }], unstable: [{ x: 2060, y: 2040 }] }), [k] = r.karts;
  assert.equal(touch(r, k, gifts[0], 'boxHit').length, 1); assert.equal(touch(r, k, gifts[1], 'boxHit').length, 1);
  assert.deepEqual(k.items.map((s) => s.id), ['bomba', 'peperone']);
  assert.deepEqual(touch(r, k, gifts[0], 'boxHit'), [], 'appena presa non c\'è');
  for (let i = 0; i < 200; i++) r.step();
  assert.deepEqual(r.rule.gifts, [0, 0]);
  assert.deepEqual(touch(r, k, gifts[0], 'boxHit'), [], 'a mani piene resta lì');
  place(k, 2000, 2000, 0); r.setInput(0, { item: true, aim: 1 }); r.step(); r.setInput(0, { aim: 1 }); r.step();
  const bomb = r.entities.find((e) => e.type === 'bomba'); assert.ok(bomb);
  Object.assign(bomb, { x: 2045, y: 2000, z: 0, vx: 0, vy: 0, vz: 0 });
  for (let i = 0; i < 30; i++) r.step();
  assert.equal(standing(r, 'cassa') + standing(r, 'instabile') + standing(r, 'bomba'), 0);
});

test('a prova finita non scoppia più niente: né la TNT in testa, né la cassa che si tocca per inerzia', () => {
  const r = hunt({ crystals: [{ x: 2000, y: 2300 }], unstable: [{ x: 2080, y: 2300 }] }), [k] = r.karts;
  Object.assign(k, { crateN: 3, crateT: 20 });
  assert.equal(touch(r, k, { x: 2000, y: 2300 }, 'crystal').length, 1); r.step();
  assert.ok(r.isOver()); assert.equal(k.crateN, 0, 'la cassa in testa sparisce');
  Object.assign(k, { vx: 260, vy: 0 });
  for (let i = 0; i < 120; i++) { r.step(); assert.ok(!r.events.some((e) => ['itemHit', 'explosion'].includes(e.type))); }
});

test('a prova finita una bomba già lanciata sparisce senza scoppiare', () => {
  const r = hunt({ crystals: [{ x: 2000, y: 2300 }] }), [k] = r.karts;
  r.entities.push({ eid: r.nextEid++, type: 'bomba', x: 2600, y: 2300, z: 0, vx: 0, vy: 0, vz: 0, ang: 0, owner: 0, ttl: 40, state: 'terra', target: -1, r: 10, t: 60 });
  touch(r, k, { x: 2000, y: 2300 }, 'crystal'); assert.ok(r.isOver());
  for (let i = 0; i < 90; i++) { r.step(); assert.ok(!r.events.some((e) => ['explosion', 'entityGone'].includes(e.type))); assert.ok(!r.entities.some((e) => e.type === 'bomba' && !e.dead)); }
});

test('la bomba caduta in mezzo a quattro casse le fa saltare tutte; posata accanto a sé aspetta che ci si allontani', () => {
  const cage = [[-41, -41], [41, -41], [-41, 41], [41, 41]].map(([x, y]) => ({ x: 2060 + x, y: 2000 + y })), blow = (x) => {
    const r = hunt({ unstable: cage }), [k] = r.karts; place(k, x, 2000, 0); k.items[0] = { id: 'bomba', n: 1 };
    r.setInput(0, { item: true }); r.step(); r.setInput(0, {}); r.step();
    Object.assign(r.entities.find((e) => e.type === 'bomba'), { x: 2060, y: 2000, z: 0, vx: 0, vy: 0, vz: 0, state: 'terra' });
    for (let i = 0; i < 12; i++) r.step();
    return standing(r, 'instabile');
  };
  assert.equal(blow(1800), 0); assert.equal(blow(1985), 4);
});

test('casse e scatole valgono solo in questa prova: in battaglia l\'arena resta com\'era', () => {
  const field = maze({ tnt: [{ x: 2000, y: 2300 }], unstable: [{ x: 2100, y: 2300 }], gifts: [{ x: 1500, y: 2000, item: 'bomba' }] });
  const r = race(field, null, { mode: MODE.BATTLE, items: true, players: [player(0), player(1)] });
  toGo(r); assert.equal(r.entities.length, 0); assert.equal(r.rule, null);
});

test('la prova dei cristalli riparte uguale da un\'istantanea, casse comprese', () => {
  const more = { tnt: [{ x: 2000, y: 2300 }], unstable: [{ x: 2200, y: 2300 }], gifts: [{ x: 1800, y: 2300, item: 'peperone' }] }, r = hunt(more), copy = hunt(more);
  place(r.karts[0], 1700, 2300, 0);
  for (let i = 0; i < 40; i++) { r.setInput(0, GAS); r.step(); }
  copy.applySnapshot(JSON.parse(JSON.stringify(r.snapshot())));
  for (let i = 0; i < 200; i++) for (const q of [r, copy]) { q.setInput(0, GAS); q.step(); }
  assert.deepEqual(copy.snapshot(), r.snapshot());
});

test('lo stato della prova sta nelle istantanee; senza regole non c\'è nulla', () => {
  const base = ring(), track = { ...base, crates: spots(base, [[20, { s: 1 }], [40, { s: 3 }]]) }, r = race(track, { crates: true });
  toGo(r); touch(r, r.karts[0], track.crates[1], 'crate');
  const snap = JSON.parse(JSON.stringify(r.snapshot())), copy = race(track, { crates: true });
  copy.applySnapshot(snap);
  for (let i = 0; i < 100; i++) for (const q of [r, copy]) { q.setInput(0, GAS); q.step(); }
  assert.deepEqual(copy.snapshot(), r.snapshot());
  assert.equal(race(base, null).rule, null);
});
