// Il linguaggio visivo dei menu: targhe avvitate, cordoli e bandiere a scacchi. Tutto a pixel interi su 480×270.
import { SCREEN } from '/shared/constants.js';
import { PAD, auraCanvas } from '../render/aura.js';

export const C = Object.freeze({
  ink: '#150f2b', night: '#211842', plum: '#33265f', violet: '#4d3b8c', lilac: '#9d8bd8',
  cream: '#fff1d6', sand: '#e3c9a0', white: '#ffffff',
  yellow: '#ffd23e', amber: '#f09a1f', orange: '#ff7a2e', red: '#e8354a', wine: '#8f1d3f',
  teal: '#2fd3c4', green: '#63cf4a', blue: '#4a9bff', pink: '#ff7ab8', grey: '#8a83a8',
  gold: '#ffd23e', silver: '#cfd8e6', bronze: '#e0904a',
});
export const { W, H } = SCREEN;
export const RANK_COLORS = [C.gold, C.silver, C.bronze];

export function rect(ctx, x, y, w, h, color) { ctx.fillStyle = color; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }

/** Rettangolo con gli angoli smussati di `cut` pixel a gradini. */
export function chip(ctx, x, y, w, h, color, cut = 2) {
  x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y + cut, w, h - cut * 2);
  for (let i = 0; i < cut; i++) {
    ctx.fillRect(x + cut - i, y + i, w - (cut - i) * 2, 1);
    ctx.fillRect(x + cut - i, y + h - 1 - i, w - (cut - i) * 2, 1);
  }
}

/** Targa: corpo con spessore, filo di luce in alto e quattro viti. `sel` la accende. */
export function plate(ctx, x, y, w, h, { sel = false, fill, light, shade, screws = true, off = false } = {}) {
  fill ||= sel ? C.yellow : C.plum;
  light ||= sel ? C.cream : C.violet;
  shade ||= sel ? C.amber : C.night;
  chip(ctx, x + 2, y + 3, w, h, 'rgba(12,8,28,.55)', 3);
  chip(ctx, x - 1, y - 1, w + 2, h + 2, C.ink, 3);
  chip(ctx, x, y, w, h, shade, 2);
  chip(ctx, x, y, w, h - 2, fill, 2);
  rect(ctx, x + 3, y + 1, w - 6, 1, light);
  if (screws && h >= 16) {
    const c = sel ? C.wine : off ? C.plum : C.lilac;
    for (const [sx, sy] of [[x + 3, y + 3], [x + w - 5, y + 3], [x + 3, y + h - 7], [x + w - 5, y + h - 7]]) rect(ctx, sx, sy, 2, 2, c);
  }
}

/** Pannello scuro di fondo per testi e tabelle. */
export function board(ctx, x, y, w, h, { accent = null, alpha = 0.9 } = {}) {
  ctx.globalAlpha = alpha;
  chip(ctx, x, y, w, h, C.ink, 3);
  chip(ctx, x + 1, y + 1, w - 2, h - 2, C.night, 3);
  ctx.globalAlpha = 1;
  if (accent) { rect(ctx, x + 4, y + 1, w - 8, 2, accent); }
}

/** Cordolo: blocchi inclinati alternati, scorre con `off`. */
export function kerb(ctx, x, y, w, h, off = 0, a = C.red, b = C.cream) {
  const n = 12;
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.fillStyle = b; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = a;
  const o = ((off % (n * 2)) + n * 2) % (n * 2);
  for (let row = 0; row < h; row++) {
    for (let bx = -n * 2 + o - row; bx < w; bx += n * 2) ctx.fillRect(Math.round(x + bx), y + row, n, 1);
  }
  ctx.restore();
}

export function checker(ctx, x, y, w, h, s, a, b, ox = 0) {
  const o = ((Math.round(ox) % (s * 2)) + s * 2) % (s * 2);
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  if (b) { ctx.fillStyle = b; ctx.fillRect(x, y, w, h); }
  ctx.fillStyle = a;
  for (let r = 0; r * s < h; r++) for (let c = -2; c * s < w; c++) if ((r + c) & 1) ctx.fillRect(x + c * s + o, y + r * s, s, s);
  ctx.restore();
}

/** Contagiri a dieci tacche; la statistica del gioco va da 2 a 10. */
export function statBar(ctx, x, y, value, { color = C.yellow, n = 10, ghost = 0 } = {}) {
  for (let i = 0; i < n; i++) {
    const on = i < Math.round(value), bx = x + i * 7;
    rect(ctx, bx, y, 6, 6, C.ink);
    rect(ctx, bx, y, 5, 5, on ? color : C.violet);
    if (on) rect(ctx, bx, y, 5, 1, C.cream);
    else if (i < Math.round(ghost)) rect(ctx, bx + 1, y + 2, 3, 1, C.lilac);
  }
}

export function slider(ctx, x, y, w, v, sel) {
  const n = 10, s = Math.floor(w / n);
  for (let i = 0; i < n; i++) {
    const h = 4 + i, on = i < Math.round(v * n);
    rect(ctx, x + i * s, y + 13 - h, s - 2, h, C.ink);
    rect(ctx, x + i * s, y + 13 - h, s - 3, h - 1, on ? (sel ? C.wine : C.teal) : sel ? C.amber : C.violet);
  }
}

export function star(ctx, x, y, on, color = C.yellow) {
  const rows = ['...#...', '..###..', '#######', '.#####.', '..###..', '.##.##.', '.#...#.'];
  ctx.fillStyle = on ? color : C.violet;
  rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] === '#') ctx.fillRect(x + i, y + j, 1, 1); });
}

export const ease = {
  out: (t) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3,
  back: (t) => { t = Math.min(1, Math.max(0, t)) - 1; return 1 + t * t * (2.4 * t + 1.4); },
};

/** Accorcia un testo con i puntini se supera la larghezza `w`. */
export function fitText(art, str, w, opts = {}) {
  if (art.measure(str, opts) <= w) return str;
  let s = str;
  while (s && art.measure(`${s}…`, opts) > w) s = s.slice(0, -1);
  return `${s.trim()}…`;
}

/** Spezza un testo su più righe di larghezza massima `w`. */
export function wrapText(art, str, w, opts = {}) {
  const lines = [];
  let line = '';
  for (const word of str.split(' ')) {
    const t = line ? `${line} ${word}` : word;
    if (line && art.measure(t, opts) > w) { lines.push(line); line = word; } else line = t;
  }
  if (line) lines.push(line);
  return lines;
}

/** Disegna un canvas o uno sprite centrato in x e appoggiato in basso su y, a scala intera. */
export function stamp(ctx, img, cx, by, scale = 1, flip = false) {
  const w = img.width * scale, h = img.height * scale;
  ctx.imageSmoothingEnabled = false;
  if (!flip) { ctx.drawImage(img, Math.round(cx - w / 2), Math.round(by - h), w, h); return; }
  ctx.save(); ctx.translate(Math.round(cx + w / 2), Math.round(by - h)); ctx.scale(-1, 1); ctx.drawImage(img, 0, 0, w, h); ctx.restore();
}

/** Kart nel fotogramma `i`, col punto d'appoggio su (cx, by); dietro, l'aura della rarità se c'è. */
export function drawKart(ctx, art, set, i, cx, by, scale = 1) {
  const n = set.frames.length, sp = set.frames[((Math.round(i) % n) + n) % n], img = art.toCanvas(sp);
  const x = Math.round(cx - (sp.ax ?? sp.w / 2) * scale), y = Math.round(by - (sp.ay ?? sp.h) * scale), aura = sp.aura ? auraCanvas(sp, performance.now() / 1000) : null;
  ctx.imageSmoothingEnabled = false;
  if (aura) ctx.drawImage(aura, x - PAD * scale, y - PAD * scale, aura.width * scale, aura.height * scale);
  ctx.drawImage(img, x, y, sp.w * scale, sp.h * scale);
}

/** Ritratto e kart di chi corre, col suo aspetto. `p`: {char, body, ...campi dell'aspetto}. */
export const face = (art, p, size) => art.portrait(p.char, size, p);
export const ride = (art, p, color) => art.kart(p.char, p.body, color, p);

export function shadowBlob(ctx, cx, y, w, color = 'rgba(12,8,28,.45)') {
  ctx.fillStyle = color;
  for (let r = -3; r <= 3; r++) { const hw = Math.round((w / 2) * Math.sqrt(1 - (r / 4) ** 2)); ctx.fillRect(Math.round(cx - hw), Math.round(y + r), hw * 2, 1); }
}
