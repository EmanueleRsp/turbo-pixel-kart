import './loader.mjs';
import { ALTRO, IO } from '../own.js';
import test from 'node:test';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { SURF, GRID, WORLD, TRACKS, ARENAS } from '../../shared/constants.js';

const { getTrack } = await import('../../shared/track/index.js');
const { createFakeArt } = await import('./fake-art.js');
const { createRenderer } = await import('../../client/render/renderer.js');
const { bakeGround } = await import('../../client/render/bake.js');
const { Palette, IDX_VOID, CYCLE_BASE } = await import('../../client/render/palette.js');
const { createKartPainter, frameOf } = await import('../../client/render/karts.js');
const { createParticles, POOL } = await import('../../client/render/particles.js');
const { mix, parseColor, pack, halve } = await import('../../client/render/color.js');
const { mipOf, blit, blitRot } = await import('../../client/render/blit.js');
const { nearFade } = await import('../../client/render/queue.js');
const { linkWalls, wallShift } = await import('../../client/render/walls.js');
const { createCamera } = await import('../../client/render/camera.js');

/** Contesto 2D minimo: conserva l'ultima immagine copiata. */
function fakeCtx() {
  const c = { puts: 0, last: null, createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }), putImageData(i, x, y, ...r) { c.puts++; c.last = i; c.rects = [...(c.rects || []), r]; }, texts: [], fillText(s) { c.texts.push(s); } };
  for (const m of ['save', 'restore', 'beginPath', 'rect', 'clip']) c[m] = () => {};
  return c;
}
const art = createFakeArt();
const kart = (i, o = {}) => ({ idx: i, name: 'Prova' + i, char: IO, body: 'classico', bot: true, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, ang: 0, steer: 0, speed: 0, onGround: true, drift: 0, driftLv: 0, spinT: 0, squashT: 0, starT: 0, shrinkT: 0, bulletT: 0, ghostT: 0, invT: 0, boostT: 0, boostMul: 1, respawnT: 0, trickT: 0, rank: i + 1, held: null, orbit: null, balloons: 0, ...o });
const frameWith = (track, karts, extra) => ({ tick: 10, time: 0.2, phase: 'racing', countdown: 0, karts, entities: [], boxes: track.boxes.map(() => 0), coinsT: track.coins.map(() => 0), race: null, ...extra });
const full = (o) => [{ kartIdx: 0, x: 0, y: 0, w: 480, h: 270, lookBack: false, ...o }];
async function setup(id) {
  const track = getTrack(id), ctx = fakeCtx(), r = createRenderer(ctx);
  await r.loadTrack(track, art);
  const s = track.starts[0];
  return { track, ctx, r, k: kart(0, { x: s.x, y: s.y, ang: s.ang }) };
}
const opaque = (img) => { const px = new Uint32Array(img.data.buffer); for (const c of px) if (c >>> 24 !== 255) return false; return true; };

test('colori: lettura, mescola ai capi, riduzione che rispetta la trasparenza', () => {
  assert.equal(parseColor('#ff8000'), pack(255, 128, 0));
  assert.equal(parseColor('#fff'), 0xffffffff);
  const a = pack(10, 200, 30), b = pack(250, 0, 90);
  assert.equal(mix(a, b, 0), a);
  assert.equal(mix(a, b, 256), b);
  assert.deepEqual([...halve(Uint32Array.of(a, 0, 0, 0), 2, 2).px], [0]);
  assert.deepEqual([...halve(Uint32Array.of(a, a, 0, 0), 2, 2).px], [a]);
});

test('fotogramma del kart: 24 angoli, giro completo e segno', () => {
  assert.equal(frameOf(0), 0);
  assert.equal(frameOf(Math.PI / 2), 6);
  assert.equal(frameOf(-Math.PI / 12), 23);
  assert.equal(frameOf(Math.PI * 2 - 0.01), 0);
});

test('tavolozza: non supera il limite e non invade i colori animati', () => {
  const p = new Palette();
  for (let i = 0; i < 1000; i++) p.add(pack(i & 255, (i * 7) & 255, (i * 13) & 255));
  assert.ok(p.n <= CYCLE_BASE);
  const i = p.nearest(pack(1, 7, 13));
  assert.ok(i >= 0 && i < CYCLE_BASE);
});

test('particelle: pool fisso, il più vecchio si ricicla', () => {
  const p = createParticles();
  for (let i = 0; i < POOL + 50; i++) p.spawn({ x: i, y: 0, z: 5, life: 1 });
  p.update(0.01);
  assert.equal(p.live, POOL);
  assert.equal(p.all.length, POOL);
  p.update(2);
  assert.equal(p.live, 0);
});

test('riduzioni degli sprite: più piccole da lontano, in cache', () => {
  const sp = art.scenery('albero'), m = mipOf(sp, 0.2);
  assert.ok(m.w < sp.w);
  assert.equal(mipOf(sp, 0.2), m);
  assert.equal(mipOf(sp, 1), sp);
});

test('mappa del suolo: vuoto e terreno coincidono con la griglia, lontano dai bordi', () => {
  for (const id of ['stelle', 'prato', 'spiaggia']) {
    const t = getTrack(id), b = bakeGround(t, art.ground(t.theme)), L0 = b.levels[0].data;
    let checked = 0;
    for (let cy = 2; cy < GRID - 2; cy += 7) {
      for (let cx = 2; cx < GRID - 2; cx += 7) {
        const c = t.surf[cy * GRID + cx], pit = c === SURF.VOID || c === SURF.WATER;
        let same = true;
        for (let j = -2; j <= 2 && same; j++) for (let i = -2; i <= 2; i++) { const q = t.surf[(cy + j) * GRID + cx + i]; if ((q === SURF.VOID || q === SURF.WATER) !== pit) { same = false; break; } }
        if (!same) continue;
        checked++;
        assert.equal(L0[(cy * 4 + 2) * WORLD + cx * 4 + 2] === IDX_VOID, pit, `${id} cella ${cx},${cy}`);
      }
    }
    assert.ok(checked > 5000);
    assert.equal(b.levels.length, 7);
  }
});

test('sgommate: si scrivono nella mappa e si cancellano senza lasciare traccia', () => {
  const t = getTrack('prato'), b = bakeGround(t, art.ground('prato')), before = b.levels[0].data.slice(), s = t.starts[0];
  for (let i = 0; i < 400; i++) b.skids.stamp(s.x + i * 1.3, s.y + Math.sin(i) * 5, 2);
  assert.notEqual(Buffer.compare(before, b.levels[0].data), 0);
  b.skids.clear();
  assert.equal(Buffer.compare(before, b.levels[0].data), 0);
});

test('ogni pista e arena si disegna: schermo tutto coperto, in ogni modo di vista', async () => {
  for (const { id } of [...TRACKS, ...ARENAS]) {
    const { r, ctx, track, k } = await setup(id);
    for (const mode of ['chase', 'orbit', 'flyover', 'podium']) {
      for (let i = 0; i < 3; i++) r.render(frameWith(track, [k, kart(1, { x: k.x + 60, y: k.y })]), full({ mode }), 1 / 60);
      assert.ok(opaque(ctx.last), `${id} ${mode}`);
    }
  }
});

test('proiezione: il kart seguito sta al centro in basso, dietro non è visibile', async () => {
  const { r, track, k } = await setup('prato');
  for (let i = 0; i < 30; i++) r.render(frameWith(track, [k]), full(), 1 / 60);
  const p = r.project(0, k.x, k.y, 0);
  assert.ok(p.visible && Math.abs(p.sx - 240) < 3 && p.sy > 190 && p.sy < 250, JSON.stringify(p));
  assert.equal(r.project(0, k.x - Math.cos(k.ang) * 400, k.y - Math.sin(k.ang) * 400, 0).visible, false);
  assert.equal(r.project(5, 0, 0, 0).visible, false);
});

test('schermo diviso: due copie, una per metà, e nomi solo degli altri umani', async () => {
  const { r, ctx, track, k } = await setup('prato');
  const other = kart(1, { x: k.x + Math.cos(k.ang) * 120, y: k.y + Math.sin(k.ang) * 120, ang: k.ang, bot: false, name: 'Lucia' });
  ctx.rects = [];
  r.render(frameWith(track, [k, other]), [{ kartIdx: 0, x: 0, y: 0, w: 480, h: 135 }, { kartIdx: 0, x: 0, y: 135, w: 480, h: 135 }], 1 / 60);
  assert.deepEqual(ctx.rects, [[0, 0, 480, 135], [0, 135, 480, 135]]);
  assert.ok(ctx.texts.includes('Lucia') && !ctx.texts.includes('Prova0'));
});

test('tutti gli eventi del contratto e gli stati estremi non rompono il disegno', async () => {
  const { r, track, k, ctx } = await setup('spiaggia');
  const types = 'countdown go rocketStart stall hop driftStart driftLevel miniTurbo boost trick land bump wall fall respawn slipstream glideStart glideEnd antigravBoost boxHit itemGot itemUse itemHit blocked coin coinsLost explosion shellBounce entityGone lightning ink starStart starEnd bulletStart bulletEnd horn steal plantBite lap finalLap finish wrongWay raceOver balloonLost balloonStolen eliminated redWarning blueWarning'.split(' ');
  const karts = [k, kart(1, { x: k.x + 50, y: k.y, shrinkT: 99 })];
  r.render(frameWith(track, karts), full(), 1 / 60);
  r.handleEvents(types.map((type) => ({ type, k: type === 'explosion' || type === 'lightning' ? -1 : 0, x: k.x, y: k.y, lv: 3, k2: 1, n: 3, box: 0, rank: 1, etype: 'disco' })));
  const states = [{ starT: 9 }, { bulletT: 9 }, { ghostT: 9 }, { spinT: 40, spinKind: 'tumble', z: 40 }, { squashT: 40 }, { gliding: true, z: 90 }, { respawnT: 80, z: -120 }, { respawnT: 20, z: 40 }, { held: { id: 'bomba' }, orbit: { id: 'disco3', n: 3, phase: 1 } }, { orbit: { id: 'otto', n: 2, phase: 0, list: ['buccia', 'stella'] } }, { balloons: 5 }, { out: true }, { plantT: 9, trickT: 20 }];
  for (const s of states) for (const lookBack of [false, true]) { r.render(frameWith(track, [{ ...k, ...s }, { ...karts[1], ...s }]), full({ lookBack }), 1 / 60); assert.ok(opaque(ctx.last), JSON.stringify(s)); }
  r.render(frameWith(track, []), full({ kartIdx: -1 }), 1 / 60);
});

test('il testacoda gira dall’inizio alla fine anche per chi ci resta di più', async () => {
  const { stunScale } = await import('../../shared/sim/kart.js');
  const { r, ctx, track, k } = await setup('spiaggia');
  for (const body of ['bolla', 'carro']) for (const [spinKind, ticks] of [['spin', 58], ['tumble', 84]]) {
    let first = 0;
    const total = Math.round(ticks * stunScale({ char: IO, body })), frames = new Set();
    for (let spinT = total; spinT > 0; spinT--) {
      r.render(frameWith(track, [{ ...k, body, spinT, spinKind }]), full(), 1 / 60);
      frames.add(createHash('sha1').update(ctx.last.data).digest('hex'));
      if (total - spinT === 5) first = frames.size;
    }
    assert.equal(first, 6, `${body} ${spinKind}: all'inizio è fermo o sparito`);
    assert.ok(frames.size > 12, `${body} ${spinKind}: ${frames.size} immagini diverse`);
  }
});

test('con la grafica vera ogni tema si prepara e si disegna, stelle e aliante compresi', async () => {
  const real = (await import('../../client/art/index.js')).createArt();
  for (const { id } of [...TRACKS, ...ARENAS]) {
    const track = getTrack(id), ctx = fakeCtx(), r = createRenderer(ctx), s = track.starts[0], k = kart(0, { x: s.x, y: s.y, ang: s.ang });
    await r.loadTrack(track, real);
    for (const o of [{}, { starT: 50 }, { gliding: true, z: 60, onGround: false }, { bulletT: 50 }]) r.render(frameWith(track, [{ ...k, ...o }]), full(), 1 / 60);
    assert.ok(opaque(ctx.last), id);
    const hues = new Set(new Uint32Array(ctx.last.data.buffer));
    assert.ok(hues.size > 60, `${id}: solo ${hues.size} colori`);
  }
});

test('aspetto: cappello e occhi del kart arrivano alla grafica in gara, sul podio, nel razzo e nella preparazione', async () => {
  const asked = [], spy = { ...art, kart: (...a) => { asked.push(['kart', a[3].hat, a[3].eyes]); return art.kart(...a); }, rocket: (...a) => { asked.push(['rocket', a[1].hat, a[1].eyes]); return art.glider(a[0]); } };
  const r = createRenderer(fakeCtx()), t = getTrack('prato'), s = t.starts[0], me = kart(0, { x: s.x, y: s.y, ang: s.ang, hat: 'crown', eyes: 'star' });
  await r.loadTrack(t, spy);
  const shoot = (mode, o) => { asked.length = 0; r.render({ tick: 0, time: 0, phase: 'racing', countdown: 0, karts: [{ ...me, ...o }], entities: [], boxes: [], coinsT: [], race: null }, [{ kartIdx: 0, x: 0, y: 0, w: 480, h: 270, mode }], 1 / 60); return asked.map((a) => a.join()); };
  assert.deepEqual(shoot('chase', {}), ['kart,crown,star']);
  assert.deepEqual(shoot('chase', { hat: 'wizard' }), ['kart,wizard,star'], 'cambiare cappello cambia sprite');
  assert.deepEqual(shoot('podium', { hat: 'halo' }), ['kart,halo,star']);
  assert.ok(shoot('chase', { bulletT: 50 }).includes('rocket,crown,star'));
  asked.length = 0; r.warm([{ char: ALTRO, body: 'moto', hat: 'beanie', eyes: 'ring' }]);
  assert.deepEqual(asked.map((a) => a.join()), ['kart,beanie,ring', 'rocket,beanie,ring']);
});
test('scatole e monete prese spariscono e ricrescono negli ultimi istanti prima del ritorno', async () => {
  const { r, ctx, track, k } = await setup('prato');
  const b = track.boxes[0], me = { ...k, x: b.x - 150, y: b.y, ang: 0 }, tick = 1000;
  const shot = (at) => {
    r.render(frameWith(track, [me], { tick, boxes: track.boxes.map(() => at), coinsT: track.coins.map(() => 0) }), full(), 0);
    return new Uint32Array(ctx.last.data.buffer.slice(0));
  };
  for (let i = 0; i < 3; i++) shot(0);
  const diff = (a, c) => a.reduce((n, v, i) => n + (v !== c[i]), 0);
  const gone = shot(tick + 600), small = shot(tick + 10), whole = shot(0);
  assert.ok(diff(gone, whole) > 300);
  assert.ok(diff(gone, small) > 20 && diff(gone, small) < diff(gone, whole) * 0.7);
});

test('retino: chi affiora perde pixel in proporzione, anche ruotato, e a ridosso della telecamera sparisce', () => {
  const sp = { w: 16, h: 16, ax: 8, ay: 8, ppu: 1, px: new Uint32Array(256).fill(0xff2040ff) }, view = { x: 0, y: 0, w: 16, h: 16 };
  const count = (draw, o) => {
    const tgt = { px: new Uint32Array(256), depth: new Float32Array(256), solid: new Uint8Array(256), stride: 16 };
    if (draw === blitRot) blitRot(tgt, view, sp, 8, 8, 16, 16, 0.5, 0.5, 1, 0, o); else blit(tgt, view, sp, 8, 8, 16, 16, 0.5, 0.5, 1, o);
    return tgt.px.reduce((n, c) => n + (c !== 0), 0);
  };
  for (const draw of [blit, blitRot]) {
    assert.equal(count(draw, { fx: 0, fade: 0 }), 256);
    assert.equal(count(draw, { fx: 0, fade: 8 }), 128);
    assert.equal(count(draw, { fx: 0, fade: 16 }), 0);
    assert.equal(count(draw, { fx: 5, fade: 0 }), 128);
  }
  assert.equal(nearFade(60), 0);
  assert.equal(nearFade(18), 16);
  assert.ok(nearFade(40) < nearFade(25));
});

test('scenario accanto a una parete: nel confronto di profondità resta tutto dal suo lato', () => {
  const wall = { x: 0, y: 0, nx: 0, ny: 1, half: 100, T: { thick: 4 } }, sp = { w: 40, ppu: 1 };
  const behind = { x: 0, y: -8, sp }, front = { x: 0, y: 8, sp }, far = { x: 0, y: -60, sp };
  linkWalls([wall], [behind, front, far]);
  assert.equal(far.beside, null);
  const cam = { x: -120, y: 60 };
  assert.ok(wallShift(behind, cam) > 0, 'chi sta oltre la parete si allontana');
  assert.ok(wallShift(front, cam) < 0, 'chi sta di qua si avvicina');
});

test('telecamera: decollo e atterraggio con l\'aliante non spostano di scatto l\'orizzonte', () => {
  const c = createCamera(), view = { x: 0, y: 0, w: 480, h: 270 }, k = kart(0, { speed: 300 });
  let last = c.update(view, k, null, null, 1 / 60).hy, step = 0;
  for (let i = 0; i < 180; i++) {
    k.gliding = i >= 30 && i < 120; k.pitch = k.gliding ? -1 : 0;
    const hy = c.update(view, k, null, null, 1 / 60).hy;
    step = Math.max(step, Math.abs(hy - last)); last = hy;
  }
  assert.ok(step < 3, `salto di ${step.toFixed(1)} px`);
});

test('turbo, rampe e nastri: la punta dei galloni guarda nel senso di marcia', async () => {
  const { prepareRamps } = await import('../../client/render/walls.js'), { CYCLE } = await import('../../client/render/palette.js');
  // La fascia del centro, seguita di lato, deve trovarsi più indietro: con `at(avanti, lato)` lo stesso colore a (0, 0) e a (−passo, lato).
  const same = (at, base, slope, name) => { for (const v of [10, 20]) { const i = at(0, 0.5), j = at(-v * slope, v); assert.ok(i >= base && i < base + 8 && j >= base, name); const d = (j - i + 8) % 8; assert.ok(d <= 1 || d === 7, `${name}: ${i} al centro, ${j} di lato`); } };
  const track = getTrack('fabbrica'), g = bakeGround(track, art.ground(track.theme)), L0 = g.levels[0].data;
  const read = (r) => (f, v) => L0[Math.floor(r.y + Math.sin(r.ang) * f + Math.cos(r.ang) * v) * WORLD + Math.floor(r.x + Math.cos(r.ang) * f - Math.sin(r.ang) * v)];
  for (const r of track.pads) same(read(r), CYCLE.boost, 0.8, 'turbo');
  const [ramp] = prepareRamps({ ramps: [{ x: 0, y: 0, ang: 0, w: 120, l: 60, kind: 'ramp' }] }), { w, h } = ramp.tex;
  same((f, v) => ramp.idx[Math.floor(h / 2 - f / 2) * w + Math.floor(w / 2 + v / 2)], CYCLE.ramp, 1, 'rampa');
});

test('la rampa che apre l\'aliante è blu come le altre, con un\'ala per lato che il kart al centro non copre', async () => {
  const { prepareRamps } = await import('../../client/render/walls.js'), { CYCLE } = await import('../../client/render/palette.js');
  const [glide, ramp] = prepareRamps({ ramps: ['glide', 'ramp'].map((kind) => ({ x: 0, y: 0, ang: 0, w: 220, l: 52, kind })) }), { w, h } = glide.tex;
  const white = ({ idx }, from, to) => { let n = 0; for (let y = 1; y < h - 1; y++) for (let x = Math.ceil(w * from); x < w * to - 1; x++) n += idx[y * w + x] === 0; return n; };
  assert.ok(white(glide, 0.05, 0.42) > w * h * 0.1); assert.equal(white(glide, 0.05, 0.42), white(glide, 0.58, 0.95));
  assert.equal(white(glide, 0.43, 0.57), 0); assert.equal(white(ramp, 0.05, 0.95), 0);
  const { colors } = new Palette();
  for (const base of [CYCLE.ramp, CYCLE.glide]) for (let i = 0; i < 8; i++) { const c = colors[base + i], g = (c >> 8) & 255, b = (c >> 16) & 255; assert.ok(b >= g, 'niente galloni verdi a terra'); }
});

test('oggetto potenziato a terra: sotto ha una pozza d’oro, la buccia normale solo l’ombra', async () => {
  const { track, ctx, r, k } = await setup('prato');
  const shot = (pow) => {
    const e = { eid: 1, type: 'buccia', x: k.x + Math.cos(k.ang) * 120, y: k.y + Math.sin(k.ang) * 120, z: 0, vx: 0, vy: 0, t: 90, owner: 1, ...(pow ? { pow } : {}) };
    r.render(frameWith(track, [k], { entities: [e] }), full(), 0);
    return new Uint32Array(ctx.last.data.buffer.slice(0));
  };
  shot(false);
  const plain = shot(false), again = shot(false), gold = shot(true), diff = (a, b) => a.reduce((n, c, i) => n + (c !== b[i]), 0);
  assert.equal(diff(plain, again), 0, 'a tempo fermo il disegno non cambia');
  let warmer = 0;
  for (let i = 0; i < gold.length; i++) if (gold[i] !== plain[i] && (gold[i] & 255) > (plain[i] & 255) && ((gold[i] >> 16) & 255) <= ((plain[i] >> 16) & 255)) warmer++;
  assert.ok(warmer > 150, `${warmer} pixel più caldi`);
});

test('orbita a fine gara: accanto a un muro la telecamera torna indietro invece di guardare le pietre', async () => {
  const { clear } = await import('../../client/render/shots.js');
  for (const { id } of ARENAS) {
    const track = getTrack(id), solid = (x, y) => track.surf[Math.floor(y / 4) * GRID + Math.floor(x / 4)] === SURF.WALL; let spots = 0, blind = 0, seen = 0;
    for (let y = 60; y < WORLD - 60 && spots < 40; y += 52) for (let x = 60; x < WORLD - 60 && spots < 40; x += 52) {
      if (track.surf[Math.floor(y / 4) * GRID + Math.floor(x / 4)] !== SURF.ROAD || [[-22, 0], [22, 0], [0, -22], [0, 22]].some(([a, b]) => solid(x + a, y + b)) || ![[-60, 0], [60, 0], [0, -60], [0, 60]].some(([a, b]) => solid(x + a, y + b))) continue;
      spots++;
      const c = createCamera(), k = { ...kart(0), x, y, z: 0, ang: 0.4 }, view = { x: 0, y: 0, w: 480, h: 270, mode: 'orbit' };
      for (let i = 0; i < 700; i++) { c.update(view, k, track, null, 1 / 60); if (i % 10) continue; seen++; if (!clear(track, k.x, k.y, c.cam.x, c.cam.y)) blind++;
        const far = Math.hypot(k.x - c.cam.x, k.y - c.cam.y), row = c.cam.hy + ((c.cam.z - 12) * c.cam.focal) / far; assert.ok(row > 190 && row < 220, `il kart resta al suo posto: riga ${row}`); }
    }
    assert.ok(spots > 5, id); assert.ok(blind / seen < 0.06, `${id}: ${blind} su ${seen}`);
  }
});

test('il rivale si legge addosso: allarme per il preavviso, sudore a punto debole, mai minuscoli da lontano', () => {
  const got = [], cam = { x: 0, y: 0, ang: 0 }, q = { add(sp, x, y, z, scale = 1) { const u = (225 / x) * scale, e = { sp, sy: -z * u, w: sp.w * u, h: sp.h * u, d: x }; got.push(e); return e; } };
  const named = { ...art, fx: (n) => (n === 'allarme' || n === 'sudore' ? [{ w: 13, h: 26, ppu: 1.5, name: n }] : art.fx(n)) };
  const painter = createKartPainter(); painter.setArt(named);
  const sign = (d, duel) => { const k = kart(1, { x: d, duel: { size: 1, cueT: 0, weak: false, ...duel } }); got.length = 0; painter.advance([k], 1 / 60); painter.queue(q, k, cam, 0, () => 0); return got.filter((e) => e.sp.name); };
  assert.equal(sign(300, {}).length, 0, 'in quiete non c\'è niente');
  for (const [duel, name] of [[{ cueT: 40 }, 'allarme'], [{ weak: true }, 'sudore'], [{ cueT: 40, weak: true }, 'allarme']]) for (const d of [90, 300, 700]) {
    const list = sign(d, duel); assert.deepEqual(list.map((e) => e.sp.name), [name]); assert.ok(list[0].h >= 19, `${name} a ${d}: ${list[0].h} pixel`);
  }
});
