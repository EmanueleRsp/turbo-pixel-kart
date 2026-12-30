// I quattro rivali del Grande Giro: ogni mossa fa quello che annuncia, la gara resta riproducibile, battute e coppe sono a posto.
import '../menu/loader.mjs';
import { nomeDi, BOSS, IO } from '../own.js';
import test from 'node:test';
import assert from 'node:assert/strict';
const { CHARACTERS, ENTITY_TYPES, FREE_KARTS, KARTS, RIVALS, SURF, TICK } = await import('/shared/constants.js');
const { createRace } = await import('/shared/sim/race.js');
const { CAST } = await import('/shared/sim/duel/cast.js');
const { ENTITIES, slideTo } = await import('/shared/sim/duel/entities.js');
const { duelConfig, rivalPlayer } = await import('/shared/sim/duel/setup.js');
const { spawn } = await import('/shared/sim/items/spawn.js');
const { linesOf, adviceOf, moveNames } = await import('/shared/giro/lines.js');
const { duelTalk } = await import('../../client/game/duel.js');
const { buildDrivers, raceConfig } = await import('../../client/game/setup.js');
const { createSave } = await import('../../client/game/save.js');
const { createFlow } = await import('../../client/ui/flow.js');
const { newGiro } = await import('/shared/giro/rules.js');
const { drawDuelCard } = await import('../../client/ui/duel-card.js');
const { armed } = await import('../../client/ui/replay-screen.js');
const { eventConfig } = await import('/shared/giro/events.js');
const { SFX } = await import('../../client/audio/sfx-defs.js');
const { MAP, soundFor } = await import('../../client/audio/events.js');
const [B1, B2, B3, BF] = BOSS;

const IDS = RIVALS.map((r) => r.id), me = { id: 'g1', name: 'G', char: IO, body: 'classico', bot: true, skill: 0.6 };
/** Duello fermo sul rettilineo di partenza: rivale e persona a distanza `gap` (positivo: rivale davanti). */
function scene(rival, gap, side = 0) {
  const race = createRace(duelConfig({ rival, cc: 100, skill: 0.6, players: [{ ...me, bot: false }], seed: 5 }));
  while (race.phase === 'countdown') race.step();
  const [r, g] = race.karts, c = Math.cos(g.ang), s = Math.sin(g.ang);
  r.x = g.x + c * gap - s * side; r.y = g.y + s * gap + c * side; r.ang = g.ang; r.vx = r.vy = g.vx = g.vy = 0;
  for (const k of race.karts) k.invT = 0;
  r.prog = g.prog + gap;
  return { race, r, g };
}
/** Fa partire subito la mossa e la porta in fondo. */
function use(race, r, g, move, { ticks = 400, big = false } = {}) {
  Object.assign(r.duel, { move, big, foe: g.idx, cueT: 1, cue: 66, next: 0, runT: 0 });
  const seen = [];
  for (let i = 0; i < ticks; i++) { race.step(); seen.push(...race.events); if (!r.duel.move && i > 2) break; }
  return seen;
}

test('ci sono tutti e quattro, con suoni, nomi e battute', () => {
  assert.deepEqual(Object.keys(CAST).sort(), [...IDS].sort());
  for (const { id, char, body, voice } of RIVALS) {
    assert.ok(SFX[`rivale_${voice}`] && SFX[`mossa_${voice}`], id);
    for (const type of ['rivalCue', 'rivalMove']) assert.ok(SFX[soundFor({ type, k: 0, id }, { karts: [{ x: 0, y: 0, ang: 0, duel: { solo: true } }], localIdxs: [], theme: 'prato' }).name]);
    for (const level of [1, 2]) for (const when of ['prima', 'vinto', 'perso']) { const l = linesOf(id, when, level); assert.ok(l.length >= 1 && l.length <= 2 && l.every((s) => s.length <= 90), `${id} ${when} ${level}`); }
    assert.ok(adviceOf(id).length > 20 && Object.keys(moveNames(id)).length);
    for (const item in moveNames(id)) assert.ok(item === 'inchiostro' || armed(item), `la moviola non sa dire ${item}`);
    assert.ok(CHARACTERS.some((c) => c.id === char) && KARTS.some((k) => k.id === body));
  }
  assert.ok(MAP.rivalHit() && SFX.debole);
  for (const type in ENTITIES) assert.ok(ENTITY_TYPES.includes(type), type);
});

const lying = (race, type, by) => race.entities.filter((e) => e.type === type && e.owner === by).length;
const struck = (seen, k, item) => seen.filter((e) => ['itemHit', 'rivalHit'].includes(e.type) && e.k === k.idx && e.item === item).length;

test(`${nomeDi(B1)}: semina banane, la mossa grossa è lo starnazzo col ventaglio, la carica fa girare`, () => {
  let { race, r, g } = scene(B1, 200);
  use(race, r, g, 'front'); assert.equal(lying(race, 'buccia', r.idx), 2);
  ({ race, r, g } = scene(B1, 120, 30));
  assert.equal(struck(use(race, r, g, 'front', { big: true }), g, 'megafono'), 1); assert.equal(lying(race, 'buccia', r.idx), 3);
  ({ race, r, g } = scene(B1, -120));
  assert.equal(struck(use(race, r, g, 'back'), g, 'carica'), 1);
});

test(`${nomeDi(B2)}: scia per terra, tre palle di fuoco e cinque con la mossa grossa; nella pausa e senza fiato niente turbo`, () => {
  let { race, r, g } = scene(B2, 200);
  use(race, r, g, 'front'); assert.ok(lying(race, 'scia', r.idx) >= 5);
  for (const big of [false, true]) {
    ({ race, r, g } = scene(B2, -260));
    assert.equal(use(race, r, g, 'back', { big }).filter((e) => e.type === 'itemUse' && e.item === 'fuoco').length, big ? 5 : 3);
  }
  // La scia grossa passa da una parte all'altra della strada, da qualunque parte cominci.
  for (const from of [80, -80, 0]) {
    ({ race, r, g } = scene(B2, 200)); r.ai.off = from;
    Object.assign(r.duel, { move: 'front', big: true, foe: g.idx, cueT: 1, cue: 66, next: 0, runT: 0 }); const lanes = [];
    for (let i = 0; i < 200 && (r.duel.move || i < 3); i++) { race.step(); if (r.duel.runT) lanes.push(r.ai.off); }
    assert.ok(Math.abs(lanes.at(-1) - lanes[0]) > 90 && (!from || Math.sign(lanes.at(-1)) === -Math.sign(from)), `da ${from}: ${lanes[0]} → ${lanes.at(-1)}`);
  }
  // Le palle vanno tutte nella corsia di chi era davanti alla prima: spostandosi non lo seguono.
  const aimed = (move) => { ({ race, r, g } = scene(B2, -260)); const balls = []; Object.assign(r.duel, { move: 'back', big: false, foe: g.idx, cueT: 1, cue: 66, next: 0, runT: 0 });
    for (let i = 0; i < 200 && (r.duel.move || i < 3); i++) { if (move && r.duel.runT) { g.x -= Math.sin(g.ang) * 2; g.y += Math.cos(g.ang) * 2; } race.step(); for (const e of race.entities) if (e.type === 'fuoco' && e.t === 1) balls.push(+Math.atan2(e.vy, e.vx).toFixed(2)); } return balls; };
  assert.deepEqual(aimed(true), aimed(false));
  for (const breath of ['restT', 'weakT']) { ({ race, r, g } = scene(B2, -260)); r.duel[breath] = 90; r.boostT = 60; r.boostMul = 1.4; race.step(); race.step(); assert.equal(r.boostT, 0, breath); }
});

test(`${nomeDi(B3)}: bolle dietro e davanti, l'inchiostro solo con la mossa grossa; la bolla rallenta senza togliere monete`, () => {
  let race, r, g;
  for (const big of [false, true]) {
    ({ race, r, g } = scene(B3, 200));
    const seen = use(race, r, g, 'front', { big });
    assert.equal(seen.some((e) => e.type === 'ink' && e.k === g.idx), big); assert.ok(lying(race, 'bolla', r.idx) >= (big ? 4 : 3));
  }
  ({ race, r, g } = scene(B3, -300));
  g.coins = 7; g.vx = Math.cos(g.ang) * 200; g.vy = Math.sin(g.ang) * 200; g.speed = 200;
  spawn(race, 'bolla', { x: g.x, y: g.y, z: 4, vx: 0, vy: 0, r: 13, ttl: 300, owner: r.idx });
  race.step();
  assert.equal(struck(race.events, g, 'bolla'), 1);
  assert.ok(Math.hypot(g.vx, g.vy) < 150 && g.vz > 0); assert.equal(g.coins, 7);
});

test(`${nomeDi(BF)}: davanti si gonfia e semina cuscini, da vicino rotola addosso, da lontano tira; non resta mai fermo dopo una mossa sola`, () => {
  let { race, r, g } = scene(BF, 30, 20);
  let seen = use(race, r, g, 'front');
  assert.equal(struck(seen, g, 'gonfio'), 1, 'spinge una volta sola'); assert.ok(lying(race, 'cuscino', r.idx) >= 2);
  assert.equal(r.duel.size, 1); assert.equal(r.duel.weakT, 0);
  ({ race, r, g } = scene(BF, -60)); seen = use(race, r, g, 'back');
  assert.equal(struck(seen, g, 'gonfio'), 1); assert.equal(lying(race, 'cuscino', r.idx), 0);
  ({ race, r, g } = scene(BF, -400)); seen = use(race, r, g, 'back');
  assert.equal(struck(seen, g, 'gonfio'), 0); assert.ok(lying(race, 'cuscino', r.idx) + struck(seen, g, 'cuscino') >= 2);
});

test(`${nomeDi(BF)}, rivincita: il tonfo manda un'onda che prende chi ha le ruote a terra e non chi saltella`, () => {
  for (const jump of [false, true]) {
    const { race, r, g } = scene(BF, 150); r.duel.level = 2;
    let hits = 0, waves = 0;
    Object.assign(r.duel, { move: 'front', foe: g.idx, cueT: 1, cue: 66, big: true });
    for (let i = 0; i < 160; i++) {
      const w = race.entities.find((e) => e.type === 'onda');
      if (w) { waves++; if (jump && g.onGround && Math.abs(Math.hypot(g.x - w.x, g.y - w.y) - w.r) < 40) { g.vz = 90; g.onGround = false; } }
      race.step(); hits += struck(race.events, g, 'onda');
      assert.equal(struck(race.events, r, 'onda'), 0);
    }
    assert.ok(waves > 20); assert.equal(hits, jump ? 0 : 1);
  }
});

test(`${nomeDi(BF)} e ${nomeDi(B3)} da lontano: ciò che tirano arriva, e basta cambiare corsia una volta`, () => {
  const { race, r } = scene(BF, -500), to = { x: r.x + Math.cos(r.ang) * 500, y: r.y + Math.sin(r.ang) * 500 }, { ang, v } = slideTo(r, to, 72);
  const e = spawn(race, 'cuscino', { x: r.x, y: r.y, z: 4, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, r: 12, ttl: 300, owner: r.idx });
  for (let i = 0; i < 72; i++) ENTITIES.cuscino.step(race, e);
  assert.ok(Math.hypot(e.x - to.x, e.y - to.y) < 6);
  for (const [id, item] of [[BF, 'cuscino'], [B3, 'bolla']]) for (const away of [false, true]) {
    const { race, r, g } = scene(id, -500); let hits = 0;
    Object.assign(r.duel, { move: 'back', big: false, foe: g.idx, cueT: 1, cue: 66 });
    for (let i = 0; i < 160; i++) {
      race.step(); r.duel.next = 999; hits += struck(race.events, g, item);
      if (away && i === 30) { g.x -= Math.sin(g.ang) * 70; g.y += Math.cos(g.ang) * 70; }
    }
    assert.equal(hits, away ? 0 : 1, `${id}, ${away ? 'spostandosi' : 'fermo'}`);
  }
});

test('l\'onda non riprende da dentro chi l\'ha già saltata', () => {
  const { race, r, g } = scene(BF, 100), e = spawn(race, 'onda', { x: g.x, y: g.y, z: 0, vx: 260, vy: 0, r: 60, ttl: 54, owner: r.idx });
  ENTITIES.onda.step(race, e); g.onGround = true;
  g.x += Math.cos(g.ang) * e.r; g.y += Math.sin(g.ang) * e.r;      // più veloce di lei, la raggiunge da dietro
  ENTITIES.onda.touch(race, e, g); assert.equal(struck(race.events, g, 'onda'), 0);
  e.mask = 0; ENTITIES.onda.touch(race, e, g); assert.equal(struck(race.events, g, 'onda'), 1);
});

test(`fuori dai duelli i rivali usano le mosse di sempre: ${nomeDi(BF)} si sgonfia e rallenta, all'ultimo giro ha più fretta`, () => {
  const race = createRace({ trackId: 'prato', cc: 100, laps: 3, seed: 5, items: true, players: [{ ...me, ...rivalPlayer(BF), id: 'r', bot: true, rival: BF }, { ...me, bot: false }] });
  while (race.phase === 'countdown') race.step();
  const [r, g] = race.karts; g.prog = r.prog - 100; Object.assign(r.duel, { move: 'front', foe: g.idx, cueT: 1, cue: 66 });
  for (let i = 0; i < 90; i++) race.step();
  assert.ok(r.duel.weakT > 0); assert.ok(!race.entities.some((e) => e.type === 'cuscino'));
  assert.ok(CAST[BF].haste(race, { lap: race.config.laps }) < CAST[BF].haste(race, { lap: 1 }));
});

test('la bolla scudo para anche le mosse dei rivali', () => {
  for (const [id, move, gap, side] of [[B1, 'front', 120, 30], [BF, 'front', 30, 20], [B1, 'back', -120, 0]]) {
    const { race, r, g } = scene(id, gap, side); g.shieldT = 600;
    const seen = use(race, r, g, move, { ticks: 100, big: move === 'front' });
    assert.ok(seen.some((e) => e.type === 'shieldPop' && e.k === g.idx), `${id} ${move}`);
    assert.ok(!seen.some((e) => ['rivalHit', 'itemHit'].includes(e.type) && e.k === g.idx && e.by === r.idx && ['megafono', 'gonfio', 'carica'].includes(e.item)), `${id} ${move}`);
  }
});

test('le spinte non mandano nel vuoto chi poteva restare in strada', async () => {
  const { shove } = await import('/shared/sim/duel/shove.js'), { surfOf } = await import('/shared/sim/kart.js');
  const race = createRace(duelConfig({ rival: BF, cc: 150, players: [me], seed: 3 })), pit = (x, y) => [SURF.VOID, SURF.WATER].includes(surfOf(race.track, x, y));
  let tried = 0;
  for (let i = 0; i < 4000; i++) {
    race.step();
    if (i % 5) continue;
    const k = race.karts[1];
    for (const s of [-1, 1]) for (const d of [0, 30, 60]) {
      const nx = -Math.sin(k.ang) * s, ny = Math.cos(k.ang) * s, x = k.x + nx * d, y = k.y + ny * d;
      if (pit(x, y) || !pit(x + nx * 110, y + ny * 110) || pit(x - nx * 110, y - ny * 110)) continue;
      const o = { x, y, vx: 0, vy: 0 }; shove(race, o, nx, ny, 300); tried++;
      assert.ok(o.vx * nx + o.vy * ny < 0, 'spinta verso il vuoto');
    }
  }
  assert.ok(tried > 5, `solo ${tried} casi`);
});

test('stesso seme, stesso duello, e il rivale è uno solo', () => {
  for (const { id } of RIVALS) {
    const go = () => { const race = createRace(duelConfig({ rival: id, cc: 150, skill: 0.6, players: [me], seed: 9 })); for (let i = 0; i < 1500; i++) race.step(); return JSON.stringify([race.karts, race.entities]); };
    const a = go(); assert.equal(a, go());
    assert.equal(JSON.parse(a)[0].filter((k) => k.duel).length, 1);
  }
});

test('la cilindrata scelta vale per ogni boss; la rivincita è di livello 2', () => {
  for (const cc of [50, 100, 150, 200]) for (const rival of IDS) assert.equal(eventConfig(`${rival === BF ? 'finale' : 'rivale'}:${rival}`, { cc, players: [me] }).cc, cc);
  assert.equal(eventConfig(`rivincita:${BF}`, { players: [me] }).rules.duel.level, 2);
  assert.notDeepEqual(duelTalk(BF, 1).before, duelTalk(BF, 2).before);
});

test('le mosse dei boss restano nell\'Avventura: fra gli avversari di una gara qualunque non c\'è mai un rivale', () => {
  for (let seed = 1; seed <= 40; seed++) for (const d of buildDrivers({ picks: [me], players: 1, bots: 11, skill: 'difficile', seed })) { assert.equal(d.rival, undefined); assert.ok(FREE_KARTS.some((k) => k.id === d.body)); }
  const race = createRace(raceConfig({ trackId: 'prato', cls: '150', drivers: buildDrivers({ picks: [me], players: 1, bots: 11, seed: 3 }), seed: 3 }));
  assert.ok(race.karts.every((k) => !k.duel));
  // Nemmeno nel Gran Premio di chi i boss li ha già battuti.
  const m = new Map(), save = createSave({ getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k) });
  save.update(save.active.code, () => ({ giro: { ...newGiro(), rivals: { [B1]: true, [B2]: true, [B3]: true }, final: 2 } }));
  assert.equal(Object.keys(save.account(save.active.code).giro.rivals).length, 3);
  let grid = null; const flow = createFlow({ save, input: {}, go: (_, { config }) => { grid = config.players; } });
  flow.launch(); assert.equal(grid.length, 12); assert.ok(grid.every((d) => !d.rival && !RIVALS.some((r) => rivalPlayer(r.id).body === d.body)));
  assert.equal(rivalPlayer(B1).body, 'tinozza');
});

test('nell\'esito del duello il consiglio c\'è solo se lo si apre; «Com\'è andata» sempre', () => {
  // Disegno finto: contano solo le scritte.
  const said = [], ctx = new Proxy({}, { get: () => () => {}, set: () => true }), art = { text: (_, s) => { said.push(s); return 0; }, measure: (s) => s.length * 5, portrait: () => ({}), toCanvas: () => ({}), face: () => ({}) };
  const row = (more) => ({ char: B1, name: nomeDi(B1), local: false, ticks: 5000, pos: 1, idx: 0, ...more }), me2 = row({ idx: 1, name: 'Io', char: IO, local: true, pos: 2, ticks: 5200, color: '#fff' });
  const karts = [{ finished: true, finishTick: 5000, duel: { struck: {} } }, { finished: true, finishTick: 5200 }];
  const data = { rows: [row(), me2], me: me2, job: { duel: duelTalk(B1, 1) }, session: { race: { karts } }, outcome: null };
  const read = (advised) => { said.length = 0; drawDuelCard(ctx, art, { ...data, advised }, 5); return said.join(' '); };
  assert.match(read(undefined), /Com'è andata/); assert.doesNotMatch(read(undefined), /Come si batte/);
  assert.match(read(true), new RegExp(`Com'è andata.*Come si batte.*${adviceOf(B1).split(' ')[0]}`));
});
