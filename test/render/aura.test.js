// Aura e scia delle rarità più alte: dove si disegnano, quando si attenuano e che cosa resta con meno movimento.
import { IO } from '../own.js';
import './loader.mjs';
import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';

const { PAD, TONES, haloOf, auraNow, auraLevel, auraLight, dustTones, stillAura } = await import('../../client/render/aura.js');
const { createMood } = await import('../../client/render/mood.js');
const { blitAura } = await import('../../client/render/blit.js');
const { createEffects } = await import('../../client/render/effects.js');
const { createParticles } = await import('../../client/render/particles.js');
const { createKartPainter } = await import('../../client/render/karts.js');
const { createQueue } = await import('../../client/render/queue.js');
const { getTrack } = await import('../../shared/track/index.js');

afterEach(() => { stillAura(false); auraLight(''); });

const BODY = 0xff336699, INK = 0xff102030;
/** Uno sprite finto: pilota largo 20 sopra a un kart largo 50, con un'antenna sottile e un ciondolo staccato. */
function rider(aura = 4) {
  const w = 70, h = 100, px = new Uint32Array(w * h), box = (x0, y0, x1, y1) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) px[y * w + x] = BODY; };
  box(25, 20, 45, 80); box(10, 74, 60, 98); box(15, 30, 16, 74); box(2, 24, 9, 31);
  return { w, h, px, ax: 35, ay: 90, ppu: 2.4, aura };
}
const at = (halo, x, y) => halo.px[(y + PAD) * halo.w + x + PAD], colors = (lut) => new Set([...lut].filter(Boolean));
const kart = (o = {}) => ({ idx: 0, char: IO, body: 'classico', rarity: 4, x: 1000, y: 1000, z: 0, vx: 300, vy: 0, vz: 0, ang: 0, steer: 0, speed: 300, onGround: true, drift: 0, driftLv: 0, ...o });

test('alone: attorno al pilota e mai sulle ruote, né attorno ad antenna e ciondolo', () => {
  const halo = haloOf(rider());
  assert.ok(at(halo, 35, 18), 'sopra alla testa'); assert.ok(at(halo, 23, 40) && at(halo, 46, 40), 'sui due lati');
  assert.equal(at(halo, 35, 50), 0, 'dentro al corpo non serve'); assert.equal(at(halo, 5, 20), 0, 'il ciondolo è staccato'); assert.equal(at(halo, 13, 40), 0, 'l\'antenna è sottile');
  assert.ok(halo.h <= 90 + PAD - 7 * 2.4 + 1, 'finisce ai fianchi');
});

test('alone: si calcola una volta per sprite', () => { const sp = rider(); assert.equal(haloOf(sp), haloOf(sp)); });

test('spessore: il respiro cambia piano, in mostra è più spessa che in gara, attenuata è un filo', () => {
  const lit = (lut) => { let n = 0; for (let band = 1; band <= PAD; band++) if (lut[1 + band * 16]) n = band; return n; };
  const over = (o, rank = 3) => { const s = new Set(); for (let t = 0; t < 4; t += 0.05) s.add(lit(auraNow(rank, t, o))); return [Math.min(...s), Math.max(...s)]; };
  assert.deepEqual(over({ show: true }), [4, 6]); assert.deepEqual(over({}), [3, 4]); assert.deepEqual(over({ glow: 0.5 }), [2, 2]);
  assert.deepEqual(over({}, 4), [4, 5], 'in gara l\'oro è più largo del viola'); assert.deepEqual(over({ glow: 0.5 }, 4), [2, 2]);
  assert.equal(auraNow(3, 0, { glow: 0 }), null); assert.equal(auraNow(undefined, 0), null); assert.equal(auraNow(2, 0), null);
});

test('meno movimento: l\'aura non cambia mai; senza, quella d\'oro ha anche un riflesso', () => {
  const seen = (rank) => { const s = new Set(); for (let t = 0; t < 6; t += 0.04) s.add(auraNow(rank, t)); return s.size; };
  assert.ok(seen(4) > seen(3) && seen(3) > 1);
  stillAura(true); assert.equal(seen(3), 1); assert.equal(seen(4), 1); assert.deepEqual(colors(auraNow(4, 1)), new Set(TONES[4]));
});

test('i colori della guida vengono prima: aura attenuata con ogni effetto in corso, spenta per chi non si deve vedere', () => {
  assert.equal(auraLevel(kart()), 1); assert.equal(auraLevel(kart({ held: { id: 'buccia' }, slipT: 10 })), 1);
  for (const o of [{ drift: -1 }, { boostT: 5 }, { slipT: 40 }, { invT: 100 }, { starT: 9 }, { pepperT: 9 }, { shieldT: 9 }, { cloudT: 9 }, { crateN: 3 }, { shrinkT: 9 }, { spinT: 9 }]) assert.equal(auraLevel(kart(o)), 0.5, JSON.stringify(o));
  for (const o of [{ ghostT: 9 }, { veilT: 9 }, { bulletT: 9 }, { respawnT: 9 }]) assert.equal(auraLevel(kart(o)), 0, JSON.stringify(o));
});

const rgb = (c) => [c & 255, (c >> 8) & 255, (c >> 16) & 255];
/** Il colore `c` come esce dallo schermo con la luce `name`, in basso dove sta la strada. */
function tinted(c, name) {
  const mood = createMood(), px = new Uint32Array(10).fill(c);
  mood.set(name, true); mood.apply({ px, stride: 1 }, { x: 0, y: 0, w: 1, h: 10 });
  return px[9];
}
test('al tramonto, al buio e di notte l\'aura e la scia restano dei loro colori; nei menu la luce della pista non conta', () => {
  for (const name of ['tramonto', 'brace', 'notte']) {
    auraLight(name);
    for (const rank of [3, 4]) {
      const lut = auraNow(rank, 0), [r, g, b] = rgb(tinted(lut[1 + 2 * 16 + 8], name)), want = rgb(TONES[rank][1]);
      [r, g, b].forEach((v, i) => assert.ok(Math.abs(v - want[i]) <= 50, `${name} ${rank}: ${[r, g, b]} invece di ${want}`));
      assert.deepEqual(auraNow(rank, 0, { show: true, menu: true }), (auraLight(''), auraNow(rank, 0, { show: true }))); auraLight(name);
    }
    for (const c of dustTones()) { const [r, g] = rgb(tinted(c, name)); assert.ok(g > r * 0.75, `${name}: la polvere è oro, non arancione come le scintille di derapata`); }
  }
});
test('la luce che conta è quella che prevale durante il passaggio', () => {
  const mood = createMood();
  assert.equal(mood.light, ''); mood.set('notte', true); assert.equal(mood.light, 'notte');
  mood.set('giorno'); assert.equal(mood.light, 'notte'); mood.update(1.2); assert.equal(mood.light, ''); mood.update(2); assert.equal(mood.light, '');
});

/** Disegna un kart solo, fermo davanti alla telecamera, e restituisce lo schermo. */
function paint(o, sp, seconds = 1) {
  const W = 240, H = 160, tgt = { px: new Uint32Array(W * H).fill(INK), depth: new Float32Array(W * H), solid: new Uint8Array(W * H), stride: W, height: H };
  const view = { x: 0, y: 0, w: W, h: H }, cam = { x: 900, y: 1000, z: 50, ang: 0, focal: 240, hy: 20 }, k = kart(o), q = createQueue(), painter = createKartPainter(), list = Array(24).fill(sp);
  painter.setArt({ kart: () => ({ frames: list, lean: { l: list, r: list } }), glider: () => null, fx: () => [], entity: () => null });
  for (let t = 0; t < seconds; t += 1 / 60) painter.advance([k], 1 / 60, null);
  q.begin(tgt, view, cam, { start: 4000, end: 5000 }, { fog: 0, maxFog: 256 }, 0);
  painter.queue(q, k, cam, 0, () => 0); q.flush();
  return tgt.px;
}
test('in gara: lo sprite segnato ha l\'aura attorno e resta tutto scoperto, anche inclinato in planata', () => {
  for (const o of [{}, { gliding: true, steer: 1, z: 40, onGround: false }]) {
    const plain = paint(o, rider(0)), lit = paint(o, rider(4)), tones = new Set(TONES[4]);
    let ring = 0;
    plain.forEach((c, i) => { if (c !== INK) assert.equal(lit[i], c, 'il corpo non si copre'); else if (lit[i] !== INK) ring++; });
    assert.ok(ring > 120, `${ring} pixel di aura`); assert.ok(lit.some((c) => tones.has(c)));
  }
  assert.deepEqual(paint({ ghostT: 50 }, rider(4)), paint({ ghostT: 50 }, rider(0)), 'chi è un fantasma non ha aura');
});

test('lo spessore è uguale a destra e a sinistra a ogni scala e posizione', () => {
  const sp = { ...rider(), px: rider().px.map((c, i) => (i % 70 >= 25 && i % 70 < 45 ? c : 0)) }, halo = haloOf(sp), lut = auraNow(4, 0);
  for (const k of [1, 0.8, 0.55]) for (const dx of [0, 0.3, 0.5, 0.8]) {
    const tgt = { px: new Uint32Array(120 * 140), depth: new Float32Array(120 * 140), stride: 120 }, row = Math.round(120 - 40 * k);
    blitAura(tgt, { x: 0, y: 0, w: 120, h: 140 }, sp, halo, lut, 60 + dx, 120, 70 * k, 100 * k, 0, 1, { fog: 0, fade: 0 });
    const on = [...tgt.px.slice(row * 120, row * 120 + 120)].map((c, x) => (c ? x : -1)).filter((x) => x >= 0), X0 = Math.round(60 + dx - Math.round(70 * k) / 2), mid = X0 + Math.round(70 * k) / 2;
    assert.ok(on.length, 'si vede'); assert.ok(Math.abs((mid - on[0]) - (on.at(-1) + 1 - mid)) <= 1, `${k} ${dx}`);
  }
});

/** Granelli d'oro lasciati in due secondi. */
function dust(o, fps = 60, each = () => {}) {
  const parts = createParticles(), track = getTrack('prato'), s = track.starts[0], fx = createEffects({ ...parts, spawn(p) { if (p.z < 9 && p.x !== undefined) { count++; each(p); } return parts.spawn(p); } });
  let count = 0;
  fx.setTrack(track, { fx: () => [] }, { skids: { stamp() {} }, pitAvg: 0xff000000 }, {});
  for (let i = 0; i < fps * 2; i++) fx.update({ karts: [kart({ x: s.x, y: s.y, ...o })], entities: [] }, 1 / fps);
  return count;
}
test('scia: solo per la rarità più alta e in corsa, spenta con gli effetti di guida e con meno movimento', () => {
  assert.ok(dust({}) > 60); assert.equal(dust({ rarity: 3 }), 0); assert.equal(dust({ rarity: undefined }), 0); assert.equal(dust({ speed: 40 }), 0);
  assert.equal(dust({ invT: 200 }), 0); assert.equal(dust({ z: 30, onGround: false }), 0);
  stillAura(true); assert.equal(dust({}), 0);
});
test('scia: due fili stretti e corti dietro al centro, lontani dalle ruote, uguali anche con pochi fotogrammi al secondo', () => {
  const s = getTrack('prato').starts[0], side = new Set(); let far = 0, wide = 0;
  dust({}, 60, (p) => { far = Math.max(far, (300 - p.vx) * p.life); wide = Math.max(wide, Math.abs(p.y - s.y)); side.add(Math.sign(Math.round(p.y - s.y))); });
  assert.ok(far < 40, `lunga ${far}`); assert.ok(wide <= 7, `larga ${wide}`); assert.ok(side.has(1) && side.has(-1));
  assert.ok(Math.abs(dust({}, 30) - dust({}, 60)) < 30);
  const back = new Set(); dust({}, 20, (p) => back.add(Math.round(p.x))); assert.ok(back.size >= 3, 'più granelli nello stesso fotogramma non partono dallo stesso punto');
});
