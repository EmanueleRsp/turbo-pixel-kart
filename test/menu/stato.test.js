import './loader.mjs';
import { ALTRO, QUARTO, QUINTO, SAVE_BASE, TERZO, IO, PILOTI } from '../own.js';
import test from 'node:test';
import { cleanLook } from '../../shared/look.js';
import assert from 'node:assert/strict';
const { createSave, ccKey } = await import('../../client/game/save.js');
const { createCup } = await import('../../client/game/cup.js');
const { buildDrivers, raceConfig, gridLast, humanIdxs, CLASSES, PLAYER_COLORS, battleBots } = await import('../../client/game/setup.js');
const { fmtTime, fmtDelta } = await import('../../client/game/format.js');
const { mergeKeys, assignKey, DEFAULT_KEYS, RESERVED, ACTIONS, keyName } = await import('../../client/game/keymap.js');
const { CHARACTERS, KARTS, POINTS, MODE } = await import('../../shared/constants.js');

const memory = (init = {}) => { const m = new Map(Object.entries(init)); return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k) }; };
const KEY = `${SAVE_BASE}:v1`;
const four = [{ char: IO, body: 'classico' }, { char: TERZO, body: 'bolla' }, { char: PILOTI[2], body: 'freccia' }, { char: QUARTO, body: 'moto' }];
const picks = [{ char: IO, body: 'classico' }, { char: TERZO, body: 'bolla' }];

test('i salvataggi sopravvivono a un giro completo', () => {
  const st = memory(), a = createSave(st);
  a.options.music = 0.3; a.profile.cc = '200'; a.set('nome', 'Lia');
  a.addTime('prato', '100', { total: 5000, lap: 1600, char: TERZO, body: 'moto' });
  a.addTrophy('saetta', 'specchio', { rank: 2, stars: 0, points: 40 });
  const b = createSave(st);
  assert.equal(b.options.music, 0.3); assert.equal(b.profile.cc, '200'); assert.equal(b.get('nome'), 'Lia');
  assert.deepEqual(b.record('prato', '100').total, { ticks: 5000, char: TERZO, body: 'moto', ...cleanLook(), by: { code: b.active.code, name: b.active.name } });
  assert.equal(b.trophy('saetta', 'specchio').rank, 2);
});

test('oggetti potenziati: accesi per chi non ha mai scelto, spenti restano spenti', () => {
  assert.equal(createSave(memory({ [KEY]: '{"v":1,"options":{"music":0.5}}' })).options.power, true);
  const st = memory(), a = createSave(st); assert.equal(a.options.power, true);
  a.options.power = false; a.set('nome', 'Lia'); assert.equal(createSave(st).options.power, false);
});

test('dati rovinati o di altre versioni non fanno danni', () => {
  for (const raw of ['{', 'null', '[]', '{"v":99}', '{"v":1,"options":7,"profile":[],"records":"x","trophies":{"a":{"rank":9}}}',
    `{"v":1,"options":{"music":"forte","scale":"boh","keys":[{"accel":[3,"KeyU"]}]},"profile":{"picks":[{"char":"${PILOTI[6]}","body":"??"}],"bots":999}}`]) {
    const s = createSave(memory({ [KEY]: raw }));
    assert.equal(typeof s.options.music, 'number');
    assert.ok(CHARACTERS.some((c) => c.id === s.profile.picks[0].char)); assert.ok(KARTS.some((k) => k.id === s.profile.picks[0].body));
    assert.ok(s.profile.bots <= 11); assert.deepEqual(s.trophies, {});
  }
});

test('i salvataggi di quando si giocava al massimo in due si caricano ancora', () => {
  for (const players of [1, 2]) {
    const old = { v: 1, options: { music: 0.4, pads: ['1', 'no'] }, profile: { picks: [{ char: QUINTO, body: 'carro' }, { char: PILOTI[4], body: 'moto' }], players, cc: '150', bots: 7 }, trophies: { 'saetta:100': { rank: 1, stars: 2, points: 55 } } };
    const st = memory({ [KEY]: JSON.stringify(old) }), s = createSave(st);
    assert.deepEqual(s.profile.picks.slice(0, 2), old.profile.picks); assert.equal(s.profile.picks.length, 4);
    for (const p of s.profile.picks) assert.ok(CHARACTERS.some((c) => c.id === p.char) && KARTS.some((k) => k.id === p.body));
    assert.deepEqual([s.options.music, s.profile.cc, s.profile.bots, s.trophy('saetta', '100').stars], [0.4, '150', 7, 2]);
    s.profile.picks[3] = { char: TERZO, body: 'bolla' }; s.persist();
    assert.deepEqual(createSave(st).profile.picks[3], { char: TERZO, body: 'bolla' });
  }
});

test('bot: piloti tutti diversi finché ce ne sono, e ripetibili dal seme', () => {
  for (let seed = 1; seed < 200; seed++) {
    const make = () => buildDrivers({ picks: four, players: 1 + (seed % 4), bots: 11, seed }), d = make();
    assert.deepEqual(d, make()); assert.equal(new Set(d.map((x) => x.char)).size, Math.min(12, CHARACTERS.length));
  }
});

test('i tempi della guida di prima restano da parte e la bacheca riparte vuota', () => {
  const slow = { total: { ticks: 900, char: IO, body: 'moto' }, lap: null };
  const st = memory({ [KEY]: JSON.stringify({ v: 1, records: { 'neon:150': slow }, trophies: { 'saetta:100': { rank: 1, stars: 2, points: 55 } } }) });
  const s = createSave(st);
  assert.equal(s.record('neon', '150').total, null); assert.equal(s.books[1]['neon:150'].total.ticks, 900); assert.equal(s.trophy('saetta', '100').rank, 1);
  s.addTime('neon', '150', { total: 950, lap: 300, char: IO, body: 'moto' });
  const again = createSave(st);
  assert.equal(again.record('neon', '150').total.ticks, 950); assert.equal(again.books[1]['neon:150'].total.ticks, 900);
});

test('senza spazio o senza permessi il gioco va avanti', () => {
  const s = createSave({ getItem: () => null, setItem: () => { throw new Error('quota'); }, removeItem: () => {} });
  assert.equal(s.persist(), false); assert.equal(s.setGhost('prato', '50', {}), false);
  assert.equal(s.addTime('prato', '50', { total: 100, lap: 30, char: IO, body: 'moto' }).total, true);
});

test('record: contano separatamente gara e giro, e solo se migliorano', () => {
  const s = createSave(memory()), who = { char: IO, body: 'moto' };
  assert.deepEqual(s.addTime('neon', '150', { total: 900, lap: 280, ...who }), { total: true, lap: true });
  assert.deepEqual(s.addTime('neon', '150', { total: 950, lap: 270, ...who }), { total: false, lap: true });
  assert.deepEqual(s.addTime('neon', '150', { total: 900, lap: 270, ...who }), { total: false, lap: false });
  assert.equal(s.record('neon', '150').total.ticks, 900); assert.equal(s.record('neon', '100').total, null);
});

test('trofei: resta il migliore', () => {
  const s = createSave(memory());
  assert.equal(s.addTrophy('saetta', '100', { rank: 1, stars: 1, points: 50 }), true);
  assert.equal(s.addTrophy('saetta', '100', { rank: 2, stars: 0, points: 58 }), false);
  assert.equal(s.addTrophy('saetta', '100', { rank: 1, stars: 3, points: 60 }), true);
  assert.equal(s.trophy('saetta', '100').stars, 3); assert.equal(ccKey(150, true), 'specchio');
});

test('griglia: 12 kart, nomi e identificativi unici, umani in fondo', () => {
  for (const players of [1, 2, 3, 4]) for (let seed = 1; seed < 60; seed++) {
    const d = buildDrivers({ picks: four, players, bots: 11, seed });
    assert.equal(d.length, 12); assert.equal(new Set(d.map((x) => x.id)).size, 12); assert.equal(new Set(d.map((x) => x.name)).size, 12);
    for (const x of d) if (x.bot) assert.ok(x.skill > 0 && x.skill <= 1);
    const c = raceConfig({ trackId: 'prato', cls: 'specchio', drivers: gridLast(d), seed });
    assert.equal(c.cc, 150); assert.equal(c.mirror, true);
    assert.deepEqual(humanIdxs(c), Array.from({ length: players }, (_, i) => 12 - players + i));
  }
});

test('stesso pilota per più giocatori: colori e nomi diversi, senza sosia tra i bot', () => {
  for (const chars of [[QUINTO, QUINTO, QUINTO, QUINTO], [QUINTO, TERZO, QUINTO, TERZO], [IO, QUINTO, IO, IO]]) for (let seed = 1; seed < 20; seed++) {
    const d = buildDrivers({ picks: chars.map((char) => ({ char, body: 'moto' })), players: 4, bots: 11, seed });
    assert.equal(new Set(d.map((x) => `${x.char}/${x.color || ''}`)).size, d.length); assert.equal(new Set(d.map((x) => x.name)).size, d.length);
    assert.ok(d.length === 12, `${d.length} kart`);
    assert.equal(d[0].color, undefined, 'il primo tiene la livrea sua');
  }
  assert.equal(new Set(PLAYER_COLORS).size, 4);
});

test('avversari: da zero in compagnia, almeno uno da soli in battaglia, mai oltre 12 kart', () => {
  assert.deepEqual([battleBots(0, 1), battleBots(0, 3), battleBots(11, 4), battleBots(5, 2)], [1, 0, 8, 5]);
  assert.equal(buildDrivers({ picks: four, players: 3, bots: 0 }).length, 3);
});

test('coppa in quattro: il trofeo va al migliore degli umani', () => {
  const drivers = buildDrivers({ picks: four, players: 4, bots: 8, seed: 2 }), cup = createCup({ cupId: 'saetta', cls: '100', drivers });
  const bots = drivers.filter((d) => d.bot).map((d) => d.id);
  while (!cup.done) cup.addResults([bots[0], 'g3', 'g1', ...bots.slice(1), 'g2', 'g4']);
  assert.deepEqual([cup.trophy().rank, cup.trophy().driver.id], [2, 'g3']); assert.equal(cup.grid().length, 12);
});

test('due giocatori con lo stesso pilota si distinguono', () => {
  const d = buildDrivers({ picks: [picks[0], picks[0]], players: 2, bots: 10, seed: 3 });
  assert.ok(d[1].color); assert.notEqual(d[0].name, d[1].name);
  assert.equal(new Set(d.map((x) => `${x.char}/${x.color || ''}`)).size, 12);
});

test('lo specchio non vale nelle arene', () => {
  assert.equal(raceConfig({ trackId: 'cortile', mode: MODE.BATTLE, cls: 'specchio', drivers: [], seed: 1 }).mirror, false);
  assert.equal(CLASSES.length, 5);
});

test('coppa: punti, ordine di griglia e trofeo', () => {
  const drivers = buildDrivers({ picks, players: 1, bots: 11, seed: 5 }), cup = createCup({ cupId: 'saetta', cls: '100', drivers });
  assert.equal(cup.grid().at(-1).id, 'g1');
  const order = ['g1', ...drivers.filter((d) => d.bot).map((d) => d.id)];
  for (let i = 0; i < 4; i++) { assert.equal(cup.done, false); assert.equal(cup.raceN, i); cup.addResults(order); }
  assert.equal(cup.done, true);
  assert.deepEqual(cup.standings().map((r) => r.points), POINTS.map((p) => p * 4));
  assert.equal(cup.grid()[0].id, 'g1');
  assert.deepEqual({ ...cup.trophy(), driver: null }, { rank: 1, stars: 3, points: 60, driver: null });
});

test('coppa: a pari punti decide il miglior piazzamento; fuori dal podio niente trofeo', () => {
  const drivers = [{ id: 'g1', bot: false }, { id: 'b1', bot: true }, { id: 'b2', bot: true }, { id: 'b3', bot: true }];
  const cup = createCup({ cupId: 'saetta', cls: '50', drivers });
  cup.addResults(['b1', 'b2', 'b3', 'g1']); cup.addResults(['b2', 'b1', 'b3', 'g1']);
  assert.deepEqual(cup.standings().slice(0, 2).map((r) => r.driver.id), ['b2', 'b1']);
  cup.addResults(['b1', 'b2', 'b3', 'g1']); cup.addResults(['b1', 'b2', 'b3', 'g1']);
  assert.equal(cup.trophy(), null);
});

test('tempi', () => {
  assert.equal(fmtTime(60 * 83 + 27), '1:23.450'); assert.equal(fmtTime(0), '-:--.---'); assert.equal(fmtTime(NaN), '-:--.---');
  assert.equal(fmtTime(3600), '1:00.000'); assert.equal(fmtDelta(-0.25), '-0.250'); assert.equal(fmtDelta(1), '+1.000');
});

test('tasti: niente doppioni né scorciatoie del browser', () => {
  const all = DEFAULT_KEYS.flatMap((m) => Object.values(m).flat());
  assert.equal(new Set(all).size, all.length); assert.ok(all.every((c) => !RESERVED.includes(c) && !/^F\d|Shift|Control|Alt|Meta/.test(c)));
  assert.ok(DEFAULT_KEYS.every((m) => ACTIONS.every((a) => m[a.id].length)));
  const k = assignKey(null, 0, 'drift', 'ArrowUp');
  assert.deepEqual(k[0].drift, ['ArrowUp']); assert.deepEqual(k[1].accel, []);
  assert.deepEqual(mergeKeys([null, null])[0].drift, ['Space']); assert.equal(keyName('KeyW'), 'W'); assert.equal(keyName('ArrowLeft'), '←');
});
