// Pezzi di interfaccia della stanza: nome scritto con un vero campo di testo, latenza, codice QR, finestrella di conferma.
import { SCREEN } from '/shared/constants.js';
import { LIMITS, cleanName } from '/shared/net/protocol.js';
import { C, W, H, rect, chip, plate, board, kerb, wrapText } from '../ui/kit.js';
import { drawVeil } from '../ui/scenery.js';
import { createFocus } from '../ui/focus.js';
import { qrMatrix } from './qr.js';

/**
 * Campo di testo: un <input> vero e trasparente sopra il riquadro disegnato. Così accenti, tastiere dei telefoni, copia e
 * incolla e metodi di scrittura funzionano da soli; il testo e il cursore li disegna il canvas. `clean`: come resta quando si smette di scrivere.
 */
export function createTextField({ onChange, onDone, max, label, clean, mode = 'text', caps = 'none' }) {
  const el = document.createElement('input');
  Object.assign(el, { type: 'text', maxLength: max, inputMode: mode, autocomplete: 'off', spellcheck: false, enterKeyHint: 'done' });
  el.setAttribute('autocapitalize', caps);
  el.setAttribute('aria-label', label);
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
  el.addEventListener('blur', () => { el.value = clean(el.value); onChange(el.value); });

  return {
    get focused() { return document.activeElement === el; },
    get value() { return el.value; },
    set value(v) { el.value = v; },
    get caret() { return el.selectionStart ?? el.value.length; },
    /** Si sta scrivendo e la schermata aspetta. Un dito fuori dal campo invece vale subito: chiude la tastiera e preme ciò che tocca. */
    typing(p) {
      if (document.activeElement !== el) return false;
      if (p.type !== 'touch' || !(p.down || p.pressed)) return true;
      if (p.pressed) el.blur();
      return false;
    },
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

export const createNameField = (on) => createTextField({ ...on, max: LIMITS.name, label: 'Il tuo nome', clean: cleanName, caps: 'words' });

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
const MIC = ['..###..', '..###..', '..###..', '#.###.#', '#.###.#', '.#...#.', '..###..', '...#...', '..###..'];
/** Il microfono, 7×9 per `k`. `off`: sbarrato. `level` 0..1: la capsula si riempie dal basso, è chi sta parlando. */
export function drawMic(ctx, x, y, { color = C.cream, off = false, level = 0, k = 1 } = {}) {
  const from = 5 - Math.ceil(level * 5);
  MIC.forEach((r, j) => { for (let i = 0; i < 7; i++) if (r[i] === '#') rect(ctx, x + i * k, y + j * k, k, k, level > 0 && j < 5 && j >= from && i > 1 && i < 5 ? C.green : color); });
  if (off) for (let d = 0; d < 9; d++) { rect(ctx, x + (d - 1) * k, y + d * k, k, k, C.red); rect(ctx, x + d * k, y + d * k, k, k, C.ink); }
}

const bits = (ctx, rows, x, y, color) => rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] === '#') rect(ctx, x + i, y + j, 1, 1, color); });
const SPEAKER = ['...#', '..##', '####', '####', '####', '..##', '...#'], WAVES = [['#', '#', '#'], ['#.', '.#', '.#', '.#', '#.'], ['#.', '.#', '.#', '.#', '.#', '.#', '#.']];
const CROSS = ['#...#', '.#.#.', '..#..', '.#.#.', '#...#'];
export const VOICE_MARK = { w: 11, h: 7 };
/** Le onde dell'altoparlante: quanto forte arriva una voce, 0 se non si sente. */
export const voiceWaves = (vol) => (vol > 0.7 ? 3 : vol > 0.35 ? 2 : vol > 0 ? 1 : 0);
/** Accanto al nome di chi ha il microfono acceso: `mark` viene da voice.mark(). Bianco si può sentire, verde sta parlando, con la croce l'ha silenziato chi gioca qui. */
export function drawVoiceMark(ctx, x, y, { vol, level, off }) {
  const color = off ? C.grey : level > 0 ? C.green : C.cream;
  bits(ctx, SPEAKER, x, y, color);
  if (off) bits(ctx, CROSS, x + 6, y + 1, C.red);
  else WAVES.slice(0, voiceWaves(vol)).forEach((w, i) => bits(ctx, w, x + [5, 6, 8][i], y + 2 - i, color));
}

const codes = new Map();
const codeOf = (text, room = 0) => { const k = `${room} ${text}`; if (!codes.has(k)) codes.set(k, qrMatrix(text, room)); return codes.get(k); };
/** Lato del codice QR col suo margine, 0 se il testo non ci sta. `room`: vedi qrMatrix. */
export const qrSide = (text, size = 2, room = 0) => { const m = codeOf(text, room); return m ? (m.length + 6) * size : 0; };
export function drawQr(ctx, text, x, y, size = 2, room = 0) {
  const m = codeOf(text, room), side = qrSide(text, size, room);
  if (!m) return;
  rect(ctx, x, y, side, side, '#ffffff');
  m.forEach((row, r) => row.forEach((v, c) => { if (v) rect(ctx, x + (c + 3) * size, y + (r + 3) * size, size, size, '#150f2b'); }));
}

/** Finestrella con una domanda e due pulsanti; con `more`, [scritta, azione], una scelta in più: allora stanno in colonna. */
export function createDialog({ art, input, audio, chrome }) {
  const nav = createFocus({ input, audio });
  let d = null;
  return {
    get open() { return !!d; },
    ask({ title, text, yes, no = 'Annulla', onYes, danger = false, more = null }) { d = { title, text, yes, no, onYes, danger, more }; nav.sel = danger ? 'no' : 'yes'; },
    close() { d = null; },
    update() {
      const ev = nav.update();
      if (!ev) return;
      const cur = d;
      if (ev.type === 'back' || (ev.type === 'ok' && ev.id === 'no')) d = null;
      else if (ev.type === 'ok' && ev.id === 'yes') { d = null; cur.onYes(); }
      else if (ev.type === 'ok' && ev.id === 'more') { d = null; cur.more[1](); }
    },
    draw(ctx, t) {
      if (!d) return;
      const lines = wrapText(art, d.text, 250, { font: 'small' }), h = (d.more ? 118 : 74) + lines.length * 12, x = 95, w = 290, y = Math.round((H - h) / 2);
      drawVeil(ctx, 0.35);
      nav.begin();
      board(ctx, x, y, w, h, { alpha: 1 });
      kerb(ctx, x + 4, y + 2, w - 8, 4, t * 14, d.danger ? C.red : C.yellow, C.cream);
      art.text(ctx, d.title, W / 2, y + 13, { color: d.danger ? C.pink : C.yellow, shadow: null, align: 'center', font: 'big' });
      lines.forEach((l, i) => art.text(ctx, l, W / 2, y + 33 + i * 12, { color: C.cream, shadow: null, align: 'center', font: 'small' }));
      if (d.more) {
        chrome.button(ctx, nav, 'yes', d.yes, x + 40, y + h - 76, w - 80, 20, { color: C.orange });
        chrome.button(ctx, nav, 'more', d.more[0], x + 40, y + h - 53, w - 80, 20, { color: C.red });
        chrome.button(ctx, nav, 'no', d.no, x + 40, y + h - 30, w - 80, 20);
      } else {
        chrome.button(ctx, nav, 'no', d.no, x + 14, y + h - 30, 126, 20);
        chrome.button(ctx, nav, 'yes', d.yes, x + 150, y + h - 30, 126, 20, { color: d.danger ? C.red : C.orange });
      }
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
