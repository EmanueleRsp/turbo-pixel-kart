// Ciò che sta sopra a ogni schermata: tendina a scacchi tra una e l'altra, avvisi brevi.
import { C, W, H, chip, rect, ease } from './kit.js';

const S = 30, COLS = Math.ceil(W / S), ROWS = Math.ceil(H / S);
const OUT = 0.24, IN = 0.26;

export function createTransition() {
  let phase = null, t = 0, action = null;
  function cells(ctx, k) {
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      // Le caselle si aprono in diagonale, come una bandiera che si srotola.
      const s = Math.round(Math.min(1, Math.max(0, k * 2.2 - ((c + r) / (COLS + ROWS)) * 1.2)) * (S + 1));
      if (s > 0) rect(ctx, c * S + (S - s) / 2, r * S + (S - s) / 2, s, s, (c + r) & 1 ? C.ink : C.night);
    }
  }
  return {
    get blocking() { return phase === 'out'; },
    get busy() { return !!phase; },
    start(fn, instant = false) {
      if (phase === 'out') { action = fn; return; }   // vince l'ultima richiesta
      action = fn; t = 0; phase = 'out';
      if (instant) { fn(); action = null; phase = 'in'; }
    },
    update(dt) {
      if (!phase) return;
      t += dt;
      if (phase === 'out' && t >= OUT) { const fn = action; action = null; phase = 'in'; t = 0; fn(); }
      else if (phase === 'in' && t >= IN) phase = null;
    },
    draw(ctx) { if (phase) cells(ctx, phase === 'out' ? t / OUT : 1 - t / IN); },
  };
}

export function createToasts({ art }) {
  let list = [];
  return {
    show(text) { list = [...list.filter((m) => m.text !== text), { text, t: 0 }].slice(-3); },
    draw(ctx, dt) {
      // In basso, sulla riga dei tasti: in alto coprirebbero la prima voce dei menu e i tempi dell'arrivo.
      list.forEach((m, i) => {
        m.t += dt;
        const k = ease.out(m.t / 0.2) * (1 - ease.out((m.t - 2.6) / 0.25)), w = Math.ceil(art.measure(m.text, { font: 'small' })) + 22;
        const y = Math.round(H + 2 - 21 * k) - (list.length - 1 - i) * 20, x = Math.round((W - w) / 2);
        chip(ctx, x - 1, y - 1, w + 2, 19, C.ink, 3); chip(ctx, x, y, w, 17, C.cream, 2);
        art.text(ctx, m.text, W / 2, y + 5, { color: C.ink, shadow: null, align: 'center', font: 'small' });
      });
      list = list.filter((m) => m.t < 2.9);
    },
  };
}
