// La regia per chi è fuori: quale duello si guarda, quanto lo si tiene, come si sceglie a mano. E i colori delle persone.
import { IO } from '../own.js';
import '../audio/loader.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRace } from '../../shared/sim/race.js';
const { createDirector, duels, shotText } = await import('../../client/game/director.js');
const { peopleColors } = await import('../../client/game/people.js');

const bot = (i) => ({ id: `b${i}`, name: `B${i}`, char: IO, body: 'classico', bot: true, skill: 0.5 }), man = (i) => ({ ...bot(i), id: `u${i}`, name: `U${i}`, bot: false });
/** Una gara ferma coi kart a queste distanze dalla partenza, dal primo in griglia. */
function still(players, at) {
  const r = createRace({ trackId: 'prato', seed: 1, rules: { knockout: true }, players });
  r.phase = 'racing'; place(r, at); return r;
}
function place(r, at) { at.forEach((p, i) => { r.karts[i].prog = p; }); r.standings().forEach((i, n) => { r.karts[i].rank = n + 1; }); }

test('si guarda chi rischia di uscire; a parità, dove corre una persona', () => {
  const r = still([bot(1), bot(2), bot(3), bot(4), bot(5), bot(6)], [6000, 5900, 5000, 4000, 3950, 1000]), d = createDirector();
  const list = duels(r); assert.equal(list.find((e) => e.kind === 'taglio').front, 3); assert.equal(list[0].kind, 'testa');
  assert.equal(d.update(r, 0.1), 4, 'la telecamera sta dietro a chi insegue'); assert.equal(shotText(d.shot, (i) => r.karts[i].name), 'Per restare in gara: B4 e B5');
  const h = still([bot(1), bot(2), man(3), man(4), bot(5), bot(6)], [6000, 5950, 5000, 4990, 2000, 1000]); assert.deepEqual([createDirector().update(h, 0.1), duels(h)[2].kind], [3, 'duello']);
});

test('un duello si tiene per qualche secondo, anche se si sorpassano; chi esce si lascia subito', () => {
  const r = still([bot(1), bot(2), bot(3), bot(4), bot(5), bot(6)], [6000, 5000, 4000, 3000, 2950, 1000]), d = createDirector(); assert.equal(d.update(r, 0.1), 4);
  place(r, [6000, 5000, 4000, 2950, 3000, 1000]); assert.equal(d.update(r, 0.1), 4, 'il sorpasso non fa saltare la telecamera'); assert.deepEqual([d.shot.a, d.shot.b], [4, 3]);
  place(r, [6000, 5990, 4000, 2500, 3000, 1000]); for (let i = 0; i < 30; i++) d.update(r, 0.1); assert.equal(d.idx, 4, 'non prima di qualche secondo'); for (let i = 0; i < 100; i++) d.update(r, 0.1); assert.notEqual(d.idx, 4);
  const was = d.idx; r.karts[was].out = true; d.update(r, 0.1); assert.notEqual(d.idx, was); assert.ok(!r.karts[d.idx].out);
});

test('a mano si scorre la classifica e la regia aspetta prima di riprendere', () => {
  const r = still([bot(1), bot(2), bot(3), bot(4)], [4000, 3000, 2900, 1000]), d = createDirector(); d.update(r, 0.1); const from = d.idx;
  d.turn(r, 1); assert.equal(d.idx, r.standings()[r.standings().indexOf(from) + 1]); assert.equal(d.shot.kind, 'uno'); assert.match(shotText(d.shot, (i) => r.karts[i].name), /^Guardi B\d$/);
  const mine = d.idx; for (let i = 0; i < 100; i++) d.update(r, 0.1); assert.equal(d.idx, mine); for (let i = 0; i < 60; i++) d.update(r, 0.1); assert.notEqual(d.shot.kind, 'uno');
  r.karts.forEach((k) => { k.out = k.idx > 0; }); d.reset(); assert.equal(d.update(r, 0.1), 0, 'resta il vincitore'); assert.equal(shotText(d.shot, (i) => r.karts[i].name), 'Guardi B1');
  r.karts[0].out = true; assert.equal(d.update(r, 0.1), -1); assert.equal(shotText(d.shot, () => ''), '');
});

test('ogni persona ha il suo colore, lo stesso in tutte le gare; da soli non serve', () => {
  assert.equal(peopleColors([bot(1), man(1)]).size, 0);
  const a = peopleColors([bot(1), man(2), man(10), man(1)]), b = peopleColors([man(1), man(10), bot(1), man(2)]);
  assert.deepEqual([...a.keys()].sort(), [1, 2, 3]); assert.equal(a.get(3), b.get(0)); assert.equal(a.get(2), b.get(1)); assert.equal(new Set(a.values()).size, 3);
  assert.equal(new Set(peopleColors(Array.from({ length: 12 }, (_, i) => man(i + 1))).values()).size, 12);
});
