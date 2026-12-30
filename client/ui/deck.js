// Il mazzo di schede: una figura, un titolo, due o tre righe; si gira con le frecce, col mouse o scorrendo col dito.
// Lo usano le novità (news.js) e il «?» delle schermate (help.js). Contratto: docs/CONTRATTI.md.
import { C, W, rect, chip, board, checker, ease } from './kit.js';
import { createFocus } from './focus.js';
import { drawFigure } from './news-art.js';
import { drawRich, richLines } from './keys-text.js';

const X = 38, Y = 8, BW = 404, BH = 242, FIG = { x: X + 6, y: Y + 25, w: BW - 12, h: 122 };
const SWIPE = 30, SLIDE = 0.22;
/** Spazio del testo di una scheda. */
export const CARD = Object.freeze({ w: FIG.w - 24, lines: 3, title: FIG.w - 12 });

/** `head(gruppo)` → [targhetta, nota accanto]; `again`: il nome di un altro gruppo, per l'aiuto in basso. */
export function createDeck(app, { head, color = C.orange, again = '' }) {
  const { art, input, audio, chrome } = app;
  const nav = createFocus({ input, audio });
  const small = { font: 'small', shadow: null };
  let cards = [], i = 0, last = null, dir = 1, t = 0, since = 0, first = false, done = () => {}, from = null, go = 'Fine';

  function close() { audio.sfx('menuBack'); done(); }
  /** Si va alla scheda `n`; oltre l'ultima si chiude, prima della prima si resta. */
  function to(n) {
    if (n >= cards.length) { audio.sfx('menuOk'); done(); return; }
    if (n < 0 || n === i) return;
    dir = Math.sign(n - i); last = i; i = n; since = 0; audio.sfx('menuMove');
  }
  const starts = () => cards.flatMap((c, k) => (k === 0 || cards[k - 1].of !== c.of ? [k] : []));
  /** Al gruppo prima o dopo, dalla sua prima scheda. */
  function jump(d) { const s = starts(), at = s.findLastIndex((k) => k <= i); if (s[at + d] !== undefined) to(s[at + d]); }

  function drawCard(ctx, card, dx) {
    ctx.save(); ctx.beginPath(); ctx.rect(FIG.x, FIG.y, FIG.w, 184); ctx.clip();
    drawFigure(ctx, art, card.figure, FIG.x + dx, FIG.y, FIG.w, FIG.h, t);
    rect(ctx, FIG.x + dx, FIG.y + FIG.h, FIG.w, 1, C.ink);
    art.text(ctx, card.title, W / 2 + dx, FIG.y + FIG.h + 10, { color: C.yellow, shadow: C.ink, align: 'center', font: 'big' });
    drawRich(ctx, art, richLines(art, input, card.text, CARD.w).slice(0, CARD.lines), W / 2 + dx, FIG.y + FIG.h + 31, { pitch: 12, center: true });
    ctx.restore();
  }

  return {
    get index() { return i; }, get count() { return cards.length; },
    skip: () => done(), close,
    /** `groups`: [{cards: [{figure, title, text}], …}]; `first`: si può saltare, e l'ultimo pulsante dice `go`; `next()`: che cosa fare chiudendo. */
    show(groups, { first: f = false, go: label = 'Fine', next }) {
      cards = groups.flatMap((n) => n.cards.map((c, k) => ({ ...c, k, n: n.cards.length, of: n })));
      i = 0; last = null; t = 0; since = 1; first = f; go = label; done = next; from = null;
    },
    update(dt) {
      t += dt; since += dt;
      const m = input.menu(), p = input.pointer();
      // Il dito, o il mouse tenuto, che scorre di lato gira la scheda.
      if (p.down && from === null) from = p.x;
      else if (!p.down && from !== null) { const d = p.x - from; from = null; if (Math.abs(d) > SWIPE) { to(d < 0 ? Math.min(i + 1, cards.length - 1) : i - 1); return; } }
      if (p.wheel) { to(p.wheel > 0 ? Math.min(i + 1, cards.length - 1) : i - 1); return; }
      const ev = nav.update({ ...m, back: false, ok: false, up: false, down: false, left: false, right: false });
      if (ev?.type === 'back' || m.back) { if (ev?.type === 'back') done(); else close(); return; }
      if (ev?.type === 'ok') {
        if (ev.id === 'next') to(i + 1); else if (ev.id === 'prev') to(i - 1); else if (ev.id === 'skip') done(); else to(+ev.id.slice(2));
        return;
      }
      if (m.ok) to(i + 1);
      else if (m.right) { if (i < cards.length - 1) to(i + 1); }
      else if (m.left) to(i - 1);
      else if (m.down) jump(1);
      else if (m.up) jump(-1);
    },
    draw(ctx) {
      nav.begin();
      const card = cards[i], end = i === cards.length - 1, many = starts().length > 1, inn = Math.round((1 - ease.out(t / 0.3)) * 40);
      ctx.save(); ctx.translate(0, inn);
      board(ctx, X, Y, BW, BH, { alpha: 1 });
      const [name, note] = head(card.of), hw = Math.ceil(art.measure(name, { font: 'big' })) + 14;
      chip(ctx, X + 6, Y + 4, hw, 17, color, 2); checker(ctx, X + hw + 8, Y + 4, 16, 16, 4, C.ink, C.cream);
      art.text(ctx, name, X + 13, Y + 7, { color: C.ink, shadow: null, font: 'big' });
      if (note) art.text(ctx, note, X + hw + 32, Y + 9, { ...small, color: C.sand });
      const k = ease.out(since / SLIDE);
      if (last !== null && k < 1) drawCard(ctx, cards[last], -Math.round(dir * k * FIG.w));
      drawCard(ctx, card, last !== null ? Math.round(dir * (1 - k) * FIG.w) : 0);

      const by = Y + BH - 26, dots = card.n, gap = 13, dx = Math.round(W / 2 - (dots * gap) / 2), base = i - card.k;
      const button = (id, label, x, w, tint) => {
        const p = input.pointer(), over = input.device === 'mouse' && p.x >= x && p.x < x + w && p.y >= by && p.y < by + 20;
        nav.zone(id, x, by, w, 20, { chrome: true });
        chip(ctx, x - 1, by - 1, w + 2, 20, C.ink, 3); chip(ctx, x, by, w, 18, over ? C.yellow : tint, 2);
        art.text(ctx, label, x + w / 2, by + 5, { ...small, color: over || tint !== C.plum ? C.ink : C.cream, align: 'center' });
      };
      if (!end || !first) button('skip', first ? 'Salta' : 'Chiudi', X + 8, 64, C.plum);
      if (i > 0) button('prev', '←', X + 78, 24, C.plum);
      button('next', end ? go : 'Avanti', X + BW - 80, 72, color);
      for (let n = 0; n < dots; n++) {
        const on = n === card.k;
        nav.zone(`d:${base + n}`, dx + n * gap, by, gap, 20, { chrome: true });
        chip(ctx, dx + n * gap + 2, by + 5, 9, 9, C.ink, 2); chip(ctx, dx + n * gap + 3, by + 6, 7, 7, on ? C.yellow : C.violet, 1);
      }
      ctx.restore();
      chrome.footer(ctx, [['side', 'Scorri'], ['ok', 'Avanti'], ...(many ? [['move', again]] : []), ['back', first ? 'Salta' : 'Chiudi']]);
      nav.end();
    },
  };
}
