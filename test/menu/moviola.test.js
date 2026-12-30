import { PILOTI } from '../own.js';
import './loader.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { MODE, PHASE, SURF, CELL, GRID } from '../../shared/constants.js';
import { hitKart } from '../../shared/sim/kart.js';
import { initBot, thinkBot } from '../../shared/sim/ai.js';
const { createLocalSession } = await import('../../client/game/local-session.js');
const { createReel, cruelty } = await import('../../client/game/replay.js');
const { shotAt } = await import('../../client/render/shots.js');
const { captionOf, armed } = await import('../../client/ui/replay-screen.js');
const { createRumble } = await import('../../client/game/rumble.js');

const players = (n, humans) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, char: PILOTI[i % 4], body: ['classico', 'bolla'][i % 2], bot: i >= humans, skill: 0.6 }));
/** Una gara locale intera, registrata. `each(race)` dentro ogni passo, così ciò che fa accadere finisce tra gli eventi; si prosegue `after` tick oltre la bandiera. */
function film(config, { humans = 1, n = 6, each = () => {}, after = 180, dt = () => 1000 / 60 } = {}) {
  const s = createLocalSession({ trackId: 'prato', mode: MODE.RACE, cc: 150, seed: 5, items: false, players: players(n, humans), ...config }, Array.from({ length: humans }, (_, i) => i));
  const { race } = s, reel = createReel(s), late = [];
  for (const i of s.localIdxs) initBot(race, race.karts[i]);
  const { step } = race;
  race.step = () => { step.call(race); each(race); };
  let over = 0, final = null, t = 0;
  s.update(0);
  for (let i = 0; i < 60 * 400 && over < after; i++) {
    for (const i2 of s.localIdxs) if (!race.karts[i2].finished) s.setInput(i2, thinkBot(race, race.karts[i2]));
    s.update((t += dt(i)));
    const events = s.drainEvents(); late.push(...events.filter((e) => e.type === 'lateFinish'));
    reel.push(s.frame(), events);
    if (race.isOver()) { over++; final ||= { ranks: race.standings(), ticks: race.karts.map((k) => k.finishTick), done: race.karts.map((k) => k.finished) }; }
  }
  return { s, race, reel, late, final };
}
const strike = (race, k, by, item, kind) => { Object.assign(race.karts[k], { invT: 0, starT: 0, bulletT: 0, ghostT: 0, respawnT: 0 }); return hitKart(race, race.karts[k], kind, { by, item }); };

test('chi passa dopo la bandiera lascia il suo tempo, e la classifica resta quella', () => {
  const { race, late, final } = film({}, { n: 12, after: 60 * 26 });
  assert.ok(late.length > 0, 'qualcuno è arrivato dopo');
  assert.deepEqual(race.standings(), final.ranks); assert.deepEqual(race.karts.map((k) => k.finishTick), final.ticks); assert.deepEqual(race.karts.map((k) => k.finished), final.done);
  assert.equal(new Set(late.map((e) => e.k)).size, late.length, 'una volta sola a testa');
  for (const e of late) { const k = race.karts[e.k]; assert.equal(k.finished, false); assert.ok(k.lateTick > 0); assert.equal(e.time, k.lateTick - race.goTick); }
  for (const k of race.karts) if (k.finished) assert.equal(k.lateTick, 0);
});

test('l\'arrivo: chi conta sta sulla linea nel momento che conta', () => {
  const { race, reel } = film({}), [s] = reel.scenes().filter((e) => e.kind === 'arrivo');
  assert.ok(s); assert.equal(s.focus[0], 0); assert.ok(Math.abs(s.seconds - 3) < 1e-9);
  const f = race.track.finish, d = (t) => { const p = s.spot(0, t); return (p.x - f.x) * Math.cos(f.ang) + (p.y - f.y) * Math.sin(f.ang); };
  assert.ok(d(s.peak - 0.12) < 0 && d(s.peak + 0.12) > 0); assert.ok(Math.abs(d(s.peak)) < 16, `a ${d(s.peak)} dalla linea`);
  const frame = s.at(s.peak); assert.equal(frame.phase, PHASE.RACING); assert.equal(frame.karts.length, 6); assert.equal(frame.race.track, race.track);
  assert.ok(s.rate(s.peak) < 0.4 && s.rate(0) > 0.8, 'rallenta verso la linea');
  let last = -1; for (let t = 0; t <= 1; t += 0.01) { assert.ok(s.tick(t) >= last); last = s.tick(t); }
});

test('fotofinish: sotto il decimo, col distacco vero, anche se il secondo passa dopo la bandiera', () => {
  let staged = false;
  const { race, reel } = film({ laps: 1 }, { each: (r) => {
    const a = r.karts[0], b = r.karts[1];
    if (staged || r.isOver() || a.lap !== 1 || a.s < r.track.length - 260) return;
    staged = true;
    const { idx, id, name, char, body, bot, ai, items } = b;
    Object.assign(b, structuredClone({ ...a, ai: null, items: null }), { idx, id, name, char, body, bot, ai, items, x: a.x - Math.cos(a.ang) * 12 - Math.sin(a.ang) * 30, y: a.y - Math.sin(a.ang) * 12 + Math.cos(a.ang) * 30 });
  } });
  assert.ok(staged);
  const s = reel.scenes().find((e) => e.kind === 'arrivo'), at = (k) => (k.finished ? k.finishTick : k.lateTick), mate = race.karts[s.focus[1]];
  assert.equal(mate.finished, false); assert.ok(mate.lateTick > 0);
  assert.equal(s.photo, true); assert.ok(Math.abs(s.gap) < 6); assert.equal(s.gap, at(mate) - at(race.karts[s.focus[0]]));
  const cap = captionOf(s, (i) => `P${i}`, (i) => race.karts[i].rank); assert.equal(cap.title, 'FOTOFINISH!'); assert.match(cap.badge, /^(0,0\d|Meno di 0,02) s$/);
});

test('il colpo più crudele: vince il peggiore, e non dura più di quanto deve', () => {
  const seen = {};
  const { reel, race } = film({ laps: 2 }, { humans: 2, each: (r) => {
    const p = r.karts[0].prog / (2 * r.track.length);
    if (!seen.a && p > 0.2) seen.a = strike(r, 0, 3, 'buccia', 'spin');
    if (!seen.b && p > 0.8) { seen.b = strike(r, 0, 1, 'bomba', 'tumble'); seen.tick = r.tick; }
  } });
  assert.ok(seen.a && seen.b);
  const all = reel.scenes(), hit = all[0]; assert.deepEqual(all.map((e) => e.kind), ['colpo', 'arrivo']);
  assert.deepEqual(hit.focus, [0, 1]); assert.equal(hit.hit.item, 'bomba'); assert.ok(Math.abs(hit.key - seen.tick) <= 1); assert.equal(hit.hit.last, true);
  assert.ok(all.reduce((a, e) => a + e.seconds, 0) < 10, 'in tutto sotto i dieci secondi');
  assert.ok(hit.eventsIn(0, 1).some((e) => e.type === 'itemHit' && e.k === 0)); assert.ok(hit.at(1).karts[0].spinKind === 'tumble' || hit.at(hit.peak + 0.05).karts[0].spinT > 0);
  assert.equal(captionOf(hit, (i) => race.karts[i].name, () => 1).text, 'P1 ha colpito P0 con una bomba');
});

test('anche la mossa di un rivale, che non è un oggetto, si rivede e si racconta', () => {
  let tick = 0;
  const { reel, race } = film({ laps: 2 }, { each: (r) => { if (!tick && r.karts[0].prog / (2 * r.track.length) > 0.97) { tick = r.tick; r.emit('rivalHit', { k: 0, by: 3, item: 'scia' }); } } });
  const [hit] = reel.scenes(); assert.equal(hit.kind, 'colpo'); assert.ok(Math.abs(hit.key - tick) <= 1);
  assert.equal(captionOf(hit, (i) => race.karts[i].name, () => 1).text, 'P3 ha colpito P0 con la scia di fuoco');
});

test('in battaglia si rivede il colpo che la chiude, anche se era un colpetto; un palloncino perso a metà no', () => {
  for (const [kind, item] of [['spin', 'buccia'], ['tumble', 'bomba'], ['zap', 'fulmine']]) {
    const seen = {};
    const { reel, race, final } = film({ trackId: 'cortile', mode: MODE.BATTLE }, { n: 3, each: (r) => {
      if (r.phase !== PHASE.RACING) return;
      seen.n = (seen.n || 0) + 1;
      if (seen.n === 300) strike(r, 1, 0, item, kind);
      if (seen.n === 900) for (const k of r.karts.slice(1)) { k.balloons = 1; }
      if (seen.n === 900) strike(r, 1, 0, item, kind);
      if (seen.n === 1200) { strike(r, 2, 0, item, kind); seen.tick = r.tick; }
    } });
    assert.ok(final, 'la battaglia deve finire'); const all = reel.scenes();
    assert.deepEqual(all.map((e) => [e.kind, e.focus, e.hit.out]), [['colpo', [2, 0], true]], kind); assert.ok(Math.abs(all[0].key - seen.tick) <= 1);
    assert.equal(captionOf(all[0], (i) => race.karts[i].name, () => 1).badge, 'Eliminato!');
  }
});

test('un colpetto da niente non diventa una scena; tra bot non interessa a nessuno', () => {
  const bots = {}; const { reel } = film({ laps: 1 }, { each: (r) => { if (!bots.a && r.karts[0].prog > r.track.length * 0.5) bots.a = strike(r, 4, 5, 'bomba', 'tumble'); } });
  assert.ok(bots.a); assert.deepEqual(reel.scenes().map((e) => e.kind), ['arrivo']);
  assert.ok(cruelty({ kind: 'spin' }) < 5); assert.ok(cruelty({ kind: 'tumble', lost: 5, done: 0.9 }) > 5);
  for (const more of [{ lost: 3 }, { done: 1 }, { duel: true }, { leader: true }, { fell: true }, { out: true }, { item: 'corona' }, { victims: 3 }]) assert.ok(cruelty({ kind: 'spin', ...more }) > cruelty({ kind: 'spin' }), JSON.stringify(more));
  assert.ok(cruelty({ kind: 'spin', self: true }) < cruelty({ kind: 'spin' }));
});

test('la pellicola regge il cambio di pista e non cresce con la gara', () => {
  let sizes = [];
  const { s, reel, race } = film({}, { each: (r) => { if (r.tick % 900 === 0) sizes.push(r.tick); } });
  assert.ok(s.states.length > 1); const end = reel.bytes, a = reel.scenes().find((e) => e.kind === 'arrivo');
  assert.ok(end < 2e6, `${end} byte`); assert.ok(reel.length < 8 * 31 + 4);
  assert.equal(a.at(0).trackState, race.trackState); assert.equal(a.at(0).race.track, s.states[race.trackState - 1]);
  // Una scena a cavallo del cambio mostra prima una pista, poi l'altra.
  let hit = null;
  const two = film({}, { each: (r) => { if (!hit && r.trackState === 2) { hit = r.tick; r.karts[0].rank = 1; strike(r, 0, 1, 'corona', 'tumble'); } } });
  const c = two.reel.scenes().find((e) => e.kind === 'colpo');
  if (c && Math.abs(c.key - hit) < 2) { assert.equal(c.at(0).trackState, 1); assert.equal(c.at(1).trackState, 2); assert.equal(c.stateAt(1), 2); }
  else assert.ok(!c || c.key !== hit);
});

test('inquadrature: numeri buoni, mai dentro un muro, dall\'inizio alla fine', () => {
  for (const trackId of ['bosco', 'neon', 'cortile']) {
    const arena = trackId === 'cortile'; let hit = false;
    const { reel, s } = film({ trackId, laps: 1, ...(arena ? { mode: MODE.BATTLE, seconds: 20 } : {}) }, { each: (r) => {
      if (!hit && (arena ? r.tick > r.goTick + 500 : r.karts[0].prog > r.track.length * 0.8)) { if (arena) r.karts[0].balloons = 1; hit = strike(r, 0, 1, 'corona', 'tumble'); if (arena) r.timeLeft = 200; }
    } });
    const all = reel.scenes(); assert.ok(all.length, trackId);
    for (const e of all) for (let t = 0; t <= 1; t += 0.02) {
      const track = s.states[e.stateAt(t) - 1], v = shotAt(track, e, t).view(t);
      for (const k of ['x', 'y', 'z', 'tx', 'ty', 'tz', 'row', 'focal']) assert.ok(Number.isFinite(v[k]), `${trackId} ${e.kind} ${t.toFixed(2)} ${k}`);
      if (v.z < 60) assert.notEqual(track.surf[Math.floor(v.y / CELL) * GRID + Math.floor(v.x / CELL)], SURF.WALL, `${trackId} ${e.kind} ${t.toFixed(2)} nel muro`);
    }
  }
});

/**
 * Il kart 1 corre accanto al 0, spostato di `ahead(d)` lungo la strada, da `from` unità al traguardo dell'ultimo giro fino a poco prima della
 * linea; `d` è la strada fatta dal kart 0 da lì. Così si sa a priori chi passa chi, e dove.
 */
const beside = (from, ahead, extra = () => {}) => (r) => {
  const a = r.karts[0], b = r.karts[1], L = r.track.length, d = a.s - (L - from);
  if (r.isOver() || a.lap !== r.config.laps || d < 0 || a.s > L - 150) return;
  const { idx, id, name, char, body, bot, ai, items } = b, f = ahead(d), side = 36;
  Object.assign(b, structuredClone({ ...a, ai: null, items: null }), { idx, id, name, char, body, bot, ai, items, x: a.x + Math.cos(a.ang) * f - Math.sin(a.ang) * side, y: a.y + Math.sin(a.ang) * f + Math.cos(a.ang) * side, s: a.s + f, prog: a.prog + f });
  extra(r, d);
};
const slide = (at, from, to) => (d) => from + (to - from) * Math.max(0, Math.min(1, (d - at + 200) / 400));   // da `from` a `to`, a metà strada quando `d` vale `at`
const told = (e) => captionOf(e, (i) => ['Alba', 'Remo'][i] ?? `P${i}`, () => 1);
/** Di quanto chi passa è avanti all'altro lungo la strada, nel punto `t` della scena. */
const margin = (e, t) => {
  const { path } = e.at(t).race.track, [p, q] = [e.pass.by, e.pass.on].map((i) => e.spot(i, t)), far = (o) => (o.x - p.x) ** 2 + (o.y - p.y) ** 2, { ang } = path.reduce((a, b) => (far(b) < far(a) ? b : a));
  return (p.x - q.x) * Math.cos(ang) + (p.y - q.y) * Math.sin(ang);
};

test('il sorpasso decisivo: tra il colpo e l\'arrivo, centrato sul passaggio vero', () => {
  let hit = 0;
  const go = beside(3300, slide(1200, 60, -60));
  const { reel, race } = film({ laps: 2 }, { n: 2, each: (r) => { if (!hit && r.karts[0].prog > r.track.length * 0.9) { strike(r, 0, 1, 'bomba', 'tumble'); r.karts[0].rank = 1; hit = r.tick; } go(r); } });
  const all = reel.scenes(), e = all.find((x) => x.kind === 'sorpasso');
  assert.deepEqual(all.map((x) => x.kind).filter((k) => k !== 'colpo'), ['sorpasso', 'arrivo']); assert.ok(all.reduce((a, x) => a + x.seconds, 0) < 12.1);
  assert.deepEqual(e.focus, [0, 1]); assert.equal(e.pass.up, true); assert.equal(e.pass.place, 1); assert.ok(Math.abs(e.seconds - 3.4) < 1e-9);
  assert.ok(margin(e, 0.1) < -8 && margin(e, 0.9) > 8); assert.ok(Math.abs(margin(e, e.peak)) < 4, `a ${margin(e, e.peak)} nel momento del passaggio`); assert.ok(e.rate(e.peak) < 0.4);
  const left = Math.round((race.karts[0].finishTick - e.key) / 60); assert.ok(left > 3);
  assert.deepEqual(told(e), { title: 'SORPASSO DECISIVO!', text: 'Alba supera Remo e va in testa', badge: `A ${left} s dal traguardo` });
});

test('chi perde il primo posto all\'ultimo giro rivede chi gliel\'ha tolto, senza trionfi', () => {
  const { reel, race } = film({ laps: 2 }, { n: 2, each: beside(2600, slide(900, -60, 90)) }), e = reel.scenes().find((x) => x.kind === 'sorpasso');
  assert.equal(race.karts[0].rank, 2); assert.deepEqual(e.focus, [1, 0]); assert.equal(e.pass.up, false); assert.ok(margin(e, 0.1) < 0 && margin(e, 0.9) > 0);
  const { title, text } = told(e); assert.equal(title, 'PRIMO POSTO PERSO'); assert.equal(text, 'Remo supera Alba e va in testa');
  const say = (pass) => captionOf({ kind: 'sorpasso', focus: [pass.by, pass.on], pass: { left: 720, ...pass } }, (i) => ['Alba', 'Remo'][i], () => 2);
  assert.deepEqual(say({ by: 1, on: 0, up: false, place: 2 }), { title: 'POSTO PERSO', text: 'Remo supera Alba e passa al 2° posto', badge: 'A 12 s dal traguardo' });
  assert.equal(say({ by: 0, on: 1, up: true, place: 3 }).text, 'Alba supera Remo e passa al 3° posto');
});

test('un sorpasso negli ultimi metri sta nell\'arrivo, che parte prima e lo dice', () => {
  const { reel, race, s } = film({ laps: 2 }, { n: 2, each: beside(2000, slide(1400, 60, -60)) }), all = reel.scenes(), [e] = all.filter((x) => x.kind !== 'colpo');
  assert.deepEqual(all.map((x) => x.kind).filter((k) => k !== 'colpo'), ['arrivo']); assert.ok(e.seconds > 3.2 && e.seconds < 6.4, `${e.seconds} s`);
  assert.ok(e.from <= e.pass.tick - 39 && e.at(0).tick <= e.pass.tick - 38, 'il passaggio è dentro la scena'); assert.ok(margin(e, 0) < 0 && margin(e, e.peak) > 0);
  assert.match(told(e).text, /^Alba supera Remo a [123] s dal traguardo e vince$/);
  const k = race.karts[0], f = race.track.finish, p = e.spot(0, e.peak); assert.equal(k.rank, 1); assert.ok(Math.abs((p.x - f.x) * Math.cos(f.ang) + (p.y - f.y) * Math.sin(f.ang)) < 16, 'la linea resta il momento che conta');
  let last = -1; for (let t = 0; t <= 1; t += 0.01) { assert.ok(e.tick(t) >= last); last = e.tick(t); const v = shotAt(s.track, e, t).view(t); assert.ok(Number.isFinite(v.x + v.y + v.z + v.tx + v.ty)); }
});

test('niente scena per un tira e molla, per chi era in ritardo per un rientro, o se è già nel colpo', () => {
  const kinds = (each) => film({ laps: 2 }, { n: 2, each }).reel.scenes().map((x) => x.kind).join();
  // Alba è in testa: Remo la passa e per meno di un secondo e mezzo resta davanti.
  assert.equal(kinds(beside(2600, (d) => (d > 900 && d < 1500 ? 20 : -40))), 'arrivo');
  assert.equal(kinds(beside(2600, slide(900, 60, -60), (r, d) => { if (d > 500 && d < 800) r.karts[1].respawnT = 5; })), 'arrivo');
  let done = false;
  const both = film({ laps: 2 }, { n: 2, each: beside(2600, slide(900, -60, 90), (r, d) => { if (!done && d > 860) { done = strike(r, 0, 1, 'corona', 'tumble'); r.emit('fall', { k: 0 }); } }) }).reel.scenes();
  assert.ok(done); assert.deepEqual(both.map((x) => x.kind), ['colpo', 'arrivo']);
});

test('coi fotogrammi a scatti il passaggio resta quello vero, e se non si è visto non si racconta', () => {
  const each = () => beside(2600, slide(900, 60, -60));
  const jerky = film({ laps: 2 }, { n: 2, each: each(), dt: (i) => (i % 4 === 3 ? 75 : 5) }).reel.scenes().find((x) => x.kind === 'sorpasso');
  assert.ok(jerky && Math.abs(margin(jerky, jerky.peak)) < 6 && margin(jerky, 0.1) < 0 && margin(jerky, 0.9) > 0);
  // Mezzo secondo senza fotogrammi proprio lì: la pellicola non ha il passaggio.
  const s = film({ laps: 2 }, { n: 2, each: each() }), real = s.reel.scenes().find((x) => x.kind === 'sorpasso').key, { race } = s, blind = createReel(s.s);
  const frame = (tick, d) => ({ ...s.s.frame(), tick, time: tick / 60, phase: PHASE.RACING, karts: race.karts.map((k) => ({ ...k })), d });
  for (const k of race.karts) { k.finished = k.out = false; k.lap = 2; k.respawnT = 0; }
  race.finishOrder = [];
  for (let t = real - 200; t < real + 200; t += 2) { if (t > real - 20 && t < real + 10) continue; race.karts[0].prog = 1.5 * race.track.length + t; race.karts[1].prog = race.karts[0].prog - (t < real ? -30 : 30); blind.push(frame(t), []); }
  race.finishOrder = [0, 1]; race.karts[0].rank = 1; race.karts[0].finishTick = real + 200; blind.push(frame(real + 200), [{ type: 'finish', k: 0, tick: real + 200 }]);
  assert.ok(!blind.scenes().some((x) => x.pass));
});

test('i sorpassi messi da parte non si accumulano, nemmeno in quattro che si scambiano il posto per tutto l\'ultimo giro', () => {
  const each = (r) => { const L = r.track.length; if (r.phase !== PHASE.RACING || r.isOver()) return; for (const k of r.karts) if (!k.finished) { const lead = Math.max(...r.karts.map((o) => o.prog)), turn = (Math.floor(r.tick / 200) + k.idx) % 4; if (k.prog > lead - 80 && turn && lead > L * 0.2) { k.vx *= 0.985; k.vy *= 0.985; } } };
  const { reel } = film({ laps: 1 }, { humans: 4, n: 4, each }); assert.ok(reel.bytes < 2e6, `${reel.bytes} byte`);
});

test('vibrazione: solo a chi tocca, la botta copre il colpetto, spenta non chiama il gamepad', () => {
  const calls = []; let now = 0;
  const r = createRumble({ rumble: (n, f) => { calls.push([n, f.ms]); return true; } }, { now: () => now }), session = { localIdxs: [3, 5] };
  r.handle([{ type: 'itemHit', k: 1, kind: 'spin' }], session); assert.equal(calls.length, 0);
  r.handle([{ type: 'driftLevel', k: 3, lv: 1 }, { type: 'itemHit', k: 3, kind: 'tumble' }, { type: 'land', k: 5 }], session); assert.deepEqual(calls, [[0, 420], [1, 90]]);
  now = 100; r.handle([{ type: 'land', k: 3 }], session); assert.equal(calls.length, 2, 'la capriola non si interrompe');
  now = 500; r.handle([{ type: 'bump', k: 1, k2: 3, pow: 200 }], session); assert.deepEqual(calls[2], [0, 100]);
  r.handle([{ type: 'itemHit', k: 3, kind: 'spin' }], { localIdxs: [3], spectator: true }); assert.equal(calls.length, 3);
});

test('la pellicola ricorda ciò che era potenziato: segni sui kart, oggetti in pista e l\'opzione', () => {
  const { race, reel } = film({ items: true }, { each: (r) => { if (r.phase === PHASE.RACING) for (const k of r.karts) k.coins = 10; } });
  const [s] = reel.scenes(); let marked = 0;
  assert.equal(s.at(0).race.config, race.config);
  for (let t = 0; t <= 1; t += 0.02) { const f = s.at(t); marked += f.karts.filter((k) => k.pow > 0).length + f.entities.filter((e) => e.pow).length; }
  assert.ok(marked > 0);
});

test('la didascalia dice con che cosa si è stati colpiti, per ogni arma che colpisce', () => {
  const files = (dir) => readdirSync(new URL(dir, import.meta.url), { recursive: true }).filter((f) => f.endsWith('.js')).map((f) => readFileSync(new URL(dir + f, import.meta.url), 'utf8')).join('\n');
  const named = [...files('../../shared/sim/').matchAll(/hitKart\([^\n]*item: '(\w+)'/g)].map((m) => m[1]);
  assert.ok(named.length >= 5, named.join());
  for (const item of new Set([...named, 'buccia', 'disco', 'cacciatore', 'bomba', 'fuoco', 'boomerang', 'stella', 'razzo', 'cassa'])) assert.ok(armed(item), `manca «${item}»`);
});

test('la didascalia si accorda: «un altro», non «altri 1», e «ad» davanti ad A', () => {
  const say = (focus, hit, gap = 30) => captionOf({ kind: hit ? 'colpo' : 'arrivo', focus, hit, gap }, (i) => ['Nino', 'Alba', 'Remo'][i], (i) => i + 1).text;
  assert.equal(say([0, 2], { item: 'bomba', victims: 2 }), 'Remo ha colpito Nino e un altro con una bomba');
  assert.equal(say([0, 2], { item: 'bomba', victims: 4 }), 'Remo ha colpito Nino e altri 3 con una bomba');
  assert.equal(say([0, 1]), 'Nino davanti ad Alba'); assert.equal(say([0, 2]), 'Nino davanti a Remo');
});
