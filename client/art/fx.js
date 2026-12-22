// Effetti: fotogrammi disegnati a pixel, pochi colori e bordi netti.
import { bmp, set, disc, line, poly, outline, sprite, hex, hash2, mix, fromAscii } from './pix.js';
import { DRIFT_LEVELS } from '/shared/constants.js';

const TAU = Math.PI * 2;
const center = (b, ppu = 2.4) => sprite(b, ppu, b.w / 2, b.h / 2);

/** Scintilla a croce: nucleo bianco, braccia del colore del livello, che si accorcia e ruota di 45°. */
function spark(color, n, R) {
  const light = mix(color, '#ffffff', 0.55);
  return Array.from({ length: n }, (_, i) => {
    const b = bmp(R * 2 + 3, R * 2 + 3), c = R + 1, r = R * [0.7, 1, 0.8, 0.5, 0.3][i], dg = i % 2 ? r * 0.55 : r * 0.35;
    for (let q = Math.round(r); q >= 0; q--) for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) set(b, c + x * q, c + y * q, q > r * 0.55 ? hex(color) : light);
    for (let q = Math.round(dg); q >= 0; q--) for (const [x, y] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) set(b, c + x * q, c + y * q, hex(color));
    if (i < 3) for (const [x, y] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], ...(i < 2 ? [[1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2]] : [])]) set(b, c + x, c + y, hex('#ffffff'));
    return center(b);
  });
}
/** Grappolo di palle a strati: ogni strato è lo stesso grappolo ristretto verso la luce, così le palle si fondono. */
function cluster(b, balls, cols) {
  cols.forEach((c, j) => { const k = 1 - j / cols.length; for (const [x, y, r] of balls) if (r * k > 0.4) disc(b, x - (1 - k) * r * 0.42, y - (1 - k) * r * 0.55, r * (0.2 + 0.8 * k), c); });
}
/** Sbuffo: si allarga, poi le palle si allontanano e rimpiccioliscono fino a sparire. */
function puff(cols, n, R, seed, lobes = 7) {
  return Array.from({ length: n }, (_, i) => {
    const f = i / (n - 1), S = R * 2 + 6, b = bmp(S, S), rr = R * (0.5 + 0.5 * Math.sqrt(f)), sh = f < 0.4 ? 1 : 1 - (f - 0.4) * 1.25, balls = [];
    for (let k = 0; k < lobes; k++) { const a = k * TAU / lobes + seed, d = rr * (0.46 + f * 0.26); balls.push([S / 2 + Math.cos(a) * d, S / 2 + 1 + Math.sin(a) * d * 0.84 - f * 3, rr * (0.42 + hash2(k, seed) * 0.16) * sh]); }
    if (f < 0.75) balls.push([S / 2, S / 2 - f * 3, rr * 0.56 * sh]);
    cluster(b, balls, cols);
    return center(b);
  });
}
function explosion(n = 11) {
  const S = 108, C = S / 2, W = '#fffbe0', Y = '#ffe45a', O = '#ff9a22', R1 = '#ee4a1e', R2 = '#9a2834', s1 = '#6e5f6e', s2 = '#4c4252', s3 = '#8d7f8c';
  const heat = [[Y, W], [O, Y, W], [R1, O, Y, W], [R1, O, Y, W], [R2, R1, O, Y], [R2, R1, O, Y], [s2, R2, R1, O], [s2, s1, R2, R1], [s2, s1, s3], [s2, s1, s3], [s2, s1]];
  return Array.from({ length: n }, (_, i) => {
    const f = i / (n - 1), b = bmp(S, S), R = 48 * (0.34 + 0.66 * (1 - (1 - f) ** 2.6)), sh = f < 0.55 ? 1 : 1 - (f - 0.55) * 1.9, balls = [];
    if (i < 4) for (let k = 0; k < 11; k++) { const a = k * TAU / 11 + 0.2, L = R * (1.05 + hash2(k, 4) * 0.35), w = 0.13; poly(b, [[C + Math.cos(a) * L, C + Math.sin(a) * L], [C + Math.cos(a - w) * R * 0.6, C + Math.sin(a - w) * R * 0.6], [C + Math.cos(a + w) * R * 0.6, C + Math.sin(a + w) * R * 0.6]], i < 2 ? Y : O); }
    for (let k = 0; k < 10; k++) { const a = k * TAU / 10 + hash2(k, 6) * 0.4, d = R * (0.55 + hash2(k, 2) * 0.1 + f * 0.05); balls.push([C + Math.cos(a) * d, C + Math.sin(a) * d - f * 8, R * (0.3 + hash2(k, 3) * 0.13) * sh]); }
    for (let k = 0; k < 5; k++) { const a = k * TAU / 5 + 0.6; balls.push([C + Math.cos(a) * R * 0.24, C + Math.sin(a) * R * 0.24 - f * 8, R * 0.42 * sh]); }
    cluster(b, balls, heat[i]);
    if (i > 0 && i < 8) for (let k = 0; k < 13; k++) { const a = k * 2.1 + 0.7, d = R * (0.98 + hash2(k, 8) * 0.16); disc(b, C + Math.cos(a) * d, C + Math.sin(a) * d - f * 7, 3 * (1 - f), [Y, O, R1][k % 3]); }
    return sprite(b, 1.5, C, C + 30);
  });
}
function flameJet(n = 5) {
  return Array.from({ length: n }, (_, i) => {
    const b = bmp(19, 26), w = [0, 1.2, 0.3, -1.2, -0.4][i], h = [1, 0.86, 1.06, 0.8, 0.94][i];
    for (const [c, k] of [['#e8401e', 1], ['#ff9626', 0.72], ['#ffe25a', 0.46], ['#fffbe6', 0.24]]) for (let q = 0; q <= 18; q++) { const u = q / 18; disc(b, 9.5 + w * u * 2.4, 6 + u * 18 * h * (0.45 + k * 0.55), Math.max(0.6, 5.8 * k * (1 - u * 0.88)), c); }
    return sprite(b, 2.4, 9.5, 5);
  });
}
const starPts = (cx, cy, R, r, a0, n = 5) => Array.from({ length: n * 2 }, (_, i) => { const a = a0 - Math.PI / 2 + i * Math.PI / n, q = i % 2 ? r : R; return [cx + Math.cos(a) * q, cy + Math.sin(a) * q]; });

const NOTE = [['..kkkkkkk', '..kpppppk', '..kpkkkpk', '..kpk.kpk', '..kpk.kpk', 'kkkpkkkpk', 'kpppkpppk', 'kpppkpppk', '.kkk.kkk.'], ['...kkk..', '...kykk.', '...kyyyk', '...kykyk', '...kykk.', 'kkkyk...', 'kyyyk...', 'kyyyk...', '.kkk....']];

const FX = {
  scintilla1: () => spark(DRIFT_LEVELS[0].color, 5, 6), scintilla2: () => spark(DRIFT_LEVELS[1].color, 5, 7), scintilla3: () => spark(DRIFT_LEVELS[2].color, 5, 8),
  polvere: () => puff(['#a8906c', '#d9c5a0', '#f2e6cc'], 6, 11, 1), fumo: () => puff(['#85869a', '#b9bac8', '#e6e6ee'], 6, 13, 2),
  fiamma: () => flameJet(),
  stella: () => Array.from({ length: 6 }, (_, i) => { const b = bmp(19, 19), R = [5, 8, 8, 7, 5, 3][i]; poly(b, starPts(9.5, 9.5, R, R * 0.46, i * 0.21), '#ffe04a'); poly(b, starPts(9.5, 9, R * 0.5, R * 0.26, i * 0.21), '#fffbe0'); return center(outline(b, '#a85a10')); }),
  schizzo: () => Array.from({ length: 6 }, (_, i) => { const f = (i + 1) / 6, b = bmp(34, 30); for (let k = 0; k < 11; k++) { const vx = (k - 5) * 2.7, vy = 24 + hash2(k, 2) * 16 - Math.abs(k - 5) * 2.4, x = 17 + vx * f, y = 26 - vy * f + 27 * f * f, r = (2.6 + hash2(k, 5)) * (1.1 - f * 0.8); if (y < 29) { disc(b, x, y, r, '#4aa8e8'); disc(b, x - 0.5, y - 0.6, r * 0.55, '#d8f4ff'); } } return sprite(b, 2, 17, 26); }),
  esplosione: () => explosion(),
  fulmine: () => Array.from({ length: 4 }, (_, i) => { const b = bmp(34, 124), P = []; for (let k = 0; k <= 7; k++) P.push([17 + (k && k < 7 ? (k % 2 ? 1 : -1) * (5 + hash2(k, i) * 7) : 0), 2 + k * 17]); if (i < 3) { for (const [c, w] of [['#ff9a22', 7], ['#ffe04a', 5], ['#fffef0', 2]]) for (let k = 0; k < 7; k++) line(b, ...P[k], ...P[k + 1], c, w * (i === 2 ? 0.6 : 1)); } else for (let k = 0; k < 7; k++) line(b, ...P[k], ...P[k + 1], '#ffe04a', 1); return sprite(b, 1.2, 17, 121); }),
  vento: () => Array.from({ length: 4 }, (_, i) => { const b = bmp(30, 9); for (const [y, x0, l] of [[1, 6, 18], [4, 0, 26], [7, 9, 15]]) { const o = (i * 4 + y) % 8; for (let x = x0 + o; x < Math.min(30, x0 + o + l * (1 - i * 0.16)); x++) set(b, x, y, hex(x < x0 + o + 4 ? '#ffffff' : '#c8ecff')); } return center(b); }),
  nota: () => NOTE.map((r) => center(fromAscii(r, { k: '#3a1a4a', p: '#ff7ab8', y: '#ffd23a' }), 1.6)),
  inchiostro: () => Array.from({ length: 5 }, (_, i) => {
    const b = bmp(60, 60), s = i * 7 + 1; disc(b, 30, 28, 15 + hash2(s, 1) * 3, '#1a1430');
    for (let k = 0; k < 11; k++) { const a = k * TAU / 11 + hash2(k, s) * 0.5, d = 15 + hash2(k, s + 1) * 9, r = 2.4 + hash2(k, s + 2) * 3.4; line(b, 30, 28, 30 + Math.cos(a) * d, 28 + Math.sin(a) * d, '#1a1430', r * 1.1); disc(b, 30 + Math.cos(a) * d, 28 + Math.sin(a) * d, r, '#1a1430'); }
    for (const [x, l] of [[22, 14], [31, 22], [38, 11]]) { const q = l * (0.6 + hash2(x, s) * 0.5); line(b, x, 34, x, 34 + q, '#1a1430', 3); disc(b, x + 0.5, 34 + q, 2.4, '#1a1430'); }
    disc(b, 24, 21, 4, '#4a3a80'); disc(b, 23, 20, 2, '#a89ae0'); disc(b, 31, 18, 1.4, '#4a3a80'); return center(b, 1.6);
  }),
};
export const FX_NAMES = Object.keys(FX);
const cache = new Map();
export function fxFrames(name) {
  if (!cache.has(name)) cache.set(name, (FX[name] || FX.fumo)());
  return cache.get(name);
}
