// Il disegno della pista che cambia: le tessere pronte danno lo stesso suolo di un disegno da capo, e si torna sempre indietro.
import { IO } from '../own.js';
import './loader.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { SURF, TRACKS, WORLD } from '../../shared/constants.js';

const { buildStates, trackStates } = await import('../../shared/track/index.js');
const { createFakeArt } = await import('./fake-art.js');
const { createRenderer } = await import('../../client/render/renderer.js');
const { bakeGround, bakeStates, createSwitch } = await import('../../client/render/bake.js');
const { createMood, MOOD_NAMES } = await import('../../client/render/mood.js');
const { ANELLO } = await import('../track/anello.js');

const art = createFakeArt(), RING = buildStates(ANELLO), ground = art.ground('prato');
const ctxOf = () => {
  const c = { last: null, createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }), putImageData(i) { c.last = i; }, fillText() {} };
  for (const m of ['save', 'restore', 'beginPath', 'rect', 'clip', 'fillRect', 'drawImage']) c[m] = () => {};
  return c;
};
const colorsDiffer = (a, b) => { const A = a.levels[0].data, B = b.levels[0].data; let n = 0; for (let i = 0; i < A.length; i++) if (A[i] !== B[i] && a.pal.colors[A[i]] !== b.pal.colors[B[i]]) n++; return n; };

test('passare da uno stato all\'altro dà lo stesso suolo di un disegno da capo, in ogni ordine', async () => {
  const baked = await bakeStates(RING, ground), sw = createSwitch(baked), full = RING.map((t) => bakeGround(t, ground, { states: RING }));
  assert.ok(baked.patches.get(RING[1]).size > 10 && baked.patches.get(RING[1]).size < 900, 'solo i pezzi che cambiano');
  assert.equal(colorsDiffer(baked, full[0]), 0);
  for (const n of [1, 2, 0, 2, 1, 0]) {
    for (let i = 0; i < 40; i++) baked.skids.stamp(2700 + i, 2990, 3);
    sw.to(RING[n], [{ x: 3000, y: 2000 }]);
    let steps = 0;
    while (sw.busy) { sw.step(50); baked.skids.stamp(3150, 2000, 6); steps++; }
    assert.ok(steps > 1);
    baked.skids.clear();
    assert.equal(colorsDiffer(baked, full[n]), 0, `stato ${n + 1}`);
    for (let l = 1; l <= 6; l++) assert.equal(baked.levels[l].data.length, (WORLD >> l) ** 2);
  }
});

test('le piste vere che cambiano: stesso suolo dopo il giro completo degli stati', async () => {
  for (const { id, theme } of TRACKS) {
    const states = trackStates(id);
    if (new Set(states).size === 1) continue;
    const g = art.ground(theme), baked = await bakeStates(states, g), sw = createSwitch(baked), before = baked.levels.map((l) => l.data.slice());
    for (const n of [1, 2, 0]) { sw.to(states[n]); sw.step(); }
    baked.levels.forEach((l, i) => assert.ok(Buffer.compare(l.data, before[i]) === 0, `${id}: livello ${i} non torna uguale`));
  }
});

test('il renderer segue la gara e, alla rivincita, riparte dal primo stato', async () => {
  const ctx = ctxOf(), r = createRenderer(ctx), view = [{ kartIdx: 0, x: 0, y: 0, w: 480, h: 270 }];
  const hole = RING[1].gaps[0], p = RING[1].path[Math.round(((hole.s0 - 120) / RING[1].length) * RING[1].path.length)];
  const kart = { idx: 0, name: 'P', char: IO, body: 'classico', bot: true, x: p.x, y: p.y, z: 0, vx: 0, vy: 0, vz: 0, ang: p.ang, steer: 0, speed: 0, onGround: true, boostMul: 1, rank: 1, held: null, orbit: null, balloons: 0 };
  const frame = (t, warn = 0) => ({ tick: 10, time: 0.2, phase: 'racing', countdown: 0, karts: [kart], entities: [], boxes: t.boxes.map(() => 0), coinsT: t.coins.map(() => 0), trackState: t.state, stateWarn: warn, race: { track: t, tick: 10, hazardTick: 10 } });
  const shot = (t) => { r.render(frame(t), view, 0); return Buffer.from(ctx.last.data); };
  await r.loadTrack(RING[0], art, { states: RING });
  const one = shot(RING[0]);
  assert.ok(Buffer.compare(shot(RING[0]), one) === 0);
  for (let i = 0; i < 30; i++) r.render(frame(RING[0], 300 - i), view, 1 / 60);
  r.handleEvents([{ type: 'trackChange', k: -1, state: 2 }]);
  for (let i = 0; i < 120; i++) r.render(frame(RING[1]), view, 1 / 30);
  const two = shot(RING[1]);
  let changed = 0; for (let i = 0; i < two.length; i += 4) if (two[i] !== one[i] || two[i + 2] !== one[i + 2]) changed++;
  assert.ok(changed > 3000, `si vede il ponte crollato: ${changed} pixel`);
  for (let i = 0; i < 120; i++) r.render(frame(RING[2]), view, 1 / 30);
  assert.ok(Buffer.compare(shot(RING[2]), one) !== 0, 'al tramonto la luce è un\'altra');
  await r.loadTrack(RING[0], art, { states: RING });
  r.render(frame(RING[0]), view, 0);
  const again = Buffer.from(ctx.last.data);
  let off = 0; for (let i = 0; i < again.length; i += 4) if (Math.abs(again[i] - one[i]) + Math.abs(again[i + 1] - one[i + 1]) > 8) off++;
  assert.ok(off < 2600, `la rivincita riparte dalla prima pista: ${off} pixel diversi`); // lampade e nuvole si muovono col tempo
});

test('luce del giro: notte scura ma con le luci accese, tramonto caldo, e si torna al giorno', () => {
  const view = { x: 0, y: 0, w: 4, h: 1 }, dye = (name, px) => { const m = createMood(), t = { px: Uint32Array.from(px), stride: 4 }; m.set(name, true); m.apply(t, view); return t.px; };
  const grey = 0xff808080, white = 0xffffffff, sum = (c) => (c & 255) + ((c >> 8) & 255) + ((c >> 16) & 255);
  assert.deepEqual([...dye('giorno', [grey, white, 0xff000000, grey])], [grey, white, 0xff000000, grey]);
  const night = dye('notte', [grey, white, grey, grey]), dusk = dye('tramonto', [grey, white, grey, grey]);
  assert.ok(sum(night[0]) < 128 * 3 * 0.7 && sum(night[1]) > 255 * 3 * 0.8); assert.ok((dusk[0] & 255) > ((dusk[0] >> 16) & 255) + 20);
  const m = createMood(); m.set('notte'); assert.ok(m.active); for (let i = 0; i < 200; i++) m.update(1 / 60);
  m.set(null); for (let i = 0; i < 200; i++) m.update(1 / 60);
  assert.equal(m.active, false); assert.deepEqual(MOOD_NAMES, ['giorno', 'tramonto', 'brace', 'notte']);
});

test('dove una scorciatoia si unisce alla strada il cordolo segue il bordo esatto dell\'unione, senza scalini né pezzi isolati', () => {
  const segDist = (pts, x, y) => { let b = Infinity; for (let i = 1; i < pts.length; i++) { const [ax, ay] = pts[i - 1], dx = pts[i][0] - ax, dy = pts[i][1] - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); b = Math.min(b, Math.hypot(x - ax - dx * t, y - ay - dy * t)); } return b; };
  let seen = 0;
  for (const id of ['spiaggia', 'stelle', 'prato']) {
    const t = trackStates(id)[1], theme = TRACKS.find((x) => x.id === id).theme, g = art.ground(theme), b = bakeGround(t, g), L = b.levels[0].data;
    const kerb = new Set(g.kerb.map((c) => (0xff000000 | (parseInt(c.slice(5, 7), 16) << 16) | (parseInt(c.slice(3, 5), 16) << 8) | parseInt(c.slice(1, 3), 16)) >>> 0));
    const isKerb = (x, y) => { const i = L[(y | 0) * WORLD + (x | 0)]; return i < 208 && kerb.has(b.pal.colors[i]); };
    for (const c of t.shortcuts.filter((q) => q.surf === SURF.ROAD)) {
      const road = (x, y) => { let e = -Infinity; for (const p of t.path) { const d = Math.hypot(p.x - x, p.y - y); if (d < p.hw + 40) e = Math.max(e, p.hw - d); } return e; };
      let wrong = 0, n = 0;
      for (const [cx, cy] of c.pts) for (let y = cy - c.hw - 20; y < cy + c.hw + 20; y += 3) for (let x = cx - c.hw - 20; x < cx + c.hw + 20; x += 3) {
        const cut = c.hw - segDist(c.pts, x, y), r = road(x, y), near = t.gaps.some((q) => { const p = t.path[Math.round((q.s0 / t.length) * t.path.length) % t.path.length]; return Math.hypot(p.x - x, p.y - y) < q.len + 160; });
        // Solo il bordo della scorciatoia, dove la strada è lontana o la supera di netto.
        if (near || Math.abs(cut - r) < 4) continue;
        if (cut > 2.5 && cut < 7 && r < cut) { n++; if (!isKerb(x, y)) wrong++; }
        if (cut < -3 && cut > -9 && r < -12) { n++; if (isKerb(x, y)) wrong++; }
      }
      seen += n;
      assert.ok(wrong <= n * 0.02, `${id}: ${wrong} punti sbagliati su ${n}`);
    }
  }
  assert.ok(seen > 2000);
});
