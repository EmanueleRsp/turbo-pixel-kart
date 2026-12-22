// Pezzi di interfaccia della stanza: nome scritto con un vero campo di testo, latenza, codice QR, finestrella di conferma.
import { SCREEN } from '/shared/constants.js';
import { LIMITS, cleanName } from '/shared/net/protocol.js';
import { C, W, H, rect, chip, plate, board, kerb, wrapText } from '../ui/kit.js';
import { drawVeil } from '../ui/scenery.js';
import { createFocus } from '../ui/focus.js';
import { qrMatrix } from './qr.js';

/**
 * Campo del nome: un <input> vero e trasparente sopra il riquadro disegnato. Così accenti, tastiere dei telefoni, copia e
 * incolla e metodi di scrittura funzionano da soli; il testo e il cursore li disegna il canvas.
 */
export function createNameField({ onChange, onDone }) {
  const el = document.createElement('input');
  Object.assign(el, { type: 'text', maxLength: LIMITS.name, autocomplete: 'off', spellcheck: false, enterKeyHint: 'done' });
  el.setAttribute('autocapitalize', 'words');
  el.setAttribute('aria-label', 'Il tuo nome');
  // 16px: sotto questa misura Safari su iPhone ingrandisce la pagina quando si tocca il campo.
  el.style.cssText = 'position:fixed;opacity:0;border:0;padding:0;margin:0;font-size:16px;background:transparent;color:transparent;display:none;z-index:5;touch-action:manipulation;user-select:text;-webkit-user-select:text';
  document.body.appendChild(el);
  let area = '';
  const stop = (e) => e.stopPropagation();
  el.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.isComposing) return;
    if (e.key === 'Enter' || e.key === 'Escape' || e.key === 'Tab' || e.key === 'ArrowDown') { e.preventDefault(); el.blur(); onDone(e.key); }
  });
  el.addEventListener('keyup', stop);
  el.addEventListener('input', () => onChange(el.value));
  el.addEventListener('blur', () => { el.value = cleanName(el.value); onChange(el.value); });

  return {
    get focused() { return document.activeElement === el; },
    get value() { return el.value; },
    set value(v) { el.value = v; },
    get caret() { return el.selectionStart ?? el.value.length; },
    focus() { el.focus({ preventScroll: true }); el.setSelectionRange(el.value.length, el.value.length); },
    /** Tiene il campo sopra il riquadro logico (x, y, w, h) del canvas. */
    place(canvas, x, y, w, h) {
      const r = canvas.getBoundingClientRect(), kx = r.width / SCREEN.W, ky = r.height / SCREEN.H;
      const key = [r.left + x * kx, r.top + y * ky, w * kx, h * ky].map((v) => `${Math.round(v)}px`).join(' ');
      if (key === area) return;
      area = key;
      const [left, top, width, height] = key.split(' ');
      Object.assign(el.style, { left, top, width, height, display: 'block' });
    },
    hide() { if (!area) return; area = ''; el.style.display = 'none'; el.blur(); },
  };
}

/** Tacche del segnale: quattro sotto i 40 ms, una oltre i 200. */
export function drawSignal(ctx, x, y, ping) {
  const n = ping < 0 ? 0 : ping < 40 ? 4 : ping < 90 ? 3 : ping < 200 ? 2 : 1, color = n >= 3 ? C.green : n === 2 ? C.yellow : C.red;
  for (let i = 0; i < 4; i++) rect(ctx, x + i * 3, y + 6 - i * 2, 2, 3 + i * 2, i < n ? color : C.violet);
}

export function drawCrown(ctx, x, y, color = C.yellow) {
  ['#...#...#', '##.###.##', '#########', '#########', '.#######.'].forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] === '#') rect(ctx, x + i, y + j, 1, 1, color); });
}
export function drawTick(ctx, x, y, color = C.green) {
  ['......##', '.....##.', '#...##..', '##.##...', '.###....', '..#.....'].forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] === '#') rect(ctx, x + i, y + j, 1, 1, color); });
}
export function drawEye(ctx, x, y, color = C.lilac) {
  ['..#####..', '.#..#..#.', '#..###..#', '.#..#..#.', '..#####..'].forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] === '#') rect(ctx, x + i, y + j, 1, 1, color); });
}

const codes = new Map();
/** Codice QR con margine; restituisce il lato in pixel, 0 se il testo non ci sta. */
export function drawQr(ctx, text, x, y, size = 2) {
  if (!codes.has(text)) codes.set(text, qrMatrix(text));
  const m = codes.get(text);
  if (!m) return 0;
  const side = (m.length + 6) * size;
  rect(ctx, x, y, side, side, '#ffffff');
  m.forEach((row, r) => row.forEach((v, c) => { if (v) rect(ctx, x + (c + 3) * size, y + (r + 3) * size, size, size, '#150f2b'); }));
  return side;
}

/** Finestrella con una domanda e due pulsanti. */
export function createDialog({ art, input, audio, chrome }) {
  const nav = createFocus({ input, audio });
  let d = null;
  return {
    get open() { return !!d; },
    ask({ title, text, yes, no = 'Annulla', onYes, danger = false }) { d = { title, text, yes, no, onYes, danger }; nav.sel = danger ? 'no' : 'yes'; },
    close() { d = null; },
    update() {
      const ev = nav.update();
      if (!ev) return;
      const cur = d;
      if (ev.type === 'back' || (ev.type === 'ok' && ev.id === 'no')) d = null;
      else if (ev.type === 'ok' && ev.id === 'yes') { d = null; cur.onYes(); }
    },
    draw(ctx, t) {
      if (!d) return;
      const lines = wrapText(art, d.text, 250, { font: 'small' }), h = 74 + lines.length * 12, x = 95, w = 290, y = Math.round((H - h) / 2);
      drawVeil(ctx, 0.35);
      nav.begin();
      board(ctx, x, y, w, h, { alpha: 1 });
      kerb(ctx, x + 4, y + 2, w - 8, 4, t * 14, d.danger ? C.red : C.yellow, C.cream);
      art.text(ctx, d.title, W / 2, y + 13, { color: d.danger ? C.pink : C.yellow, shadow: null, align: 'center', font: 'big' });
      lines.forEach((l, i) => art.text(ctx, l, W / 2, y + 33 + i * 12, { color: C.cream, shadow: null, align: 'center', font: 'small' }));
      chrome.button(ctx, nav, 'no', d.no, x + 14, y + h - 30, 126, 20);
      chrome.button(ctx, nav, 'yes', d.yes, x + 150, y + h - 30, 126, 20, { color: d.danger ? C.red : C.orange });
      nav.end();
    },
  };
}

export function drawField(ctx, art, { value, x, y, w, h, sel, focused, caret, t, hint }) {
  plate(ctx, x, y, w, h, { sel: sel || focused, screws: false });
  chip(ctx, x + 4, y + 3, w - 8, h - 8, focused ? C.cream : C.ink, 1);
  const ink = focused ? C.ink : C.cream, tx = x + 10, ty = y + Math.floor(h / 2) - 6;
  if (value) art.text(ctx, value, tx, ty, { color: ink, shadow: null, font: 'big' });
  else art.text(ctx, hint, tx, ty + 2, { color: focused ? C.grey : C.lilac, shadow: null, font: 'small' });
  if (focused && Math.floor(t * 2.5) % 2 === 0) rect(ctx, tx + Math.ceil(art.measure(value.slice(0, caret), { font: 'big' })), ty - 1, 2, 12, C.wine);
}
