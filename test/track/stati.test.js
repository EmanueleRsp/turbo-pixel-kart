// Piste che cambiano: composizione degli stati e regole che ogni pista con `states` deve rispettare.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CELL, GRID, SURF, TRACKS, WORLD } from '../../shared/constants.js';
import { buildStates, getTrack, surfAt, trackPreview, trackStates } from '../../shared/track/index.js';
import { stateDef } from '../../shared/track/states.js';
import { TRACK_DEFS } from '../../shared/track/defs/index.js';
import { changedSpan, stateNotes, stateProblems } from '../../tools/track-checks.mjs';
import { ANELLO } from './anello.js';

test('uno stato si compone dalla base: set, add, drop, off e on', () => {
  const d2 = stateDef(ANELLO, 2), d3 = stateDef(ANELLO, 3);
  assert.equal(d2.state, 2); assert.equal(d2.states, undefined);
  assert.equal(d2.walls.length, ANELLO.walls.length + 1); assert.equal(d2.shortcuts.length, 1);
  assert.equal(d3.walls.length, ANELLO.walls.length, 'il terzo giro riparte dalla base, non dal secondo');
  assert.deepEqual([d2.boxes.map((b) => !!b.off), d3.boxes.map((b) => !!b.off)], [[false, true], [false, false]]);
  assert.deepEqual([ANELLO, d2, d3].map((d) => !!d.coins[1].off), [true, true, false], 'spenta nella base e accesa alla fine');
  assert.equal(stateDef(ANELLO, 1).marks[0].kind, 'crollo'); assert.equal(d2.marks[0].kind, 'passaggio'); assert.deepEqual(d3.marks, []);
});

test('gli errori di chi disegna si dicono subito', () => {
  const bad = (change) => () => stateDef({ ...ANELLO, states: { 2: change } }, 2);
  assert.throws(bad({ drop: { walls: ['nonce'] } }), /nonce/);
  assert.throws(bad({ off: { coins: ['nonce'] } }), /nonce/);
  assert.throws(bad({ add: { boxes: [{ u: 1 }] } }), /si spengono/);
  assert.throws(bad({ set: { points: ANELLO.points.slice(1) } }), /stessi/);
});

test('un cambio mancante lascia la pista com\'era', () => {
  const only3 = buildStates({ ...ANELLO, states: { 3: ANELLO.states[3] } }), only2 = buildStates({ ...ANELLO, states: { 2: ANELLO.states[2] } }), none = buildStates({ ...ANELLO, states: undefined });
  assert.equal(only3[0], only3[1]); assert.notEqual(only3[1], only3[2]); assert.equal(only3[0].marks.length, 1);
  assert.notEqual(only2[0], only2[1]); assert.equal(only2[1], only2[2]);
  assert.ok(none[0] === none[1] && none[1] === none[2] && none[0].marks.length === 0);
});

test('scatole e monete hanno lo stesso indice nei tre stati e lo scenario non si rimescola', () => {
  const [a, b, c] = buildStates(ANELLO);
  for (const t of [b, c]) { assert.equal(t.boxes.length, a.boxes.length); assert.equal(t.coins.length, a.coins.length); assert.equal(t.lapUnit, a.length); }
  assert.ok(b.boxes.slice(5).every((o) => o.off) && !b.boxes[0].off);
  const all = new Set(a.loose.map((o) => `${o.x},${o.y}`));
  assert.ok(a.loose.length > 20 && b.loose.every((o) => all.has(`${o.x},${o.y}`)));
});

test('un tratto spostato cambia lunghezza ma non il traguardo né l\'unità del giro', () => {
  const pts = ANELLO.points.map((p) => [...p]); pts[4] = [pts[4][0] - 260, pts[4][1] + 120];
  const [a, b] = buildStates({ ...ANELLO, states: { 2: { set: { points: pts }, marks: [{ at: { u: 4 }, kind: 'passaggio' }] } } });
  assert.ok(Math.abs(a.length - b.length) > 40); assert.equal(b.lapUnit, a.length);
  assert.ok(Math.hypot(a.finish.x - b.finish.x, a.finish.y - b.finish.y) < 1);
});

test('cache per stato e specchio, segni compresi', () => {
  for (const { id } of TRACKS) {
    const [a, b, c] = trackStates(id), m = trackStates(id, { mirror: true });
    assert.equal(getTrack(id), a); assert.equal(getTrack(id, { state: 3 }), c); assert.equal(getTrack(id, { state: 9 }), c);
    if (!TRACK_DEFS[id].states) { assert.ok(a === b && b === c); continue; }
    a.marks.forEach((k, i) => { assert.ok(Math.abs(m[0].marks[i].x - (WORLD - k.x)) < 1e-6); assert.equal(m[0].marks[i].kind, k.kind); });
    const flip = (t, r, q) => t.surf[r * GRID + GRID - 1 - q];
    for (let k = 0; k < GRID * GRID; k += 97) assert.equal(m[2].surf[k], flip(c, Math.floor(k / GRID), k % GRID));
    assert.ok(trackPreview(id, { state: 3 }).pts.length > 50);
  }
});

test('ogni pista che cambia rispetta le regole degli stati', () => {
  for (const { id } of TRACKS) for (const mirror of [false, true]) assert.deepEqual(stateProblems(trackStates(id, { mirror })), [], id);
});

test('le regole riconoscono un disegno sbagliato', () => {
  const make = (change) => stateProblems(buildStates({ ...ANELLO, states: { 2: change } }));
  const mark = [{ at: { u: 3 }, kind: 'crollo' }];
  assert.deepEqual(stateProblems(buildStates(ANELLO)), []);
  assert.match(make({ add: { zones: [{ from: 0, to: 0.3, surf: SURF.MUD }] }, marks: mark }).join(), /partenza/);
  assert.match(make({ add: { zones: [{ from: 3, to: 3.2, surf: SURF.MUD }] } }).join(), /segno/);
  assert.match(make({ add: { zones: [{ from: 3, to: 3.2, surf: SURF.MUD }] }, marks: [{ at: { u: 3 }, kind: 'boh' }] }).join(), /boh/);
  assert.match(stateNotes(buildStates({ ...ANELLO, states: { 2: { add: { zones: [{ from: 6.5, to: 7, surf: SURF.MUD }] }, marks: mark } } })).join(), /oltre metà/);
  const span = changedSpan(...buildStates(ANELLO)); assert.ok(span.from > 0.2 && span.to < 0.55, JSON.stringify([span.from, span.to]));
  const surf = surfAt(buildStates(ANELLO)[1], ...ANELLO.states[2].add.walls[0].pts[1]);
  assert.equal(surf, SURF.WALL); assert.equal(CELL, 4);
});
