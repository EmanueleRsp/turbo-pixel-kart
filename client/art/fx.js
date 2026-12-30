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

/** Pezzi delle feste d'arrivo: per ognuna, una lista di pezzi che girano su se stessi (fotogrammi in ciclo). */
const bit = (w, h, draw) => center(outline((() => { const b = bmp(w, h); draw(b); return b; })(), (c) => mix(c, '#2a1430', 0.55)));
const turn = (n, fn) => Array.from({ length: n }, (_, i) => fn(i * TAU / n, i));
const PARTY = {
  '': () => ['#ff5a8a', '#ffcf33', '#3fb8e8', '#6fdc7a'].map((c) => turn(6, (a) => bit(9, 9, (b) => { const w = Math.max(0.7, Math.abs(Math.cos(a)) * 2.6); poly(b, [[4.5 - w, 1.5 + Math.sin(a)], [4.5 + w, 1.5 - Math.sin(a)], [4.5 + w, 7.5 - Math.sin(a)], [4.5 - w, 7.5 + Math.sin(a)]], Math.cos(a) > 0 ? c : mix(c, '#ffffff', 0.35)); }))),
  stelle: () => [['#ffcf33', '#fff6c8'], ['#ff8a3c', '#ffe0b0'], ['#ffffff', '#ffffff']].map(([c, l], k) => turn(5, (_, i) => bit(15 - k, 15 - k, (b) => { const m = b.w / 2, R = m - 1.6; poly(b, starPts(m, m, R, R * 0.46, i * TAU / 25), c); poly(b, starPts(m, m, R * 0.5, R * 0.25, i * TAU / 25), l); }))),
  petali: () => [['#ff9cc2', '#ffd9e8'], ['#ffffff', '#ffe3ee'], ['#f0608f', '#ff9cc2']].map(([c, l]) => turn(8, (a) => bit(13, 13, (b) => {
    const u = Math.cos(a), v = Math.sin(a), at = (p, q) => [6.5 + p * u - q * v, 6.5 + p * v + q * u];
    poly(b, [at(-4.4, 0), at(-1.6, 2.6), at(2.4, 2.4), at(4.6, 1), at(3.4, 0), at(4.6, -1), at(2.4, -2.4), at(-1.6, -2.6)], c); poly(b, [at(-3, 0), at(0, 1), at(2.4, 0), at(0, -1)], l);
  }))),
  palloncini: () => ['#f0405c', '#3f7dff', '#ffcf33', '#5bbf6a'].map((c) => turn(4, (a) => bit(15, 26, (b) => { const s = Math.sin(a); for (let y = 15; y < 25; y++) set(b, 7 + s * Math.sin(y * 0.7) * 1.2, y, hex('#e8e4dc')); poly(b, [[5.5, 16.5], [9.5, 16.5], [7.5, 13]], c); for (const [r, col] of [[1, mix(c, '#401030', 0.22)], [0.84, c]]) for (let y = 0; y < 15; y++) for (let x = 0; x < 15; x++) if (((x + 0.5 - 7.5 + (1 - r)) / (5.8 * r)) ** 2 + ((y + 0.5 - 7.6 + (1 - r)) / (6.6 * r)) ** 2 < 1) set(b, x, y, hex(col)); disc(b, 5.4 + s * 0.4, 5, 1.3, '#ffffff'); }))),
  // Gemma viola: schegge sfaccettate che girando prendono luce una faccia per volta.
  ametista: () => [1, 0.74, 0.5].map((k) => turn(6, (a, i) => bit(Math.ceil(15 * k) + 2, Math.ceil(21 * k) + 2, (b) => {
    const m = b.w / 2, h = b.h - 2, w = (m - 1.2) * (0.62 + 0.38 * Math.abs(Math.cos(a))), x = m + Math.sin(a) * w * 0.45, P = (p, q) => [p, 1 + q * h], faces = ['#5c2aa8', '#a85cf0', '#d9b0ff'];
    poly(b, [P(m, 0), P(m - w, 0.3), P(m - w, 0.68), P(m, 1), P(x, 0.68), P(x, 0.3)], faces[i % 3 === 0 ? 2 : 1]); poly(b, [P(m, 0), P(x, 0.3), P(x, 0.68), P(m, 1), P(m + w, 0.68), P(m + w, 0.3)], faces[i % 3 === 1 ? 1 : 0]);
    if (i % 3 === 0) for (const [p, q] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) set(b, m - w * 0.4 + p, 1 + h * 0.36 + q, hex('#ffffff'));
  }))),
};

const FX = {
  luccichio: () => spark('#ffcf33', 5, 5), brillio: () => spark('#7fe9ff', 5, 5),
  scintilla1: () => spark(DRIFT_LEVELS[0].color, 5, 6), scintilla2: () => spark(DRIFT_LEVELS[1].color, 5, 7), scintilla3: () => spark(DRIFT_LEVELS[2].color, 5, 8),
  polvere: () => puff(['#a8906c', '#d9c5a0', '#f2e6cc'], 6, 11, 1), fumo: () => puff(['#85869a', '#b9bac8', '#e6e6ee'], 6, 13, 2),
  fiamma: () => flameJet(),
  // Il filo chiaro attorno serve sulle piste rosse e di notte, dove il bordo scuro sparisce.
  allarme: () => ['#e8354a', '#ff7a2e'].map((c) => { const b = bmp(15, 28); poly(b, [[3.5, 3], [11.5, 3], [9.6, 17], [5.4, 17]], c); poly(b, [[5, 4], [7, 4], [7, 15], [6.2, 15]], '#ffd0c8'); disc(b, 7.5, 22, 2.6, c); return center(outline(outline(b, '#150f2b'), '#fff3dc'), 1.5); }),
  // Una goccia sola per lato, con la punta in su e mai alla stessa altezza dell'altra: due vicine e pari sembravano farfalle.
  sudore: () => Array.from({ length: 6 }, (_, i) => {
    const b = bmp(46, 32);
    for (const s of [-1, 1]) {
      const f = (i / 6 + (s > 0 ? 0.5 : 0)) % 1, x = Math.round(23 + s * (12 + f * 5)) + 0.5, y = Math.round(16 + f * 8) + 0.5;
      poly(b, [[x - 4, y - 1.5], [x + 4, y - 1.5], [x + 0.4, y - 12], [x - 0.4, y - 12]], '#4fc3ff'); disc(b, x, y, 4.6, '#4fc3ff'); disc(b, x + 1.6, y + 1.6, 1.9, '#2a86e0'); disc(b, x - 1.8, y - 0.6, 1.5, '#ffffff');
    }
    return center(outline(outline(b, '#150f2b'), '#eefaff'), 1.4);
  }),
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
/** Bolla scudo attorno a un kart: orlo iridescente pieno, un velo a retino verso il bordo e due riflessi che scorrono. */
function bubble(n = 8) {
  const S = 78, C = S / 2, R = 36, hues = ['#6fe3ff', '#8fa8ff', '#e79aff', '#8ff0d8'].map(hex), white = hex('#ffffff'), veil = hex('#bfeeff');
  return Array.from({ length: n }, (_, i) => {
    const b = bmp(S, S), f = i / n;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const dx = x + 0.5 - C, dy = y + 0.5 - C, a = Math.atan2(dy, dx), r = R + Math.sin(a * 3 + f * TAU) * 0.9, q = Math.hypot(dx, dy) / r;
      if (q > 1) continue;
      const hue = hues[(Math.floor((a / TAU + 0.5 + f) * 12) % 4 + 4) % 4], shine = Math.cos(a + 2.2);
      if (q > 0.945) set(b, x, y, hue);
      else if (q > 0.86 && shine > 0.86 && q < 0.93) set(b, x, y, white);
      else if (q > 0.84 && shine < -0.94 && q < 0.92) set(b, x, y, white);
      else if (q > 0.8 ? !((x + y) & 1) : q > 0.66 && !(x & 1) && !(y & 1)) set(b, x, y, q > 0.8 ? hue : veil);
    }
    return sprite(b, 1.6, C, C);
  });
}
/** Nuvola dell'ampolla: si gonfia e si sgonfia, e piove. */
function cloud(n = 8) {
  return Array.from({ length: n }, (_, i) => {
    const f = i / n, b = bmp(62, 52), wob = (k) => Math.sin(f * TAU + k * 1.9) * 1.1;
    for (const [x, o] of [[15, 0], [24, 0.45], [33, 0.2], [42, 0.7], [49, 0.35]]) { const y = 30 + ((f + o) % 1) * 18; line(b, x, y, x - 1, y + 3, '#a77bf0', 2); }
    const balls = [[14, 24, 9 + wob(0)], [24, 17, 11 + wob(1)], [36, 15, 12 + wob(2)], [47, 23, 9.5 + wob(3)], [30, 25, 11]];
    cluster(b, balls, ['#33244f', '#54407f', '#7a62ad', '#a892d6']);
    return sprite(outline(b, '#1d1430'), 1.7, 31, 44);
  });
}
FX.bolla = () => bubble();
FX.nuvola = () => cloud();
export const FX_NAMES = Object.keys(FX);
const cache = new Map();
/** Festa d'arrivo (PARTIES): lista di pezzi, ognuno coi suoi fotogrammi in ciclo; sconosciuta = coriandoli. */
export function partyBits(id) {
  const name = Object.hasOwn(PARTY, id) ? id : '', key = `festa|${name}`;
  if (!cache.has(key)) cache.set(key, PARTY[name]());
  return cache.get(key);
}
export function fxFrames(name) {
  if (!cache.has(name)) cache.set(name, (FX[name] || FX.fumo)());
  return cache.get(name);
}
