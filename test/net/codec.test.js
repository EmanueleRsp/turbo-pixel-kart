import test from 'node:test';
import { LOOK_KEYS } from '../../shared/look.js';
import assert from 'node:assert/strict';
import { createRace } from '../../shared/sim/race.js';
import { SnapshotEncoder, SnapshotDecoder, OwnEncoder, OwnDecoder } from '../../shared/net/codec.js';
import { ByteWriter, ByteReader } from '../../shared/net/bytes.js';
import { angleDiff } from '../../shared/math.js';
import { POW } from '../../shared/sim/items/power.js';
import { config, players } from './helpers.js';

const near = (a, b, tol, what) => assert.ok(Math.abs((a || 0) - (b || 0)) <= tol, `${what}: ${a} contro ${b}`);

function sameState(race, f) {
  assert.equal(f.tick, race.tick);
  assert.equal(f.phase, race.phase);
  assert.equal(f.countdown, race.countdown);
  assert.equal(f.hazardTick, race.hazardTick);
  assert.equal(f.trackState, race.trackState);
  assert.equal(f.stateWarn, race.stateWarn);
  assert.deepEqual(f.finishOrder, race.finishOrder);
  assert.deepEqual(f.boxes, race.boxes);
  assert.deepEqual(f.coinsT, race.coinsT);
  race.karts.forEach((k, i) => {
    const d = f.karts[i];
    for (const c of ['x', 'y', 'z']) near(d[c], k[c], 0.07, `kart ${i} ${c}`);
    for (const c of ['vx', 'vy', 'vz', 'speed']) near(d[c], k[c], 0.26, `kart ${i} ${c}`);
    near(angleDiff(d.ang, k.ang), 0, 1e-4, `kart ${i} ang`);
    for (const c of ['steer', 'pitch', 'boostMul']) near(d[c], k[c], 0.01, c);
    for (const c of ['drift', 'driftLv', 'surf', 'rank', 'lap', 'cp', 'coins', 'boostT', 'spinT', 'invT', 'squashT', 'starT', 'shrinkT',
      'bulletT', 'inkT', 'ghostT', 'plantT', 'pepperT', 'crateT', 'crateN', 'shieldT', 'cloudT', 'veilT', 'pow', 'respawnT', 'hopT', 'trickT', 'balloons', 'score', 'finishTick', 'lapStart', 'stallT']) assert.equal(d[c], Math.ceil(k[c]), `kart ${i} ${c}`);
    for (const c of ['boostKind', 'spinKind', 'onGround', 'gliding', 'antigrav', 'finished', 'out', 'bot']) assert.equal(d[c], k[c], `kart ${i} ${c}`);
    assert.deepEqual(d.items.map((x) => x && [x.id, x.charges]), k.items.map((x) => x && [x.id, x.charges]));
    assert.deepEqual(d.roulette, k.roulette);
    assert.deepEqual(d.lapTimes, k.lapTimes);
    assert.equal(d.held?.id, k.held?.id);
    assert.equal(d.orbit?.n, k.orbit?.n);
  });
  assert.equal(f.entities.length, race.entities.length);
  const byId = new Map(f.entities.map((e) => [e.eid, e]));
  for (const e of race.entities) {
    const d = byId.get(e.eid);
    assert.ok(d, `manca l'entità ${e.eid}`);
    assert.equal(d.type, e.type);
    for (const c of ['x', 'y', 'z']) near(d[c], e[c], 0.07, `${e.type} ${c}`);
    assert.equal(d.owner, e.owner); assert.equal(!!d.pow, !!e.pow);
    assert.equal(d.state ?? null, e.state ?? null);
  }
}

test('byte: interi con e senza segno, numeri grandi, testo, fine del messaggio', () => {
  const w = new ByteWriter(2), ints = [0, 1, 127, 128, 16384, 2 ** 31, 2 ** 45];
  for (const v of ints) { w.varu(v); w.vari(v); w.vari(-v); }
  w.str('perché ★');
  const r = new ByteReader(w.done());
  for (const v of ints) { assert.equal(r.varu(), v); assert.equal(r.vari(), v); assert.equal(r.vari() + 0, 0 - v); }
  assert.equal(r.str(), 'perché ★');
  assert.throws(() => r.u8(), RangeError);
});

test('istantanee: andata e ritorno su una gara intera, a delta e con fotogrammi chiave', () => {
  const race = createRace(config({ players: players(12) }));
  const enc = new SnapshotEncoder(), dec = new SnapshotDecoder();
  let sizes = [], keys = [], pending = [], sentEvents = 0, gotEvents = 0;
  for (let i = 0; i < 60 * 80; i++) {
    race.step();
    for (const e of race.events) pending.push({ ...e, tick: race.tick });
    if (race.tick % 2) continue;
    const bytes = enc.encode(race, pending);
    const f = dec.decode(sizes.length ? bytes : enc.keyframe(race, pending));
    sentEvents += pending.length; gotEvents += f.events.length;
    f.events.forEach((e, j) => {
      const s = pending[j];
      assert.equal(e.type, s.type); assert.equal(e.k, s.k); assert.equal(e.tick, s.tick);
      for (const key in s) if (!['x', 'y', 'pow'].includes(key) && typeof s[key] !== 'number') assert.deepEqual(e[key], s[key]);
    });
    pending = [];
    sizes.push(bytes.length);
    sameState(race, f);
    if (race.tick % 600 === 0) {
      // Chi entra adesso col fotogramma chiave deve proseguire coi delta come chi c'era dall'inizio.
      const late = new SnapshotDecoder(), k = enc.keyframe(race);
      keys.push(k.length);
      sameState(race, late.decode(k));
      race.step(); race.step();
      const next = enc.encode(race, []);
      sameState(race, late.decode(next)); sameState(race, dec.decode(next));
    }
  }
  assert.equal(gotEvents, sentEvents);
  assert.ok(sentEvents > 50);
  sizes.sort((a, b) => a - b);
  const mean = sizes.reduce((a, b) => a + b, 0) / sizes.length;
  console.log(`istantanea 12 kart: media ${mean.toFixed(0)} byte, p95 ${sizes[Math.floor(sizes.length * 0.95)]}, max ${sizes.at(-1)}; chiave ${Math.max(...keys)}; ${(mean * 30 / 1024).toFixed(1)} KiB/s`);
  assert.ok(mean < 700, `istantanea media troppo grande: ${mean}`);
});

test('battaglia: andata e ritorno', () => {
  const race = createRace(config({ trackId: 'cortile', mode: 'battle', players: players(8) }));
  const enc = new SnapshotEncoder(), dec = new SnapshotDecoder();
  enc.encode(race); dec.decode(enc.keyframe(race));
  for (let i = 0; i < 1500; i++) { race.step(); if (race.tick % 2 === 0) { sameState(race, dec.decode(enc.encode(race))); } }
});

test('oggetti potenziati: segni, oggetti in pista ed eventi arrivano interi', () => {
  const race = createRace(config({ players: players(4) })), enc = new SnapshotEncoder(), dec = new SnapshotDecoder();
  while (race.phase !== 'racing') race.step();
  for (const [i, id] of ['stella', 'cassa', 'scudo', 'bomba'].entries()) { const k = race.karts[i]; race.setBot(i, false); k.coins = 10; k.items = [{ id, charges: 1 }, null]; race.setInput(i, { item: true }); }
  const sent = [], step = () => { race.step(); for (const e of race.events) sent.push({ ...e, tick: race.tick }); };
  step(); for (let i = 0; i < 4; i++) race.setInput(i, {}); step();
  Object.assign(race.karts[3], { veilT: 531, items: [{ id: 'velo', charges: 1 }, null] }); race.karts[3].pow |= POW.velo; race.emit('veilOn', { k: 3, pow: true, again: true });
  sent.push({ ...race.events.at(-1), tick: race.tick });
  enc.encode(race); const f = dec.decode(enc.keyframe(race, sent));
  sameState(race, f);
  assert.ok(race.karts[0].pow && race.karts[2].pow); assert.equal(race.entities.filter((e) => e.pow).length, 2);
  assert.deepEqual(f.events.filter((e) => e.type === 'itemUse').map((e) => e.pow), [true, true, true, true]);
  assert.equal(f.events.filter((e) => e.type === 'powerUp').length, 4);
  assert.ok(f.karts[3].veilT === 531 && f.karts[3].pow & POW.velo && f.events.some((e) => e.type === 'veilOn' && e.pow && e.again));
});

test('kart proprio: precisione piena, delta e indipendenza delle copie', () => {
  const race = createRace(config()), enc = new OwnEncoder(), dec = new OwnDecoder(), k = race.karts[3];
  let total = 0, n = 0;
  for (let i = 0; i < 2400; i++) {
    race.step();
    if (race.tick % 2) continue;
    const b = enc.encode(k); total += b.length; n++;
    const d = dec.decode(b);
    for (const key of Object.keys(k)) {
      if (['idx', 'id', 'name', 'char', 'body', ...LOOK_KEYS, 'color', 'team', 'skill', 'ai'].includes(key)) continue;
      if (typeof k[key] === 'number') near(d[key], k[key], Math.abs(k[key]) * 1e-6 + 1e-6, key); else assert.deepEqual(d[key], k[key], key);
    }
    d.items[0] = 'rovinato'; d.lapTimes.push(99);
  }
  console.log(`kart proprio: ${(total / n).toFixed(0)} byte`);
});

test('messaggi troncati o alterati: errore, mai un blocco', () => {
  const race = createRace(config()), enc = new SnapshotEncoder();
  for (let i = 0; i < 400; i++) race.step();
  enc.encode(race);
  const k = enc.keyframe(race);
  assert.throws(() => new SnapshotDecoder().decode(enc.encode(race)), RangeError);
  for (let cut = 0; cut < k.length; cut += 37) assert.throws(() => new SnapshotDecoder().decode(k.subarray(0, cut)));
});
