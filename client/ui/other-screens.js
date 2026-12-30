// Le finestre degli altri schermi viste da qui: palco, comandi e i cartelli che dicono che cosa fare con ciascuna.
import { C, W, H, board, rect } from './kit.js';
import { createStage } from './stage.js';

const HINTS = {
  tasto: ['Premi un tasto o clicca qui', 'per riempire questo schermo'],
  trascina: ['Trascina questa finestra sull\'altro schermo,', 'poi premi un tasto o clicca qui'],
};

/** Prepara una finestra appena aperta: si disegna su `ctx` e i suoi tasti valgono come quelli della principale. */
export function mountScreen(win, { input, options }) {
  const $ = (id) => win.document.getElementById(id), canvas = $('gioco'), ctx = canvas.getContext('2d', { alpha: false });
  ctx.imageSmoothingEnabled = false;
  const stage = createStage({ stage: $('palco'), canvas, bands: $('bande'), win, onLayout: () => input.layoutChanged() });
  stage.configure(options);
  return { ctx, stage, close: input.attach(win, canvas) };
}

function card(ctx, art, lines, accent) {
  const w = Math.ceil(Math.max(...lines.map((l) => art.measure(l, { font: 'small' })))) + 32, h = 18 + lines.length * 13, x = Math.round((W - w) / 2), y = Math.round((H - h) / 2);
  board(ctx, x, y, w, h, { accent, alpha: 1 });
  lines.forEach((l, i) => art.text(ctx, l, W / 2, y + 11 + i * 13, { color: i ? C.sand : C.white, shadow: null, align: 'center', font: 'small' }));
}
/** Finché la finestra non riempie il suo schermo. `hint`: 'tasto' | 'trascina' | ''. */
export function drawHint(ctx, art, hint) { if (HINTS[hint]) card(ctx, art, HINTS[hint], C.yellow); }

/** La principale non si vede più e con lei si ferma il gioco: lo dice l'altra, che forse le sta sopra. */
export function drawCovered(ctx, art) {
  ctx.globalAlpha = 0.6; rect(ctx, 0, 0, W, H, C.ink); ctx.globalAlpha = 1;
  card(ctx, art, ['Il gioco è fermo: la finestra principale non si vede', 'Se ci sta sopra questa finestra, premi F e spostala sull\'altro schermo'], C.orange);
}
