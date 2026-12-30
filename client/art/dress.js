// Ciò che si mette addosso a kart e pilota oltre a cappello e occhi: tinta, livrea, portafortuna, mantello della rarità, colori shiny.
// Si compone sul modello prima della resa, quindi in gara non costa nulla: un vestito è un foglio di sprite in più, preparato una volta.
import { mat, remat } from './solid.js';
import { shade, hex, toLch, fromLch, hash2 } from './pix.js';
import { SHIFTY, shiftyPaint } from './cangiante.js';
import { PILOTS } from './pilots-own.js';
import { CHARACTERS, PAINTS } from '/shared/constants.js';

const GOLD = '#ffcf33';
const mod = (a, n) => ((a % n) + n) % n;
/** Triangolo 0..1..0 di periodo n. */
const tri = (a, n) => 1 - Math.abs(mod(a, n) / n * 2 - 1);

// --- Carrozzeria -------------------------------------------------------------------------------------------------

const EMERALD = '#19a765';
/** Le tinte delle dodici reliquie non fanno ombra e brillano: colore delle scintille, e di una riga sottile accanto. */
const PURE = { zecchino: ['#fffbe0', '#fffbe0'], platino: ['#ffffff', '#8fc4f2'] };
/** Il kart ha la tinta che cambia colore? La livrea della gemma verde copre qualunque tinta. */
export const isShifty = (d) => d.paint === SHIFTY && d.livery !== 'smeraldo';
/** Vernice e seconda tinta. Conta prima la tinta scelta, poi il colore dato (chi ha lo stesso pilota di un altro), poi quello del pilota. */
export function bodyPaint(c, id, color, d) {
  if (isShifty(d)) return shiftyPaint();
  const own = PAINTS.find((p) => p.id && p.id === d.paint), gem = d.livery === 'smeraldo', pick = gem ? EMERALD : own?.color || color;
  // Le tinte quasi nere si schiariscono: la carrozzeria deve staccare dalle gomme.
  const tint = hex(pick || c.colors[2]), L = toLch(tint)[0], metal = gem || !!own?.metal;
  const paint = mat(L < 0.36 ? shade(tint, 0.44 - L) : tint, metal ? { shiny: 2, contrast: 1.25, ...(PURE[own?.id] && { glow: 2 }) } : { shiny: 1 });
  // Seconda tinta: chiara su vernici scure, scura su quelle chiare.
  const free = !own && !gem;
  const second = mat(free && (id === 'bolla' || !color) ? c.colors[1] : shade(tint, !free && L > 0.8 ? -0.3 : 0.22), { shiny: 1 });
  return [paint, second];
}

/** Disegni sulla vernice: (x, y, z) del modello → materiale, scarto di luce oppure 0. */
const LIVERY = {
  strisce(paint) {
    const ink = contrast(paint);
    return (x, y, z) => {
      const a = Math.abs(x), s = y + z * 0.9;
      return a < 5.4 ? (a > 0.8 && a < 2.7 ? ink : 0) : mod(s + 1, 9) < 1.9 || (mod(s + 1, 9) > 3 && mod(s + 1, 9) < 3.9) ? ink : 0;
    };
  },
  fiamme(paint, lo) {
    const core = mat('#ffe04a', { shiny: 1 }), mid = mat('#ff8a1f', { shiny: 1 }), rim = mat('#8f1d2c', { shiny: 1 });
    return (x, y, z) => {
      const u = x * 0.95 + y * 0.8, k = (z - lo) / 8.5, tip = 0.34 + 0.5 * tri(u, 4.6) ** 1.4 + 0.22 * tri(u + 2, 9.2);
      return k < tip * 0.45 ? core : k < tip * 0.82 ? mid : k < tip ? rim : 0;
    };
  },
  scacchi(paint) {
    const ink = contrast(paint);
    return (x, y, z) => ((Math.floor(x / 3 + 40.5) + Math.floor(y / 3 + 40.37) + Math.floor(z / 3 + 40.21)) & 1 ? ink : 0);
  },
  // Gemma verde: sfaccettature triangolari, ognuna con la sua luce.
  smeraldo() {
    const cut = [mat('#0c7a4c', { shiny: 2 }), mat('#19a765', { shiny: 2 }), mat('#38cf86', { shiny: 2 }), mat('#a4f5cb', { shiny: 2, glow: 3 })];
    return (x, y, z) => {
      const a = (x * 0.8 + y * 0.6) / 4.4 + 40, b = (z + x * 0.25 - y * 0.2) / 4 + 40, i = Math.floor(a), j = Math.floor(b), up = a - i + b - j > 1 ? 1 : 0;
      const h = hash2(i * 2 + up, j, 7);
      return cut[h < 0.3 ? 0 : h < 0.62 ? 1 : h < 0.92 ? 2 : 3];
    };
  },
};
const contrast = (paint) => mat(toLch(hex(paint.src[0]))[0] > 0.74 ? '#33344c' : '#fbf6e8', { shiny: 1 });
/** Riflessi larghi e obliqui della vernice metallizzata. */
const gleam = (x, y, z) => { const w = mod(x * 0.9 + y * 0.5 + z * 1.2, 12); return w < 1.6 ? 1 : w > 5 && w < 7.4 ? -1 : 0; };

const spark = (inks) => { const [wide, thin] = inks.map((c) => mat(c, { shiny: 2, glow: 3 })); return (x, y, z) => { const w = mod(x * 0.9 + y * 0.5 + z * 1.2, 9); return w < 1.7 ? wide : w > 3 && w < 3.8 ? thin : 0; }; };

/** Stende livrea e riflessi su ogni solido che mostra la vernice, in coordinate del kart: il disegno continua da un pezzo all'altro. */
export function paintOver(prims, paint, d) {
  const metal = PAINTS.some((p) => p.id === d.paint && p.metal), own = prims.filter((p) => p.m === paint);
  if (!LIVERY[d.livery] && !metal) return;
  const lo = Math.min(...own.map((p) => p.c[2] - p.half[2])), draw = LIVERY[d.livery]?.(paint, lo) || (PURE[d.paint] ? spark(PURE[d.paint]) : gleam);
  for (const p of prims) {
    const { A, c, tex: base, m } = p;
    if (m !== paint && !base) continue;
    p.tex = (x, y, z, f) => {
      const r = base ? base(x, y, z, f) : 0, over = r !== null && typeof r === 'object';
      if (r === null || (over ? r : m) !== paint) return r;
      const o = draw(c[0] + A[0] * x + A[1] * y + A[2] * z, c[1] + A[3] * x + A[4] * y + A[5] * z, c[2] + A[6] * x + A[7] * y + A[8] * z);
      return typeof o === 'number' ? (over ? r : (r || 0) + o) : o;
    };
  }
}

// --- Portafortuna ------------------------------------------------------------------------------------------------

/** Attorno all'origine, raggio circa 3: visto da dietro e di fronte deve leggersi uguale. */
const CHARM = {
  quadrifoglio(m, x, y, z) {
    const g = mat('#3fbf5a', { shiny: 1 }), l = mat('#8be39a');
    for (let i = 0; i < 4; i++) { const a = (45 + i * 90) * Math.PI / 180, u = Math.cos(a), w = Math.sin(a); m.ball(g, x + u * 1.9, y, z + w * 1.9, 1.75, 0.9, 1.75); m.ball(l, x + u * 1.3, y, z + w * 1.3, 0.7, 1.05, 0.7); }
  },
  dado(m, x, y, z) {
    const dot = mat('#c8283a'), pip = (u, w) => (Math.min(Math.hypot(u, w), Math.hypot(u - 1.5, w - 1.5), Math.hypot(u + 1.5, w + 1.5)) < 0.75 ? dot : 0);
    m.box(mat('#fdfaf0', { shiny: 1 }), x, y, z, 5, 5, 5, { b: 0.7, rot: [0, 12, 0], tex: (u, v, w) => (Math.abs(v) > 2.3 ? pip(u, w) : Math.abs(u) > 2.3 ? pip(v, w) : pip(u, v)) });
  },
  stellina(m, x, y, z) {
    const g = mat(GOLD, { shiny: 1, glow: 2 });
    for (let i = 0; i < 5; i++) { const a = (90 + i * 72) * Math.PI / 180; m.cone(g, x + Math.cos(a) * 1.9, y, z + Math.sin(a) * 1.9, 1.45, 3.4, { flat: 0.7, rot: [0, 90 - (90 + i * 72), 0] }); }
    m.ball(g, x, y, z, 1.6, 1.2, 1.6);
  },
  pesciolino(m, x, y, z) {
    const o = mat('#ff8a3c', { shiny: 1 }), w = mat('#fff3e0');
    m.ball(o, x + 0.5, y, z, 3.1, 1.3, 2, { tex: (u) => (Math.abs(u - 0.6) < 0.55 || Math.abs(u + 1.5) < 0.4 ? w : 0) });
    m.prism(o, x - 3, y, z, [[1, 0], [-1.6, 2.2], [-1, 0], [-1.6, -2.2]].filter((_, i) => i !== 2), 0.9);
    m.pair((s) => m.ball(mat('#1b1d2a'), x + 2.2, y + s * 0.95, z + 0.5, 0.55, 0.5, 0.55));
  },
  ciambella(m, x, y, z) {
    const dough = mat('#d99a55'), ice = mat('#ff8fc0', { shiny: 1 }), bits = [mat('#ffffff'), mat('#59e3ff'), mat(GOLD)], pts = [];
    for (let i = 0; i <= 8; i++) { const a = i * Math.PI / 4; pts.push([x + Math.cos(a) * 2.1, y, z + Math.sin(a) * 2.1, 1.3]); }
    m.chain((t) => (Math.floor(t * 16) % 5 === 2 ? bits[Math.floor(t * 16) % 3] : ice), pts); m.cyl(dough, x, y, z, 3.55, 0.9, { axis: 'y', tex: (u, v) => (u * u + v * v < 0.9 ? null : 0) });
  },
  cuore(m, x, y, z) {
    const r = mat('#f0405c', { shiny: 1 });
    m.pair((s) => m.ball(r, x + s * 1.25, y, z + 0.9, 1.75, 1.2, 1.75)); m.cone(r, x, y, z - 1.5, 2.75, 3.6, { rot: [180, 0, 0], flat: 0.42 });
    m.ball(mat('#ffd0da', { glow: 4 }), x - 1.6, y, z + 1.6, 0.6, 1.35, 0.6);
  },
  // Gemma blu: taglio a brillante, con la corona chiara.
  zaffiro(m, x, y, z) {
    const a = mat('#2f6df0', { shiny: 2, glow: 1 }), b = mat('#7fb4ff', { shiny: 2, glow: 2 }), c = mat('#1c43b8', { shiny: 2, glow: 1 }), facet = (u, v) => Math.floor(mod(Math.atan2(v, u) / Math.PI * 4, 8)) & 1;
    m.cyl(a, x, y, z - 1.5, 0.3, 3.8, { r2: 3.3, tex: (u, v) => (facet(u, v) ? c : 0) }); m.cyl(b, x, y, z + 1.1, 3.3, 1.4, { r2: 2, tex: (u, v, w, f) => (f < 0 && facet(u, v) ? a : 0) });
    m.ball(mat('#ffffff', { glow: 4 }), x - 1.5, y - 1.8, z + 1.2, 0.7); m.ball(mat('#ffffff', { glow: 4 }), x + 1.5, y + 1.8, z + 1.2, 0.7);
  },
};
export function addCharm(m, id, [x, y, z]) {
  if (!CHARM[id]) return;
  const top = Math.max(z + 8.5, 20.5);
  m.group('body', [0, 0, 0]).chain(mat('#aab4c4', { shiny: 2 }), [[x, y, z, 0.6], [x * 1.03, y - 0.6, (z + top) / 2, 0.5], [x * 1.08, y - 1.6, top, 0.45]]);
  CHARM[id](m, x * 1.08, y - 1.6, top + 2.4);
}

// --- Rarità ------------------------------------------------------------------------------------------------------

const CLOTH = [null,
  { cloth: '#3fae5a', trim: '#c4f3cb' }, { cloth: '#3f7dff', trim: '#d6e6ff' }, { cloth: '#8f46dd', trim: GOLD }, { cloth: '#f2b21d', trim: '#fff8e4' },
];
/** Telo da (y0, z0) a (y1, z1), largo w0 in alto e w1 in basso. */
function drape(m, col, [y0, z0], [y1, z1], w0, w1, tex, x0 = 0) {
  const l = Math.hypot(y0 - y1, z0 - z1);
  m.box(col, x0, (y0 + y1) / 2, (z0 + z1) / 2, w1, 1.3, l + 0.5, { b: 0.35, tx: w0 / w1, rot: [-Math.asin((y0 - y1) / l) * 180 / Math.PI, 0, 0], tex: (x, y, z) => tex(x, z + l / 2, l) });
}
const mixed = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
/**
 * Dietro dice la rarità a colpo d'occhio: 1 sciarpa verde, 2 mantellina blu, 3 mantello viola con spilla, 4 mantello d'oro bordato.
 * hem = [y, z] dell'orlo e over = [y, z] del punto da scavalcare (schienale), dalla seduta: il telo svolazza sopra ciò che c'è dietro. */
export function addCape(m, id, rarity, { hem = [-13, -2], over, wide = 99 } = {}) {
  const kind = CLOTH[rarity];
  if (!kind) return;
  const [z, r, back, w0 = 11.6] = (PILOTS[id] || PILOTS[CHARACTERS[0].id]).neck, w = Math.min(w0, wide / 1.12);
  const q = mat(kind.cloth, { shiny: rarity === 4 ? 2 : 0 }), t = mat(kind.trim, { shiny: rarity === 3 ? 2 : 0 });
  const top = [-back + 0.7, z + 0.6], end = [Math.min(hem[0], -back - 2.6), Math.min(hem[1], z - 1.6)], soft = mixed(top, end, 0.46);
  const mid = over ? [Math.min(over[0], -back - 1), Math.min(Math.max(over[1], end[1] + 1), z)] : [Math.min(soft[0], -back - 1), soft[1] + 0.7];
  m.group('pilot', [0, 0, 0]);
  m.cyl(q, 0, 0, z, r + 0.5, 2.6, { flat: 0.92, r2: r });
  if (rarity === 1) {
    // Due code di lunghezza diversa, con la frangia.
    for (const [x, k] of [[-2, 0.86], [1.9, 0.52]]) {
      const tail = k > 0.6 ? mixed(mid, end, 0.72) : mid;
      if (k > 0.6) drape(m, q, top, mid, 3, 3.3, () => 0, x);
      drape(m, q, k > 0.6 ? mid : top, tail, 3.3, 3.6, (a, u) => (u < 1.4 || Math.abs(u - 2.7) < 0.5 ? t : 0), x);
    }
    m.ball(q, 0, top[0] - 0.4, z, 2.2, 1.3, 1.7); m.ball(q, r * 0.4, r * 0.86, z - 0.4, 2, 1.3, 1.8);
    return;
  }
  const pin = mat(rarity === 4 ? '#e2384e' : GOLD, { shiny: 2, glow: 2 }), ring = mat(rarity === 4 ? '#fff8e4' : '#a86c14'), speck = mat('#4b4030');
  const folds = (x) => (Math.sin(x * 1.25 + 0.6) < -0.55 ? -1 : 0);
  const hem1 = (x, u) => (u > 1.7 ? 0 : rarity === 4 && u > 0.5 && u < 1.3 && Math.abs(mod(x, 3) - 1.5) < 0.5 ? speck : t);
  if (rarity === 2) { drape(m, q, top, mid, w * 0.7, w * 0.96, folds); drape(m, q, mid, mixed(mid, end, 0.5), w * 0.96, w * 1.04, (x, u) => (u < 1.3 ? t : folds(x))); return; }
  drape(m, q, top, mid, w * 0.68, w * 0.94, (x, u, l) => { const d = Math.hypot(x, u - l * 0.42); return d < 1.7 ? pin : d < 2.5 ? ring : 0; });
  drape(m, q, mid, end, w * 0.94, w * 1.12, (x, u) => hem1(x, u) || folds(x));
  m.ball(pin, 0, r * 0.92 + 0.4, z, 1.5, 0.9, 1.5);
}

// --- Shiny -------------------------------------------------------------------------------------------------------

const TONES = new Map();
/** Cambio di tinta di un pilota shiny: colore → colore. Bianco puro e quasi nero (occhi, denti, baffi) restano. */
export function shinyTone(id) {
  let fn = TONES.get(id);
  if (!fn) {
    const { turn, grey, boost = 1, lift = 0 } = PILOTS[id]?.shine || { turn: 150 };
    TONES.set(id, (fn = (color) => {
      const [L, C, h] = toLch(color);
      if (color === '#ffffff' || L < 0.24) return color;
      if (grey && C < 0.035) return fromLch(L + grey[2], grey[0] * Math.min(1, L + 0.15), grey[1] * Math.PI / 180);
      return fromLch(Math.min(0.97, L + lift), C * boost, h + turn * Math.PI / 180);
    }));
  }
  return fn;
}
/** Ricolora i solidi da `from` in poi; quelli segnati `keep` (gli occhi) restano come sono. */
export function makeShiny(prims, from, id) {
  const tone = shinyTone(id);
  for (let i = from; i < prims.length; i++) {
    const p = prims[i], { tex } = p;
    if (p.keep) continue;
    p.m = remat(p.m, tone);
    if (tex) p.tex = (x, y, z, f) => { const r = tex(x, y, z, f); return r !== null && typeof r === 'object' ? remat(r, tone) : r; };
  }
}
