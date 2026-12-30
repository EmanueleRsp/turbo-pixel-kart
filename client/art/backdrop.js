// Fondali: cielo sfumato a retino più strati ancorati all'orizzonte (ultima riga = orizzonte).
// Ogni immagine si ripete in orizzontale e la sua larghezza è un giro completo: più è stretta, più sembra lontana.
import { bmp, setW, hex, ditherPick, fnoise, hash2, mix, bayer } from './pix.js';

const TAU = Math.PI * 2, SKY_W = 1024, SKY_H = 160, FAR = 1152, MID = 1408, NEAR = 1632;
const H = (l) => l.map(hex);
/** Rumore 1D periodico sulla larghezza w. */
const n1 = (x, w, cells, seed, oct = 3) => fnoise(x, 0, w, w, cells, seed, oct);
const layer = (w, h) => ({ ...bmp(w, h), parallax: 1, y: -h });

function sky(cols, { from = 30, to = SKY_H } = {}) {
  const b = bmp(SKY_W, SKY_H), c = H(cols);
  for (let y = 0; y < SKY_H; y++) { const v = Math.max(0, Math.min(1, (y - from) / (to - from))); for (let x = 0; x < SKY_W; x++) b.px[y * SKY_W + x] = ditherPick(c, v, x, y, 0.9); }
  return b;
}
const discW = (b, cx, cy, r, c, test) => { for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r && (!test || test(x, y))) setW(b, x, y, c); };
const rectW = (b, x, y, w, h, c) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) setW(b, x + i, y + j, c); };
/** Cumulo: palle su base piatta, tre toni con la luce in alto a sinistra. */
function cloud(b, cx, base, w, cols, seed) {
  const [lit, mid, low] = H(cols), P = [], k = Math.max(4, Math.round(w / 9));
  for (let i = 0; i <= k; i++) { const u = i / k, r = w * (0.07 + 0.13 * Math.sin(u * Math.PI) * (0.7 + hash2(i, seed) * 0.6)); P.push([cx + (u - 0.5) * w, base - r * 0.55, r]); }
  for (let i = 0; i < k * 0.6; i++) { const u = 0.25 + hash2(i, seed + 1) * 0.5, r = w * (0.09 + hash2(i, seed + 2) * 0.07); P.push([cx + (u - 0.5) * w, base - w * 0.12 - r * 0.5, r]); }
  const flat = (x, y) => y < base;
  for (const [x, y, r] of P) discW(b, x, y, r, low, flat);
  for (const [x, y, r] of P) discW(b, x - r * 0.14, y - r * 0.2, r * 0.8, mid, (X, Y) => Y < base - 2);
  for (const [x, y, r] of P) discW(b, x - r * 0.3, y - r * 0.42, r * 0.5, lit, (X, Y) => Y < base - 4);
}
/** Nuvola a strisce, da tramonto o notte. */
const streak = (b, cx, y, w, c) => { for (let r = 0; r < 3; r++) { const l = w * [0.6, 1, 0.5][r], o = [w * 0.08, 0, -w * 0.12][r]; rectW(b, Math.round(cx - l / 2 + o), y + r, Math.round(l), 1, hex(c)); } };
/** Pennacchio di fumo portato dal vento: prima tutte le ombre, poi tutte le luci, così gli sbuffi si fondono. */
const plume = (b, x, y, sc, low, lit, seed) => { const P = []; for (let q = 0; q < 8; q++) P.push([x + (q * 3.4 + (hash2(q, seed) - 0.5) * 4) * sc, y - (Math.sqrt(q) * 6 + (hash2(q, seed + 1) - 0.5) * 3) * sc, (1.6 + q * 0.72 + hash2(q, seed + 2)) * sc]); for (const [X, Y, r] of P) discW(b, X, Y, r, low); for (const [X, Y, r] of P) discW(b, X - r * 0.25, Y - r * 0.35, r * 0.6, lit); };
const stars = (b, n, cols, seed, maxY) => { const c = H(cols); for (let i = 0; i < n; i++) { const x = hash2(i, 1, seed) * b.w, y = hash2(i, 2, seed) * maxY, q = hash2(i, 3, seed); setW(b, x, y, c[Math.floor(q * c.length)]); if (q > 0.93) for (const [a, d] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) setW(b, x + a, y + d, c[0]); } };
/** Colline: profilo morbido, orlo illuminato, fasce di tono. */
function hills(b, base, amp, cells, seed, cols, tex) {
  const [rim, lit, mid, low] = H(cols);
  for (let x = 0; x < b.w; x++) {
    const h = base + (n1(x, b.w, cells, seed) - 0.5) * 2 * amp, s = n1(x + 5, b.w, cells, seed) - n1(x - 5, b.w, cells, seed);
    for (let d = 0; d < h; d++) { const y = b.h - Math.floor(h) + d, v = d / h + s * 9 + (bayer(x, y) - 0.5) * 0.16; let c = d < 1 ? rim : v < 0.26 ? lit : v < 0.62 ? mid : low; if (tex) c = tex(x, y, d, h, c) || c; setW(b, x, y, c); }
  }
}
/** Montagna a due versanti con cresta spezzata; snow = quota del bianco (0..1 dell'altezza). */
function peak(b, cx, h, hw, cols, { seed = 1, snow = 0, crater = 0, lava } = {}) {
  const [lit, mid, dark, s1, s2] = H(cols);
  for (let dx = -hw; dx <= hw; dx++) {
    const u = Math.abs(dx) / hw, jag = (fnoise(dx + 500, seed * 7, 1000, 1000, 90, seed, 2) - 0.5) * h * 0.16, prof = crater ? Math.min(h * (1 - crater * 0.9), h * (1 - u ** 0.72)) : h * (1 - u);
    const top = prof + jag * Math.min(1, u * 5);
    for (let z = 0; z < top; z++) {
      const y = b.h - 1 - z, t = 1 - z / h, ridge = (fnoise(z + 300, seed * 3, 1000, 1000, 110, seed + 5, 2) - 0.5) * hw * 0.5 * t + hw * 0.05 * t;
      const side = dx - ridge, rib = Math.sin((side + z * 0.6) * 0.32 + seed) + (hash2(Math.floor((dx + z) / 5), Math.floor(z / 6), seed) - 0.5);
      const sn = snow && z > h * snow + Math.sin(dx * 0.5 + seed) * 3 + (rib > 0.4 ? 5 : 0);
      let c = side < 0 ? (rib > 0.75 && t > 0.15 ? mid : lit) : rib > 0.9 ? mid : dark;
      if (sn) c = side < 0 ? s1 : s2;
      if (lava) c = lava(dx, z, h, c) || c;
      setW(b, cx + dx, y, c);
    }
  }
}
const pine = (b, x, base, h, c, lit, snow) => { for (let z = 0; z < h; z++) { const t = z / h, tier = (z % Math.max(4, h * 0.26)) / Math.max(4, h * 0.26), w = Math.max(0, (1 - t) * h * 0.3 * (1.15 - tier * 0.55)); for (let i = -Math.round(w); i <= Math.round(w); i++) setW(b, x + i, base - z, snow && tier > 0.5 && i < w * 0.4 ? snow : i < -w * 0.2 ? lit : c); } };
const roundTree = (b, x, base, r, cols) => { const [l, m, d, t] = H(cols); rectW(b, x - 1, base - r * 0.9, 2, Math.ceil(r), t); discW(b, x, base - r * 1.5, r, d); discW(b, x - r * 0.15, base - r * 1.65, r * 0.78, m); discW(b, x - r * 0.3, base - r * 1.85, r * 0.45, l); };
/** Palazzo col suo reticolo di finestre. */
function tower(b, x, w, h, body, side, wins, seed, { wx = 3, wy = 4, p = 0.45 } = {}) {
  const y0 = b.h - h; rectW(b, x, y0, w, h, body); rectW(b, x + w - Math.max(1, w >> 3), y0, Math.max(1, w >> 3), h, side);
  for (let j = 3; j < h - 2; j += wy) for (let i = 2; i < w - (w >> 3) - 1; i += wx) if (hash2(i + x, j, seed) < p) { const c = wins[Math.floor(hash2(i, j + x, seed + 1) * wins.length)]; setW(b, x + i, y0 + j, c); if (wy > 4) setW(b, x + i, y0 + j + 1, c); }
}

const THEMES = {
  prato() {
    const s = sky(['#3a86e0', '#4c9aea', '#64aef2', '#84c4f6', '#a4d8f8', '#c6e8f6', '#dcf2f2']);
    for (let i = 0; i < 9; i++) cloud(s, i * 114 + hash2(i, 1) * 50, 74 + hash2(i, 2) * 46, 54 + hash2(i, 3) * 58, ['#ffffff', '#dcecfa', '#b0d0ee'], i + 3);
    for (let i = 0; i < 8; i++) cloud(s, i * 128 + 60 + hash2(i, 5) * 40, 134 + hash2(i, 6) * 12, 26 + hash2(i, 7) * 22, ['#f8fcff', '#e0f0fc', '#c4def2'], i + 30);
    const far = layer(FAR, 60); for (let i = 0; i < 12; i++) peak(far, i * 96 + hash2(i, 9) * 40, 26 + hash2(i, 8) * 26, 50 + hash2(i, 7) * 26, ['#a4c8ea', '#94bae0', '#7ea6d4', '#f4faff', '#cfe2f4'], { seed: i + 2, snow: 0.66 });
    const mid = layer(MID, 40), field = H(['#a8d860', '#e4d46a']);
    hills(mid, 22, 13, 9, 4, ['#c4ec8a', '#8ccc64', '#74bc58', '#5ea650'], (x, y, d, h, c) => { const q = n1(x, MID, 26, 12, 1); return d > 3 && d < 11 && q > 0.66 ? (y & 2 ? field[0] : field[q > 0.74 ? 1 : 0]) : c; });
    for (let i = 0; i < 26; i++) { const x = Math.floor(i * 54 + hash2(i, 3) * 36), h = Math.floor(22 + (n1(x, MID, 9, 4) - 0.5) * 26); roundTree(mid, x, mid.h - h + 3, 3 + hash2(i, 4) * 2.4, ['#7cc85a', '#52a648', '#3a8640', '#6a4a30']); }
    const near = layer(NEAR, 34); hills(near, 9, 5, 14, 8, ['#96dc58', '#5cb446', '#4aa23e', '#3c8e38']);
    for (let i = 0; i < 74; i++) { const x = Math.floor(i * 22 + hash2(i, 13) * 18), h = Math.floor(9 + (n1(x, NEAR, 14, 8) - 0.5) * 10), q = hash2(i, 14); if (q < 0.76) roundTree(near, x, near.h - h + 3, 4 + q * 6, ['#70c44c', '#469c3e', '#2c7a38', '#5c3e28']); else if (q > 0.93) { const y = near.h - h - 9; rectW(near, x - 7, y, 15, 11, hex('#fbeed4')); rectW(near, x + 3, y, 5, 11, hex('#dcc8a4')); for (let k = 0; k < 7; k++) rectW(near, x - 9 + k, y - k, 19 - k * 2, 1, hex(k % 2 ? '#d8503c' : '#c04434')); rectW(near, x - 4, y + 4, 3, 4, hex('#5aa8d8')); rectW(near, x + 1, y + 5, 3, 6, hex('#8a5434')); } }
    return { sky: s, layers: [far, mid, near] };
  },
  spiaggia() {
    const s = sky(['#1f8ad8', '#2f9ee4', '#4ab4ec', '#6ccaf0', '#96def2', '#c4eef0', '#eef6e0']);
    discW(s, 300, 66, 21, hex('#fff2b8')); discW(s, 300, 66, 17, hex('#fffbe4'));
    for (let i = 0; i < 7; i++) cloud(s, i * 146 + 40 + hash2(i, 1) * 60, 86 + hash2(i, 2) * 44, 60 + hash2(i, 3) * 66, ['#ffffff', '#e2f2f8', '#b4d8ec'], i + 9);
    const far = layer(FAR, 44); // mare fino all'orizzonte con isole
    const isle = (x, w, h, seed) => { for (let i = 0; i < w; i++) { const u = i / w, t = Math.sin(u * Math.PI) ** 0.7 * h * (0.7 + n1(i + seed * 40, FAR, 40, seed) * 0.6); for (let z = 0; z < t; z++) setW(far, x + i, far.h - 13 - z, hex(z < 2 ? '#f0dca4' : z > t - 2 ? '#8cd87c' : n1(x + i + z * 3, FAR, 60, 9) > 0.35 + u * 0.4 ? '#5cb870' : '#469c68')); } };
    [[60, 90, 17], [290, 60, 11], [520, 130, 24], [800, 70, 13], [980, 100, 19]].forEach(([x, w, h], i) => isle(x, w, h, i + 1));
    const [w1, w2, w3, w4] = H(['#8ae0ec', '#4cc0e0', '#30a4d4', '#e4fcfc']); for (let y = 0; y < 13; y++) for (let x = 0; x < FAR; x++) setW(far, x, far.h - 13 + y, hash2(x >> (1 + (y >> 2)), y, 4) > 0.955 ? w4 : y === 0 ? w1 : y < 5 ? w2 : w3);
    for (const x of [230, 700, 930]) { for (let z = 0; z < 12; z++) rectW(far, x - (z >> 1), far.h - 17 - 12 + z, (z >> 1) + 1, 1, hex('#ffffff')); rectW(far, x + 2, far.h - 25, 3, 8, hex('#ffd8c0')); rectW(far, x - 7, far.h - 17, 15, 3, hex('#e4584a')); }
    const near = layer(NEAR, 46); hills(near, 5, 4, 12, 5, ['#fff0c4', '#f4dca0', '#ecd08e', '#e0c07c']);
    const palm = (x, h, lean) => { const [tr, trd, g, gl, gd] = H(['#a87848', '#805430', '#3ca458', '#74cc64', '#287c4c']); let px = 0; for (let z = 0; z < h; z++) { px = Math.round(lean * (z / h) ** 2); setW(near, x + px, near.h - 4 - z, z % 3 ? tr : trd); setW(near, x + px + 1, near.h - 4 - z, trd); } const cy = near.h - 4 - h; for (const [a, L] of [[0.1, 11], [0.55, 11], [1.05, 9], [-0.4, 9], [Math.PI - 0.1, 11], [Math.PI - 0.55, 11], [Math.PI - 1.05, 9], [Math.PI + 0.4, 9]]) for (let k = 0; k < L; k++) { const u = k / L, X = x + px + Math.cos(a) * k, Y = cy - Math.sin(a) * k * 0.7 + u * u * 8 - 1; setW(near, X, Y, Math.sin(a) > 0.5 ? gl : g); setW(near, X, Y + 1, g); if (k > 2 && k % 2) setW(near, X, Y + 2, gd); } };
    for (let i = 0; i < 27; i++) { const q = hash2(i, 21); palm(Math.floor(i * 60 + q * 30), 17 + Math.floor(hash2(i, 22) * 15), (hash2(i, 23) - 0.5) * 14); if (q > 0.6) { discW(near, i * 60 + 38, near.h - 5, 5, hex('#46a85c'), (x, y) => y < near.h - 3); discW(near, i * 60 + 36, near.h - 6, 3, hex('#7ccc68')); } }
    return { sky: s, layers: [far, near] };
  },
  fabbrica() {
    const s = sky(['#4c4468', '#6c5470', '#946874', '#bc8070', '#dc9c70', '#f0bc80', '#f6d49c']);
    discW(s, 640, 118, 26, hex('#ffd890')); discW(s, 640, 118, 21, hex('#ffecb8'));
    for (let i = 0; i < 15; i++) streak(s, i * 70 + hash2(i, 1) * 40, Math.floor(56 + hash2(i, 2) * 84), 40 + hash2(i, 3) * 90, ['#a87478', '#e8b088', '#c88c7c'][i % 3]);
    const plant = (L, col, hi, wins, seed, sc) => { const c = hex(col), h = hex(hi), W = H(wins); let x = 0, i = 0; while (x < L.w - 20) { const w = Math.floor((26 + hash2(i, seed) * 44) * sc), t = Math.floor((9 + hash2(i, seed + 1) * 16) * sc), kind = hash2(i, seed + 2);
      rectW(L, x, L.h - t, w, t, c); rectW(L, x, L.h - t, w, 1, h);
      if (kind < 0.4) for (let k = 0; k * 9 * sc < w - 5; k++) for (let z = 0; z < 6 * sc; z++) rectW(L, Math.floor(x + k * 9 * sc + z), Math.floor(L.h - t - z - 1), Math.ceil(9 * sc - z * 1.4), 1, z > 5 * sc - 1 ? h : c); // tetto a sega
      const n = kind > 0.45 ? 1 + Math.floor(hash2(i, seed + 3) * 3) : 0; for (let k = 0; k < n; k++) { const cx = Math.floor(x + 5 + k * 11 * sc), ch = Math.floor((22 + hash2(k, i) * 18) * sc), cw = Math.max(3, Math.round(4 * sc)); rectW(L, cx, L.h - t - ch, cw, ch, c); rectW(L, cx, L.h - t - ch, 1, ch, h); rectW(L, cx - 1, L.h - t - ch, cw + 2, 2, h); rectW(L, cx, L.h - t - ch + 5, cw, 2, hex('#c8604c'));
        plume(L, cx + cw / 2, L.h - t - ch - 3, sc, mix(col, '#e0b090', 0.4), mix(col, '#f8dcb0', 0.62), i + k); }
      if (kind > 0.85) { const r = Math.floor(8 * sc); discW(L, x + w - r, L.h - t - r * 0.7, r, c); discW(L, x + w - r - 1, L.h - t - r * 0.9, r * 0.6, h); }
      for (let a = 3; a < w - 3; a += 5) for (let y = 4; y < t - 2; y += 5) if (hash2(a + x, y, seed) < 0.42) rectW(L, x + a, L.h - t + y, 2, 2, W[Math.floor(hash2(a, y + x) * W.length)]);
      x += w + Math.floor(hash2(i, seed + 6) * 5); i++; } };
    const far = layer(FAR, 92); plant(far, '#a47474', '#c09080', ['#ffd890', '#c89080'], 3, 0.8);
    const near = layer(NEAR, 124); plant(near, '#544058', '#7c5c6a', ['#ffc85a', '#ff9a48', '#6c5068'], 11, 1.05);
    return { sky: s, layers: [far, near] };
  },
  bosco() {
    const s = sky(['#120e30', '#1a1440', '#261c54', '#362868', '#4a3a7c', '#625090', '#7a68a0']);
    stars(s, 170, ['#ffffff', '#c8b8f0', '#8a78c0'], 4, 110);
    discW(s, 420, 82, 30, hex('#5c4c8c'), (x, y) => bayer(x, y) < 0.5); discW(s, 420, 82, 24, hex('#f4ecc8')); discW(s, 424, 85, 20, hex('#e4d8ac'), (x, y) => (x - 415) ** 2 + (y - 77) ** 2 > 400); for (const [x, y, r] of [[412, 74, 4], [428, 88, 5], [421, 96, 2.6], [434, 74, 2.4]]) discW(s, x, y, r, hex('#d4c698'));
    for (let i = 0; i < 12; i++) streak(s, i * 86 + hash2(i, 1) * 50, Math.floor(70 + hash2(i, 2) * 66), 50 + hash2(i, 3) * 90, i % 2 ? '#42347a' : '#5a4a90');
    const spooky = (L, seed, c, lit, gap, hmin, hvar) => { for (let x = 0, i = 0; x < L.w; i++, x += gap * (0.6 + hash2(i, seed) * 0.8)) pine(L, Math.floor(x), L.h - 1, Math.floor(hmin + hash2(i, seed + 1) * hvar), hex(c), hex(lit)); };
    const far = layer(FAR, 84); hills(far, 14, 7, 9, 3, ['#6a58a0', '#544688', '#4c3e7e', '#443674']);
    // Castello lontano con le finestre accese.
    const k = hex('#3c3070'), kl = hex('#5c4c94'), w = hex('#ffc850'); for (const [x, bw, h] of [[700, 44, 26], [694, 9, 40], [738, 10, 44], [716, 12, 52]]) { rectW(far, x, far.h - 10 - h, bw, h + 4, k); rectW(far, x, far.h - 10 - h, 1, h, kl); if (bw < 20) for (let q = 0; q <= bw; q++) rectW(far, Math.round(x - 1 + q / 2), Math.round(far.h - 10 - h - q * 1.3), Math.max(1, bw + 2 - q), 2, q < 2 ? kl : k); } for (const [x, y] of [[698, 44], [742, 46], [721, 54], [721, 46], [708, 24], [728, 24]]) rectW(far, x, far.h - y, 2, 3, w);
    spooky(far, 5, '#3a2e6e', '#4c3e84', 11, 12, 16);
    const near = layer(NEAR, 56); spooky(near, 9, '#1c1640', '#2c2458', 15, 18, 30); hills(near, 8, 4, 16, 6, ['#3c3068', '#241c4a', '#1e1842', '#181238']);
    for (let i = 0; i < 24; i++) { const x = Math.floor(hash2(i, 31) * NEAR), y = near.h - 8 - Math.floor(hash2(i, 32) * 10); rectW(near, x, y, 2, 1, hex('#ffd84a')); rectW(near, x + 4, y, 2, 1, hex('#ffd84a')); }
    return { sky: s, layers: [far, near] };
  },
  ghiaccio() {
    const s = sky(['#3c6cc0', '#5486d0', '#70a2de', '#90bcea', '#b2d4f2', '#d2e8f8', '#eaf6fc']);
    // Aurora: tende verticali a retino.
    const au = H(['#6ae8c8', '#7ad8f0', '#a8b4f8']); for (let x = 0; x < SKY_W; x++) for (let a = 0; a < 2; a++) { const y0 = 34 + a * 22 + n1(x, SKY_W, 5 + a, 7 + a) * 38, L = 12 + n1(x, SKY_W, 90, 3 + a, 1) * 26; for (let d = 0; d < L; d++) if (bayer(x, d) < (1 - d / L) * 0.62) setW(s, x, y0 + d, au[Math.min(2, Math.floor(d / L * 3))]); }
    for (let i = 0; i < 6; i++) cloud(s, i * 170 + hash2(i, 1) * 60, 124 + hash2(i, 2) * 20, 50 + hash2(i, 3) * 50, ['#ffffff', '#eef6fe', '#ccdff2'], i + 5);
    const far = layer(FAR, 92); for (let i = 0; i < 9; i++) peak(far, i * 128 + 64 + (hash2(i, 9) - 0.5) * 40, 54 + hash2(i, 8) * 34, 72 + hash2(i, 7) * 22, ['#8cb0dc', '#7ca0d0', '#6488c0', '#ffffff', '#c4d8f0'], { seed: i + 2, snow: 0.42 });
    for (let i = 0; i < 10; i++) peak(far, i * 115 + (hash2(i, 19) - 0.5) * 30, 24 + hash2(i, 18) * 18, 50 + hash2(i, 17) * 20, ['#a4c4e8', '#94b4dc', '#7c9ecc', '#ffffff', '#d4e4f6'], { seed: i + 22, snow: 0.34 });
    const near = layer(NEAR, 48); for (let x = 4, i = 0; x < NEAR; i++, x += 8 + hash2(i, 3) * 15) pine(near, Math.floor(x), near.h - 5, Math.floor(15 + hash2(i, 4) * 25), hex('#2c6478'), hex('#3c7c8c'), hex('#eef8ff')); hills(near, 9, 4, 13, 6, ['#ffffff', '#f2f8fe', '#e2edf9', '#d0e0f2']);
    return { sky: s, layers: [far, near] };
  },
  vulcano() {
    const s = sky(['#1e0e20', '#361628', '#56202e', '#803030', '#b04a34', '#dc7440', '#f4a45c']);
    for (let i = 0; i < 9; i++) cloud(s, i * 114 + hash2(i, 1) * 50, 62 + hash2(i, 2) * 50, 70 + hash2(i, 3) * 70, ['#7a3a3c', '#5c2a34', '#421e2c'], i + 3);
    for (let i = 0; i < 60; i++) setW(s, hash2(i, 5) * SKY_W, 50 + hash2(i, 6) * 100, hex(i % 3 ? '#ffb04a' : '#ff6a2a'));
    const far = layer(FAR, 124), Lv = H(['#fff0a0', '#ffb03a', '#f0561e']);
    const flow = (seed) => (dx, z, h, c) => { for (let k = 0; k < 3; k++) { const p = (k - 1) * (h - z) * 0.4 + Math.sin(z * 0.17 + k * 2 + seed) * 4, w = 2.6 - k * 0.3; if (z > h * [0.16, 0.05, 0.3][k] && Math.abs(dx - p) < w) return Math.abs(dx - p) < 0.9 ? Lv[0] : Lv[1]; if (z > h * [0.16, 0.05, 0.3][k] && Math.abs(dx - p) < w + 1.2) return Lv[2]; } return z > h * 0.78 ? Lv[2] : c; };
    for (let i = 0; i < 9; i++) peak(far, i * 128 + 20, 22 + hash2(i, 8) * 16, 60, ['#8a4444', '#763a40', '#5a2c38', '#000', '#000'], { seed: i + 2 });
    for (const [x, h, w, q] of [[190, 66, 92, 1], [560, 52, 76, 2], [880, 74, 104, 3]]) { const top = far.h - h * 0.8; plume(far, x, top, 1.5, hex('#5a2a34'), hex('#94484a'), q); plume(far, x - 6, top + 3, 1.2, hex('#5a2a34'), hex('#94484a'), q + 5); for (let k = 0; k < 16; k++) { const a = -Math.PI / 2 + (hash2(k, q) - 0.5) * 1.7, d = 3 + hash2(k, q + 1) * 15; discW(far, x + Math.cos(a) * d, top + Math.sin(a) * d, 1.3, Lv[k % 3]); } peak(far, x, h, w, ['#7a3c40', '#64323a', '#472430', '#000', '#000'], { seed: q, crater: 0.24, lava: flow(q) }); }
    const near = layer(NEAR, 46); for (let i = 0, x = 0; x < NEAR; i++, x += 22 + hash2(i, 2) * 30) peak(near, Math.floor(x), 12 + hash2(i, 3) * 28, 11 + Math.floor(hash2(i, 4) * 18), ['#4c2c38', '#3c222e', '#281620', '#000', '#000'], { seed: i + 3 });
    hills(near, 6, 3, 18, 6, ['#e0602a', '#38202a', '#2e1a24', '#26141e']);
    return { sky: s, layers: [far, near] };
  },
  neon() {
    const s = sky(['#0a0824', '#140e3c', '#241454', '#3e1a6c', '#64247e', '#94308a', '#c44890']);
    stars(s, 130, ['#ffffff', '#a8a0f0', '#6a60b0'], 4, 96);
    // Sole a strisce.
    const sun = H(['#ffe86a', '#ffc05a', '#ff8a6a', '#ff5a8a', '#f03ca0']); for (let y = 84; y < 158; y++) for (let x = 470; x < 554; x++) { const d = Math.hypot(x + 0.5 - 512, y + 0.5 - 121); if (d < 37 && !(y > 112 && (y - 112) % 7 < 1 + (y - 112) / 11)) setW(s, x, y, ditherPick(sun, (y - 84) / 74, x, y)); }
    const city = (L, seed, body, side, wins, w0, wv, h0, hv, o, signs) => { let x = 0, i = 0; const W = H(wins), c = hex(body), d = hex(side); while (x < L.w - 8) { const w = Math.floor(w0 + hash2(i, seed) * wv), h = Math.floor(h0 + hash2(i, seed + 1) ** 2 * hv), k = hash2(i, seed + 2); tower(L, x, Math.min(w, L.w - x), h, c, d, W, seed + i, o);
      if (k > 0.55) { const t = Math.floor(w * 0.5); rectW(L, x + (w - t >> 1), L.h - h - 5, t, 5, c); } if (k > 0.7) { rectW(L, x + (w >> 1), L.h - h - 16, 1, 12, d); setW(L, x + (w >> 1), L.h - h - 17, hex('#ff4a5a')); }
      if (signs && k < 0.5) { const n = hex(['#ff4ac8', '#4af0ff', '#ffe04a', '#7aff9a'][i % 4]), n2 = mix(['#ff4ac8', '#4af0ff', '#ffe04a', '#7aff9a'][i % 4], '#ffffff', 0.6); if (k < 0.22) { rectW(L, x + 2, L.h - h + 5, 5, Math.min(26, h - 12), hex('#120c30')); for (let q = 0; q < Math.min(24, h - 14); q += 4) rectW(L, x + 3, L.h - h + 6 + q, 3, 3, q % 8 ? n : n2); } else { rectW(L, x, L.h - h, w, 1, n2); rectW(L, x, L.h - h + 1, w, 1, n); } }
      x += w + (hash2(i, seed + 5) > 0.7 ? 3 : 0); i++; } };
    const far = layer(FAR, 108); city(far, 3, '#4c2478', '#3c1c68', ['#ff9ac0', '#c86ac8', '#ffd0a0'], 9, 13, 18, 52, { wx: 3, wy: 4, p: 0.3 });
    const near = layer(NEAR, 112); city(near, 8, '#1c1648', '#120e34', ['#ffd86a', '#fff0b0', '#4af0ff', '#ff7ad8'], 16, 22, 16, 58, { wx: 4, wy: 5, p: 0.4 }, true);
    return { sky: s, layers: [far, near] };
  },
  stelle() {
    const b = bmp(SKY_W, SKY_H), c = H(['#0a0726', '#120c38', '#1e124e', '#341a68', '#54247e', '#7c3490', '#a84c9c']);
    for (let y = 0; y < SKY_H; y++) for (let x = 0; x < SKY_W; x++) { const v = fnoise(x, y * 1.6, SKY_W, SKY_W, 6, 3, 4), g = Math.exp(-(((y - 96 - Math.sin(x * TAU / SKY_W) * 26) / 40) ** 2)); b.px[y * SKY_W + x] = ditherPick(c, Math.max(0, (v - 0.34) * 1.9 * g + y / SKY_H * 0.2), x, y); }
    stars(b, 420, ['#ffffff', '#c8c0ff', '#ffe0a0', '#8a7ad0', '#7ad8f0'], 9, SKY_H);
    // Spirale e pianeti lontani.
    for (let i = 0; i < 260; i++) { const a = i * 0.034 + hash2(i, 5) * 0.22, r = 2.4 * Math.exp(a * 0.29); for (const o of [0, Math.PI]) setW(b, 760 + Math.cos(a + o) * r, 70 + Math.sin(a + o) * r * 0.45, hex(i < 60 ? '#fff4d8' : i < 150 ? '#f0a8e0' : '#9a78e0')); } discW(b, 760, 70, 3, hex('#fffbe8'));
    const planet = (x, y, r, cols, ringc) => { const C = H(cols); if (ringc) for (let a = 0; a < 240; a++) { const t = a * TAU / 240; if (Math.sin(t) < 0) for (const q of [1.5, 1.62, 1.8]) setW(b, x + Math.cos(t) * r * q, y + Math.sin(t) * r * q * 0.26 - Math.cos(t) * r * 0.3, hex(ringc)); } discW(b, x, y, r, C[2]); for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r) { const l = (-i * 0.6 - j * 0.7) / r + (bayer(i + 64, j + 64) - 0.5) * 0.3 + Math.sin(j * 0.6 + i * 0.12) * 0.16; setW(b, x + i, y + j, C[l > 0.42 ? 0 : l > -0.16 ? 1 : l > -0.56 ? 2 : 3]); } if (ringc) for (let a = 0; a < 240; a++) { const t = a * TAU / 240; if (Math.sin(t) >= 0) for (const q of [1.5, 1.62, 1.8]) setW(b, x + Math.cos(t) * r * q, y + Math.sin(t) * r * q * 0.26 - Math.cos(t) * r * 0.3, hex(ringc)); } };
    planet(210, 88, 24, ['#ffd8a0', '#f0a068', '#c0605c', '#6c3058'], '#e0c8ff'); planet(560, 116, 13, ['#c8fff0', '#6ad8d8', '#3a90b8', '#244878']); planet(930, 104, 17, ['#ffc8f0', '#e07ac8', '#a048a8', '#582870']);
    // Isole di cristallo sospese sotto la pista.
    const near = layer(MID, 40), K = H(['#e8d8ff', '#a88af0', '#7458cc', '#4a3698']);
    for (let i = 0; i < 22; i++) { const x = Math.floor(i * 64 + hash2(i, 1) * 36); for (let k = 0; k < 3; k++) { const h = Math.floor(8 + hash2(i, k + 2) * 25), w = 2 + Math.floor(hash2(i, k + 6) * 3), cx = x + (k - 1) * (w + 3), lean = (k - 1) * 0.22; for (let z = 0; z < h; z++) { const q = z > h - w * 1.6 ? Math.max(0, (h - z) / 1.6) : w; for (let a = -q; a <= q; a++) setW(near, cx + a + z * lean, near.h - 1 - z, a < -q * 0.5 ? K[0] : a < q * 0.2 ? K[1] : z < 5 ? K[3] : K[2]); } } }
    return { sky: b, layers: [near] };
  },
  // Alba dorata sopra un mare di nuvole, con pezzi di santuario sospesi.
  rovine() {
    const s = sky(['#4a7cb4', '#74a0c4', '#a8c0c4', '#e0ceac', '#f6c886', '#f8b070', '#f49c6c']);
    for (let r = 46; r > 25; r -= 5) discW(s, 770, 108, r, hex('#ffdf9c'), (x, y) => bayer(x, y) < 0.42 - r * 0.006); discW(s, 770, 108, 23, hex('#fff0bc')); discW(s, 770, 108, 19, hex('#fffbe0'));
    for (let i = 0; i < 8; i++) cloud(s, i * 128 + hash2(i, 1) * 60, 74 + hash2(i, 2) * 50, 66 + hash2(i, 3) * 60, ['#fff2d8', '#fad8b0', '#e8b490'], i + 3);
    const far = layer(FAR, 104), floatIsle = (L, x, y, w, seed, lit, mid, low, top) => { const [a, b, c, g] = H([lit, mid, low, top]);
      for (let i = -w; i <= w; i++) { const u = Math.abs(i) / w, d = (1 - u ** 1.4) * w * 0.9 * (0.75 + hash2(i >> 1, seed) * 0.4) + 2; for (let z = 0; z < d; z++) setW(L, x + i, y + z, z < 2 ? g : i < -w * 0.15 + hash2(z >> 2, seed) * 5 ? a : i > w * 0.4 || z > d * 0.72 ? c : b); }
      const n = 2 + Math.floor(hash2(seed, 4) * 3); for (let k = 0; k < n; k++) { const h = Math.floor(w * (0.5 + hash2(k, seed) * 0.6)), X = Math.round(x + (k - (n - 1) / 2) * w * 0.5), t = Math.max(2, Math.round(w * 0.13)); rectW(L, X, y - h, t, h, b); rectW(L, X, y - h, 1, h, a); rectW(L, X - 1, y - h - 2, t + 2, 2, a); if (k && hash2(k, seed + 1) > 0.3) rectW(L, Math.round(X - w * 0.5), y - h - 4, Math.round(w * 0.5) + t, 2, b); } };
    for (let i = 0; i < 9; i++) floatIsle(far, Math.floor(i * 128 + 30 + hash2(i, 1) * 60), Math.floor(34 + hash2(i, 2) * 40), Math.floor(9 + hash2(i, 3) * 14), i + 2, '#d8ac8c', '#c09480', '#a07c7c', '#b4a878');
    // Acquedotto spezzato che si perde nella foschia.
    const [q, q2, q3] = H(['#c49c84', '#d8b494', '#a88078']); for (let x = 380; x < 700; x++) { const u = (x - 380) % 32, h = 40; if ((x > 520 && x < 566) || x > 664) continue; for (let z = 0; z < h; z++) { const arch = u > 5 && u < 27 && z < 24 + Math.sqrt(Math.max(0, 121 - (u - 16) ** 2)) * 0.9; if (!arch) setW(far, x, far.h - 1 - z, z > h - 3 || u === 0 ? q2 : u > 28 ? q3 : q); } }
    const near = layer(NEAR, 40); for (const [w, base, seed, c] of [[62, 20, 11, ['#fbdcac', '#f0bc88', '#dc9870']], [74, 38, 23, ['#fff0cc', '#fad4a0', '#ecae7c']]]) for (let i = 0; i * w * 0.62 < NEAR; i++) cloud(near, i * w * 0.62 + hash2(i, seed) * 20, near.h, w * (0.8 + hash2(i, seed + 1) * 0.5), c, i + seed), rectW(near, 0, near.h - Math.floor(base * 0.14), NEAR, Math.floor(base * 0.14), hex(c[1]));
    return { sky: s, layers: [far, near] };
  },
  // Mattino velato sulla laguna: casette su palafitte, canneti e pini marittimi.
  laguna() {
    const s = sky(['#2a7ea8', '#4498b4', '#6cb4be', '#98ccc6', '#c0dcc8', '#e4e8c8', '#f8ecc4']);
    discW(s, 250, 96, 19, hex('#fff0b4')); discW(s, 250, 96, 15, hex('#fffbe0')); for (let i = 0; i < 16; i++) streak(s, i * 64 + hash2(i, 1) * 40, Math.floor(48 + hash2(i, 2) * 84), 50 + hash2(i, 3) * 90, ['#c8e4dc', '#eef0d8', '#a4d0cc'][i % 3]);
    for (let i = 0; i < 9; i++) { const x = 420 + i * 13 + hash2(i, 4) * 8, y = 60 + Math.abs(i - 4) * 5; for (const k of [-3, -2, -1, 1, 2, 3]) setW(s, x + k, y - (Math.abs(k) === 2 ? 1 : 0), hex('#4a6c78')); setW(s, x, y + 1, hex('#4a6c78')); }
    const far = layer(FAR, 60), [w1, w2, w3] = H(['#a8dcd0', '#6cc0b8', '#48a4a4']); hills(far, 26, 8, 7, 5, ['#9cc8bc', '#84b8b0', '#74a8a6', '#669a9c']);
    for (let y = 0; y < 13; y++) for (let x = 0; x < FAR; x++) setW(far, x, far.h - 13 + y, hash2(x >> (1 + (y >> 2)), y, 4) > 0.95 ? w1 : y < 1 ? w1 : y < 6 ? w2 : w3);
    // Paese di pescatori: case strette e colorate sull'acqua.
    for (const [x0, n] of [[120, 9], [520, 12], [900, 7]]) for (let i = 0; i < n; i++) { const w = 9 + Math.floor(hash2(i, x0) * 6), h = 11 + Math.floor(hash2(i, x0 + 1) * 11), x = x0 + i * 13, y = far.h - 12 - h, c = ['#e88a6c', '#f0c070', '#8cc0b0', '#e8e0c8', '#c87a88'][Math.floor(hash2(i, x0 + 2) * 5)]; rectW(far, x, y, w, h, hex(c)); rectW(far, x + w - 2, y, 2, h, mix(c, '#4a5a78', 0.34)); for (let k = 0; k < 4; k++) rectW(far, x - 1 + k, y - 1 - k, Math.max(1, w + 2 - k * 2), 1, hex(k % 2 ? '#b0584c' : '#c46858')); rectW(far, x + 2, y + 3, 2, 3, hex('#4a6c80')); rectW(far, x + 6, y + 3, 2, 3, hex('#4a6c80')); rectW(far, x + 1, far.h - 12, 1, 3, hex('#5a5c60')); rectW(far, x + w - 2, far.h - 12, 1, 3, hex('#5a5c60')); }
    const near = layer(NEAR, 58); for (let i = 0; i < 24; i++) { const q = hash2(i, 41), x = Math.floor(i * 68 + q * 34), h = Math.floor(24 + hash2(i, 42) * 18), l = Math.round((q - 0.5) * 9), k = Math.round((8 + hash2(i, 43) * 6) * 1.2); for (let z = 0; z < h; z++) rectW(near, x + Math.round(l * (z / h) ** 2), near.h - 4 - z, 2, 1, hex(z % 4 ? '#7c5c4c' : '#604438')); for (const [r, y, c] of [[1, 0, '#2c6458'], [0.86, -2, '#3c7c62'], [0.5, -4, '#5c9c6c']]) for (let a = -Math.round(k * r); a <= k * r; a++) { const t = Math.round(5 * r * Math.sqrt(1 - (a / (k * r + 0.5)) ** 2)); rectW(near, x + l + 1 + a - (y ? 1 : 0), near.h - 4 - h + y - t, 1, t + 2, hex(c)); } }
    hills(near, 8, 4, 14, 8, ['#d4d08c', '#a8b470', '#90a464', '#7c9258']); for (let i = 0; i < 420; i++) { const x = Math.floor(hash2(i, 51) * NEAR), h = Math.floor(6 + hash2(i, 52) * 10); rectW(near, x, near.h - 6 - h, 1, h, hex(['#b4b468', '#8c9c50', '#c8bc78'][i % 3])); if (i % 4 === 0) rectW(near, x, near.h - 8 - h, 1, 4, hex('#7a5038')); }
    return { sky: s, layers: [far, near] };
  },
  // Mattina di nebbia sullo scalo: gru a cavalletto, silos e pile di container.
  scalo() {
    const s = sky(['#5c7490', '#7088a0', '#8a9eb0', '#a6b4be', '#c4c4c0', '#dccdb8', '#ecd2ac']);
    for (let i = 0; i < 8; i++) cloud(s, i * 130 + hash2(i, 1) * 50, 60 + hash2(i, 2) * 60, 80 + hash2(i, 3) * 70, ['#ccd4d8', '#b0bcc6', '#98a6b4'], i + 3); for (let i = 0; i < 9; i++) streak(s, i * 114 + hash2(i, 5) * 50, 122 + hash2(i, 6) * 28, 70 + hash2(i, 7) * 80, '#e8d4b8');
    const crane = (L, x, h, w, c, l, k) => { const [C, B] = H([c, l]); rectW(L, x, L.h - h, w, 4, C); rectW(L, x, L.h - h, w, 1, B); for (let a = 0; a < w; a += 4) setW(L, x + a, L.h - h + 2, B); for (const q of [w * 0.24, w * 0.7]) { for (let z = 0; z < h - 3; z++) { rectW(L, Math.round(x + q - z * 0.04), L.h - 1 - z, 2, 1, C); rectW(L, Math.round(x + q + 7 + z * 0.04), L.h - 1 - z, 2, 1, C); } for (let z = 8; z < h - 6; z += 12) rectW(L, Math.round(x + q), L.h - z, 9, 1, C); } rectW(L, Math.round(x + w * 0.45), L.h - h + 4, 1, 13, C); rectW(L, Math.round(x + w * 0.45) - 6, L.h - h + 17, 13, 6, hex(k)); };
    const far = layer(FAR, 92); hills(far, 14, 5, 8, 3, ['#a8b2bc', '#9ca8b4', '#94a0ae', '#8c98a8']); for (let i = 0; i < 10; i++) { const x = Math.floor(i * 116 + hash2(i, 11) * 40), n = 2 + Math.floor(hash2(i, 12) * 3), h = Math.floor(26 + hash2(i, 13) * 18); if (i % 3 === 1) crane(far, x, 62 + Math.floor(hash2(i, 14) * 16), 78, '#8494a4', '#a4b0bc', '#a08c84'); else for (let k = 0; k < n; k++) { rectW(far, x + k * 13, far.h - h, 12, h, hex('#8e9cac')); rectW(far, x + k * 13, far.h - h, 3, h, hex('#a6b2be')); rectW(far, x + k * 13 + 10, far.h - h, 2, h, hex('#7c8a9c')); discW(far, x + k * 13 + 6, far.h - h, 6, hex('#98a6b4'), (a, y) => y < far.h - h); } }
    const near = layer(NEAR, 98), COL = ['#c8683a', '#3c7c88', '#b84a40', '#5c7ca4', '#d49a40', '#6c8a5c']; for (let i = 0; i < 8; i++) crane(near, Math.floor(i * 204 + hash2(i, 21) * 70), 72 + Math.floor(hash2(i, 22) * 20), 96, '#4c5668', '#74808f', COL[i % 6]);
    for (let x = 0, i = 0; x < NEAR - 30; i++, x += 31) { const n = Math.floor(hash2(i >> 1, 23) * 4.4); for (let k = 0; k < n; k++) { const c = COL[Math.floor(hash2(i, k + 24) * 6)], X = x + Math.floor(hash2(i, k) * 3), y = near.h - 6 - (k + 1) * 11; rectW(near, X, y, 30, 11, hex(c)); rectW(near, X, y, 30, 1, mix(c, '#ffffff', 0.34)); rectW(near, X, y + 10, 30, 1, mix(c, '#1c2030', 0.5)); for (let a = 2; a < 29; a += 3) rectW(near, X + a, y + 2, 1, 7, mix(c, '#1c2030', 0.24)); } }
    rectW(near, 0, near.h - 6, NEAR, 6, hex('#5c5a62')); rectW(near, 0, near.h - 6, NEAR, 1, hex('#8a8890')); for (let x = 0; x < NEAR; x += 34) { rectW(near, x, near.h - 14, 1, 9, hex('#3c4250')); setW(near, x, near.h - 15, hex(x % 68 ? '#ffb84a' : '#ff5a4a')); }
    return { sky: s, layers: [far, near] };
  },
  // Aria tersa in quota: catene di cime una dietro l'altra e il bosco che sale.
  crinale() {
    const s = sky(['#1c5cb4', '#2f74c8', '#4c90d8', '#74ace4', '#9cc8ee', '#c4e0f4', '#e8f2f6']);
    for (let i = 0; i < 7; i++) cloud(s, i * 146 + 20 + hash2(i, 1) * 60, 82 + hash2(i, 2) * 40, 46 + hash2(i, 3) * 60, ['#ffffff', '#e4eefa', '#bcd2ea'], i + 7);
    const far = layer(FAR, 116); for (let i = 0; i < 8; i++) peak(far, i * 144 + 40 + (hash2(i, 9) - 0.5) * 50, 62 + hash2(i, 8) * 44, 66 + hash2(i, 7) * 26, ['#90a4cc', '#7c92bf', '#6480b0', '#ffffff', '#c8d8ee'], { seed: i + 2, snow: 0.5 });
    for (let i = 0; i < 9; i++) peak(far, i * 128 + (hash2(i, 19) - 0.5) * 40, 34 + hash2(i, 18) * 22, 60 + hash2(i, 17) * 20, ['#8898a8', '#748698', '#5c7088', '#f4f9ff', '#c0d0e4'], { seed: i + 22, snow: 0.62 });
    const mid = layer(MID, 52); hills(mid, 24, 13, 8, 4, ['#a4cc84', '#7cac6c', '#689a64', '#588a5c']); for (let i = 0; i < 90; i++) { const x = Math.floor(i * 15.6 + hash2(i, 3) * 12), h = Math.floor(22 + (n1(x, MID, 8, 4) - 0.5) * 26); if (n1(x, MID, 7, 9) > 0.44) pine(mid, x, mid.h - h + 3, 8 + hash2(i, 4) * 8, hex('#40785c'), hex('#5c946c')); }
    for (const x of [310, 760, 1190]) { const y = mid.h - Math.floor(24 + (n1(x, MID, 8, 4) - 0.5) * 26) - 7; rectW(mid, x, y, 14, 9, hex('#a86c44')); rectW(mid, x + 10, y, 4, 9, hex('#7c4c34')); for (let k = 0; k < 6; k++) rectW(mid, x - 3 + k, y - k, 20 - k * 2, 1, hex(k > 2 ? '#ffffff' : '#c8d8ea')); rectW(mid, x + 3, y + 3, 3, 3, hex('#ffd87a')); }
    const near = layer(NEAR, 62); for (let x = 4, i = 0; x < NEAR; i++, x += 9 + hash2(i, 3) * 17) pine(near, Math.floor(x), near.h - 4, Math.floor(18 + hash2(i, 4) ** 1.6 * 38), hex(i % 3 ? '#20604c' : '#1c5446'), hex('#3a8060'), i % 4 ? 0 : hex('#e8f2fa')); hills(near, 8, 4, 13, 6, ['#b8d890', '#7cac60', '#689c58', '#588c50']);
    return { sky: s, layers: [far, mid, near] };
  },
};
export const buildBackdrop = (theme) => (THEMES[theme] || THEMES.prato)();
