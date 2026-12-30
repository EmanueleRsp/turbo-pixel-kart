// Coppa Bussola: ogni pista mantiene la promessa che la distingue, e la terza arena sta in piedi da sola.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENAS, CUPS, MODE, SURF, TICK, TRACKS } from '../../shared/constants.js';
import { getTrack, surfAt, trackPreview, trackStates } from '../../shared/track/index.js';
import { makeRace, run } from '../ai/helpers.js';
import { runLab } from '../../tools/track-lab.mjs';

const count = (t, k) => t.surf.reduce((n, v) => n + (v === k), 0);
/** Quanto si allontana la strada di `a` da quella di `b`, nel punto più lontano. */
const apart = (a, b) => Math.max(...a.path.map((p) => Math.min(...b.path.map((q) => Math.hypot(p.x - q.x, p.y - q.y)))));
const cup = CUPS.find((c) => c.id === 'bussola');

test('quattro piste, ognuna con tre stati diversi e almeno due cambi annunciati', () => {
  assert.deepEqual(cup.tracks, ['rovine', 'laguna', 'scalo', 'crinale']);
  for (const id of cup.tracks) {
    const s = trackStates(id);
    assert.equal(new Set(s).size, 3, id);
    for (const t of s.slice(0, 2)) assert.ok(t.marks.length >= 1, `${id}: cambio senza annuncio`);
    for (const t of s) assert.ok(Math.hypot(t.finish.x - s[0].finish.x, t.finish.y - s[0].finish.y) < 1, `${id}: traguardo spostato`);
    for (const t of s) assert.ok(t.length > 12800 && t.length < 14500, `${id} ${t.length}`);
  }
});

test('le rovine crollano: più salti al secondo giro, planata al terzo, la strada resta quella', () => {
  const [a, b, c] = trackStates('rovine');
  assert.deepEqual([a.gaps.length, b.gaps.length, c.gaps.length].map((n) => n > 0), [false, true, true]);
  assert.deepEqual([a, b, c].map((t) => count(t, SURF.GLIDE) > 0), [false, false, true]);
  assert.ok(count(a, SURF.VOID) < count(b, SURF.VOID) && count(b, SURF.VOID) < count(c, SURF.VOID));
  assert.ok(apart(a, c) < 1);
});

test('la laguna si svuota mentre viene notte', () => {
  const s = trackStates('laguna'), sea = s.map((t) => count(t, SURF.WATER));
  assert.ok(sea[0] > sea[1] && sea[1] > sea[2]); assert.ok(sea[2] < sea[0] * 0.6, `restano ${sea}`);
  assert.equal(new Set(s.map((t) => t.mood)).size, 3); assert.ok(apart(s[0], s[2]) > 400, 'al terzo giro si scende sul fondale');
});

test('lo scalo sposta il bivio e il crinale scende per tre strade', () => {
  for (const id of ['scalo', 'crinale']) {
    const s = trackStates(id);
    for (const [i, j] of [[0, 1], [1, 2], [0, 2]]) assert.ok(apart(s[i], s[j]) > 350, `${id} stati ${i + 1} e ${j + 1}: ${apart(s[i], s[j]) | 0}`);
  }
});

test('i binari disegnati nello scalo stanno a terra e non cambiano la guida', () => {
  for (const t of trackStates('scalo')) {
    const rails = t.decals.filter((d) => d.kind === 'rails');
    assert.ok(rails.length > 20);
    for (const d of rails) for (const v of Object.values(d)) assert.ok(typeof v !== 'number' || Number.isFinite(v));
  }
});

test('una gara per pista: tutti arrivano, nessuno resta fermo', () => {
  for (const id of cup.tracks) {
    const r = runLab({ track: id, cc: 150, seed: 4 });
    assert.equal(r.finished, 12, id); assert.deepEqual(r.stuck, [], id); assert.deepEqual(r.changes, [2, 3], id);
  }
});

test('arena Darsena: scatole raggiungibili dalle partenze senza passare sull\'acqua', () => {
  assert.ok(ARENAS.some((a) => a.id === 'darsena') && !TRACKS.some((t) => t.id === 'darsena'));
  const t = getTrack('darsena'), near = (o) => t.nodes.reduce((b, n, i) => (Math.hypot(n.x - o.x, n.y - o.y) < Math.hypot(t.nodes[b].x - o.x, t.nodes[b].y - o.y) ? i : b), 0);
  const seen = new Set([near(t.starts[0])]);
  for (const i of seen) t.nodes[i].links.forEach((j) => seen.add(j));
  for (const o of [...t.starts, ...t.boxes, ...t.coins]) assert.ok(seen.has(near(o)), `irraggiungibile ${o.x | 0},${o.y | 0}`);
  for (const o of [...t.starts, ...t.boxes]) assert.ok(![SURF.WATER, SURF.WALL, SURF.VOID].includes(surfAt(t, o.x, o.y)));
  for (const p of t.starts) for (let d = 0; d < 300; d += 8) assert.ok(![SURF.WATER, SURF.WALL].includes(surfAt(t, p.x + Math.cos(p.ang) * d, p.y + Math.sin(p.ang) * d)), `chi parte in ${p.x},${p.y} ha un ostacolo a ${d}`);
});

test('arena Darsena: i bot si battono invece di finire in acqua di continuo', () => {
  let falls = 0;
  for (const seed of [1, 2, 3]) run(makeRace({ track: 'darsena', mode: MODE.BATTLE, cc: 100, n: 4, seed, skill: 0.6 }), 200 * TICK, (r) => { falls += r.events.filter((e) => e.type === 'fall').length; });
  assert.ok(falls / 12 < 6, `${(falls / 12).toFixed(1)} cadute a kart`);
});

test('la pianta dei menu mostra i tre giri alla stessa scala', () => {
  for (const id of cup.tracks) {
    const [a, b, c] = [1, 2, 3].map((state) => trackPreview(id, { state }));
    for (const p of [b, c]) assert.ok(Math.hypot(p.pts[0][0] - a.pts[0][0], p.pts[0][1] - a.pts[0][1]) < 0.002, `${id}: la pianta si sposta`);
  }
});
