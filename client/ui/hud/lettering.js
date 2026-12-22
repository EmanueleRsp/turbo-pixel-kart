// Lettere e cifre grandi del HUD: tratti disegnati col pennello tondo alla risoluzione vera, senza ingrandire pixel.
// Ogni segno è una lista di spezzate su un'altezza di 10 unità; il risultato ha gradiente a fasce, contorno e spessore.
const arc = (cx, cy, rx, ry, a0, a1, n = 14) =>
  Array.from({ length: n + 1 }, (_, i) => { const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });

// [larghezza, ...spezzate]; angoli in gradi, 0 = destra, 90 = basso.
const G = {
  0: [6, arc(3, 5, 3, 5, 0, 360, 24)],
  1: [4, [[0.4, 2], [2.6, 0], [2.6, 10]]],
  2: [6, [...arc(3, 2.9, 2.9, 2.9, 190, 385), [0.2, 10], [6, 10]]],
  3: [6, [...arc(2.8, 2.6, 2.7, 2.6, 200, 440)], [...arc(2.8, 7.4, 3, 2.6, 280, 520)]],
  4: [6.4, [[4.6, 10], [4.6, 0], [0, 7], [6.4, 7]]],
  5: [6, [[5.4, 0], [0.8, 0], [0.5, 4.6], ...arc(2.8, 6.9, 3.1, 3.1, 235, 510)]],
  6: [6, [[4.6, 0], ...arc(3, 6.9, 3, 3.1, 200, 90, 8), ...arc(3, 6.9, 3, 3.1, 90, -160, 14)]],
  7: [6, [[0.2, 0], [6, 0], [2.2, 10]]],
  8: [6, arc(3, 2.5, 2.5, 2.5, 0, 360, 20), arc(3, 7.4, 3, 2.6, 0, 360, 20)],
  9: [6, [[1.4, 10], ...arc(3, 3.1, 3, 3.1, 20, -90, 8), ...arc(3, 3.1, 3, 3.1, -90, -340, 14)]],
  A: [6.6, [[0, 10], [3.3, 0], [6.6, 10]], [[1.2, 6.8], [5.4, 6.8]]],
  B: [5.8, [[0, 0], [0, 10]], [[0, 0], [2.8, 0], ...arc(2.8, 2.4, 2.4, 2.4, -90, 90, 8), [0, 4.8]], [[2.8, 4.8], ...arc(3, 7.4, 2.8, 2.6, -90, 90, 8), [0, 10]]],
  C: [6, arc(3.4, 5, 3.4, 5, -48, -312, 18)],
  D: [6, [[0, 0], [0, 10], [2.4, 10], ...arc(2.4, 5, 3.6, 5, 90, -90, 14), [0, 0]]],
  E: [5, [[5, 0], [0, 0], [0, 10], [5, 10]], [[0, 5], [4.2, 5]]],
  F: [5, [[5, 0], [0, 0], [0, 10]], [[0, 5], [4.2, 5]]],
  G: [6.2, [...arc(3.4, 5, 3.4, 5, -45, -345, 18), [6.4, 5.6], [3.8, 5.6]]],
  H: [6, [[0, 0], [0, 10]], [[6, 0], [6, 10]], [[0, 5], [6, 5]]],
  I: [0.4, [[0.2, 0], [0.2, 10]]],
  J: [4.6, [[4.6, 0], ...arc(2.3, 7.6, 2.3, 2.4, 0, 170, 10)]],
  K: [5.8, [[0, 0], [0, 10]], [[5.6, 0], [0.4, 5.4]], [[2, 4.2], [5.8, 10]]],
  L: [4.8, [[0, 0], [0, 10], [4.8, 10]]],
  M: [7.6, [[0, 10], [0.6, 0], [3.8, 6], [7, 0], [7.6, 10]]],
  N: [6, [[0, 10], [0, 0], [6, 10], [6, 0]]],
  O: [6.8, arc(3.4, 5, 3.4, 5, 0, 360, 24)],
  P: [5.6, [[0, 10], [0, 0], [2.8, 0], ...arc(2.8, 2.9, 2.8, 2.9, -90, 90, 10), [0, 5.8]]],
  Q: [6.8, arc(3.4, 5, 3.4, 5, 0, 360, 24), [[4.2, 7], [6.8, 10.2]]],
  R: [5.8, [[0, 10], [0, 0], [2.8, 0], ...arc(2.8, 2.8, 2.8, 2.8, -90, 90, 10), [0, 5.6]], [[2.6, 5.6], [5.8, 10]]],
  S: [5.8, [...arc(2.9, 2.6, 2.7, 2.6, -25, -265, 12), ...arc(2.9, 7.4, 2.9, 2.6, -85, 155, 12)]],
  T: [6, [[0, 0], [6, 0]], [[3, 0], [3, 10]]],
  U: [6, [[0, 0], [0, 6.8], ...arc(3, 6.8, 3, 3.2, 180, 0, 12), [6, 0]]],
  V: [6.4, [[0, 0], [3.2, 10], [6.4, 0]]],
  W: [8.6, [[0, 0], [1.8, 10], [4.3, 3], [6.8, 10], [8.6, 0]]],
  X: [6, [[0, 0], [6, 10]], [[6, 0], [0, 10]]],
  Y: [6, [[0, 0], [3, 5], [6, 0]], [[3, 5], [3, 10]]],
  Z: [6, [[0, 0], [6, 0], [0, 10], [6, 10]]],
  '!': [0.4, [[0.2, 0], [0.2, 6.2]], [[0.2, 9.9], [0.2, 10]]],
  '°': [3.6, arc(1.8, 1.8, 1.8, 1.8, 0, 360, 16)],
  '+': [4.6, [[0, 5.4], [4.6, 5.4]], [[2.3, 3], [2.3, 7.8]]],
  '-': [3.6, [[0, 5.6], [3.6, 5.6]]],
  '×': [4, [[0, 4], [4, 8.4]], [[4, 4], [0, 8.4]]],
  ':': [0.4, [[0.2, 3], [0.2, 3.1]], [[0.2, 8.4], [0.2, 8.5]]],
  '.': [0.4, [[0.2, 9.9], [0.2, 10]]],
  '/': [3.6, [[3.6, 0], [0, 10]]],
  ' ': [2.4],
};

export const PAINT = {
  gold: ['#fffbd0', '#ffd23e', '#f09a1f', '#b8571a'], silver: ['#ffffff', '#dbe4f2', '#a9b6d0', '#66739a'],
  bronze: ['#ffe2bd', '#f0a35a', '#c8713a', '#83402a'], teal: ['#e2fff4', '#5fe6c9', '#23b3a8', '#17706f'],
  blue: ['#e6f6ff', '#7cc4ff', '#4a8bf0', '#2c4fa8'], violet: ['#ffe9ff', '#d5a1ff', '#9a66e6', '#573a9e'],
  red: ['#ffe3d6', '#ff7a5c', '#e8354a', '#8f1d3f'], green: ['#f2ffd0', '#a5ec55', '#4fbf4a', '#23763f'], cream: ['#ffffff', '#fff1d6', '#e3c9a0', '#a68a6a'],
};
export const INK = '#150f2b';
const cache = new Map();

function segDist(px, py, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
  const t = l ? Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / l)) : 0;
  return Math.hypot(px - a[0] - t * dx, py - a[1] - t * dy);
}

/** Canvas con la scritta; `h` = altezza delle maiuscole in pixel. `flash` la rende tutta bianca. */
export function lettering(str, { h = 24, paint = 'gold', weight = 0.2, slant = 0.14, border = 2, depth = 2, flash = false } = {}) {
  const key = `${str}|${h}|${paint}|${weight}|${slant}|${border}|${depth}|${flash}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const r = Math.max(1, (h * weight) / 2), k = (h - 2 * r) / 10, gap = r * 2 + Math.max(1, h * 0.07);
  const pad = border + 1, lines = [];
  let x = pad + r;
  for (const c of str.toUpperCase()) {
    const g = G[c] || G[' '];
    for (const line of g.slice(1)) lines.push(line.map(([a, b]) => [x + a * k + (10 - b) * k * slant, pad + r + b * k]));
    x += g[0] * k + gap;
  }
  const w = Math.ceil(x - gap + r + pad + 10 * k * slant), H = Math.ceil(h + pad * 2 + depth);
  const body = new Uint8Array(w * H);
  for (const line of lines) for (let i = 0; i < line.length - 1 || (i === 0 && line.length === 1); i++) {
    const a = line[i], b = line[i + 1] || a;
    const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0]) - r)), x1 = Math.min(w - 1, Math.ceil(Math.max(a[0], b[0]) + r));
    const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1]) - r)), y1 = Math.min(H - 1, Math.ceil(Math.max(a[1], b[1]) + r));
    for (let y = y0; y <= y1; y++) for (let q = x0; q <= x1; q++) if (segDist(q + 0.5, y + 0.5, a, b) <= r) body[y * w + q] = 1;
  }
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = H;
  const ctx = canvas.getContext('2d'), at = (q, y) => q >= 0 && y >= 0 && q < w && y < H && body[y * w + q];
  const near = (q, y, rad) => {
    for (let j = -rad; j <= rad; j++) for (let i = -rad; i <= rad; i++) if (i * i + j * j <= rad * rad + 0.5 && at(q + i, y + j)) return true;
    return false;
  };
  const cols = PAINT[paint] || PAINT.gold, side = cols[3];
  for (let y = 0; y < H; y++) for (let q = 0; q < w; q++) {
    let c = null;
    if (at(q, y)) {
      const p = (y - pad) / h, edge = !at(q, y - 1) || !at(q - 1, y - 1);
      c = flash ? '#ffffff' : edge ? cols[0] : !at(q, y + 1) ? cols[2] : p < 0.52 ? cols[1] : (p < 0.62 && (q + y) & 1) ? cols[1] : cols[2];
    } else {
      let up = 0;
      for (let d = 1; d <= depth && !up; d++) if (at(q, y - d)) up = d;
      if (up) c = flash ? '#ffe9a8' : side;
      else { for (let d = 0; d <= depth && !c; d++) if (near(q, y - d, border)) c = INK; }
    }
    if (c) { ctx.fillStyle = c; ctx.fillRect(q, y, 1, 1); }
  }
  if (cache.size > 400) cache.clear();
  cache.set(key, canvas);
  return canvas;
}

/** Disegna la scritta; (x, y) è l'angolo in alto a sinistra, il centro in alto o l'angolo destro secondo `align`. */
export function drawLettering(ctx, str, x, y, { align = 'left', ...o } = {}) {
  const c = lettering(str, o);
  ctx.drawImage(c, Math.round(align === 'center' ? x - c.width / 2 : align === 'right' ? x - c.width : x), Math.round(y));
  return c.width;
}
