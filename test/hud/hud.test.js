import '../audio/loader.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { openPage } from '../audio/browser.mjs';
const { layoutFor, rankPaint, colorOf } = await import('../../client/ui/hud/layout.js');
const { threatDirection, rivalBehind, sideOf, drawRivalWarning } = await import('../../client/ui/hud/effects.js');
const { raceTicks, lapsOf } = await import('../../client/ui/hud/widgets.js');
const { CHARACTERS } = await import('/shared/constants.js');
const { C } = await import('../../client/ui/kit.js');

const VIEWS = [{ w: 480, h: 270 }, { w: 480, h: 135 }, { w: 240, h: 135 }];

/** Ingombri nel caso peggiore: posizione a due cifre, quattro righe di colpi, tutti i giri. */
function boxes(L) {
  const out = {
    slots: [L.slots.x, L.slots.y, L.slots.main + 2 + L.slots.sub, L.slots.main],
    rank: [L.rank.x, L.rank.y, L.narrow ? 36 : L.compact ? 54 : 86, L.rank.h + 2],
    chips: [L.chips.x, L.chips.y, (L.compact ? 22 : 0) + 34 + 4 + 42, L.chips.h],
    time: [L.time.x - 76, L.time.y, 76, L.time.h],
    feed: [L.feed.x - 66, L.feed.y, 66, L.feed.rows * (L.feed.icon + 4)],
    map: [L.map.x, L.map.y, L.map.size, L.map.size],
  };
  if (L.board) out.board = L.board.row ? [L.board.x, L.board.y, L.board.row * 12, L.board.row] : [L.board.x, L.board.y, 54, L.board.bottom - L.board.y];
  return out;
}
test('nessun pezzo fisso si sovrappone o esce dalla vista', () => {
  for (const v of VIEWS) for (const touch of [false, true]) {
    if (touch && v.h < 200) continue;
    const list = Object.entries(boxes(layoutFor(v, { touch })));
    list.forEach(([na, a], i) => {
      assert.ok(a[0] >= 0 && a[1] >= 0 && a[0] + a[2] <= v.w && a[1] + a[3] <= v.h, `${na} esce da ${v.w}×${v.h}`);
      for (const [nb, b] of list.slice(i + 1)) {
        assert.ok(a[0] + a[2] <= b[0] || b[0] + b[2] <= a[0] || a[1] + a[3] <= b[1] || b[1] + b[3] <= a[1], `${na} e ${nb} si toccano in ${v.w}×${v.h}${touch ? ' tocco' : ''}`);
      }
    });
  }
});

test('col tocco la classifica sta fuori dalla zona della leva', () => {
  const { board } = layoutFor({ w: 480, h: 270 }, { touch: true });
  assert.ok(board.y + board.row < 178 - 30 - 60, 'la fila resta in alto'); assert.ok(board.x + board.row * 12 < 240 - 14);
});

test('a schermo diviso la posizione sta sul cielo, sopra ai kart', () => {
  for (const v of VIEWS.slice(1)) { const { rank } = layoutFor(v); assert.ok(rank.y + rank.h <= v.h * 0.36, `${v.w}×${v.h}`); }
});

test('lato del disco in arrivo', () => {
  const kart = { idx: 1, x: 0, y: 0, ang: Math.PI / 2 };          // guarda in basso: destra = −x
  const at = (x, y, o = {}) => threatDirection(kart, [{ type: 'cacciatore', x, y, target: 1, owner: 3, ...o }], 'cacciatore');
  assert.ok(at(-100, 0).side > 0.9); assert.ok(at(100, 0).side < -0.9);
  assert.ok(at(0, -100).front < -0.9);
  assert.equal(at(0, -100, { target: 4 }).dist, null, 'quello diretto ad altri non conta');
  assert.equal(threatDirection(kart, [], 'corona').dist, null);
});

test('rivale alle spalle: solo per chi è preso di mira, dalla sua parte, senza parole; con meno movimento sta fermo', () => {
  const me = { idx: 1, x: 0, y: 0, ang: 0, prog: 500 }, at = (x, y, o = {}, duel = {}) => ({ idx: 0, char: CHARACTERS[0].id, x, y, prog: 500 + x, duel: { cueT: 30, foe: 1, ...duel }, ...o });
  assert.ok(rivalBehind(me, [me, at(-90, 0)]));
  for (const k of [at(90, 0), at(-90, 0, {}, { cueT: 0 }), at(-90, 0, {}, { foe: 2 }), at(-90, 0, { duel: undefined })]) assert.equal(rivalBehind(me, [me, k]), null, 'davanti, senza preavviso, diretto ad altri o senza mosse: niente');
  // Partita la mossa il pericolo c'è ancora: chi vedesse sparire il simbolo lo crederebbe finito un attimo prima del colpo.
  const gone = { cueT: 0, runT: 40, size: 1 };
  assert.ok(rivalBehind(me, [me, at(-90, 0, {}, { ...gone, move: 'back' })]), 'la carica è partita'); assert.ok(rivalBehind(me, [me, at(-90, 0, {}, { ...gone, move: 'front', size: 1.75 })]), 'gonfio, e superato da poco');
  assert.equal(rivalBehind(me, [me, at(-90, 0, {}, { ...gone, move: 'front' })]), null, 'ciò che si lascia dietro non raggiunge chi è davanti'); assert.equal(rivalBehind(me, [me, at(90, 0, {}, { ...gone, move: 'back' })]), null, 'mi ha passato');
  // Finita la mossa, ciò che ha tirato può essere ancora per strada.
  const idle = at(-400, 0, {}, { cueT: 0, runT: 0, size: 1 }), shot1 = { owner: 0, x: -200, y: 0, vx: 600, vy: 0 }, run = { ...me, vx: 400, vy: 0 };
  assert.ok(rivalBehind(run, [run, idle], [shot1]), 'sta arrivando');
  for (const more of [{ vx: 300 }, { x: 60 }, { owner: 2 }, { dead: true }]) assert.equal(rivalBehind(run, [run, idle], [{ ...shot1, ...more }]), null, JSON.stringify(more));
  assert.deepEqual([-0.9, -0.1, 0.1, 0.9].map((s) => sideOf(s)), [-1, 0, 0, 1]); assert.equal(sideOf(0.28, 1), 1, 'non salta avanti e indietro sulla soglia'); assert.equal(sideOf(0.28, 0), 0);

  const art = { portrait: () => 'ritratto', text() { assert.fail('nessuna scritta'); } };
  /** Tutto ciò che si disegna in un momento, e dove sta il ritratto. */
  const shot = (L, y, { time = 0, calm = false, disc = null, duel = {} } = {}) => {
    const out = { ops: [], x: 0, box: [1e9, 1e9, -1e9, -1e9] }, ctx = { fillStyle: '', fillRect(...r) { out.ops.push([ctx.fillStyle, ...r]); const [a, b, w, h] = r, q = out.box; out.box = [Math.min(q[0], a), Math.min(q[1], b), Math.max(q[2], a + w), Math.max(q[3], b + h)]; }, drawImage(i, x, _, w) { assert.equal(i, 'ritratto'); out.x = x + w / 2; } };
    drawRivalWarning(ctx, art, L, { rivalAt: 0 }, me, at(-90, y, {}, duel), time, calm, disc);
    return out;
  };
  for (const v of VIEWS) {
    const L = layoutFor(v), at = `${v.w}×${v.h}`, [left, mid, right] = [-70, 0, 70].map((y) => shot(L, y)), hits = ([a, b, w, h], q) => q[0] < a + w && a < q[2] && q[1] < b + h && b < q[3];
    assert.ok(left.x < v.w * 0.35 && mid.x === v.w / 2 && right.x > v.w * 0.65, `${at}: sinistra, centro e destra`);
    for (const s of [left, mid, right]) { assert.ok(s.box[1] > v.h * 0.55 && s.box[3] <= v.h, `${at}: in basso`); for (const name of ['map', 'rank', 'chips']) assert.ok(!hits(boxes(L)[name], s.box), `${at}: sopra a ${name}`); }
    for (const y of [-70, 0, 70]) for (const disc of [left.x, mid.x, right.x]) assert.ok(Math.abs(shot(L, y, { disc }).x - disc) >= 24, `${at}: accanto al disco, non sopra`);
    const times = [0, 0.03, 0.06, 0.12, 0.17, 0.3], looks = (calm, duel) => new Set(times.map((time) => JSON.stringify(shot(L, 0, { time, calm, duel }).ops.filter(([color]) => color === C.yellow)))).size;
    assert.ok(looks(false) > 1 && looks(true) === 1, `${at}: lampeggia, o sta fermo con meno movimento`);
    const run = { cueT: 0, runT: 40, move: 'back' }; assert.ok(looks(true, run) === 1 && looks(false, run) === 1 && shot(L, 0, { calm: true, duel: run }).ops.some(([color]) => color === C.yellow), `${at}: partita la mossa resta acceso`);
  }
});

test('tempo di gara dal via, fermo all’arrivo; giri anche senza stato', () => {
  const race = { goTick: 240 };
  assert.equal(raceTicks({}, { tick: 480, phase: 'racing', race }), 240);
  assert.equal(raceTicks({ finished: true, finishTick: 430 }, { tick: 900, phase: 'racing', race }), 190);
  assert.equal(raceTicks({}, { tick: 50, phase: 'countdown', race }), 0);
  assert.deepEqual(lapsOf({ lapTimes: [] }, { laps: [90, 80] }), [90, 80], 'in rete i giri arrivano dagli eventi');
  assert.deepEqual(lapsOf({ lapTimes: [90, 80] }, { laps: [80] }), [90, 80]);
});

test('colori per posizione e per pilota', () => {
  assert.equal(new Set([1, 2, 3, 5, 8, 11].map(rankPaint)).size, 6);
  assert.equal(new Set(CHARACTERS.map((c) => colorOf(c.id))).size, CHARACTERS.length);
});

const STATES = ['gara', 'conto', 'via', 'roulette', 'giro', 'ultimo', 'contro', 'inchiostro', 'dischi', 'dischi&b=1', 'boss', 'boss&lato=1&calma=1', 'dueboss', 'quartiboss&lato=-1', 'arrivo', 'arrivo&rank=9', 'prova', 'prova&via=1', 'battaglia', 'battfuori', 'due', 'duearrivo', 'duerosso', 'quarti', 'cassa', 'cassa&left=40', 'duecassa', 'quarticassa', 'preavviso', 'duepreavviso', 'cambiata&stato=3', 'quarticambiata'];
test('ogni stato si disegna senza errori e costa meno di 4 ms', { timeout: 240000 }, async (t) => {
  const p = await openPage(`/test/hud/demo.html?finta=1&tick=300&s=${STATES[0]}`);
  if (!p) return t.skip('Chromium non disponibile');
  try {
    for (const s of STATES) {
      await p.page.goto(`http://prova.local/test/hud/demo.html?finta=1&cost=1&tick=${s === 'conto' ? 65 : 300}&s=${s}`);
      await p.page.waitForFunction(() => window.pronto, null, { timeout: 30000 });
      const r = await p.page.evaluate(() => {
        const d = document.querySelector('canvas').getContext('2d').getImageData(0, 0, 480, 270).data, set = new Set();
        for (let i = 0; i < d.length; i += 4) set.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]);
        return { colors: set.size, cost: window.costo };
      });
      assert.ok(r.colors > 30, `${s}: quasi vuoto`);
      assert.ok(r.cost < 4, `${s}: ${r.cost} ms`);
    }
    assert.deepEqual(p.errors.filter((e) => !/404/.test(e)), []);
  } finally { await p.close(); }
});

test('le prove nel HUD: che cosa manca, il cronometro fermo e il cartello finale', async () => {
  const { trialOn, trialClock, trialCard } = await import('../../client/ui/hud/trials.js');
  const { trialProps, trialSprites } = await import('../../client/render/trials.js');
  const { createRace } = await import('/shared/sim/race.js');
  const make = (trackId, mode, rules) => { const r = createRace({ trackId, mode, cc: 100, seed: 1, items: false, rules, players: [{ id: 'g1', name: 'A', char: CHARACTERS[0].id, body: 'classico', bot: false }] }); while (r.phase === 'countdown') r.step(); return r; };
  const plain = make('prato', 'race');
  assert.equal(trialOn(plain), null); assert.deepEqual(trialProps(plain), []); assert.equal(trialClock(plain, plain.karts[0]), null); assert.deepEqual(trialSprites(undefined), []);

  const crates = make('prato', 'race', { crates: true }), k = crates.karts[0];
  assert.equal(trialProps(crates).length, crates.track.crates.length);
  Object.assign(k, crates.track.crates[0], { z: 0 }); crates.step();
  assert.equal(trialProps(crates).length, crates.track.crates.length - 1, 'la cassa rotta non si disegna più');
  const before = trialClock(crates, k); crates.step();
  assert.ok(before.stop > 0); assert.equal(trialClock(crates, k).ticks, before.ticks, 'il tempo mostrato sta fermo');

  const gems = make('cortile', 'cristalli', { crystals: { seconds: 1 } });
  assert.ok(trialClock(gems, gems.karts[0]).left > 0);
  while (!gems.isOver()) gems.step();
  const card = trialCard(gems, gems.karts[0], String);
  assert.equal(card.won, false); assert.equal(card.lines[0][1], '0/20');
});

test('sotto al tempo niente copre la mappa, e nella reliquia i tempi sul giro non ci sono', async () => {
  const { drawTime } = await import('../../client/ui/hud/widgets.js');
  const { createRace } = await import('/shared/sim/race.js');
  const player = { id: 'g1', name: 'A', char: CHARACTERS[0].id, body: 'classico', bot: false }, make = (rules) => createRace({ trackId: 'prato', mode: 'race', cc: 100, seed: 1, items: false, rules, players: [player] });
  const relic = make({ crates: true }), plain = make({}), frame = { tick: 900, phase: 'racing' };
  relic.phase = 'racing'; relic.rule.stop = 170;
  for (const touch of [false, true]) for (const race of [relic, plain]) for (const localIdxs of [[0], []]) {
    const L = layoutFor({ w: 480, h: 270 }, { touch }), { map } = L, said = [], hits = [], st = { laps: [], lapsBottom: 0 };
    const ctx = { fillRect(x, y, w, h) { if (x + w > map.x && x < map.x + map.size && y + h > map.y && y < map.y + map.size) hits.push([x, y, w, h]); if (x < 254) hits.push(['pausa', x, y]); }, drawImage(_, x, y) { ctx.fillRect(x, y, 9, 9); } };
    const art = { measure: (s) => s.length * 6, text(_, s) { said.push(s); } };
    globalThis.document = { createElement: () => ({ getContext: () => ({ fillRect() {}, drawImage() {} }) }) };
    try { drawTime(ctx, art, L, { ...race.karts[0], lapTimes: [1900, 1840, 1822] }, frame, race, { localIdxs, ...(race === relic ? { goal: { grade: 1, ticks: 3840 } } : { ghostDelta: -0.4 }) }, st); } finally { delete globalThis.document; }
    const at = `${touch ? 'tocco' : 'tasti'}, ${race === relic ? 'reliquia' : 'gara'}${localIdxs.length ? '' : ', chi guarda'}`;
    assert.deepEqual(hits, [], at);
    assert.deepEqual([said.includes('1:04,0'), said.includes('Fermo 3 s'), said.includes('3')], race === relic ? [true, true, false] : [false, false, !touch || localIdxs.length > 0], `${at}: ${said}`);
  }
});

test('giro concluso e ultimo giro stanno sotto al tempo, a destra e sopra la strada', async () => {
  const { drawLapNote } = await import('../../client/ui/hud/titles.js');
  const { layoutFor } = await import('../../client/ui/hud/layout.js');
  const art = { measure: (s) => s.length * 5, text() {} };
  for (const [w, h] of [[480, 270], [480, 135], [240, 135]]) for (const final of [false, true]) for (const n of [2, 0]) {
    const L = layoutFor({ w, h }), box = { x0: w, x1: 0, y0: h, y1: 0 }, st = { timeBottom: L.time.y + L.time.h + (L.time.laps ? 24 : 0), lapsBottom: 0, lap: { t: 1, n, time: 5840, delta: -60, best: true, final } };
    const ctx = { fillRect(x, y, a, b) { box.x0 = Math.min(box.x0, x); box.x1 = Math.max(box.x1, x + a); box.y0 = Math.min(box.y0, y); box.y1 = Math.max(box.y1, y + b); } };
    drawLapNote(ctx, art, L, st);
    if (!n && !final) { assert.equal(st.lapsBottom, 0, 'senza giri non c\'è niente da dire'); continue; }
    const at = `${w}x${h}${final ? ' ultimo giro' : ''}`;
    assert.ok(box.x0 >= w * 0.38 && box.x1 <= w, `${at}: resta a destra (${box.x0}-${box.x1})`);
    assert.ok(box.y0 >= st.timeBottom && box.y1 <= h * 0.36, `${at}: resta sopra l'orizzonte (${box.y0}-${box.y1})`);
    assert.ok(st.lapsBottom >= box.y1 - 1, `${at}: i colpi scendono sotto`);
  }
});
