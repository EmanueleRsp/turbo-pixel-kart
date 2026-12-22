// Base di tutta la grafica: colori ABGR, rampe con spostamento di tinta, bitmap e primitive a pixel netti.
// Bitmap = {w,h,px:Uint32Array}. Nessun DOM: si prova anche in Node.
export const rgb = (r, g, b) => ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
export function hex(s) {
  if (typeof s === 'number') return s;
  let h = s[0] === '#' ? s.slice(1) : s;
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const n = parseInt(h, 16);
  return rgb(n >> 16, (n >> 8) & 255, n & 255);
}
export const unpack = (c) => [c & 255, (c >> 8) & 255, (c >> 16) & 255];
export function css(c) { const [r, g, b] = unpack(c); return `rgb(${r},${g},${b})`; }
export function mix(a, b, t) {
  a = hex(a); b = hex(b);
  const m = (s) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t);
  return rgb(m(0), m(8), m(16));
}

// OKLab: le rampe restano omogenee qualunque sia la tinta di partenza.
const lin = (v) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
const gam = (v) => Math.max(0, Math.min(255, Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055))));
export function toLch(c) {
  const [R, G, B] = unpack(hex(c)).map(lin);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const b = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(a, b), Math.atan2(b, a)];
}
export function fromLch(L, C, h) {
  const conv = (C) => {
    const a = C * Math.cos(h), b = C * Math.sin(h);
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  };
  let v = conv(C);
  for (let i = 0; i < 12 && v.some((x) => x < -0.002 || x > 1.002); i++) v = conv(C *= 0.92);
  return rgb(gam(Math.max(0, v[0])), gam(Math.max(0, v[1])), gam(Math.max(0, v[2])));
}
const towards = (h, target, k) => {
  let d = target - h;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  return h + Math.max(-k, Math.min(k, d));
};
/** Schiarisce o scurisce (d in luminosità OKLab) spostando la tinta: ombre verso il viola, luci verso il giallo. */
export function shade(c, d, hueShift = 1) {
  const [L, C, h] = toLch(c);
  const k = Math.abs(d) * 1.3 * hueShift;
  const nh = C < 0.012 ? (d < 0 ? 4.8 : h) : towards(h, d < 0 ? 4.9 : 1.75, k);
  const nc = C < 0.012 ? (d < 0 ? 0.02 : C) : C * (d < 0 ? 1 + d * 0.35 : 1 - d * 0.7);
  return fromLch(Math.max(0.08, Math.min(0.99, L + d)), nc, nh);
}
/** Rampa di 6 colori: 0..4 dal buio alla luce, 5 = riflesso. Il colore dato è il livello 3. */
export function ramp(c, contrast = 1) {
  const L = toLch(c)[0], up = Math.min(0.09, (1 - L) * 0.6);
  const dn = Math.min(1, 0.45 + L * 0.75) * contrast;
  return Uint32Array.of(shade(c, -0.37 * dn), shade(c, -0.24 * dn), shade(c, -0.115 * dn), hex(c),
    shade(c, up), shade(c, Math.min(0.24, (1 - L) * 0.85)));
}

export const hash2 = (x, y, s = 0) => {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 2147483647 ^ 0x5bd1e995);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const smooth = (t) => t * t * (3 - 2 * t);
const mod = (a, n) => ((a % n) + n) % n;
/** Rumore a valori, ripetibile ogni px×py celle. */
export function vnoise(x, y, px, py, seed) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = smooth(x - xi), fy = smooth(y - yi);
  const x0 = mod(xi, px), x1 = mod(xi + 1, px), y0 = mod(yi, py), y1 = mod(yi + 1, py);
  const a = hash2(x0, y0, seed), b = hash2(x1, y0, seed), c = hash2(x0, y1, seed), d = hash2(x1, y1, seed);
  return a + (b - a) * fx + (c - a + (a - b - c + d) * fx) * fy;
}
/** Rumore frattale ripetibile su una tessera w×h; cells = celle della prima ottava. */
export function fnoise(x, y, w, h, cells, seed, oct = 3) {
  let v = 0, amp = 0.5, tot = 0, cx = cells, cy = Math.max(1, Math.round(cells * h / w));
  for (let i = 0; i < oct; i++) {
    v += amp * vnoise(x / w * cx, y / h * cy, cx, cy, seed + i * 17);
    tot += amp; amp *= 0.5; cx *= 2; cy *= 2;
  }
  return v / tot;
}
const B4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
export const bayer = (x, y) => (B4[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
/** Colore di una scala di n tinte alla posizione v 0..1, con retino ordinato di forza k. */
export function ditherPick(cols, v, x, y, k = 1) {
  const f = Math.max(0, Math.min(0.9999, v)) * (cols.length - 1);
  const i = Math.floor(f + 0.5 + (bayer(x, y) - 0.5) * k);
  return cols[Math.max(0, Math.min(cols.length - 1, i))];
}

export const bmp = (w, h, c = 0) => { const px = new Uint32Array(w * h); if (c) px.fill(hex(c)); return { w, h, px }; };
export const set = (b, x, y, c) => { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < b.w && y < b.h) b.px[y * b.w + x] = c; };
export const get = (b, x, y) => (x >= 0 && y >= 0 && x < b.w && y < b.h ? b.px[y * b.w + x] : 0);
/** Come set, ma x gira attorno alla larghezza: per texture e fondali ripetibili. */
export const setW = (b, x, y, c) => { y |= 0; if (y >= 0 && y < b.h) b.px[y * b.w + mod(Math.floor(x), b.w)] = c; };
export function rect(b, x, y, w, h, c) {
  c = hex(c);
  const x1 = Math.min(b.w, x + w), y1 = Math.min(b.h, y + h);
  for (let j = Math.max(0, y); j < y1; j++) for (let i = Math.max(0, x); i < x1; i++) b.px[j * b.w + i] = c;
}
export function ellipse(b, cx, cy, rx, ry, c) {
  c = hex(c);
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
    const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
    if (dx * dx + dy * dy <= 1) set(b, x, y, c);
  }
}
export const disc = (b, cx, cy, r, c) => ellipse(b, cx, cy, r, r, c);
export function line(b, x0, y0, x1, y1, c, th = 1) {
  c = hex(c);
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
  for (let i = 0; i <= n; i++) {
    const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n;
    if (th <= 1) set(b, Math.floor(x), Math.floor(y), c);
    else if (th < 2.5) rect(b, Math.round(x - th / 2), Math.round(y - th / 2), Math.round(th), Math.round(th), c);
    else disc(b, x, y, th / 2, c);
  }
}
/** Poligono pieno (pari-dispari, campione al centro del pixel). c può essere un colore o (x,y)=>colore. */
export function poly(b, pts, c) {
  const fn = typeof c === 'function' ? c : null, col = fn ? 0 : hex(c);
  let y0 = Infinity, y1 = -Infinity;
  for (const p of pts) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  for (let y = Math.max(0, Math.floor(y0)); y < Math.min(b.h, y1); y++) {
    const xs = [], yc = y + 0.5;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[j];
      if ((ay > yc) !== (by > yc)) xs.push(ax + (yc - ay) / (by - ay) * (bx - ax));
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      for (let x = Math.max(0, Math.ceil(xs[k] - 0.5)); x < Math.min(b.w, xs[k + 1] - 0.5 + 1e-9); x++) {
        const v = fn ? fn(x, y) : col;
        if (v) b.px[y * b.w + x] = v;
      }
    }
  }
}
export function blit(d, s, x, y, map) {
  for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) {
    const c = s.px[j * s.w + i];
    if (c) set(d, x + i, y + j, map ? map(c) : c);
  }
}
export function flipX(s) {
  const d = { ...s, px: new Uint32Array(s.w * s.h) };
  for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) d.px[j * s.w + s.w - 1 - i] = s.px[j * s.w + i];
  if (s.ax !== undefined) d.ax = s.w - s.ax;
  return d;
}
/** Contorno esterno di 1 px: colore fisso o funzione del pixel vicino. diag comprende gli angoli. */
export function outline(b, c, diag = false) {
  const fn = typeof c === 'function' ? c : null, col = fn ? 0 : hex(c), src = b.px.slice();
  const D = diag ? [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]] : [[0, 1], [1, 0], [-1, 0], [0, -1]];
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
    if (src[y * b.w + x]) continue;
    for (const [dx, dy] of D) {
      const i = x + dx, j = y + dy;
      if (i < 0 || j < 0 || i >= b.w || j >= b.h) continue;
      const n = src[j * b.w + i];
      if (n) { b.px[y * b.w + x] = fn ? fn(n) : col; break; }
    }
  }
  return b;
}
export function fromAscii(rows, pal) {
  const b = bmp(Math.max(...rows.map((r) => r.length)), rows.length), p = {};
  for (const k in pal) p[k] = hex(pal[k]);
  rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) if (p[r[x]]) b.px[y * b.w + x] = p[r[x]]; });
  return b;
}
/** Ritaglia al contenuto (con bordo) mantenendo il punto d'appoggio. */
export function trim(s, pad = 0) {
  let x0 = s.w, y0 = s.h, x1 = -1, y1 = -1;
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (s.px[y * s.w + x]) {
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  if (x1 < 0) return s;
  x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
  const d = { ...s, ...bmp(x1 - x0 + 1, y1 - y0 + 1) };
  blit(d, s, -x0, -y0);
  if (s.ax !== undefined) { d.ax = s.ax - x0; d.ay = s.ay - y0; }
  return d;
}
/** Sprite con punto d'appoggio al centro in basso (o dove indicato). */
export const sprite = (b, ppu, ax = b.w / 2, ay = b.h) => ({ w: b.w, h: b.h, px: b.px, ax, ay, ppu });
