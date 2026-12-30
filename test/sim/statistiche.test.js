// Che cosa fa ogni statistica e quanto conta: se un punto di velocità valesse più degli altri, un kart vincerebbe sempre.
import { IO } from '../own.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { CHARACTERS, KARTS, TICK, TRACKS } from '../../shared/constants.js';
import { applyBoost, hitKart, kartMaxSpeed, stunScale } from '../../shared/sim/kart.js';
import { createRace } from '../../shared/sim/race.js';
import { GAS, ctl, makeRace, openField, place, player, toGo } from './helpers.js';

const field = openField();
/** Il kart e il pilota con più e con meno di una statistica. */
const ends = (stat) => { const best = (list, s) => list.reduce((a, b) => ((b.stats[stat] - a.stats[stat]) * s > 0 ? b : a)).id; return [1, -1].map((s) => ({ char: best(CHARACTERS, s), body: best(KARTS, s) })); };
const alone = (who, cc = 150) => { const r = toGo(makeRace(field, { cc, players: [player(0, who)] })); return [r, r.karts[0]]; };
const measure = (stat, fn) => ends(stat).map((who) => fn(...alone(who)));

test('velocità: la punta cambia di pochi punti percentuali, non di più', () => {
  const [fast, slow] = measure('speed', (r, k) => kartMaxSpeed(r, k));
  assert.ok(fast > slow * 1.03 && fast < slow * 1.05, `${fast / slow}`);
});

test('scatto: il mini-turbo dura di più', () => {
  const [quick, slow] = measure('accel', (r, k) => {
    place(k, 2048, 2048, 0, 340);
    for (let i = 0; k.driftLv < 1 && i < 200; i++) { r.setInput(0, ctl({ accel: true, drift: true, steer: 1 })); r.step(); }
    r.setInput(0, GAS); r.step();
    assert.equal(k.boostKind, 'mini');
    return k.boostT;
  });
  assert.ok(quick > slow * 1.3, `${quick} contro ${slow}`);
});

test('sterzo: la scintilla arriva prima e girando si perde meno velocità', () => {
  const [good, bad] = measure('handling', (r, k) => {
    place(k, 2048, 2048, 0, 340);
    let n = 0; for (; k.driftLv < 2 && n < 300; n++) { r.setInput(0, ctl({ accel: true, drift: true, steer: 1 })); r.step(); }
    r.setInput(0, ctl({ accel: true, steer: 1 }));
    for (let i = 0; i < 300; i++) { place(k, 2048, 2048, k.ang, k.speed); r.step(); }
    return { n, keep: k.speed / kartMaxSpeed(r, k) };
  });
  assert.ok(good.n < bad.n * 0.85, `${good.n} contro ${bad.n} tick`);
  assert.ok(good.keep > bad.keep + 0.04, `${good.keep} contro ${bad.keep}`);
});

test('peso: chi è pesante esce prima dal testacoda, e si torna sempre a guidare', () => {
  const [heavy, light] = measure('weight', (r, k) => { hitKart(r, k, 'spin'); assert.ok(k.invT > k.spinT + 60, 'resta protetto quando riparte'); return k.spinT; });
  assert.ok(heavy < light * 0.75 && heavy > 30 && light < 90, `${heavy} contro ${light}`);
  for (const b of KARTS) assert.ok(Math.abs(stunScale({ char: IO, body: b.id }) - 1) <= 0.13);
});

test('tenuta: le spinte della pista durano di più, quelle degli oggetti no', () => {
  const lasts = (kind) => measure('traction', (r, k) => { applyBoost(r, k, kind); return k.boostT; });
  const [a, b] = lasts('pad'), [c, d] = lasts('pepper');
  assert.ok(a > b * 1.2, `${a} contro ${b}`); assert.equal(c, d);
});

/**
 * Guardia veloce sul pareggio dei kart: le quote di vittoria vogliono migliaia di gare (tools/sim-races.mjs --equilibrio), ma se un
 * kart da solo è più rapido o più lento degli altri si vede già dai tempi. Prima del pareggio: Freccia +1,7%, Bolla −2,7%.
 */
test('da soli, sulle stesse piste, nessun kart è molto più rapido degli altri', () => {
  const lead = KARTS.map(() => 0);
  let n = 0;
  for (const { id } of TRACKS) for (const seed of [31, 62]) {
    const times = KARTS.map((b) => {
      const r = createRace({ trackId: id, cc: 150, seed, items: false, players: [{ id: 'a', name: '', char: IO, body: b.id, bot: true, skill: 1 }] });
      for (let i = 0; !r.finishOrder.length && i < 300 * TICK; i++) r.step();
      assert.ok(r.finishOrder.length, `${b.id} non arriva su ${id}`);
      return r.tick - r.goTick;
    }), avg = times.reduce((a, b) => a + b, 0) / times.length;
    times.forEach((t, i) => { lead[i] += (1 - t / avg) * 100; }); n++;
  }
  const report = KARTS.map((b, i) => `${b.id} ${(lead[i] / n).toFixed(2)}%`).join(', ');
  for (const l of lead) assert.ok(Math.abs(l / n) < 1.4, report);
});
