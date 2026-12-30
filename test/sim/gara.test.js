import test from 'node:test';
import { VESTITO } from '../own.js';
import { cleanLook } from '../../shared/look.js';
import assert from 'node:assert/strict';
import { SURF, TICK } from '../../shared/constants.js';
import { dropRespawn, hitKart } from '../../shared/sim/kart.js';
import { ctl, GAS, loopTrack, makeRace, openField, pilot, place, player, stadium, toGo } from './helpers.js';

const track = loopTrack(stadium(1200, 300), { wall: 40 });
const drive = (r, n, fn = (k) => pilot(r, k)) => { const e = []; for (let i = 0; i < n; i++) { for (const k of r.karts) r.setInput(k.idx, fn(k, i)); r.step(); e.push(...r.events); } return e; };
const lone = (o, t = track) => { const r = toGo(makeRace(t, o)); return [r, r.karts[0]]; };
/** Porta il kart lungo il percorso a passi di `step` unità, senza guidare. */
function drag(r, k, from, to, step = 10) {
  const { path, length } = r.track, n = path.length, dir = Math.sign(to - from), seen = [];
  for (let s = from; dir > 0 ? s <= to : s >= to; s += dir * step) {
    const p = path[((Math.round((s / length) * n) % n) + n) % n];
    place(k, p.x, p.y, p.ang + (dir < 0 ? Math.PI : 0), 0);
    r.step(); seen.push(...r.events);
  }
  return seen;
}

test('gara completa in 12: giri, tempi, ultimo giro, arrivi e classifica', () => {
  const r = toGo(makeRace(track, { n: 12, laps: 2 })), evs = [];
  let t = 0;
  while (!r.isOver() && t++ < 8000) {
    const before = r.karts.map((k) => k.prog);
    evs.push(...drive(r, 1));
    for (const k of r.karts) assert.ok(k.prog >= before[k.idx], 'progresso monotono');
    assert.deepEqual(r.karts.map((k) => k.rank).sort((a, b) => a - b), Array.from({ length: 12 }, (_, i) => i + 1));
  }
  assert.ok(r.isOver() && r.karts.every((k) => k.finished && k.lapTimes.length === 2 && k.lap === 2));
  const of = (type) => evs.filter((e) => e.type === type);
  assert.equal(of('lap').length, 24); assert.equal(of('finalLap').length, 12); assert.equal(of('raceOver').length, 1);
  assert.deepEqual(of('finish').map((e) => e.rank), Array.from({ length: 12 }, (_, i) => i + 1));
  assert.deepEqual(of('finish').map((e) => e.k), r.finishOrder);
  for (const e of of('finish')) assert.equal(e.time, r.karts[e.k].lapTimes.reduce((a, b) => a + b, 0), 'il tempo totale è la somma dei giri');
});

test('avanti e indietro sul traguardo non dà giri', () => {
  const [r, k] = lone(), L = track.length;
  for (let i = 0; i < 6; i++) { drag(r, k, L - 80, L + 80); drag(r, k, L + 80, L - 80); }
  assert.equal(k.lap, 1); assert.equal(k.lapTimes.length, 0);
});
test('un giro intero in retromarcia non vale, uno in avanti sì', () => {
  const [r, k] = lone(), L = track.length;
  drag(r, k, L - 60, L + 60);
  drag(r, k, L + 60, L * 0.7); drag(r, k, L * 0.7, 0.55 * L);
  assert.equal(k.lapTimes.length, 0);
  const [r2, k2] = lone();
  drag(r2, k2, L - 60, 2 * L + 60);
  assert.equal(k2.lapTimes.length, 1); assert.equal(k2.lap, 2);
});
test('tagliare il giro non serve: niente giro e si viene riportati dove si era', () => {
  const [r, k] = lone(), L = track.length;
  drag(r, k, L - 60, L + 200);
  const seen = drag(r, k, L * 0.55, L * 0.55 + 900);
  assert.ok(seen.some((e) => e.type === 'fall'));
  for (let i = 0; i < 100; i++) r.step();
  assert.ok(k.s < 400, `riportato a ${k.s}`);
  assert.equal(k.lap, 1);
  // Saltare settori e passare il traguardo prima che scatti il recupero: comunque niente giro.
  const [r2, k2] = lone();
  drag(r2, k2, L - 60, L + 200); drag(r2, k2, 2 * L - 100, 2 * L + 100);
  assert.equal(k2.lapTimes.length, 0);
});
test('chi ricompare più settori indietro riparte e basta, non è scambiato per un taglio', () => {
  const [r, k] = lone(), L = track.length;
  drag(r, k, L - 60, L * 1.7);
  k.safeS = L * 0.4; // per esempio dopo un lungo volo
  dropRespawn(r, k);
  const e = drive(r, 700);
  assert.ok(!e.some((x) => x.type === 'fall'));
  assert.equal(k.lapTimes.length, 1);
});
test('una scorciatoia dichiarata conta come strada', () => {
  const t = loopTrack(stadium(1200, 300), { base: SURF.OFFROAD }), P = t.path, n = P.length;
  const a = P[Math.round(n * 0.2)], b = P[Math.round(n * 0.62)];
  t.shortcuts.push({ pts: [[a.x, a.y], [(a.x + b.x) / 2, (a.y + b.y) / 2], [b.x, b.y]], hw: 40, needsBoost: false });
  const r = toGo(makeRace(t)), k = r.karts[0], L = t.length;
  drag(r, k, L - 60, L * 1.2);
  for (let i = 0; i <= 70; i++) { place(k, a.x + (b.x - a.x) * i / 70, a.y + (b.y - a.y) * i / 70, Math.atan2(b.y - a.y, b.x - a.x)); r.step(); }
  drag(r, k, L * 1.62, L * 2 + 60);
  assert.equal(k.lapTimes.length, 1);
});
test('contromano segnalato una volta e poi tolto', () => {
  const [r, k] = lone();
  drive(r, 200);
  k.ang += Math.PI; k.vx = k.vy = 0;
  const back = (o) => { const p = track.path[(o.seg + track.path.length - 6) % track.path.length]; return ctl({ accel: true, steer: Math.max(-1, Math.min(1, 3 * Math.atan2(Math.sin(Math.atan2(p.y - o.y, p.x - o.x) - o.ang), Math.cos(Math.atan2(p.y - o.y, p.x - o.x) - o.ang)))) }); };
  const e = drive(r, 120, back);
  assert.equal(e.filter((x) => x.type === 'wrongWay').length, 1);
  assert.equal(k.wrongWay, true);
  k.ang += Math.PI; k.vx = k.vy = 0;
  drive(r, 60);
  assert.equal(k.wrongWay, false);
});

test('la gara chiude 30 s dopo il primo umano, gli altri in ordine di progresso', () => {
  const r = toGo(makeRace(track, { n: 3, laps: 1 }));
  let first = 0;
  while (!r.isOver() && r.tick < 9000) { drive(r, 1, (k) => (k.idx === 0 ? pilot(r, k) : k.idx === 1 && r.tick < 700 ? GAS : ctl())); if (!first && r.karts[0].finished) first = r.tick; }
  assert.equal(r.tick - first, 30 * TICK);
  assert.equal(r.finishOrder.length, 3); assert.equal(r.finishOrder[0], 0);
  assert.ok(r.karts[r.finishOrder[1]].prog >= r.karts[r.finishOrder[2]].prog);
});

test('a gara chiusa la classifica non cambia più, anche se gli altri tagliano il traguardo', () => {
  const players = Array.from({ length: 4 }, (_, i) => player(i, { bot: i > 0, skill: 0.5 })), r = toGo(makeRace(track, { players, laps: 1 }));
  // L'umano passa per primo mentre i bot sono ancora in gara.
  while (!r.isOver() && r.tick < 9000) { r.setInput(0, pilot(r, r.karts[0])); if (r.karts[0].lap === 1) for (const k of r.karts.slice(1)) k.stallT = 20; r.step(); }
  assert.ok(r.isOver());
  const order = r.standings(), late = r.karts.filter((k) => !k.finished); assert.ok(late.length > 1, 'servono kart ancora in pista');
  const events = []; for (let i = 0; i < 60 * TICK; i++) { r.step(); events.push(...r.events); }
  assert.deepEqual(r.standings(), order); assert.deepEqual(r.finishOrder, order);
  assert.equal(events.filter((e) => e.type === 'finish' || e.type === 'lap').length, 0);
  assert.ok(r.karts.every((k) => k.lap <= 1));
});
test('chi ha finito guida da solo ed è intoccabile', () => {
  const r = toGo(makeRace(track, { n: 2, laps: 1 }));
  while (!r.karts[0].finished) drive(r, 1, (k) => (k.idx ? ctl() : pilot(r, k)));
  const k = r.karts[0], s = k.s;
  assert.equal(hitKart(r, k, 'spin', { by: 1 }), false);
  drive(r, 120, () => ctl({ brake: true }));
  assert.ok(Math.abs(k.s - s) > 200, 'i comandi del giocatore non contano più');
});
test('prova a tempo: tre peperoncini, nessuna scatola', () => {
  const t = { ...track, boxes: [{ x: track.path[20].x, y: track.path[20].y }] };
  const r = toGo(makeRace(t, { mode: 'trial', items: true }));
  assert.equal(r.karts[0].items[0].id, 'peperone3'); assert.equal(r.karts[0].items[0].charges, 3); assert.equal(r.karts[0].items[1], null);
  const e = drive(r, 300);
  assert.ok(!e.some((x) => x.type === 'boxHit') && r.boxes[0] !== 0);
});
test('scatole e monete: si prendono, spariscono e tornano', () => {
  const p = track.path[12], q = track.path[20], t = { ...track, boxes: [{ x: p.x, y: p.y }], coins: [{ x: q.x, y: q.y }] };
  const r = toGo(makeRace(t, { items: true })), k = r.karts[0];
  const e = drag(r, k, p.s - 100, q.s + 60);
  assert.deepEqual(e.filter((x) => x.type === 'boxHit').map((x) => x.box), [0]);
  assert.equal(k.coins, 1);
  assert.ok(k.items[0] && k.roulette[0] > 0);
  assert.ok(r.boxes[0] > r.tick && r.coinsT[0] > r.tick);
  drive(r, 800, () => ctl());
  assert.equal(r.boxes[0], 0); assert.equal(r.coinsT[0], 0);
});

test('ostacoli mobili: colpiscono, la pressa schiaccia solo scendendo', () => {
  const t = openField();
  t.hazards.push({ kind: 'mucca', x: 2000, y: 2000, x2: 2000, y2: 2001, r: 24, hit: 'spin', move: 'patrol', period: 540, rest: 0.18, phase: 0 });
  const [r, k] = lone({}, t); place(k, 1900, 2000, 0, 340);
  const e = drive(r, 40, () => GAS);
  assert.ok(e.some((x) => x.type === 'itemHit' && x.kind === 'spin' && x.item === 'mucca'));

  const u = openField();
  u.hazards.push({ kind: 'pressa', x: 2000, y: 2000, r: 38, hit: 'squash', move: 'press', period: 200, rise: 96, phase: 0 });
  const [q, w] = lone({}, u); place(w, 2000, 2000, 0, 0);
  let hits = 0;
  for (let i = 0; i < 200 && !hits; i++) { q.setInput(0, ctl()); q.step(); hits += q.events.filter((x) => x.type === 'itemHit' && x.kind === 'squash').length; }
  assert.equal(hits, 1);
  // Posata a terra è solida: ci si sbatte senza farsi male.
  const [b, z] = lone({}, u); place(z, 1000, 1000, 0, 0);
  while (((b.hazardTick) % 200) !== 124) b.step();
  place(z, 1935, 2000, 0, 340);
  const e2 = drive(b, 12, () => GAS);
  assert.ok(!e2.some((x) => x.type === 'itemHit') && e2.some((x) => x.type === 'bump' && x.k2 === -1), JSON.stringify(e2.map((x) => x.type)));
});

test('stesso seme e stessi comandi, stesso stato; istantanea esatta e prosecuzione identica', () => {
  const mk = () => makeRace({ ...track, boxes: track.path.filter((_, i) => i % 40 === 20).map((p) => ({ x: p.x, y: p.y })), coins: [{ x: track.path[50].x, y: track.path[50].y }] },
    { n: 6, items: true, laps: 5, players: Array.from({ length: 6 }, (_, i) => player(i, { bot: i > 2 })) });
  const act = (r, i) => { for (const k of r.karts) if (!k.bot) r.setInput(k.idx, { ...pilot(r, k), item: (i + k.idx * 13) % 80 < 6 }); r.step(); };
  const a = mk(), b = mk();
  for (let i = 0; i < 1500; i++) { act(a, i); act(b, i); }
  const snap = a.snapshot();
  assert.deepEqual(snap, b.snapshot());
  const wire = JSON.parse(JSON.stringify(snap));
  assert.deepEqual(wire, snap, 'JSON non perde nulla');
  const c = mk(), ref = c.karts[2];
  c.applySnapshot(wire);
  assert.equal(c.karts[2], ref, 'gli oggetti kart restano gli stessi');
  assert.deepEqual(c.snapshot(), snap);
  for (let i = 1500; i < 3000; i++) { act(a, i); act(c, i); assert.equal(a.events.length, c.events.length); }
  assert.deepEqual(c.snapshot(), a.snapshot());
  a.karts[0].items[0] = { id: 'segnalino', charges: 1 };
  assert.notDeepEqual(c.karts[0].items, a.karts[0].items, 'nessun oggetto condiviso con l’istantanea');
});

test('aspetto: sul kart e nelle istantanee, sconosciuti tolti, la gara non cambia', () => {
  const looks = [{ ...VESTITO, paint: 'oro', rarity: 4, shiny: true, horn: 'nave', party: 'stelle', charm: 'dado', livery: 'fiamme' }, { hat: 'constructor', eyes: 7 }, {}, { hat: null, eyes: '' }];
  const make = (dressed) => toGo(makeRace(track, { players: looks.map((l, i) => player(i, { bot: true, ...(dressed ? l : {}) })) }));
  const a = make(true), b = make(false), look = (r) => r.karts.map((k) => cleanLook(k));
  assert.deepEqual(look(a), looks.map((l) => cleanLook(l)));
  for (const key in VESTITO) assert.equal(a.karts[0][key], VESTITO[key], key);
  for (let i = 0; i < 900; i++) { a.step(); b.step(); }
  assert.deepEqual(a.karts.map((k) => ({ ...k, ...cleanLook() })), b.karts.map((k) => ({ ...k })));
  b.applySnapshot(JSON.parse(JSON.stringify(a.snapshot())));
  assert.deepEqual(look(b), look(a));
});

test('comandi malformati non rompono nulla', () => {
  const r = toGo(makeRace(track));
  for (const bad of [null, undefined, {}, { steer: NaN, accel: 1 }, { steer: 'x' }, { steer: 1e9, aim: 'su' }, 5]) { r.setInput(0, bad); r.step(); }
  r.setInput(99, GAS); r.setInput(-1, GAS);
  assert.ok(Number.isFinite(r.karts[0].x) && Number.isFinite(r.karts[0].ang));
});

test('un giocatore può passare al computer e tornare', () => {
  const r = toGo(makeRace(track, { n: 2 }));
  r.setBot(0, true); const s = r.karts[0].prog;
  drive(r, 200, () => ctl());
  assert.ok(r.karts[0].prog > s + 100);
  r.setBot(0, false);
  r.setInput(0, GAS);
  assert.equal(r.inputs[0].accel, true);
});

test('prestazioni: 12 kart sotto 1 ms a tick', () => {
  const r = toGo(makeRace(track, { n: 12, laps: 99 }));
  drive(r, 600);
  const t0 = performance.now();
  drive(r, 3000);
  const ms = (performance.now() - t0) / 3000;
  assert.ok(ms < 1, `${ms.toFixed(3)} ms a tick`);
});

test('al traguardo il conto delle monete è chiuso: non se ne raccolgono e non se ne perdono', () => {
  const p = track.path[40], coined = { ...track, coins: [{ x: p.x, y: p.y }] };
  for (const finished of [false, true]) {
    const [r, k] = lone({}, coined); k.coins = 4; k.finished = finished;
    place(k, p.x, p.y, p.ang, 0); r.step();
    assert.equal(k.coins, finished ? 4 : 5); assert.equal(r.coinsT[0] === 0, finished, 'quella in pista resta a chi corre');
    const own = k.coins; hitKart(r, k, 'spin'); assert.equal(k.coins, finished ? own : own - 3);
    r.entities.push({ eid: 999, type: 'moneta', x: k.x, y: k.y, z: 0, vx: 0, vy: 0, vz: 0, ang: 0, r: 8, owner: -1, t: 999, ttl: 500 }); Object.assign(k, { coins: 4, stunT: 0 }); r.step();
    assert.equal(k.coins, finished ? 4 : 5, 'nemmeno quelle cadute agli altri');
  }
});
