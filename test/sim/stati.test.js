// La pista che cambia in gara: quando succede, con che preavviso e che cosa capita a chi si trova proprio lì.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MODE, PHASE, STATE_WARN, SURF, TICK, TRACKS } from '../../shared/constants.js';
import { buildStates, surfAt } from '../../shared/track/index.js';
import { createRace } from '../../shared/sim/race.js';
import { dropRespawn } from '../../shared/sim/kart.js';
import { courseOf } from '../../shared/sim/ai/course.js';
import { spawn } from '../../shared/sim/items/spawn.js';
import { setTrackState } from '../../shared/sim/track-state.js';
import { TRACK_DEFS } from '../../shared/track/defs/index.js';
import { ANELLO } from '../track/anello.js';
import { GAS, ctl, pilot, place, player, toGo } from './helpers.js';

const RING = buildStates(ANELLO);
const start = (o = {}, states = RING) => {
  const { n = 1, players, ...config } = o;
  return createRace({ trackId: 'anello', mode: MODE.RACE, cc: 150, seed: 5, items: false, laps: 3, players: players ?? Array.from({ length: n }, (_, i) => player(i)), ...config }, { states });
};
const bots = (n) => Array.from({ length: n }, (_, i) => player(i, { bot: true, skill: 0.5 + 0.45 * (i / Math.max(1, n - 1)) }));
/** Mette un kart sulla mezzeria all'ascissa `s`, come se ci fosse arrivato correndo, scostato di `d` semilarghezze. */
function at(race, k, s, d = 0, v = 0) {
  const t = race.track, p = t.path[Math.floor((s / t.length) * t.path.length)], sec = Math.floor((s / t.length) * 8);
  place(k, p.x - Math.sin(p.ang) * p.hw * d, p.y + Math.cos(p.ang) * p.hw * d, p.ang, v);
  Object.assign(k, { seg: Math.round((s / t.length) * t.path.length), s, sec, cp: sec, safeS: s, lost: false, lap: Math.max(1, k.lap) });
  return k;
}
const nodes = (t, u) => t.length * (u / 10);
/** Corre fino in fondo (o a `max`) e rende gli eventi con il tick in cui sono usciti. */
function runOut(race, max = 240 * TICK, each) {
  const seen = [];
  for (let i = 0; i < max && !race.isOver(); i++) { race.step(); for (const e of race.events) seen.push({ ...e, at: race.tick }); each?.(race); }
  return seen;
}

test('cambia quando il primo comincia il secondo e il terzo giro, col preavviso di circa dieci secondi', () => {
  for (const cc of [50, 100, 150]) {
    const r = start({ players: bots(8), cc }), leads = [];
    let lap = 0;
    const ev = runOut(r, undefined, () => { const top = Math.max(...r.karts.map((k) => k.lap)); if (top !== lap) { lap = top; leads.push([top, r.tick, r.trackState]); } });
    const changes = ev.filter((e) => e.type === 'trackChange'), warns = ev.filter((e) => e.type === 'trackWarn');
    assert.deepEqual(changes.map((e) => e.state), [2, 3]); assert.deepEqual(warns.map((e) => e.state), [2, 3]);
    for (const [top, tick, state] of leads) if (top >= 1 && top <= 3) { assert.equal(state, top); if (top > 1) assert.equal(changes[top - 2].at, tick); }
    warns.forEach((w, i) => { const s = (changes[i].at - w.at) / TICK; assert.ok(s > 7 && s < 13.5, `${cc}cc: preavviso di ${s.toFixed(1)} s`); });
    assert.ok(r.karts.every((k) => k.finished), 'arrivano tutti'); assert.equal(r.trackState, 3); assert.equal(r.stateWarn, 0);
  }
});

test('il preavviso resta acceso fino al cambio e scende', () => {
  const r = start({ players: bots(4) });
  let on = false, last = 0;
  while (r.trackState < 2) {
    r.step();
    if (r.trackState === 2) break;
    if (r.stateWarn > 0) { if (!on) assert.ok(r.stateWarn > STATE_WARN - 30 && r.stateWarn <= STATE_WARN); on = true; last = r.stateWarn; } else assert.ok(!on, 'il preavviso si è spento da solo');
  }
  assert.ok(on && last < 90, `all'ultimo mancavano ${last} tick`); assert.equal(r.stateWarn, 0);
});

test('non cambia in battaglia, a un giro solo o se la pista non ha stati; si ferma al numero di giri', () => {
  const one = start({ players: bots(2), laps: 1 });
  assert.ok(!runOut(one).some((e) => e.type.startsWith('track'))); assert.equal(one.trackState, 1);
  const two = start({ players: bots(2), laps: 2 });
  assert.deepEqual(runOut(two).filter((e) => e.type.startsWith('track')).map((e) => e.type + e.state), ['trackWarn2', 'trackChange2']);
  const plain = start({ players: bots(2) }, [RING[0], RING[0], RING[0]]);
  assert.ok(!runOut(plain).some((e) => e.type.startsWith('track')));
  const more = start({ players: bots(2), laps: 5 });
  assert.deepEqual(runOut(more, 400 * TICK).filter((e) => e.type === 'trackChange').map((e) => e.state), [2, 3], 'dopo il terzo giro resta l\'ultimo stato');
  const fight = createRace({ trackId: 'cratere', mode: MODE.BATTLE, players: bots(2) });
  for (let i = 0; i < 600; i++) fight.step();
  assert.equal(fight.trackState, 1);
});

test('uno stato uguale al precedente passa in silenzio', () => {
  const r = start({ players: bots(2) }, [RING[0], RING[0], RING[2]]), ev = runOut(r).filter((e) => e.type.startsWith('track'));
  assert.deepEqual(ev.map((e) => e.type + e.state), ['trackWarn3', 'trackChange3']);
});

test('chi è sul ponte che crolla viene sollevato gratis e riparte prima del salto, anche in volo o in caduta', () => {
  const r = toGo(start({ n: 4 })), u = nodes(RING[0], 3.45), hole = RING[1].gaps[0];
  assert.ok(hole, 'il ponte crollato è un salto');
  r.karts.forEach((k, i) => { at(r, k, hole.s0 + 40 + i * 34, -0.4, 200); k.coins = 7; });
  Object.assign(r.karts[1], { z: 30, vz: 40, onGround: false });
  dropRespawn(r, r.karts[2], { lift: true });
  const coins = r.karts.map((k) => k.coins), falls = [];
  setTrackState(r, 2);
  assert.ok(r.karts[0].respawnT > 0 && r.karts[1].respawnT === 0 && r.karts[3].respawnT > 0);
  for (let i = 0; i < 5 * TICK; i++) { r.karts.forEach((k) => r.setInput(k.idx, k.respawnT > 0 ? ctl() : GAS)); r.step(); falls.push(...r.events.filter((e) => e.type === 'fall').map((e) => e.k)); }
  assert.deepEqual(r.karts.map((k) => k.coins), coins, 'nessuno perde monete per il crollo');
  assert.ok(!falls.includes(0) && !falls.includes(3));
  for (const k of r.karts) assert.ok(k.respawnT === 0 && surfAt(r.track, k.x, k.y) !== SURF.WATER, `kart ${k.idx} fuori strada a ${Math.round(k.s)} (ponte a ${Math.round(u)})`);
});

test('chi si trova dove nasce un muro viene tolto da lì; chi è altrove non si accorge di nulla', () => {
  const r = toGo(start({ n: 2 })), [a, b] = r.karts, far = at(r, b, nodes(RING[0], 6), 0.2, 260), before = { x: far.x, y: far.y, vx: far.vx, cp: far.cp };
  place(a, ANELLO.states[2].add.walls[0].pts[1][0], ANELLO.states[2].add.walls[0].pts[1][1], 0, 0);
  a.lap = 1;
  setTrackState(r, 2);
  assert.ok(a.respawnT > 0); assert.equal(b.respawnT, 0);
  assert.deepEqual({ x: b.x, y: b.y, vx: b.vx, cp: b.cp }, before);
});

test('il controllo dei giri regge un tracciato che si sposta: settori, posizione in classifica, nessun giro regalato o perso', () => {
  const pts = ANELLO.points.map((p) => [...p]); pts[4] = [pts[4][0] - 300, pts[4][1] + 150]; pts[5] = [pts[5][0] - 60, pts[5][1] + 60];
  const states = buildStates({ ...ANELLO, shortcuts: [], boxes: [], coins: [], states: { 2: { set: { points: pts }, marks: [{ at: { u: 4 }, kind: 'passaggio' }] } } });
  assert.ok(Math.abs(states[0].length - states[1].length) > 40);
  const r = toGo(start({ n: 12 }, states));
  r.karts.forEach((k, i) => { at(r, k, (states[0].length * (i * 8 + 1)) / 100, 0, 250); k.prog = k.s; });
  const order = r.karts.map((k) => k.idx).sort((a, b) => r.karts[b].prog - r.karts[a].prog);
  setTrackState(r, 2);
  assert.deepEqual(r.karts.map((k) => k.idx).sort((a, b) => r.karts[b].prog - r.karts[a].prog), order);
  for (const k of r.karts) { assert.equal(k.lap, 1); assert.ok(k.cp >= 0 && k.cp <= 7 && k.cp === k.sec && !k.lost, `${k.idx}: settore ${k.sec}, guadagnato ${k.cp}`); }
  for (let i = 0; i < 8 * TICK; i++) { r.karts.forEach((k) => r.setInput(k.idx, pilot(r, k))); r.step(); }
  for (const k of r.karts) assert.ok(k.prog > k.idx * 0.08 * states[0].length + 600, `il kart ${k.idx} non avanza più`);
  // Chi ha appena passato il traguardo resta al giro nuovo, chi sta per passarlo ci arriva guidando.
  const s2 = toGo(start({ n: 2 }, states)), [p, q] = s2.karts;
  at(s2, p, 12, 0, 200).lap = 2; at(s2, q, states[0].length - 30, 0, 200);
  setTrackState(s2, 2);
  assert.deepEqual([p.lap, p.cp, q.lap, q.cp], [2, 0, 1, 7]);
  assert.ok(p.prog > q.prog && p.prog - q.prog < 80);
});

test('chi aveva tagliato non viene perdonato dal cambio', () => {
  const r = toGo(start({ n: 1 })), k = at(r, r.karts[0], nodes(RING[0], 7), 0, 100);
  k.cp = 2; k.lost = true;
  setTrackState(r, 2);
  assert.ok(k.lost && k.cp === 2);
});

test('scatole e monete si spengono e ricompaiono allo stesso indice', () => {
  const r = toGo(start({ n: 1, items: true }));
  assert.ok(r.boxes.every((t) => t === 0) && r.coinsT.slice(5).every((t) => t === -1));
  setTrackState(r, 2);
  assert.ok(r.boxes.slice(0, 5).every((t) => t === 0) && r.boxes.slice(5).every((t) => t === -1));
  for (let i = 0; i < 600; i++) r.step();
  assert.ok(r.boxes.slice(5).every((t) => t === -1), 'una scatola spenta non ricompare da sola');
  setTrackState(r, 3);
  assert.ok(r.boxes.every((t) => t === 0) && r.coinsT.every((t) => t === 0));
  assert.ok(start({ mode: MODE.TRIAL }).boxes.every((t) => t === -1));
});

test('gli oggetti in pista riprendono il percorso o spariscono se finiscono in acqua o in un muro', () => {
  const r = toGo(start({ n: 2, items: true })), hole = RING[1].gaps[0], p = r.track.path[Math.round(((hole.s0 + hole.len / 2) / r.track.length) * r.track.path.length)];
  const drowned = spawn(r, 'buccia', { x: p.x + 10, y: p.y, state: 'terra' }), walled = spawn(r, 'buccia', { x: 2820, y: 2120, state: 'terra' });
  const q = r.track.path[200], safe = spawn(r, 'buccia', { x: q.x, y: q.y, state: 'terra' }), hunter = spawn(r, 'cacciatore', { x: q.x, y: q.y, ang: q.ang, state: 'via', target: 1, owner: 0, seg: 3 });
  setTrackState(r, 2);
  assert.ok(drowned.dead && walled.dead && !safe.dead && !hunter.dead);
  assert.deepEqual(r.entities.map((e) => e.eid), [safe.eid, hunter.eid]); assert.ok(Math.abs(hunter.seg - 200) <= 2);
});

test('tutto ciò che i bot sanno dei tre stati è pronto prima del via, a ogni cilindrata', () => {
  for (const cc of [150, 200]) {
    const states = buildStates(ANELLO); let reads = 0;
    for (const t of states) { const { line } = t; Object.defineProperty(t, 'line', { get: () => { reads++; return line; } }); }
    start({ cc }, states); reads = 0;
    for (const t of states) courseOf(t, cc);
    assert.equal(reads, 0, `${cc}cc: binari ancora da calcolare`);
  }
});

test('istantanea a metà gara: la copia riparte identica attraverso i due cambi', () => {
  const a = start({ players: bots(6), items: true });
  for (let i = 0; i < 20 * TICK; i++) a.step();
  const snap = JSON.parse(JSON.stringify(a.snapshot())), b = start({ players: bots(6), items: true });
  assert.ok(!('states' in snap) && !('track' in snap));
  b.applySnapshot(snap);
  for (let i = 0; i < 120 * TICK && !a.isOver(); i++) { a.step(); b.step(); }
  assert.equal(a.trackState, 3); assert.deepEqual(b.snapshot(), a.snapshot());
  const late = start({ players: bots(6), items: true });
  late.applySnapshot(JSON.parse(JSON.stringify(a.snapshot())));
  assert.equal(late.track, RING[2], 'chi carica una gara al terzo giro ha già la pista giusta');
});

test('tempi, fantasma: stessi comandi, stessa corsa, anche se la pista cambia', () => {
  const drive = (inputs) => {
    const r = toGo(start({ mode: MODE.TRIAL })), k = r.karts[0], log = [];
    for (let i = 0; i < 130 * TICK && r.phase !== PHASE.FINISHED && !k.finished; i++) {
      const c = inputs ? inputs[i] : pilot(r, k);
      log.push(c); r.setInput(0, c); r.step();
    }
    return { log, times: k.lapTimes, state: r.trackState, done: k.finished };
  };
  const first = drive(), again = drive(first.log);
  assert.ok(first.done, 'il pilota di prova arriva in fondo'); assert.equal(first.state, 3); assert.deepEqual(again.times, first.times);
});

test('sulle piste vere che cambiano i bot arrivano tutti, anche allo specchio, e nessuno resta fermo', () => {
  for (const { id } of TRACKS.filter((t) => TRACK_DEFS[t.id].states)) for (const mirror of [false, true]) {
    const r = createRace({ trackId: id, mode: MODE.RACE, cc: 150, mirror, seed: 3, items: true, players: bots(12) }), still = r.karts.map(() => 0);
    let worst = 0;
    runOut(r, undefined, () => { if (r.phase === PHASE.RACING) r.karts.forEach((k) => { still[k.idx] = !k.finished && !k.respawnT && !k.spinT && !k.stallT && Math.abs(k.speed) < 25 ? still[k.idx] + 1 : 0; worst = Math.max(worst, still[k.idx]); }); });
    assert.ok(r.karts.every((k) => k.finished), `${id}: arrivati ${r.karts.filter((k) => k.finished).length}`); assert.equal(r.trackState, 3);
    assert.ok(worst < 4 * TICK, `${id}: fermo per ${(worst / TICK).toFixed(1)} s`);
  }
});
