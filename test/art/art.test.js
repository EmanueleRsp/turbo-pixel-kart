import './loader.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { CHARACTERS, KARTS, ITEM_IDS, ENTITY_TYPES, THEMES, SURF, KART_ANGLES } from '../../shared/constants.js';

const { createArt } = await import('../../client/art/index.js');
const { iconBmp } = await import('../../client/art/objects.js');
const { portraitBmp } = await import('../../client/art/extras.js');
const { logoBmp, cupBmp } = await import('../../client/art/ui.js');
const { measure, glyph } = await import('../../client/art/font.js');
const { FX_NAMES } = await import('../../client/art/fx.js');
const art = createArt();

const filled = (px) => px.reduce((n, c) => n + (c ? 1 : 0), 0);
function sane(s, name, min = 8) {
  assert.ok(s.w > 0 && s.h > 0 && s.px.length === s.w * s.h, `${name}: dimensioni`);
  for (const c of s.px) if (c !== 0 && c >>> 24 !== 255) assert.fail(`${name}: alfa diverso da 0 o 255`);
  assert.ok(filled(s.px) >= min, `${name}: vuoto`);
}
const sprite = (s, name, min) => { sane(s, name, min); for (const k of ['ax', 'ay', 'ppu']) assert.ok(Number.isFinite(s[k]), `${name}: ${k}`); };
/** Il contenuto non deve toccare i bordi dell'area di resa: vorrebbe dire tagliato. */
const border = (b) => { let n = 0; for (let x = 0; x < b.w; x++) n += !!b.px[x] + !!b.px[(b.h - 1) * b.w + x]; return n; };

test('kart: 24 angoli dritti e sterzati per ogni pilota e kart, senza tagli', async () => {
  const { KART_FRAME } = await import('../../client/art/karts.js');
  for (const c of CHARACTERS) for (const k of KARTS) {
    const s = art.kart(c.id, k.id), all = [...s.frames, ...s.lean.l, ...s.lean.r];
    assert.equal(s.angles, KART_ANGLES); assert.equal(all.length, 72);
    for (const f of all) { sprite(f, `${c.id}/${k.id}`, 900); assert.equal(f.w, all[0].w); assert.equal(f.ax, all[0].ax); }
    assert.ok(all[0].w < KART_FRAME.w && all[0].h < KART_FRAME.h, `${c.id}/${k.id}: tocca il riquadro`);
  }
  assert.equal(art.kart('gatto', 'moto'), art.kart('gatto', 'moto'), 'in cache');
  assert.notDeepEqual(art.kart('gatto', 'moto', '#00ff00').frames[0].px, art.kart('gatto', 'moto').frames[0].px, 'colore a scelta');
});
test('kart: la posa singola dei menu è quella del kart intero e segue pilota e kart', () => {
  // Il ritaglio cambia, il disegno no: si confrontano i pixel rispetto al punto d'appoggio.
  const dots = (s) => { const l = []; s.px.forEach((v, o) => { if (v) l.push(`${(o % s.w) - s.ax},${Math.floor(o / s.w) - s.ay},${v}`); }); return l.join(' '); };
  for (const k of KARTS) for (const i of [0, 14]) assert.equal(dots(art.kartAt('gatto', k.id, i)), dots(art.kart('gatto', k.id).frames[i]), `${k.id}/${i}`);
  assert.equal(art.kartAt('gatto', 'moto', 23.6), art.kartAt('gatto', 'moto', 0), 'giro chiuso, in cache');
  assert.equal(new Set(CHARACTERS.map((c) => dots(art.kartAt(c.id, 'classico', 14)))).size, CHARACTERS.length, 'un aspetto per pilota');
});
test('kart: il costo a caldo resta sotto i 120 ms di processore', async () => {
  const { buildKart } = await import('../../client/art/karts.js');
  const t = CHARACTERS.map((c, i) => { const once = () => { const a = process.cpuUsage().user; buildKart(c.id, KARTS[i % 6].id, '#123456'); return (process.cpuUsage().user - a) / 1000; }; return Math.min(once(), once(), once()); }).sort((a, b) => a - b);
  // Il minimo di tre e poi la mediana, perché la macchina può essere occupata da altro.
  assert.ok(t[4] < 120, `mediana ${t[4].toFixed(1)} ms`);
});
test('oggetti, entità, orbite, scatola', () => {
  for (const e of [...ENTITY_TYPES, 'scatola', 'monetapista', 'razzo', ...ITEM_IDS.map((i) => `orbita_${i}`)]) for (const t of [0, 0.13, 0.49, 7.3, 1e4]) sprite(art.entity(e, t), e, 1);
  for (const id of ITEM_IDS) for (const size of [24, 12, 16, 32, 48]) { const b = iconBmp(id, size); sane(b, `icona ${id}`, size); assert.equal(b.w, size); assert.equal(b.h, size); }
  const seen = new Set(ITEM_IDS.map((id) => iconBmp(id).px.join()));
  assert.equal(seen.size, ITEM_IDS.length, 'icone tutte diverse');
});
test('scenario: tutti i tipi del contratto, senza tagli', async () => {
  const { SCENERY_KINDS } = await import('../../client/art/scenery.js');
  const want = 'albero cespuglio fiore staccionata mulino palma ombrellone roccia conchiglia barca cassa bidone ingranaggio ciminiera cartello alberomorto zucca lapide lanterna fungo pino pupazzo cristallo iceberg bandiera rocciascura geyser teschio colonna cactus lampione insegna palazzo cono semaforo stellina pianeta satellite anello cristalloneon gomme freccia arco'.split(' ');
  for (const k of want) { assert.ok(SCENERY_KINDS.includes(k), k); const s = art.scenery(k); sprite(s, k, 300); assert.ok(s.w < 250 && s.h < 230, `${k}: tocca il riquadro`); }
});
test('ostacoli, effetti, aliante, razzo, palloncino', () => {
  for (const k of ['mucca', 'granchio', 'pressa', 'pipistrello', 'palladineve', 'fiammata', 'auto', 'asteroide']) for (const rel of [undefined, 0, 1.2, -3, 9]) for (const t of [0, 0.3]) { const s = art.hazard(k, t, rel); sprite(s, k, 300); assert.ok(s.w < 190 && s.h < 220, `${k}: tagliato`); }
  for (const n of ['scintilla1', 'scintilla2', 'scintilla3', 'polvere', 'fumo', 'fiamma', 'stella', 'schizzo', 'esplosione', 'fulmine', 'vento', 'nota', 'inchiostro']) { assert.ok(FX_NAMES.includes(n)); const l = art.fx(n); assert.ok(l.length > 1); l.forEach((s, i) => sprite(s, `${n}${i}`, 1)); }
  for (const c of CHARACTERS) for (const l of [art.glider(c.id), art.rocket(c.id)]) { assert.equal(l.length, 24); l.forEach((s) => sprite(s, c.id, 100)); assert.ok(l[0].w < 176 && l[0].h < 160); }
  sprite(art.balloon('#ff0000'), 'palloncino', 100);
});
test('suoli e pareti', () => {
  for (const th of THEMES) {
    const g = art.ground(th), cols = new Set();
    for (const s of Object.values(SURF)) { const px = g.mats[s]; assert.equal(px?.length, 4096, `${th}/${s}`); for (const c of px) { assert.equal(c >>> 24, 255); cols.add(c); } }
    assert.ok(cols.size <= 80, `${th}: ${cols.size} colori`);
    for (const f of g.matsVoid) assert.equal(f.length, 4096);
    assert.equal(g.kerb.length, 2); for (const c of [g.line, g.edgeLine, g.fog, ...g.kerb]) assert.match(c, /^#[0-9a-f]{6}$/);
  }
  for (const w of ['barrier', 'fence', 'rock', 'neon', 'ice', 'wood']) sane(art.wall(w), w, 500);
});
test('fondali: cielo pieno, strati con bordi ricuciti', () => {
  for (const th of THEMES) {
    const b = art.backdrop(th);
    assert.equal(filled(b.sky.px), b.sky.w * b.sky.h, `${th}: buchi nel cielo`);
    for (const l of [b.sky, ...b.layers]) sane(l, th, 500);
    for (const l of b.layers) { assert.equal(typeof l.parallax, 'number'); assert.equal(typeof l.y, 'number'); assert.equal(border({ ...l, h: 1, px: l.px.subarray(0, l.w) }), 0, `${th}: strato tagliato in alto`); }
  }
});
test('ritratti, marchio, coppe', () => {
  for (const c of CHARACTERS) for (const s of [32, 9, 16, 36, 64]) { const b = portraitBmp(c.id, s); sane(b, c.id, s); assert.equal(b.w, s); }
  sane(logoBmp(), 'marchio', 5000);
  for (const id of ['peperoncino', 'saetta', 'altra']) for (const r of [1, 2, 3, 4]) sane(cupBmp(id, r), id, 500);
});
test('carattere: copre i segni richiesti e misura in modo coerente', () => {
  const need = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789.,;:!?\'"()[]+-=*/%&#@<>_àèéìòùÀÈÉÌÒÙ°′″→←↑↓★♥©';
  for (const font of ['small', 'big']) {
    const q = glyph(font, '\ue000').rows.join();
    for (const ch of need) { const g = glyph(font, ch); assert.ok(g.rows.some((r) => r.some(Boolean)), ch); if (ch !== '?') assert.notEqual(g.rows.join(), q, `${font} ${ch} manca`); }
    assert.equal(measure('AB', { font }), measure('A', { font }) + measure('B', { font }) + 1);
    assert.equal(measure('Giro', { font, scale: 2 }), 2 * measure('Giro', { font }));
    assert.notEqual(glyph(font, 'è').rows.join(), glyph(font, 'é').rows.join());
  }
  assert.equal(measure(''), 0);
});
