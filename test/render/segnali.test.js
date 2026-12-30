// I segnali della strada cambiata a schermo: si leggono da lontano, solo a cambio avvenuto, e non coprono la strada.
import { IO } from '../own.js';
import './loader.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

const { trackStates } = await import('../../shared/track/index.js');
const { TRACKS } = await import('../../shared/constants.js');
const { createFakeArt } = await import('./fake-art.js');
const { createRenderer } = await import('../../client/render/renderer.js');
const { buildDetour, boardOf } = await import('../../client/art/detour.js');

const art = createFakeArt(), NEON = trackStates('neon'), FULL = [{ kartIdx: 0, x: 0, y: 0, w: 480, h: 270 }];
const ctxOf = () => { const c = { last: null, createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }), putImageData(i) { c.last = i; }, fillText() {} }; for (const m of ['save', 'restore', 'beginPath', 'rect', 'clip', 'fillRect', 'drawImage']) c[m] = () => {}; return c; };
const bare = (t) => ({ ...t, detour: { ...t.detour, arrows: [] } });
/** Un kart fermo a `before` unità dal cartello del viadotto. */
const frame = (t, before) => {
  const p = t.path[Math.round(((NEON[2].detour.arrows[0].s - before) / t.length) * t.path.length)];
  return { tick: 10, time: 0.2, phase: 'racing', countdown: 0, karts: [{ idx: 0, name: 'P', char: IO, body: 'classico', bot: true, x: p.x, y: p.y, z: 0, vx: 0, vy: 0, vz: 0, ang: p.ang, steer: 0, speed: 0, onGround: true, boostMul: 1, rank: 1, held: null, orbit: null, balloons: 0 }],
    entities: [], boxes: t.boxes.map(() => -1), coinsT: t.coins.map(() => -1), trackState: t.state, stateWarn: 0, race: { track: t, tick: 10, hazardTick: 10 } };
};
/** I pixel di `t` a quella distanza, con la telecamera ormai ferma. */
async function shot(t, before, views = FULL, { calm = false, n = 30 } = {}) {
  const ctx = ctxOf(), r = createRenderer(ctx); await r.loadTrack(t, art); r.setCalm(calm);
  for (let i = 0; i < n; i++) r.render(frame(t, before), views, 1 / 60);
  return Buffer.from(ctx.last.data);
}
/** Dove due immagini sono diverse: quanti pixel, quanti di questi chiari e fino a che riga. */
const diff = (a, b) => { let n = 0, light = 0, low = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24) { n++; low = Math.floor(i / 1920); if (a[i + 1] > 190 && a[i + 2] > 190) light++; } return { n, light, low }; };

test('dalla distanza di guida la freccia si legge, anche nel quarto di schermo, e a terra non c\'è niente', async () => {
  const t = NEON[2], none = bare(t);
  for (const [before, min] of [[500, 40], [330, 90]]) {
    const d = diff(await shot(t, before, FULL, { calm: true }), await shot(none, before, FULL, { calm: true }));
    assert.ok(d.light > min, `a ${before} unità: ${d.light} pixel accesi`); assert.ok(d.low < 135, `sotto l'orizzonte arriva solo fino alla riga ${d.low}`);
  }
  const quarter = [{ kartIdx: 0, x: 240, y: 135, w: 240, h: 135 }];
  const small = diff(await shot(t, 330, quarter, { calm: true }), await shot(none, 330, quarter, { calm: true })); assert.ok(small.light > 25, `nel quarto: ${small.light}`);
  const back = [{ ...FULL[0], lookBack: true }], behind = diff(await shot(t, -150, back, { calm: true }), await shot(none, -150, back, { calm: true }));
  assert.ok(behind.n > 100 && behind.light < behind.n * 0.05, `da dietro il cartello è vuoto: ${JSON.stringify(behind)}`);
});

test('meno movimento: le lampade restano accese e i cartelli sono fermi comunque', async () => {
  const t = NEON[2], moving = diff(await shot(t, 260, FULL, { n: 30 }), await shot(t, 260, FULL, { n: 40 })), still = diff(await shot(t, 260, FULL, { calm: true, n: 30 }), await shot(t, 260, FULL, { calm: true, n: 40 }));
  assert.ok(still.n < moving.n, `${still.n} pixel cambiati contro ${moving.n}`);
});

test('ogni tema ha la sua veste e in tutte la freccia stacca dal fondo; il retro non ne ha', () => {
  const luma = (c) => (c & 255) * 0.3 + ((c >> 8) & 255) * 0.59 + ((c >> 16) & 255) * 0.11, dresses = new Set(TRACKS.map((t) => boardOf(t.theme)));
  assert.equal(dresses.size, 5);
  for (const dress of dresses) {
    const { turn, ahead, back } = buildDetour(dress);
    for (const sp of [turn, ahead]) {
      const on = [], off = [];
      sp.px.forEach((c, i) => { if (c && back.px[i]) (c === back.px[i] ? off : on).push(luma(c)); });
      const mean = (l) => l.reduce((a, b) => a + b, 0) / l.length;
      assert.ok(on.length > 900 && Math.abs(mean(on) - mean(off)) > 70, `${dress}: ${Math.round(mean(on))} su ${Math.round(mean(off))}`);
    }
    // La punta pesa a destra: allo specchio, a sinistra.
    let x = 0, n = 0; turn.px.forEach((c, i) => { if (c !== back.px[i] && Math.floor(i / turn.w) < 18) { x += i % turn.w; n++; } }); assert.ok(x / n > turn.w / 2 + 3, `${dress}: ${x / n}`);
  }
});
