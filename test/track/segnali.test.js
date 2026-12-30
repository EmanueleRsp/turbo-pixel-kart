// Come la strada dice che è cambiata: cartelli con la freccia prima del punto nuovo, transenne con un muro vero.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PHASE, SURF, WORLD } from '../../shared/constants.js';
import { angleDiff } from '../../shared/math.js';
import { buildStates, surfAt, trackStates } from '../../shared/track/index.js';
import { TRACK_DEFS } from '../../shared/track/defs/index.js';
import { mirrorTrack } from '../../shared/track/props.js';
import { detourGaps, detourProblems, stateNotes, stateProblems } from '../../tools/track-checks.mjs';
import { makeRace, run } from '../ai/helpers.js';
import { ANELLO } from './anello.js';

/** L'anello di prova con questi segnali al secondo giro. */
const ring = (detour) => buildStates({ ...ANELLO, states: { ...ANELLO.states, 2: { ...ANELLO.states[2], detour } } });
const ARROW = { u: 2.2, d: 0.6 }, ALONG = { from: 5.2, to: 5.8, side: 'r', off: 40 }, ACROSS = { pts: [[1700, 1000], [1900, 1000]] };

test('le frecce stanno solo nello stato in cui la strada è cambiata, mai in quello prima', () => {
  const [a, b, c] = ring({ arrows: [ARROW] });
  assert.deepEqual([a, b, c].map((t) => t.detour.arrows.length), [0, 1, 1]); assert.equal(c.detour.arrows[0].dir, 0, 'il terzo giro ha solo la sua');
  const [arrow] = b.detour.arrows, [l, r] = arrow.panels, side = ([x, y]) => -(x - arrow.x) * Math.sin(arrow.ang) + (y - arrow.y) * Math.cos(arrow.ang);
  assert.equal(arrow.dir, 1); assert.ok(side(l) < -96 && side(r) > 96, 'un cartello per lato, fuori dalla strada');
  const lone = ring({ arrows: [{ at: [2900, 2300, 0], dir: -1 }] })[1].detour.arrows[0], near = b.path.reduce((q, o) => (Math.hypot(o.x - 2900, o.y - 2300) < Math.hypot(q.x - 2900, q.y - 2300) ? o : q));
  assert.deepEqual([lone.panels, lone.dir, lone.s], [[[2900, 2300]], -1, near.s], 'uno solo dove si vuole, col suo posto lungo il giro');
});

test('durante il preavviso la pista è ancora quella di prima: nessuna freccia di quella che arriva', () => {
  const race = makeRace({ track: 'neon', n: 4, cc: 200 }), seen = new Set();
  run(race, 60 * 400, (r) => { if (r.stateWarn > 0) { seen.add(r.trackState); assert.equal(r.track, r.states[r.trackState - 1]); if (r.trackState === 1) assert.deepEqual(r.track.detour.arrows, []); } return r.trackState === 3 || r.phase === PHASE.FINISHED; });
  assert.deepEqual([...seen], [1, 2]);
  const [a, b, c] = trackStates('neon'); assert.ok(!a.detour.arrows.length && b.detour.arrows.length && c.detour.arrows.length && b.detour.arrows[0].x !== c.detour.arrows[0].x);
});

test('allo specchio cartelli e transenne si scambiano di lato', () => {
  const sets = [[ring({ arrows: [ARROW], barriers: [ALONG] })[1]].map((t) => [t, mirrorTrack(t)])[0], ...[1, 2].map((i) => [trackStates('neon')[i], trackStates('neon', { mirror: true })[i]])];
  for (const [t, m] of sets) {
    assert.equal(m.detour.arrows.length, t.detour.arrows.length); assert.deepEqual(detourProblems(m), []);
    t.detour.arrows.forEach((a, i) => {
      const b = m.detour.arrows[i];
      assert.ok(b.dir === (-a.dir || 0) && Math.abs(b.x - (WORLD - a.x)) < 1e-6 && Math.abs(angleDiff(b.ang, Math.PI - a.ang)) < 1e-9);
      a.panels.forEach(([x, y], k) => assert.ok(Math.abs(b.panels[k][0] - (WORLD - x)) < 1e-6 && b.panels[k][1] === y));
    });
    t.detour.holes.forEach((h, i) => h.edges.forEach((e, j) => e.forEach(([x, y], k) => assert.deepEqual(m.detour.holes[i].edges[j][k], [WORLD - x, y]))));
    t.detour.barriers.forEach((w, i) => w.pts.forEach(([x], k) => assert.ok(Math.abs(m.detour.barriers[i].pts[k][0] - (WORLD - x)) < 1e-6)));
  }
});

test('una transenna è un muro vero, lungo la strada o di traverso; senza muro è un difetto', () => {
  const states = ring({ arrows: [ARROW], barriers: [ALONG, ACROSS] }), t = states[1];
  assert.deepEqual(detourProblems(t), []); assert.deepEqual(stateProblems(states), []);
  assert.ok(t.walls.filter((w) => w.tex === 'roadblock').length >= 2); assert.equal(surfAt(t, 1800, 1000), SURF.WALL);
  assert.ok([states[0], states[2]].every((s) => s.walls.every((w) => w.tex !== 'roadblock') && surfAt(s, 1800, 1000) !== SURF.WALL), 'negli altri giri non c\'è');
  const road = ring({ barriers: [{ pts: [{ u: 5.5, d: -0.6 }, { u: 5.5, d: 0.6 }] }] });   // in mezzo alla strada aperta il muro non si costruisce
  assert.match(stateProblems(road).join(), /transenna 0 non ha un muro/);
});

test('un buco nuovo ha i paletti ai due lati, dentro il vuoto e fuori dalla corsia buona; un salto che c\'è dal primo giro no', () => {
  const [a, b, c] = ring({ arrows: [ARROW] });
  assert.deepEqual([a, b, c].map((t) => t.detour.holes.length), [0, 1, 0]);
  for (const id of ['prato', 'neon', 'bosco', 'rovine', 'spiaggia']) for (const t of [...trackStates(id), ...trackStates(id, { mirror: true })]) {
    const first = trackStates(id, { mirror: t.mirror })[0], fresh = t.gaps.filter((g) => g.bypass).length - first.gaps.filter((g) => g.bypass).length;
    assert.equal(t.detour.holes.length, t === first ? 0 : fresh, `${id}, stato ${t.state}`);
    for (const { edges } of t.detour.holes) for (const [l, r] of [edges]) for (let i = 1; i < l.length - 1; i++) {
      const at = (q) => surfAt(t, l[i][0] + (r[i][0] - l[i][0]) * q, l[i][1] + (r[i][1] - l[i][1]) * q);
      for (const q of [0.1, 0.5, 0.9]) assert.ok([SURF.VOID, SURF.WATER].includes(at(q)), `${id}, stato ${t.state}: paletti fuori dal buco`);
    }
  }
});

test('accanto a una freccia tace il cartello di curva che dice il contrario', () => {
  const signs = (t) => t.scenery.filter((o) => o.kind === 'freccia'), def = TRACK_DEFS.fabbrica, [first, second] = buildStates({ ...def, id: 'fabbrica', states: { 2: { ...def.states[2], detour: { arrows: [{ u: 6.05, d: 0.5 }] } } } }), [a] = second.detour.arrows;
  const near = (t) => signs(t).filter((o) => o.dir !== a.dir && Math.hypot(o.x - a.x, o.y - a.y) < 190).length;
  assert.ok(near(first) > 0); assert.equal(near(second), 0);
  assert.ok(signs(second).length >= signs(first).length - 3, 'gli altri restano');
});

test('le frecce non toccano la guida', () => {
  const [, a] = buildStates(ANELLO), [, b] = ring({ arrows: [ARROW, { at: [2900, 2300, 0], dir: -1 }] });
  for (const key of ['surf', 'edge', 'along']) assert.ok(a[key].every((v, i) => v === b[key][i]), key);
  for (const key of ['line', 'walls', 'safe', 'scenery', 'boxes']) assert.deepEqual(a[key], b[key], key);
});

test('i controlli vedono il cartello che manca, quello che arriva tardi, quello piantato sulla strada e quello che porta nel vuoto', () => {
  const gaps = (arrows) => detourGaps(ring({ arrows })).filter((m) => /stato 2/.test(m)).length;
  assert.equal(gaps([]), 2, 'il cambio e il buco'); assert.equal(gaps([{ u: 6, d: 0.5 }]), 2); assert.equal(gaps([ARROW]), 0);
  assert.match(stateProblems(ring({ arrows: [] })).join(), /stato 2: nessun segnale prima del cambio/, 'un segnale che manca è un difetto');
  assert.match(stateProblems(ring({ arrows: [ARROW, { at: [2900, 2050, 0], dir: -1 }] })).join(), /freccia 1 sta sulla strada/);
  assert.match(stateNotes(ring({ arrows: [{ u: 2.6, d: -0.5 }] })).join(), /porta sul salto/);
  for (const id of Object.keys(TRACK_DEFS)) assert.deepEqual(detourGaps(trackStates(id)), [], id);
});
