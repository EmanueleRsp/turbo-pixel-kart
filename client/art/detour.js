// I segnali della strada cambiata: cartelli con una freccia, transenne con le lampade, paletti e nastro dei buchi.
// Il cartello ha la veste della pista ma la freccia è sempre la stessa, larga e chiara o scura sul fondo: si riconosce ovunque.
import { hash2, hex, mix } from './pix.js';

/** Temi affini, stessa veste. */
const DRESS = { prato: 'legno', spiaggia: 'legno', bosco: 'legno', laguna: 'legno', ghiaccio: 'neve', fabbrica: 'lamiera', scalo: 'lamiera', crinale: 'lamiera', rovine: 'pietra', vulcano: 'pietra', neon: 'neon', stelle: 'neon' };
export const boardOf = (theme) => DRESS[theme] ?? 'legno';

const PPU = 1.5, W = 100, H = 70, LEG = 38, FOOT = 26;   // cartello in pixel: 67×47 unità, gambe da 25; metà distanza tra le gambe
const canvas = (w, h, fn) => { const px = new Uint32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px[y * w + x] = fn(x, y); return { w, h, px }; };

/** Le due frecce, dal centro del cartello: `turn` sale e piega a destra (a sinistra si specchia), `ahead` va dritta. */
const SHAPE = {
  turn: (x, y) => (x >= -30 && x <= -14 && y >= -5 && y <= 25) || (y >= -14 && y <= 2 && x >= -30 && x <= 8 && (x > -20 || y > -4 || Math.hypot(x + 20, y + 4) < 10.5)) || (x > 6 && x <= 34 && Math.abs(y + 6) <= (34 - x) * 0.74),
  ahead: (x, y) => (Math.abs(x) <= 8 && y >= -6 && y <= 26) || (y >= -28 && y < -2 && Math.abs(x) <= (y + 28) * 0.94),
};
/** Quanto si è dentro la freccia: 2 il pieno, 1 il contorno largo due pixel, 0 fuori. */
const inkOf = (shape) => (x, y) => { const u = x - (W - 1) / 2, v = y - (H - 1) / 2; return shape(u, v) ? 2 : [[2, 0], [-2, 0], [0, 2], [0, -2], [1, 1], [-1, 1], [1, -1], [-1, -1]].some(([a, b]) => shape(u + a, v + b)) ? 1 : 0; };

/** Assi inchiodate a due pali; `snow` ci posa sopra la neve. La vernice della freccia è un po' mangiata. */
function planks(ink, snow) {
  const [edge, lo, wood, hi, paint, worn, cap, capLo] = [...(snow ? ['#2a1c22', '#4e3430', '#6c4a3e', '#8a6452'] : ['#2e1a14', '#5c3620', '#7c4c2a', '#9c6838']), '#fff4d4', '#e6cf9e', '#ffffff', '#b8d4ec'].map(hex);
  const top = (x) => 5 + Math.round(1.4 * Math.sin(x * 0.21) + Math.sin(x * 0.53 + 2));
  return (x, y) => {
    if (snow && y < top(x) && x > 0 && x < W - 1) return y >= top(x) - 1 ? capLo : cap;
    if (y >= H) {
      const u = Math.abs(Math.abs(x - (W - 1) / 2) - FOOT);
      if (snow && y > H + LEG - 6 && u < 9 - (H + LEG - y)) return u < 5 ? cap : capLo;
      return u < 3 ? (u < 1 ? wood : lo) : u < 4.5 ? edge : 0;
    }
    const n = Math.floor((y - 2) / 17), v = (y - 2) - n * 17, l = x - 1 - Math.round(hash2(n, 3, 5) * 3), r = W - 2 - Math.round(hash2(n, 8, 5) * 3) - x, k = ink(x, y);
    if (y < 2 || l < 0 || r < 0) return 0;
    if (k && y > 3) return k === 1 ? edge : v === 16 || hash2(x >> 1, y >> 1, 9) < 0.07 ? worn : paint;   // la vernice passa sopra le fessure
    if (l < 2 || r < 2 || v === 16 || y < 4) return edge;
    if (Math.abs(Math.abs(x - (W - 1) / 2) - FOOT) < 1.6 && Math.abs(v - 7) < 1.6) return edge;
    const grain = hash2((x + n * 37) >> 3, y, 2);
    return v < (n ? 2 : 4) ? hi : grain < 0.16 ? lo : grain > 0.9 ? hi : n % 2 ? mix(wood, lo, 0.3) : wood;
  };
}
/** Lamiera smaltata di blu col filo bianco, bulloni e un po' di ruggine agli angoli. */
function plate(ink) {
  const [edge, blue, blueLo, blueHi, white, rust, post, postLo] = ['#141c2c', '#1f58a4', '#17407c', '#3f80cc', '#ffffff', '#8a4a2a', '#9aa6b4', '#5a6474'].map(hex);
  return (x, y) => {
    const u = Math.abs(x - (W - 1) / 2);
    if (y >= H) { const q = Math.abs(u - FOOT); return q < 2.6 ? (q < 1 ? post : postLo) : q < 4 ? edge : 0; }
    const a = u - (W / 2 - 9), b = Math.abs(y - (H - 1) / 2) - (H / 2 - 9), m = 8.5 - (a > 0 && b > 0 ? Math.hypot(a, b) : Math.max(a, b));   // distanza dal bordo stondato
    if (m < 0) return 0;
    if (m < 2) return edge;
    if (a > -7 && b > -7 && hash2(x >> 1, y >> 1, 4) < 0.3) return rust;
    if (m >= 3 && m < 5.5) return white;
    const k = ink(x, y);
    if (k) return k === 2 ? white : blueLo;
    return m < 3 ? blueLo : y < H * 0.3 && (x + y) % 41 < 9 ? blueHi : hash2(x >> 2, y, 6) < 0.05 ? blueLo : blue;
  };
}
/** Lastra di pietra chiara su due ceppi: la freccia è scavata, scura, con la luce sul labbro in basso. */
function slab(ink) {
  const [edge, stone, lo, hi, cut, cutLo] = ['#3a2c30', '#e0d0b0', '#ae9b7e', '#f8edd2', '#4a2f34', '#2c1a22'].map(hex);
  const side = (y) => 2 + Math.round(1.6 * Math.sin(y * 0.31) + hash2(0, y >> 3, 7) * 2), roof = (x) => 2 + Math.round(1.5 * Math.sin(x * 0.17 + 1) + hash2(x >> 3, 0, 8) * 2);
  return (x, y) => {
    const u = Math.abs(x - (W - 1) / 2);
    if (y >= H) { const q = Math.abs(u - FOOT), w = 8 + (hash2(y >> 3, x > W / 2 ? 1 : 0, 3) > 0.5 ? 1 : 0); return q > w ? 0 : q > w - 2 || (y - H) % 13 === 12 ? edge : (x < W / 2 ? x + 3 : x) % 7 < 3 ? lo : mix(stone, lo, 0.5); }
    const m = Math.min(x - side(y), W - 1 - side(y + 40) - x, y - roof(x), H - 1 - y);
    if (m < 0) return 0;
    if (m < 2) return edge;
    const k = ink(x, y);
    if (k === 2) return ink(x - 3, y - 3) < 2 ? cutLo : cut;
    if (k === 1) return ink(x - 2, y - 2) ? hi : lo;
    if (Math.abs(x - 78 - Math.sin(y * 0.4) * 2 - y * 0.16) < 0.8 && y > 44) return lo;   // una crepa
    const g = hash2(x >> 1, y >> 1, 1);
    return m < 4 ? (y < H / 2 ? hi : lo) : g < 0.09 ? lo : g > 0.93 ? hi : stone;
  };
}
/** Insegna spenta di fondo, col tubo rosa attorno e la freccia accesa. */
function tubes(ink) {
  const [edge, back, grid, pinkLo, pink, pinkHi, core, glow, halo, post] = ['#0a0716', '#170f30', '#22184a', '#7a1f78', '#ff4fc4', '#ffc8f0', '#ffffff', '#5cf4ff', '#1a5a86', '#4a4270'].map(hex);
  return (x, y) => {
    if (y >= H) { const q = Math.abs(Math.abs(x - (W - 1) / 2) - FOOT); return q < 2.6 ? (q < 1 ? post : grid) : q < 4 ? edge : 0; }
    const m = Math.min(x, W - 1 - x, y, H - 1 - y), k = ink(x, y);
    if (m < 2) return edge;
    if (m < 7) return m === 4 ? pinkHi : m === 3 || m === 5 ? pink : pinkLo;
    if (k === 2) return [[4, 0], [-4, 0], [0, 4], [0, -4]].every(([a, b]) => ink(x + a, y + b) === 2) ? core : glow;
    return k ? halo : (x % 8 === 0 || y % 8 === 0) ? grid : back;
  };
}
const MAKE = { legno: (ink) => planks(ink, false), neve: (ink) => planks(ink, true), lamiera: plate, pietra: slab, neon: tubes };

/** Lampada della transenna: ambra accesa o spenta. */
const lamp = (on) => { const [k, a, b, c] = ['#1c1a24', on ? '#ffb020' : '#6a4a20', on ? '#fff2b8' : '#8a6a3a', '#4a4a58'].map(hex); return { ...canvas(12, 16, (x, y) => { if (y > 11) return x > 2 && x < 9 ? (y === 12 ? k : c) : 0; const r = Math.hypot(x - 5.5, y - 6); return r > 6 ? 0 : r > 4.9 ? k : r < 2.6 ? b : a; }), ax: 6, ay: 16, ppu: 1.4 }; };

/** Paletto sul bordo di un buco: strisce bianche e rosse come la transenna, lampada in cima. */
const post = (on) => { const [k, r, w] = ['#1c1a24', '#e0202e', '#f2eee4'].map(hex), l = lamp(on); return { ...canvas(12, 48, (x, y) => (y < 14 ? l.px[y * 12 + x] : x < 2 || x > 9 ? 0 : x === 2 || x === 9 || y > 45 ? k : (((x + y) >> 2) + (y >> 3)) % 2 ? r : w)), ax: 6, ay: 48, ppu: 1.1 }; };
/** Una spanna del nastro che corre a terra attorno al buco. */
const rim = () => { const [r, w] = ['#e0202e', '#f2eee4'].map(hex); return canvas(32, 8, (x, y) => (((x + y) >> 3) % 2 ? r : w)); };

/** → {turn: il cartello che piega a destra, ahead: dritti, back: il retro senza freccia, lit: fa luce, lamp: [spenta, accesa], post: [spento, acceso], rim: nastro a terra} */
export function buildDetour(dress = 'legno') {
  const board = (ink) => ({ ...canvas(W, H + LEG, MAKE[dress](ink)), ax: W / 2, ay: H + LEG, ppu: PPU });
  return { turn: board(inkOf(SHAPE.turn)), ahead: board(inkOf(SHAPE.ahead)), back: board(() => 0), lit: dress === 'neon', lamp: [lamp(false), lamp(true)], post: [post(false), post(true)], rim: rim() };
}
