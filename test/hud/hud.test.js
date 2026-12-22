import '../audio/loader.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { openPage } from '../audio/browser.mjs';
const { layoutFor, rankPaint, colorOf } = await import('../../client/ui/hud/layout.js');
const { threatDirection } = await import('../../client/ui/hud/effects.js');
const { raceTicks, lapsOf } = await import('../../client/ui/hud/widgets.js');
const { CHARACTERS } = await import('/shared/constants.js');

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

const STATES = ['gara', 'conto', 'via', 'roulette', 'giro', 'ultimo', 'contro', 'inchiostro', 'dischi', 'dischi&b=1', 'arrivo', 'arrivo&rank=9', 'prova', 'prova&via=1', 'battaglia', 'battfuori', 'due', 'duearrivo', 'duerosso', 'quarti'];
test('ogni stato si disegna senza errori e costa meno di 4 ms', { timeout: 120000 }, async (t) => {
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
