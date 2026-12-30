import './loader.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { ALTI, ALTRO, IO, TANA } from '../own.js';
import { CHARACTERS, KARTS, FREE_KARTS, HATS, EYES, PAINTS, LIVERIES, CHARMS, PARTIES, RARITIES, GEMS, ITEM_IDS, ENTITY_TYPES, THEMES, SURF, KART_ANGLES, LANDS, RIVALS } from '../../shared/constants.js';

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
  const { KART_FRAME, buildKart } = await import('../../client/art/karts.js');
  for (const c of CHARACTERS) for (const k of KARTS) {
    const s = buildKart(c.id, k.id), all = [...s.frames, ...s.lean.l, ...s.lean.r];
    assert.equal(s.angles, KART_ANGLES); assert.equal(all.length, 72);
    for (const f of all) { sprite(f, `${c.id}/${k.id}`, 900); assert.equal(f.w, all[0].w); assert.equal(f.ax, all[0].ax); }
    assert.ok(all[0].w < KART_FRAME.w && all[0].h < KART_FRAME.h, `${c.id}/${k.id}: tocca il riquadro`);
  }
  assert.equal(art.kart(IO, 'moto'), art.kart(IO, 'moto'), 'in cache');
  assert.notDeepEqual(art.kart(IO, 'moto', '#00ff00').frames[0].px, art.kart(IO, 'moto').frames[0].px, 'colore a scelta');
});
test('vestito: ogni tinta, livrea, portafortuna, rarità e colore shiny cambia il disegno, su ogni kart e ogni pilota', async () => {
  const { kartModel } = await import('../../client/art/karts.js'), { bake, render } = await import('../../client/art/solid.js');
  const view = (char, body, yaw, look, color) => { const { m } = kartModel(char, body, color, look); return render(bake(m), { w: 122, h: 158, ax: 61, ay: 138, yaw, pitch: 20, sort: true }); };
  const dots = (...a) => view(...a).px.join();
  for (const k of KARTS) for (const [field, list] of [['paint', PAINTS], ['livery', LIVERIES], ['charm', CHARMS]]) {
    assert.equal(new Set(list.map((e) => dots(IO, k.id, 20, { [field]: e.id }))).size, list.length, `${k.id}: ${field} uguali`);
  }
  for (const c of CHARACTERS) {
    // In gara si vede da dietro: lì ogni rarità deve distinguersi, e per parecchi punti.
    const plain = view(c.id, 'classico', 0, {}), seen = new Set([plain.px.join()]);
    for (let rarity = 1; rarity < RARITIES.length; rarity++) { const v = view(c.id, 'classico', 0, { rarity }); seen.add(v.px.join()); assert.ok(v.px.reduce((n, p, i) => n + (p !== plain.px[i]), 0) > 90, `${c.id}: rarità ${rarity} non si vede`); }
    assert.equal(seen.size, RARITIES.length);
    assert.notEqual(dots(c.id, 'classico', 0, { shiny: true }), plain.px.join(), `${c.id}: shiny uguale`);
    assert.notDeepEqual(portraitBmp(c.id, 32, { shiny: true }).px, portraitBmp(c.id, 32).px, `${c.id}: ritratto shiny uguale`);
  }
  assert.equal(dots(ALTRO, 'moto', 0, { paint: 'cielo' }, '#ff0000'), dots(ALTRO, 'moto', 0, { paint: 'cielo' }), 'la tinta scelta vince sul colore dato');
});
test('vestito: sui kart più alti, coi piloti più alti, con cappello, mantello e antenna niente esce dal riquadro nemmeno in curva', async () => {
  const { kartModel, kartPoses, KART_FRAME } = await import('../../client/art/karts.js'), { bake, render } = await import('../../client/art/solid.js');
  for (const k of KARTS) for (const char of ALTI) for (const hat of ['wizard', 'torta', 'halo', 'veliero']) {
    const { m, id, seat } = kartModel(char, k.id, null, { hat, rarity: 4, charm: 'dado', livery: 'scacchi' });
    for (const s of [0, -1, 1]) { const prims = bake(m, kartPoses(id, seat, s)); for (const yaw of [0, 60, 210]) assert.equal(border(render(prims, { ...KART_FRAME, yaw })), 0, `${k.id}/${char}/${hat}/${s}/${yaw}: tagliato`); }
  }
});
test('kart da vincere: il pilota si vede da dietro, il tettuccio del Rullo sta sopra ogni cappello, le ruote davanti sterzano', async () => {
  const { kartModel, kartPoses, MOUNT } = await import('../../client/art/karts.js'), { bake, render, topOf } = await import('../../client/art/solid.js');
  const F = { w: 122, h: 158, ax: 61, ay: 138, yaw: 0, sort: true };
  // Punti della testa scoperti guardando da dietro: col kart che copre di più ne resta almeno il 70% del Classico.
  const headSeen = (char, body) => { const prims = bake(kartModel(char, body).m), whole = render(prims, F).px, bare = render(prims.filter((p) => p.g !== 'head'), F).px; return whole.reduce((n, p, i) => n + (p !== bare[i]), 0); };
  const base = new Map(CHARACTERS.map((c) => [c.id, headSeen(c.id, 'classico')]));
  for (const k of KARTS) {
    assert.ok(MOUNT[k.id]?.antenna && MOUNT[k.id].cape, `${k.id}: antenna e mantello`);
    for (const c of CHARACTERS) { const part = headSeen(c.id, k.id) / base.get(c.id); assert.ok(part > 0.7, `${k.id}/${c.id}: testa coperta (${part.toFixed(2)})`); }
    const { m, id, seat } = kartModel(IO, k.id), straight = bake(m).filter((p) => p.g[0] === 'w'), turned = bake(m, kartPoses(id, seat, 1)).filter((p) => p.g[0] === 'w');
    assert.equal(turned.some((p, i) => p.A.some((v, j) => Math.abs(v - straight[i].A[j]) > 0.1)), !!MOUNT[k.id].steer, `${k.id}: sterzata`);
  }
  for (const c of CHARACTERS) for (const h of HATS.length ? HATS : [{ id: '' }]) {
    const { m } = kartModel(c.id, 'rullo', null, { hat: h.id }), pilot = m.prims.filter((p) => p.g === 'pilot' || p.g === 'head'), roof = Math.max(...m.prims.filter((p) => p.g === 'body').map((p) => p.c[2]));
    assert.ok(topOf(pilot) < roof, `${c.id}/${h.id}: buca il tettuccio`);
  }
});
test('feste: ogni pezzo ha i suoi fotogrammi e un disegno suo; sconosciuta = coriandoli', () => {
  const looks = new Set();
  for (const p of PARTIES) { const l = art.party(p.id); assert.ok(l.length >= 3); for (const frames of l) { assert.ok(frames.length >= 4); frames.forEach((s) => sprite(s, `festa ${p.id}`, 8)); } looks.add(l[0][0].px.join()); }
  assert.equal(looks.size, PARTIES.length); assert.equal(art.party('constructor'), art.party(''));
});
test('premi delle gemme: esistono, sono segnati come da conquistare e hanno un disegno', () => {
  const where = { kart: KARTS, livery: LIVERIES, charm: CHARMS, party: PARTIES };
  for (const { prize } of GEMS) { const e = where[prize.kind].find((x) => x.id === prize.id); assert.ok(e, `${prize.kind} ${prize.id}`); assert.ok(e.won || e.unlock, prize.id); }
  for (const [kind, list] of Object.entries(where)) for (const e of list) if (e.won || e.unlock?.kind === 'gemma') assert.ok(GEMS.some((g) => g.prize.kind === kind && g.prize.id === e.id), `${e.id}: nessuna gemma lo dà`);
  assert.equal(FREE_KARTS.length, 6); assert.equal(KARTS.length, 12);
});
test('premi in grande: ogni angolo sta nel riquadro sotto al titolo e i cinque sono diversi', async () => {
  const { PRIZE_FRAMES } = await import('../../client/art/prizes.js'), first = new Set();
  for (const kind of ['trofeo', 'reliquia', 'gettone', 'chiave', 'gemma']) {
    for (let i = 0; i < PRIZE_FRAMES; i++) { const s = art.prize(kind, '#5bd67a', (i + 0.5) / 12); sprite(s, `${kind} ${i}`, 200); assert.ok(s.w < 126 && s.h < 140, `${kind} ${i}: ${s.w}x${s.h}`); }
    assert.equal(art.prize(kind, '#5bd67a', 0.01), art.prize(kind, '#5bd67a', PRIZE_FRAMES / 12 + 0.01), 'giro chiuso, in cache'); first.add(art.prize(kind, '#5bd67a').px.join());
  }
  assert.equal(first.size, 5);
});
test('kart: la posa singola dei menu è quella del kart intero e segue pilota e kart', () => {
  // Il ritaglio cambia, il disegno no: si confrontano i pixel rispetto al punto d'appoggio.
  const dots = (s) => { const l = []; s.px.forEach((v, o) => { if (v) l.push(`${(o % s.w) - s.ax},${Math.floor(o / s.w) - s.ay},${v}`); }); return l.join(' '); };
  for (const k of KARTS) for (const i of [0, 14]) assert.equal(dots(art.kartAt(IO, k.id, i)), dots(art.kart(IO, k.id).frames[i]), `${k.id}/${i}`);
  assert.equal(art.kartAt(IO, 'moto', 23.6), art.kartAt(IO, 'moto', 0), 'giro chiuso, in cache');
  assert.equal(new Set(CHARACTERS.map((c) => dots(art.kartAt(c.id, 'classico', 14)))).size, CHARACTERS.length, 'un aspetto per pilota');
});
test('kart vestito da capo a ruote: il costo a caldo resta sotto i 120 ms di processore', async () => {
  const { buildKart } = await import('../../client/art/karts.js');
  const t = CHARACTERS.map((c, i) => { const once = () => { const a = process.cpuUsage().user; buildKart(c.id, KARTS[i % KARTS.length].id, '#123456', { hat: HATS[1 + i % (HATS.length - 1)]?.id, eyes: EYES[i % 6]?.id, paint: 'oro', livery: LIVERIES[1 + i % 4].id, charm: CHARMS[1 + i % 7].id, rarity: 1 + i % 4, shiny: i % 2 === 0 }); return (process.cpuUsage().user - a) / 1000; }; return Math.min(once(), once(), once()); }).sort((a, b) => a - b);
  // Il minimo di tre e poi la mediana, perché la macchina può essere occupata da altro.
  assert.ok(t[t.length >> 1] < 120, `mediana ${t[t.length >> 1].toFixed(1)} ms`);
});
test('oggetti, entità, orbite, scatola', () => {
  for (const e of [...ENTITY_TYPES, 'scatola', 'monetapista', 'razzo', ...ITEM_IDS.map((i) => `orbita_${i}`)]) for (const t of [0, 0.13, 0.49, 7.3, 1e4]) sprite(art.entity(e, t), e, 1);
  for (const id of ITEM_IDS) for (const size of [24, 12, 16, 32, 48]) { const b = iconBmp(id, size); sane(b, `icona ${id}`, size); assert.equal(b.w, size); assert.equal(b.h, size); }
  const seen = new Set(ITEM_IDS.map((id) => iconBmp(id).px.join()));
  assert.equal(seen.size, ITEM_IDS.length, 'icone tutte diverse');
});
test('prove: casse, lettere e cristalli, tutti diversi e senza tagli', () => {
  const names = ['cassa_1', 'cassa_2', 'cassa_3', 'lettera_T', 'lettera_P', 'lettera_K', 'cristallo', 'cristallo_alto'];
  for (const n of names) for (const t of [0, 0.4, 1.3, 1e4]) { const s = art.entity(n, t); sprite(s, n, 60); assert.ok(s.w < 80 && s.h < 80, `${n}: tocca il riquadro`); }
  assert.equal(new Set(names.map((n) => art.entity(n, 0).px.join())).size, names.length);
});
test('scenario: tutti i tipi del contratto, senza tagli', async () => {
  const { SCENERY_KINDS } = await import('../../client/art/scenery.js');
  const want = 'albero cespuglio fiore staccionata mulino palma ombrellone roccia conchiglia barca cassa bidone ingranaggio ciminiera cartello alberomorto zucca lapide lanterna fungo pino pupazzo cristallo iceberg bandiera rocciascura geyser teschio colonna cactus lampione insegna palazzo cono semaforo stellina pianeta satellite anello cristalloneon gomme freccia arco capitello statua anfora braciere rampicante isolotto faro lampara boa canne pontile relitto vagone segnale respingente gru balla abete baita funivia bandierina spuntone'.split(' ');
  for (const k of want) { assert.ok(SCENERY_KINDS.includes(k), k); const s = art.scenery(k); sprite(s, k, 300); assert.ok(s.w < 250 && s.h < 230, `${k}: tocca il riquadro`); }
});
test('ostacoli, effetti, aliante, razzo, palloncino', () => {
  for (const k of ['mucca', 'granchio', 'pressa', 'pipistrello', 'palladineve', 'fiammata', 'auto', 'asteroide', 'masso', 'medusa', 'carrellino', 'slitta']) for (const rel of [undefined, 0, 1.2, -3, 9]) for (const t of [0, 0.3]) { const s = art.hazard(k, t, rel); sprite(s, k, 300); assert.ok(s.w < 190 && s.h < 220, `${k}: tagliato`); }
  for (const n of ['scintilla1', 'scintilla2', 'scintilla3', 'polvere', 'fumo', 'fiamma', 'stella', 'schizzo', 'esplosione', 'fulmine', 'vento', 'nota', 'inchiostro', 'luccichio', 'brillio', 'allarme', 'sudore']) { assert.ok(FX_NAMES.includes(n)); const l = art.fx(n); assert.ok(l.length > 1); l.forEach((s, i) => sprite(s, `${n}${i}`, 1)); }
  // Due gocce vicine o alla stessa altezza da lontano sembrano farfalle: stanno staccate e sfalsate, e non toccano i bordi.
  for (const f of art.fx('sudore')) {
    const top = (from, to) => { for (let y = 0; y < f.h; y++) for (let x = from; x < to; x++) if (f.px[y * f.w + x]) return y; return -1; }, mid = f.w / 2;
    assert.equal(top(mid - 4, mid + 4), -1, 'sudore: in mezzo c\'è la testa'); assert.ok(Math.abs(top(0, mid) - top(mid, f.w)) >= 3, 'sudore: gocce alla pari'); assert.equal(border(f), 0, 'sudore: tagliato');
  }
  for (const c of CHARACTERS) for (const l of [art.glider(c.id), art.rocket(c.id), art.rocket(c.id, { hat: 'wizard', eyes: 'star', shiny: true })]) { assert.equal(l.length, 24); l.forEach((s) => sprite(s, c.id, 100)); assert.ok(l[0].w < 176 && l[0].h < 160); }
  sprite(art.balloon('#ff0000'), 'palloncino', 100);
});
test('suoli e pareti', () => {
  for (const th of THEMES) {
    const g = art.ground(th), cols = new Set();
    for (const s of Object.values(SURF)) { const px = g.mats[s]; assert.equal(px?.length, 4096, `${th}/${s}`); for (const c of px) { assert.equal(c >>> 24, 255); cols.add(c); } }
    assert.ok(cols.size <= 80, `${th}: ${cols.size} colori`);
    for (const f of g.matsVoid) assert.ok([64 * 64, 256 * 256].includes(f.length));
    assert.equal(g.kerb.length, 2); for (const c of [g.line, g.edgeLine, g.fog, ...g.kerb]) assert.match(c, /^#[0-9a-f]{6}$/);
  }
  for (const w of ['barrier', 'fence', 'rock', 'neon', 'ice', 'wood', 'gate', 'roadblock']) sane(art.wall(w), w, 500);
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
  for (const id of ['peperoncino', 'saetta', 'bussola', 'altra']) for (const r of [1, 2, 3, 4]) sane(cupBmp(id, r), id, 500);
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

test('aura: solo Epica e Leggendaria segnano gli sprite, e nei ritratti si vede il loro colore senza toccare il muso', async () => {
  const { buildKart, kartTurn } = await import('../../client/art/karts.js'), { portraitBmp } = await import('../../client/art/extras.js'), { TONES } = await import('../../client/render/aura.js');
  for (const rarity of [0, 2, 3, 4]) {
    const k = buildKart(IO, 'classico', null, { rarity }), want = rarity >= 3 ? rarity : undefined;
    for (const sp of [...k.frames, ...k.lean.l, ...k.lean.r, kartTurn(ALTRO, 'moto', { rarity })(5)]) assert.equal(sp.aura, want);
    for (const size of [36, 32, 24, 16]) {
      const { px } = portraitBmp(IO, size, { rarity }), n = px.filter((c) => c === TONES[rarity]?.[1]).length;
      if (want) assert.ok(n >= 10, `rarità ${rarity} a ${size}: ${n}`);
    }
  }
  assert.deepEqual(portraitBmp(IO, 11, { rarity: 4 }), portraitBmp(IO, 11, {}), 'sulla mappa piccola niente');
});

test('le tane dei boss: una sagoma ciascuna, i tre stati diversi, nell\'ingombro che lascia posto al cartellino', () => {
  const states = [{ open: false, won: false, state: 'shut' }, { open: true, won: false, state: 'todo' }, { open: true, won: true, state: 'done' }], shapes = new Set();
  for (const { id, land } of RIVALS) {
    if (!land) continue;
    const [shut, open, won] = states.map((s) => art.gate({ kind: 'rivale', id, color: '#ff7a6a', ...s }));
    for (const s of [shut, open, won]) { sprite(s, id, 20000); assert.ok(s.w / s.ppu <= TANA && s.ay / s.ppu <= 130, `${id}: ${s.w / s.ppu} per ${s.ay / s.ppu}`); }
    assert.equal(new Set([shut, open, won].map((s) => s.px.join())).size, 3, `${id}: stati uguali`);
    shapes.add([...shut.px].map((c) => +!!c).join(''));
  }
  assert.equal(shapes.size, LANDS.length);
});
