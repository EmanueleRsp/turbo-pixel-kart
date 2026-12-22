import test from 'node:test';
import assert from 'node:assert/strict';
import { BATTLE, TICK } from '../../shared/constants.js';
import { applyBoost, hitKart } from '../../shared/sim/kart.js';
import { ctl, makeRace, openField, place, toGo } from './helpers.js';

const arena = openField();
const fight = (n) => toGo(makeRace(arena, { mode: 'battle', n }));
const hit = (r, k, by, item) => { k.invT = 0; k.spinT = 0; return hitKart(r, k, 'spin', { by, item }); };

test('si parte con cinque palloncini e tre minuti', () => {
  const r = fight(3);
  assert.ok(r.karts.every((k) => k.balloons === BATTLE.balloons && k.score === 0));
  assert.equal(r.timeLeft, 180 * TICK);
});
test('colpire vale un punto e toglie un palloncino; da soli non si guadagna nulla', () => {
  const r = fight(3), [a, b] = r.karts;
  hit(r, b, 0, 'disco');
  assert.equal(a.score, 1); assert.equal(b.balloons, 4); assert.equal(a.balloons, 5);
  hit(r, a, 0, 'buccia');
  assert.equal(a.score, 1); assert.equal(a.balloons, 4);
});
test('stella e peperoncino rubano il palloncino', () => {
  const r = fight(3), [a, b, c] = r.karts;
  a.balloons = 3;
  hit(r, b, 0, 'stella');
  assert.equal(a.balloons, 4); assert.equal(b.balloons, 4);
  place(a, 2000, 2000, 0, 300); place(c, 2040, 2000, 0, 0); a.invT = c.invT = b.invT = 0;
  applyBoost(r, a, 'pepper');
  const seen = [];
  for (let i = 0; i < 20; i++) { r.setInput(0, ctl({ accel: true })); r.step(); seen.push(...r.events.map((e) => e.type)); }
  assert.ok(seen.includes('balloonStolen'));
  assert.equal(a.balloons, 5); assert.equal(c.balloons, 4); assert.equal(a.score, 2);
});
test('a zero si è eliminati; quando resta uno solo la battaglia finisce', () => {
  const r = fight(3), [a, b, c] = r.karts;
  for (let i = 0; i < 5; i++) hit(r, b, 0, 'disco');
  assert.ok(b.out && r.events.some((e) => e.type === 'eliminated' && e.k === 1));
  assert.equal(hit(r, b, 0, 'disco'), false);
  assert.equal(a.score, 5);
  r.step(); assert.equal(r.isOver(), false);
  for (let i = 0; i < 5; i++) hit(r, c, 1, 'disco');
  assert.equal(b.score, 0, 'un eliminato non segna');
  r.step();
  assert.ok(r.isOver() && r.events.some((e) => e.type === 'raceOver'));
  assert.deepEqual(r.finishOrder, [0, 2, 1], 'a pari punti sta davanti chi è uscito dopo');
});
test('allo scadere vince chi ha più punti, poi più palloncini', () => {
  const r = fight(3), [a, b, c] = r.karts;
  hit(r, a, 1, 'disco'); hit(r, a, 2, 'disco'); hit(r, b, -1, 'buccia');
  let n = 0;
  while (!r.isOver() && n++ < 11000) r.step();
  assert.equal(n, 180 * TICK);
  assert.deepEqual(r.finishOrder, [c.idx, b.idx, a.idx]);
  assert.deepEqual(r.karts.map((k) => k.rank), [3, 2, 1]);
});
