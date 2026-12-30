import './loader.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
const { CHARACTERS, PHASE } = await import('/shared/constants.js');
const { createRace } = await import('/shared/sim/race.js');
const { createVoices, QUIET, SAME } = await import('../../client/audio/voices.js');
const { SFX } = await import('../../client/audio/sfx-defs.js');

const DT = 1 / 60;
const kart = (idx, o = {}) => ({ idx, char: CHARACTERS[idx].id, x: idx * 50, y: 0, rank: idx + 1, ...o });
const frameOf = (karts, tick = 600) => ({ tick, phase: PHASE.RACING, karts });

test('ogni pilota ha il suo verso', () => { for (const c of CHARACTERS) assert.ok(SFX[`verso_${c.id}`], c.id); });

test('uno alla volta, solo di chi è vicino a chi guarda, mai due di fila', () => {
  const karts = [kart(0), kart(1), kart(2, { x: 5000 })], heard = [], v = createVoices();
  for (let i = 0; i < 60 * 600; i++) {
    const e = i % 40 === 0 ? [{ type: 'itemHit', k: (i / 40) % 3, by: ((i / 40) + 1) % 3 }] : i % 90 === 0 ? [{ type: 'fall', k: 2 }, { type: 'finalLap', k: 1 }] : [];
    const who = v.hear(e, frameOf(karts, i), [0], DT);
    if (who) { assert.equal(who.char, CHARACTERS[who.k].id); assert.equal(who.local, who.k === 0); heard.push([i / 60, who.k]); }
  }
  assert.ok(heard.length >= 10 && heard.length <= 600 / QUIET, String(heard.length)); assert.ok(heard.every(([, k]) => k !== 2), 'chi è lontano non si sente');
  for (let i = 1; i < heard.length; i++) assert.ok(heard[i][0] - heard[i - 1][0] >= QUIET - 0.1);
  for (const k of [0, 1]) { const at = heard.filter((s) => s[1] === k).map((s) => s[0]); for (let i = 1; i < at.length; i++) assert.ok(at[i] - at[i - 1] >= SAME - 0.1); }
});

test('due schermi che vedono la stessa cosa sentono lo stesso verso', () => {
  const play = (locals) => { const v = createVoices(), out = []; for (let i = 0; i < 60 * 200; i++) { const who = v.hear(i % 150 === 0 ? [{ type: 'fall', k: (i / 150) % 3 }] : [], frameOf([kart(0), kart(1), kart(2)], i), locals, DT); if (who) out.push([i, who.k]); } return out; };
  const a = play([0]); assert.ok(a.length > 3); assert.deepEqual(a, play([1]));
});

test('chi corre da solo non si vanta di essere primo; con un avversario sì', () => {
  const heard = (karts, locals) => { let n = 0; for (let s = 0; s < 40; s++) { const v = createVoices(); let any = false; for (let i = 0; i < 60 * 12; i++) any = !!v.hear([], { ...frameOf(karts, i + s * 977), phase: i < 300 ? PHASE.COUNTDOWN : PHASE.RACING }, locals, DT) || any; n += +any; } return n; };
  assert.equal(heard([kart(0)], [0]), 0, 'da solo'); assert.equal(heard([kart(0), kart(1)], [0, 1]), 0, 'in due, insieme'); assert.equal(heard([kart(0), kart(1, { isGhost: true })], [0]), 0, 'col fantasma');
  assert.ok(heard([kart(0), kart(1)], [0]) > 5, 'con un avversario');
});

test('chi guarda soltanto e i casi storti non rompono nulla', () => {
  const v = createVoices(); for (let i = 0; i < 400; i++) v.hear([], null, [], DT);
  const said = [v.hear([{ type: 'fall', k: 9 }, { type: 'itemHit', k: 0, by: -1 }, { type: 'finish', k: 1 }], frameOf([kart(0), kart(1)]), [0], DT), v.hear(null, frameOf([kart(0)]), [0], DT), v.hear([{ type: 'fall', k: 0 }], null, [0], DT), v.hear([{ type: 'fall', k: 0 }], frameOf([kart(0)]), [], DT)];
  assert.deepEqual(said, [null, null, null, null]);
});

test('in una gara vera sono rari, ma si sentono', () => {
  let total = 0;
  for (const seed of [3, 8, 21]) {
    const players = CHARACTERS.slice(0, 12).map((ch, i) => ({ id: `b${i}`, name: ch.name, char: ch.id, body: 'classico', bot: true, skill: 0.8 })), r = createRace({ trackId: 'prato', cc: 150, seed, items: true, laps: 3, players }), v = createVoices();
    let n = 0;
    while (!r.isOver() && r.tick < 60 * 200) { r.step(); n += +!!v.hear(r.events, r, [5], DT); }
    assert.ok(n <= 9, `${n} versi in una gara`); total += n;
  }
  assert.ok(total >= 4, `${total} in tre gare: non si sentono mai`);
});

test('chi è invisibile tace: il verso direbbe che è lì accanto', () => {
  const v = createVoices(), karts = [kart(0), kart(1, { veilT: 200 })];
  for (let i = 0; i < 60 * 200; i++) assert.notEqual(v.hear(i % 40 === 0 ? [{ type: 'itemHit', k: 1, by: 5 }, { type: 'fall', k: 1 }] : [], frameOf(karts, i), [0], DT)?.k, 1);
});
