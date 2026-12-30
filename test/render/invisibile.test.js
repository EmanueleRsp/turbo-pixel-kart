// Chi è invisibile, a video: gli avversari non ne vedono nemmeno un pixel, i suoi e chi guarda sì. Più mappa piccola e suoni.
import { IO, PILOTI } from '../own.js';
import './loader.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { VEIL_END } from '../../shared/sim/items/veil.js';
const { getTrack } = await import('../../shared/track/index.js');
const { createFakeArt } = await import('./fake-art.js');
const { createRenderer } = await import('../../client/render/renderer.js');
const { GLASS, GONE, HAZE, SOLID, eyesOf, seenBy, seenByAll, seenHere, stillVeil, veilLevel } = await import('../../client/game/veil.js');
const { soundFor } = await import('../../client/audio/events.js');

const track = getTrack('cortile'), art = createFakeArt(), s0 = track.starts[0];
const kart = (i, o = {}) => ({ idx: i, name: 'Prova' + i, char: i ? PILOTI[1] : IO, body: 'classico', bot: false, team: null, x: s0.x, y: s0.y, z: 0, vx: 0, vy: 0, vz: 0, ang: s0.ang, steer: 0, speed: 0, onGround: true, drift: 0, driftLv: 0, spinT: 0,
  squashT: 0, starT: 0, shrinkT: 0, bulletT: 0, ghostT: 0, invT: 0, boostT: 0, boostMul: 1, respawnT: 0, trickT: 0, crateT: 0, crateN: 0, shieldT: 0, cloudT: 0, veilT: 0, coins: 0, pow: 0, rank: i + 1, held: null, orbit: null, balloons: 5, out: false, ...o });
const ahead = (d, side = 0) => ({ x: s0.x + Math.cos(s0.ang) * d - Math.sin(s0.ang) * side, y: s0.y + Math.sin(s0.ang) * d + Math.cos(s0.ang) * side });
/** Immagine dopo `n` fotogrammi fermi; `rival` null: il secondo kart non c'è. I nomi scritti a schermo si contano a parte. */
async function shot(rival, view = {}, { n = 6, mine = {}, events } = {}) {
  let img = null; const ctx = { createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }), putImageData(i) { img = i; }, fillText() {} };
  for (const m of ['save', 'restore', 'beginPath', 'rect', 'clip']) ctx[m] = () => {};
  const names = [], r = createRenderer(ctx); await r.loadTrack(track, { ...art, text: (c, t) => names.push(t), measure: () => 20 });
  const karts = [kart(0, mine), kart(1, rival ?? { out: true })];
  for (let i = 0; i < n; i++) {
    if (events && !i) { r.render({ tick: 10, time: 0, phase: 'racing', karts, entities: [], boxes: track.boxes.map(() => 1e9), coinsT: [], race: null }, [], 0); r.handleEvents(events); }
    r.render({ tick: 10, time: i / 60, phase: 'racing', countdown: 0, karts, entities: [], boxes: track.boxes.map(() => 1e9), coinsT: [], race: null }, [{ kartIdx: 0, x: 0, y: 0, w: 480, h: 270, ...view }], 1 / 60);
  }
  return { px: new Uint32Array(img.data.buffer), names: names.length };
}
const diff = (a, b) => { let n = 0; for (let i = 0; i < a.px.length; i++) n += a.px[i] !== b.px[i]; return n; };
const LOADED = { ...ahead(120, -30), held: { id: 'buccia' }, orbit: { id: 'disco3', n: 3, phase: 0 }, boostT: 30, drift: 1, driftLv: 2, speed: 300, vx: 200, vy: 0, antigrav: true, invT: 0 };

test('per un avversario non resta niente: kart, ombra, targhetta, oggetti, palloncini e scintille', async () => {
  const none = await shot(null, { eyes: [0] }), seen = await shot(LOADED, { eyes: [0] }), gone = await shot({ ...LOADED, veilT: 300 }, { eyes: [0] });
  assert.ok(diff(none, seen) > 500 && seen.names > 0); assert.equal(diff(none, gone), 0); assert.equal(gone.names, 0);
});

test('compagni, chi lo usa e chi guarda da fuori lo vedono in trasparenza', async () => {
  const none = await shot(null), solid = await shot({ ...ahead(120, -30) }), glass = await shot({ ...ahead(120, -30), veilT: 300 });
  assert.ok(diff(none, glass) > 500 && diff(solid, glass) > 500);
  const mate = await shot({ ...ahead(120, -30), veilT: 300, team: 0 }, { eyes: [0] }, { mine: { team: 0 } }); assert.ok(diff(none, mate) > 500);
  const own = await shot(null, { eyes: [0] }, { mine: { veilT: 300 } }), plain = await shot(null, { eyes: [0] }); assert.ok(diff(own, plain) > 500);
});

test('da un palmo c\'è solo un tremolio leggero', async () => {
  const none = await shot(null, { eyes: [0] }), haze = await shot({ ...ahead(40, -36), veilT: 300 }, { eyes: [0] });
  const n = diff(none, haze); assert.ok(n > 60, `${n} pixel`);
  let sum = 0; for (let i = 0; i < none.px.length; i++) for (const s of [0, 8, 16]) sum += Math.abs(((none.px[i] >> s) & 255) - ((haze.px[i] >> s) & 255));
  assert.ok(sum / n / 3 < 40, `differenza media ${sum / n / 3}`); assert.equal(haze.names, 0);
});

test('livelli: chi, da dove, e il lampeggio finale per tutti', () => {
  const me = kart(0), foe = kart(1, { ...ahead(300), veilT: 200 });
  assert.equal(veilLevel([me], foe), GONE); assert.equal(veilLevel([], foe), GLASS); assert.equal(veilLevel([foe], foe), GLASS);
  assert.equal(veilLevel([me], { ...foe, ...ahead(45) }), HAZE); assert.equal(veilLevel([me], { ...foe, veilT: 0 }), SOLID);
  for (const eyes of [me, foe]) assert.equal(new Set(Array.from({ length: VEIL_END }, (_, i) => veilLevel([eyes], { ...foe, veilT: i + 1 }))).size, 2, 'lampeggia');
  stillVeil(true); for (const eyes of [me, foe]) assert.equal(new Set(Array.from({ length: VEIL_END }, (_, i) => veilLevel([eyes], { ...foe, veilT: i + 1 }))).size, 1, 'con «Meno scosse e lampi» resta fermo'); stillVeil(false);
  assert.equal(new Set(Array.from({ length: 60 }, (_, i) => veilLevel([me], { ...foe, veilT: VEIL_END + 1 + i }))).size, 1);
});

test('gli eventi del solo passare non lasciano scintille a chi non lo vede; un colpo sì', async () => {
  const rival = { ...ahead(120, -30), veilT: 300 }, none = await shot(null, { eyes: [0] });
  assert.equal(diff(none, await shot(rival, { eyes: [0] }, { events: [{ type: 'miniTurbo', k: 1, lv: 3 }, { type: 'trick', k: 1 }, { type: 'coin', k: 1 }, { type: 'crateTick', k: 1, n: 1 }, { type: 'crateShake', k: 1, left: 2 }, { type: 'crateOff', k: 1 }] })), 0);
  assert.ok(diff(none, await shot(rival, { eyes: [0] }, { events: [{ type: 'itemHit', k: 1 }] })) > 5);
});

test('i suoni del suo passaggio arrivano solo a chi lo vede; la comparsa la sentono tutti', () => {
  const karts = [kart(0), kart(1, { ...ahead(60), veilT: 200 })], hear = (type, localIdxs) => soundFor({ type, k: 1, lv: 1, kind: 'pad' }, { karts, localIdxs, theme: 'prato' });
  for (const type of ['hop', 'driftStart', 'miniTurbo', 'boost', 'land', 'coin', 'crateTick', 'crateOff', 'starStart', 'starEnd', 'honk']) { assert.equal(hear(type, [0]), null, type); assert.ok(hear(type, [1]), type); assert.ok(hear(type, [0, 1]), type); }
  for (const type of ['veilOn', 'veilOff', 'itemHit']) assert.ok(hear(type, [0]), type);
  assert.ok(soundFor({ type: 'hop', k: 1 }, { karts, localIdxs: [0], seats: [], theme: 'prato' }), 'chi è entrato a partita iniziata guarda e basta: sente tutto');
  const used = (item, seat) => soundFor({ type: 'itemUse', k: 1, item }, { karts, localIdxs: [seat], theme: 'prato' }); assert.equal(used('molla', 0), null); assert.ok(used('molla', 1)); assert.ok(used('disco', 0), 'un attacco si sente');
  for (const item of ['buccia3', 'disco3', 'cacciatore3', 'otto', 'fantasma']) assert.equal(used(item, 0), null, item);
  const again = (seat) => soundFor({ type: 'veilOn', k: 1, again: true }, { karts, localIdxs: [seat], theme: 'prato' }); assert.equal(again(0), null, 'chi era già invisibile non si tradisce prolungandola'); assert.ok(again(1));
  const theft = (seat) => soundFor({ type: 'steal', k: 1, from: 0 }, { karts: [...karts, kart(2)], localIdxs: [seat], theme: 'prato' }); assert.equal(theft(2), null); assert.ok(theft(1)); assert.equal(theft(0)?.pan, 0, 'chi è derubato lo sente, ma non da dove');
  karts[0].out = true; assert.ok(hear('hop', [0]), 'chi è fuori sente tutto'); karts[0].out = false;
  assert.ok(!seenHere(karts, [0], karts[1]) && seenHere(karts, [0, 1], karts[1]) && !seenByAll(karts, [0, 1], karts[1]) && seenByAll(karts, [1], karts[1]));
});

test('mappa piccola: il punto di chi è invisibile c\'è solo per chi lo può vedere', async () => {
  const { drawMinimap } = await import('../../client/ui/hud/minimap.js');
  const karts = [kart(0), kart(1, { ...ahead(300), veilT: 200 })], frame = { karts, entities: [], phase: 'racing', race: null };
  const count = (eyes, me) => { let n = 0; const ctx = new Proxy({}, { get: (o, k) => (k in o ? o[k] : () => { if (k === 'fillRect' || k === 'drawImage') n++; }), set: (o, k, v) => { o[k] = v; return true; } });
    drawMinimap(ctx, { portrait: () => ({}) }, { canvas: {}, at: (x, y) => [x / 100, y / 100], size: 60 }, { map: { x: 0, y: 0, size: 60 } }, frame, [0, 1], [me], me, 0, [], null, null, (k) => seenBy(eyesOf(karts, { eyes }), k)); return n; };
  const hidden = count([0], 0), outside = count(undefined, 0); assert.ok(outside > hidden); karts[1].veilT = 0; assert.equal(count([0], 0), outside);
});

test('in trasparenza restano il colore della stella e quello del fantasmino, anche in capriola', async () => {
  for (const extra of [{}, { spinT: 40, spinKind: 'tumble' }]) {
    const at = { ...ahead(120, -30), veilT: 300, ...extra }, plain = await shot(at), star = await shot({ ...at, starT: 300 }), ghost = await shot({ ...at, ghostT: 300 });
    assert.ok(diff(plain, star) > 300 && diff(plain, ghost) > 300 && diff(star, ghost) > 300, JSON.stringify(extra));
  }
});

test('più occhi sulla stessa vista: chi è invisibile a uno solo di loro non c\'è', async () => {
  const none = await shot(null), rival = { ...ahead(120, -30), veilT: 300 };
  assert.ok(diff(none, await shot(rival, { eyes: [1] })) > 500); assert.equal(diff(none, await shot(rival, { eyes: [1, 0] })), 0);
});

test('in rete chi è entrato a partita iniziata sente passare anche chi è invisibile: il kart che segue non è il suo', async () => {
  const { SfxPlayer } = await import('../../client/audio/sfx.js'), { Motors } = await import('../../client/audio/motors.js'), { createAudio } = await import('../../client/audio/index.js');
  const nil = () => new Proxy(function () {}, { get: (o, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'state' ? 'running' : k === 'currentTime' ? 0 : k === 'sampleRate' ? 8000 : k === 'then' ? undefined : nil()), set: () => true, apply: () => nil(), construct: () => nil() });
  const every = globalThis.setInterval, said = [], { play } = SfxPlayer.prototype, { update } = Motors.prototype; let seats = null;
  SfxPlayer.prototype.play = (name) => said.push(name); Motors.prototype.update = (f, l, s) => { seats = s; };
  globalThis.setInterval = (...a) => every(...a).unref();   // il sequencer non deve tenere aperta la prova
  try {
    const audio = createAudio({ makeContext: nil }), karts = [kart(0), kart(1, { ...ahead(60), veilT: 200 })]; audio.unlock(); assert.ok(audio.ready);
    const hear = (spectator) => { said.length = 0; audio.handleEvents([{ type: 'hop', k: 1 }], { localIdxs: [0], spectator }, { karts }); return said.length; };
    assert.equal(hear(false), 0); assert.equal(hear(true), 1); audio.updateEngines({ karts }, [0], []); assert.deepEqual(seats, []);
  } finally { SfxPlayer.prototype.play = play; Motors.prototype.update = update; globalThis.setInterval = every; }
});
