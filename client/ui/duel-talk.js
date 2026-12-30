// Battute di un duello: prima della gara sopra il sorvolo della pista, dopo nel riquadro dell'esito.
import { C, W, H, chip, rect, ease, face, wrapText } from './kit.js';
import { padWord } from './pad-art.js';

const SPEED = 46;               // lettere al secondo
const small = (color, align = 'left') => ({ color, shadow: null, align, font: 'small' });

/** Fumetto col ritratto a sinistra. `shown`: quante lettere si vedono. */
export function drawSpeech(ctx, art, who, text, { x, y, w, h, shown = Infinity, accent = C.orange }) {
  const p = h - 10, tx = x + p + 20, lines = wrapText(art, text, w - p - 34, small());
  chip(ctx, x + 3, y + 4, w, h, 'rgba(12,8,28,.5)', 4);
  chip(ctx, x - 1, y - 1, w + 2, h + 2, C.ink, 4); chip(ctx, x, y, w, h, C.cream, 3);
  chip(ctx, x + 3, y + 3, p + 4, h - 6, accent, 3);
  ctx.drawImage(face(art, who, p), x + 5, y + 5, p, p);
  art.text(ctx, who.name, tx, y + 7, small(C.wine));
  let left = shown;
  lines.slice(0, 3).forEach((l, i) => { if (left > 0) art.text(ctx, l.slice(0, left), tx, y + 20 + i * 12, small(C.ink)); left -= l.length + 1; });
}

export function createDuelTalk({ art, input, audio }) {
  let who = null, lines = [], n = 0, t = 0;
  const text = () => lines[n], hold = () => text().length / SPEED + 1.5;
  const next = () => { n++; t = 0; if (n < lines.length) audio.sfx('menuMove', { vol: 0.5 }); };
  return {
    show(rival, before) { who = rival; lines = before; n = 0; t = 0; },
    get done() { return n >= lines.length; },
    /** Conferma: finisce la battuta o passa alla prossima. Pausa: le salta tutte. */
    update(dt, m, p) {
      if (this.done) return;
      t += dt;
      if (m.pause) { n = lines.length; return; }
      if (t > 0.25 && (m.ok || p.pressed)) { if (text().length > t * SPEED) t = text().length / SPEED; else next(); } else if (t > hold()) next();
    },
    draw(ctx) {
      if (this.done) return;
      const h = 62, inn = n ? 1 : ease.out(t / 0.25), y = Math.round(H - 14 - h + (1 - inn) * 90);
      rect(ctx, 0, 0, W, Math.round(16 * inn), C.ink);
      drawSpeech(ctx, art, who, text(), { x: 40, y, w: W - 80, h, shown: Math.floor(t * SPEED) });
      const skip = input.device === 'touch' ? 'Tocca per andare avanti' : input.device === 'pad' ? `${padWord('A', input.padKind)} avanti   Start salta` : 'Invio avanti   Esc salta';
      art.text(ctx, skip, W - 48, y + h - 12, small('#8a6f55', 'right'));
    },
  };
}
