// Cornice comune delle schermate: striscione in testa, tasto indietro, aiuto dei tasti in basso, righe di valori.
import { C, W, H, rect, chip, kerb, plate, checker, slider } from './kit.js';
import { keyName } from '../game/keymap.js';
import { padInk, padCap, isSymbol, drawSymbol, drawCross } from './pad-art.js';

const GLYPHS = {
  keyboard: { ok: ['Invio'], back: ['Esc'], move: ['↑', '↓'], side: ['←', '→'], arrows: ['←', '↑', '↓', '→'], pause: ['P'], full: ['F'] },
  pad: { ok: ['A'], back: ['B'], move: ['croce:y'], side: ['croce:x'], arrows: ['croce:'], pause: ['Start'], full: null },
};

export const capWidth = (art, label) => (isSymbol(label) ? 13 : Math.max(11, Math.ceil(art.measure(label, { font: 'small' })) + 6));

/** Tastino con la sua scritta; ritorna la larghezza occupata. */
export function keycap(ctx, art, label, x, y, { color = C.cream, ink = C.ink } = {}) {
  const w = capWidth(art, label);
  chip(ctx, x, y, w, 12, C.ink, 1);
  chip(ctx, x, y, w, 11, C.lilac, 1);
  chip(ctx, x, y, w, 9, color, 1);
  if (isSymbol(label)) drawSymbol(ctx, label, x + 3, y + 1, ink);
  else art.text(ctx, label, x + w / 2 + 0.5, y + 1, { color: ink, shadow: null, align: 'center', font: 'small' });
  return w;
}

export function createChrome(app) {
  const { art, input } = app;
  let shown = 0;

  return {
    /** `nav` riceve la zona del tasto indietro. */
    header(ctx, nav, title, { accent = C.yellow, sub = '', back = true, t = 0 } = {}) {
      rect(ctx, 0, 0, W, 5, C.ink);
      kerb(ctx, 0, 0, W, 4, t * 14, accent, C.cream);
      let x = 8;
      if (back) {
        const hot = nav.zone('back', 8, 9, 22, 18, { chrome: true }), p = input.pointer();
        const over = hot || (input.device === 'mouse' && p.x >= 8 && p.x < 30 && p.y >= 9 && p.y < 27);
        plate(ctx, 8, 9, 22, 17, { sel: over, screws: false });
        art.text(ctx, '←', 19, 13, { color: over ? C.ink : C.cream, shadow: null, align: 'center', font: 'small' });
        x = 36;
      }
      const w = Math.ceil(art.measure(title, { font: 'big' })) + 16;
      chip(ctx, x + 2, 12, w, 17, 'rgba(12,8,28,.55)', 2);
      chip(ctx, x - 1, 8, w + 2, 19, C.ink, 3);
      chip(ctx, x, 9, w, 17, accent, 2);
      checker(ctx, x + w + 2, 9, 16, 16, 4, C.ink, C.cream);
      rect(ctx, x + w + 1, 8, 1, 18, C.ink); rect(ctx, x + w + 18, 8, 1, 18, C.ink);
      art.text(ctx, title, x + 8, 12, { color: C.ink, shadow: null, font: 'big' });
      if (sub) {
        const sw = Math.ceil(art.measure(sub, { font: 'small' })) + 12;
        chip(ctx, W - sw - 8, 10, sw, 15, C.ink, 2);
        art.text(ctx, sub, W - 14, 14, { color: C.cream, shadow: null, align: 'right', font: 'small' });
      }
    },

    /** `hints`: [[glifo, testo], ...]; col tocco non servono e la barra sparisce. */
    footer(ctx, hints) {
      const touch = input.device === 'touch';
      shown += ((touch ? 0 : 1) - shown) * 0.3;
      if (shown < 0.05) return;
      const y = Math.round(H - 16 * shown), set = GLYPHS[input.device === 'pad' ? 'pad' : 'keyboard'];
      rect(ctx, 0, y, W, 16, C.ink); rect(ctx, 0, y, W, 1, C.violet);
      let x = 8;
      for (const [glyph, label] of hints) {
        const caps = GLYPHS.keyboard[glyph] ? set[glyph] : [glyph];
        if (!caps) continue;
        for (const c of caps) {
          if (c.startsWith('croce:')) { x += drawCross(ctx, x, y + 3, c.slice(6)) + 1; continue; }
          const pad = input.device === 'pad' && padInk(c, input.padKind);
          x += keycap(ctx, art, input.device === 'pad' ? padCap(c, input.padKind) : c, x, y + 3, pad ? { color: pad } : {}) + 1;
        }
        x += 3;
        x += art.text(ctx, label, x, y + 5, { color: C.sand, shadow: null, font: 'small' }) + 11;
      }
    },

    /** Riga «etichetta  ‹ valore ›» su targa. Il chiamante gestisce left/right. */
    row(ctx, nav, id, label, value, x, y, w, { off = false, slide = null, h = 20, valueW = 96, to = null } = {}) {
      const mid = x + w - valueW / 2 - 6, sel = nav.zone(id, x, y, w, h, { adjust: mid, off, to }), dx = sel ? 3 : 0;
      plate(ctx, x + dx, y, w, h, { sel, off });
      const ink = sel ? C.ink : off ? C.grey : C.cream, ty = y + Math.floor(h / 2) - 5;
      art.text(ctx, label, x + 12 + dx, ty + 1, { color: ink, shadow: null, font: 'small' });
      if (slide !== null) slider(ctx, Math.round(mid - 40) + dx, y + 2, 80, slide, sel);
      else {
        art.text(ctx, value, mid + dx, ty + 1, { color: ink, shadow: null, align: 'center', font: 'small' });
        if (!off) {
          const n = sel ? Math.round(Math.abs(Math.sin(performance.now() / 180)) * 2) : 0;
          art.text(ctx, '←', mid - valueW / 2 + dx - n, ty + 1, { color: sel ? C.wine : C.lilac, shadow: null, font: 'small' });
          art.text(ctx, '→', mid + valueW / 2 + dx + n, ty + 1, { color: sel ? C.wine : C.lilac, shadow: null, align: 'right', font: 'small' });
        }
      }
      return sel;
    },

    /** Pulsante su targa con scritta centrata. */
    button(ctx, nav, id, label, x, y, w, h, { color = null, off = false, font = 'small', to = null } = {}) {
      const sel = nav.zone(id, x, y, w, h, { off, to });
      plate(ctx, x, sel ? y - 1 : y, w, h, { sel, off, ...(color && !sel ? { fill: color, light: C.cream, shade: C.ink } : {}) });
      art.text(ctx, label, x + w / 2, y + Math.floor(h / 2) - (font === 'big' ? 7 : 5) + (sel ? 0 : 1), { color: sel || color ? C.ink : off ? C.grey : C.cream, shadow: null, align: 'center', font });
      return sel;
    },

    keyLabel: (player, action) => (input.keys[player][action] || []).slice(0, 1).map(keyName).join('') || '--',
  };
}

export function sliderFromPointer(ev, mid) { return Math.round(Math.min(1, Math.max(0, (ev.px - (mid - 40)) / 80)) * 10) / 10; }
