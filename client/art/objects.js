// Oggetti di gioco: un modello solo per ciascuno, usato sia per le entità in pista sia per le icone.
// Origine al suolo, z su. Le animazioni sono funzioni della fase 0..1.
import { mat, Model, bake, render, pose, FRONT_LIGHT } from './solid.js';
import { trim } from './pix.js';
import { cropAll } from './karts.js';

const TAU = Math.PI * 2;
const RED = '#e2323c', GOLD = '#ffc933';
const white = () => mat('#fbf8f0'), black = () => mat('#262334', { shiny: 1 }), steel = () => mat('#aab4c4', { shiny: 2 });

/** Stella sfaccettata: ogni spicchio è un mezzo prisma inclinato verso la punta. */
export function star(m, col, x, y, z, R, r, th, o = {}) {
  const m1 = mat(col, { shiny: 1, ...o });
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) {
    const a = Math.PI / 2 + i * TAU / 5, b = a + s * TAU / 10;
    const tip = [Math.cos(a) * R, Math.sin(a) * R], in_ = [Math.cos(b) * r, Math.sin(b) * r];
    // Semispazi: due lati radiali, il lato esterno, e le due facce inclinate (davanti e dietro).
    const P = [];
    const edge = (p, q, c) => { let nx = q[1] - p[1], nz = p[0] - q[0], h = nx * p[0] + nz * p[1]; if (nx * c[0] + nz * c[1] > h) { nx = -nx; nz = -nz; h = -h; } P.push([nx, 0, nz, h]); };
    const c = [(tip[0] + in_[0]) / 3, (tip[1] + in_[1]) / 3];
    edge([0, 0], tip, c); edge([0, 0], in_, c); edge(tip, in_, c);
    const ex = tip[0] - in_[0], ez = tip[1] - in_[1], el = Math.hypot(ex, ez), nx = (ez / el) * Math.sign(c[0] * ez - c[1] * ex || 1), nz = (-ex / el) * Math.sign(c[0] * ez - c[1] * ex || 1);
    const d = Math.abs(nx * tip[0] + nz * tip[1]), k = th / d;
    P.push([nx * k, 1, nz * k, th], [nx * k, -1, nz * k, th]);
    m.hull(m1, x, y, z, [R, th, R], P);
  }
  return m;
}
/** Anello di segmenti nel piano xz (o xy se flat). */
export function ring(m, col, x, y, z, R, r, { n = 14, flat = false, a0 = 0, a1 = TAU, ry = R, o } = {}) {
  const pts = Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n, u = Math.cos(a) * R, v = Math.sin(a) * ry; return flat ? [x + u, y + v, z, r] : [x + u, y, z + v, r]; });
  return m.chain(col, pts, o);
}

/** Dischetto da hockey: cilindro basso, fianco scuro zigrinato, faccia chiara con un anello; `mark` disegna sulla faccia (x, y → materiale o 0). */
function puck(m, col, dark, line, f = 0, mark = null) {
  const c = mat(col, { shiny: 1 }), d = mat(dark, { shiny: 1 }), w = mat(line, { shiny: 1 });
  const teeth = (x, y) => (Math.sin(Math.atan2(y, x) * 9 - f * TAU) > 0 ? 1 : 0);
  m.cyl(d, 0, 0, 3.6, 9.4, 5.2, { tex: (x, y) => (teeth(x, y) ? c : 0) });
  m.cyl(w, 0, 0, 6.5, 9.4, 0.9);
  m.cyl(c, 0, 0, 7.1, 8.2, 0.9, { tex: (x, y) => mark?.(x, y, w, d) || 0 });
}
const spin = (x, y, f) => { const a = f * TAU, c = Math.cos(a), s = Math.sin(a); return [x * c + y * s, y * c - x * s]; };
function peel(m) {
  const y = mat('#ffd93b'), inn = mat('#fff3c0'), tip = mat('#6b4a24');
  for (const a of [38, 128, 218, 308]) {
    const c = Math.cos(a * Math.PI / 180), s = Math.sin(a * Math.PI / 180);
    m.chain((t) => (t > 0.95 ? tip : y), [[c * 1, s * 1, 9, 2.6], [c * 5.4, s * 5.4, 7.2, 2.7], [c * 8.6, s * 8.6, 3, 2.2], [c * 10.4, s * 10.4, 1, 1]]);
    m.chain(inn, [[c * 3.2, s * 3.2, 5.4, 2], [c * 7, s * 7, 2.6, 1.7]]);
  }
  m.chain((t) => (t > 0.9 ? tip : y), [[0, 0, 9, 3], [0.5, 0, 13, 2], [1.6, 0, 16.4, 1.3], [2, 0, 17.6, 1.2]]);
}
function pepper(m, col) {
  const c = mat(col, { shiny: 1 }), g = mat('#3f9e3a');
  m.chain(c, [[-1.4, 0, 14, 4.3], [-1.6, 0, 9.4, 4], [0.6, 0, 5, 3], [4.4, 0, 2.2, 1.9], [8, 0, 2.2, 0.7]]);
  m.ball(g, -1.4, 0, 17, 3.8, 3.8, 1.7); m.chain(g, [[-1.2, 0, 17.6, 1.2], [0.4, 0, 21.4, 0.95]]);
}
function coin(m, f = 0) {
  const g = mat(GOLD, { shiny: 1 }), d = mat('#e39a1c', { shiny: 1 });
  // Stella impressa: distanza dal bordo di una stella a cinque punte nel piano della faccia.
  const hi = mat('#fff3a8', { glow: 3 }), lo = mat('#c77a12');
  const inStar = (x, z) => { const a = Math.abs(((Math.atan2(x, z) / TAU * 5 + 5.5) % 1) - 0.5) * 2, q = Math.hypot(x, z); return q < 4.7 - 2.7 * a; };
  m.cyl(d, 0, 0, 8, 7.4, 2.6, { axis: 'y' });
  // L'asse locale z del cilindro è l'avanti: la verticale locale è y.
  m.cyl(g, 0, 0, 8, 6.3, 3.2, { axis: 'y', tex: (x, y, z, f) => (f < 0 ? 0 : inStar(x, -y) ? hi : inStar(x + 0.5, -y - 0.7) ? lo : 0) });
}
function flame(m, f = 0, s = 1) {
  const w = Math.sin(f * TAU) * 1.2 * s;
  const lay = (col, k, y) => m.chain(mat(col, { glow: 2, contrast: 0.6 }), [[0, y, 6.4 * s, 6.2 * k * s], [w * 0.3 - 0.6 * s, y, 11 * s, 4.5 * k * s], [w - 0.4 * s, y, (11 + 5.4 * k) * s, 2.4 * k * s], [w * 1.8 + 1.4 * s, y, (11 + 9.6 * k) * s, 0.5 * s]]);
  lay('#f0481e', 1, 0); lay('#ff9a22', 0.72, -3.2 * s); lay('#ffe25a', 0.46, -5.4 * s); m.ball(mat('#fffbe0', { glow: 3 }), 0, -8 * s, 5.4 * s, 1.7 * s);
}
function rocket(m) {
  const w = mat('#eef1f6', { shiny: 1 }), r = mat(RED, { shiny: 1 }), sky = mat('#58c8f0', { shiny: 1 });
  m.ball(w, 0, 0, 13, 5.6, 5.6, 11, { tex: (x, y, z) => (z > 4.6 ? r : z < -6.6 ? r : 0) });
  m.cyl(steel(), 0, -4.6, 14.6, 3, 2, { axis: 'y' }); m.cyl(sky, 0, -5.4, 14.6, 2.1, 1.6, { axis: 'y' });
  for (const a of [0, 120, 240]) { const c = Math.sin(a * Math.PI / 180), s = -Math.cos(a * Math.PI / 180); m.prism(mat('#c8283c'), c * 5, s * 5, 5.4, [[-2.6, -6], [3.6, -6], [3.6, -3], [-2.6, 5]], 1.5, { rot: [0, 0, a - 90] }); }
  m.cyl(mat('#4a4c5e', { shiny: 1 }), 0, 0, 1.6, 3.4, 2.4);
  m.ball(mat('#ff9a22', { glow: 3 }), 0, 0, -1.8, 3, 3, 4.4); m.ball(mat('#ffef8a', { glow: 4 }), 0, -1.6, -1, 1.7, 1.7, 2.8);
}
/** Carta del jolly: quattro spicchi di colore, bordo chiaro e una stella al centro. */
const joker = (m) => {
  const w = white(), cols = ['#e2323c', '#38a8f0', '#35c46a', '#ff9a2a'].map((c) => mat(c, { shiny: 1 }));
  m.box(mat('#5a3a8c', { shiny: 1 }), 2.4, 1.6, 10.6, 15, 1.4, 20, { b: 0.8, rot: [0, 14, 0] });
  m.box(w, 0, 0, 11, 15.6, 1.8, 21, { b: 0.8, tex: (x, y, z) => (Math.abs(x) < 6 && Math.abs(z) < 8.8 ? cols[(x > 0 ? 1 : 0) + (z > 0 ? 2 : 0)] : 0) });
  star(m, '#fff3c0', 0, -1.2, 11, 5.6, 2.5, 1.4, { glow: 2 });
};

/** Costruttori: (modello, fase). view = {yaw,pitch} dell'icona. */
export const OBJ = {
  buccia: [peel, { yaw: 0, pitch: 16 }],
  // Una striscia a zeta sulla faccia fa vedere che gira.
  disco: [(m, f) => puck(m, '#1fc4b4', '#0d5f6b', '#e6fffa', f, (x, y, w) => { const [u, v] = spin(x, y, f); return Math.abs(v - Math.sign(u) * 2.4) < 1.3 && Math.abs(u) < 5.6 ? w : 0; }), { pitch: 40 }],
  // Mirino: anello, croce e puntino acceso.
  cacciatore: [(m, f) => {
    puck(m, '#e0389a', '#6a1450', '#ffe3f4', f, (x, y, w, d) => { const q = Math.hypot(x, y); return Math.abs(q - 4.9) < 0.95 || (q > 3 && q < 7.4 && Math.min(Math.abs(x), Math.abs(y)) < 0.8) ? w : q < 3.4 ? d : 0; });
    m.ball(mat('#ffe14a', { glow: 4 }), 0, 0, 8, 1.8, 1.8, 1.5);
  }, { pitch: 44 }],
  corona: [(m) => {
    const g = mat(GOLD, { shiny: 1 }), v = mat('#7a3fd0', { shiny: 1 });
    m.ball(v, 0, 0, 7.6, 8, 8, 6.4); m.cyl(mat('#fbf8f0'), 0, 0, 2.6, 9.6, 3.2); m.cyl(g, 0, 0, 5.6, 9.2, 3.4, { r2: 9.8 });
    for (let i = 0; i < 8; i++) {
      const a = i * TAU / 8 + TAU / 16, c = Math.cos(a), n = Math.sin(a), tall = i % 2 ? 0 : 1.6;
      m.cone(g, c * 9, n * 9, 10 + tall / 2, 3, 7 + tall); m.ball(mat(i % 2 ? '#ff5aa8' : '#fff3c0', { shiny: 1 }), c * 9.3, n * 9.3, 14.6 + tall, 1.5);
      m.ball(mat(i % 2 ? '#7a3fd0' : '#38c8e0', { shiny: 1 }), c * 9.7, n * 9.7, 5.6, 1.4);
    }
    m.ball(g, 0, 0, 14.4, 2.2);
  }, { pitch: 16 }],
  peperone: [(m) => pepper(m, RED), { yaw: 0, pitch: 8 }],
  peperoneoro: [(m) => {
    pepper(m, '#ffc21f');
    for (const [x, z, r] of [[7, 16, 3], [-7.6, 6, 2.3], [5.4, 9, 1.7]]) for (const a of [0, 90]) m.prism(mat('#fffbe0', { glow: 4 }), x, -6, z, [[-r, 0], [0, -r * 0.28], [r, 0], [0, r * 0.28]], 0.6, { rot: [0, a, 0] });
  }, { pitch: 8 }],
  stella: [(m) => star(m, '#ffd22e', 0, 0, 10, 11.6, 5.4, 3.6, { glow: 1 }), { pitch: 6 }],
  fulmine: [(m) => {
    const y = mat('#ffd92e', { shiny: 1, glow: 2 });
    m.prism(y, 0.4, 0, 16.4, [[-1.6, 7], [6, 7], [2, -3.4], [-6, -3.4]], 4);
    m.prism(y, 0.6, 0, 11.4, [[-5.6, 2], [6.4, 2], [4.4, -1.6], [-3, -1.6]], 4);
    m.prism(y, 0, 0, 5.4, [[-0.6, 6], [6, 6], [-4.6, -6.4]], 4);
  }, { yaw: 14, pitch: 6 }],
  razzo: [rocket, { yaw: 0, pitch: 4, roll: 38 }],
  inchiostro: [(m) => {
    const g = mat('#6a54c8', { shiny: 1 }), ink = mat('#2c2150', { shiny: 1 });
    m.cyl(ink, 2, 0, 0.8, 11.4, 1.4, { flat: 0.7 });
    m.box(g, 0, 0, 7, 14, 11, 12, { b: 3 }); m.cyl(g, 0, 0, 14, 3.6, 3); m.cyl(mat('#d9a441', { shiny: 1 }), 0, 0, 16.4, 4.4, 2.6);
    m.box(mat('#f7ecd0'), 0, -5.6, 7, 9.4, 0.8, 7, { b: 0.4 }); m.ball(ink, 0, -6.1, 6.6, 2.1, 0.5, 1.7);
    m.chain(white(), [[4.4, 1, 17, 0.5], [9, 1.6, 26, 1.4], [8.6, 1.6, 29, 0.6]]);
  }, { yaw: 12, pitch: 14 }],
  bomba: [(m, f) => {
    m.ball(black(), 0, 0, 8.4, 8.2, 8.2, 8.2); m.cyl(steel(), 2.6, 0, 16, 2.6, 2.6, { rot: [0, 18, 0] });
    m.chain(mat('#d8b27a'), [[3.4, 0, 17.6, 0.8], [5.4, 0, 20.4, 0.8], [8.2, 0, 20.6, 0.8]]);
    const r = 2.4 + Math.sin(f * TAU * 2) * 0.7;
    star(m, '#ffb02a', 9.6, -1, 21, r * 1.9, r * 0.8, 1, { glow: 3 }); m.ball(mat('#fffbe0', { glow: 4 }), 9.6, -2, 21, r * 0.5);
    m.cyl(mat(RED, { shiny: 1 }), 0, 0, 8.4, 8.35, 2.2);
  }, { pitch: 12 }],
  fantasma: [(m, f) => {
    const w = mat('#eef0ff', { contrast: 0.8 });
    m.ball(w, 0, 0, 13, 7.6, 6.6, 7.6); m.cyl(w, 0, 0, 8.6, 8.6, 9, { r2: 7.5, flat: 0.88 });
    for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + f; m.ball(w, Math.cos(a) * 6.2, Math.sin(a) * 5.4, 4, 2.6, 2.6, 2.6); }
    m.pair((s) => { m.ball(black(), s * 2.8, -5.8, 14, 1.35, 1, 2.1); m.ball(mat('#ffb3c8'), s * 5, -5.2, 10.8, 1.2, 0.8, 0.8); m.ball(w, s * 8.4, -2.6, 10.4, 2.4, 2, 1.8); });
    m.ball(mat('#7a3050'), 0, -6.6, 10, 1.5, 0.8, 1.5);
  }, { pitch: 6 }],
  megafono: [(m) => {
    const r = mat(RED, { shiny: 1 }), w = white();
    // Bocca verso chi guarda, a tre quarti: si deve leggere la campana.
    m.cyl(r, 0, 0, 11, 3, 13, { axis: 'y', r2: 3 }); m.cyl(r, 0, -4, 11, 8.6, 10, { axis: 'y', r2: 3 });
    m.cyl(w, 0, -9.4, 11, 9.6, 2, { axis: 'y' }); m.cyl(mat('#8e1f34'), 0, -10.4, 11, 7.6, 0.8, { axis: 'y' }); m.ball(mat('#ffd23a', { shiny: 1 }), 0, -10.6, 11, 2.6);
    m.cyl(w, 0, 7.4, 11, 4, 4, { axis: 'y' }); m.box(black(), 0, 3, 4.4, 2.8, 2.8, 8, { b: 0.6 });
  }, { yaw: 42, pitch: 10 }],
  fuoco: [(m, f) => flame(m, f), { pitch: 4 }],
  boomerang: [(m) => {
    const c = (t) => (Math.abs(t - 0.5) > 0.36 ? mat('#ffd23a', { shiny: 1 }) : mat('#3d8bea', { shiny: 1 }));
    m.chain(c, [[-9.4, 0, 3.4, 1.9], [-7.6, 0, 7, 2.4], [-5.4, 0, 11, 2.7], [-1.4, 0, 14.4, 3], [3.6, 0, 13.4, 2.7], [7, 0, 12, 2.4], [10.6, 0, 10.4, 1.9]], { });
  }, { pitch: 8, roll: 20 }],
  pianta: [(m, f) => {
    // Pianta acchiappamosche: rosetta di foglie e una trappola a conchiglia aperta verso l'alto, con le ciglia lunghe.
    const g = mat('#5fae4a'), out = mat('#8a4fc0', { shiny: 1 }), inn = mat('#ff8a5c'), hair = mat('#d8f08a'), open = 52 - Math.abs(Math.sin(f * Math.PI)) * 34;
    for (let i = 0; i < 5; i++) { const a = i * TAU / 5 + 0.3; m.chain(g, [[0, 0, 1.6, 1.4], [Math.cos(a) * 5, Math.sin(a) * 5, 3.4, 2], [Math.cos(a) * 9.6, Math.sin(a) * 9.6, 1.6, 0.8]]); }
    m.chain(g, [[0, 0, 2, 1.5], [0, 0, 8, 1.5]]);
    for (const s of [-1, 1]) {
      const t = s * open * Math.PI / 180, ax = Math.sin(t), az = Math.cos(t), at = (u) => [ax * u, 8 + az * u];
      const [cx, cz] = at(7.4);
      m.ball(out, cx + s * az * 0.7, 0, cz - s * ax * 0.7, 1.9, 7.8, 7.8, { rot: [0, s * open, 0] });
      m.ball(inn, cx - s * az * 0.5, 0, cz + s * ax * 0.5, 1.5, 6.2, 6.2, { rot: [0, s * open, 0] });
      for (let i = -3; i <= 3; i++) {
        const b = i * 0.36, u = 7.4 + Math.cos(b) * 7.4, y = Math.sin(b) * 7.4, [x0, z0] = at(u), [x1, z1] = at(u + 4.4 * Math.cos(b));
        m.chain(hair, [[x0, y, z0, 0.8], [x1 - s * az * 1.6, y * 1.3, z1 + s * ax * 1.6, 0.45]]);
      }
    }
  }, { yaw: 48, pitch: 20, f: 0.12 }],
  moneta: [coin, { yaw: 24, pitch: 8 }],
  molla: [(m, f) => {
    const s = steel(), n = 34, k = 1 + Math.sin(f * TAU) * 0.12, pts = [];
    for (let i = 0; i <= n; i++) { const a = i / n * TAU * 3.5; pts.push([Math.cos(a) * 5.6, Math.sin(a) * 5.6, 3 + i / n * 12 * k, 1.15]); }
    m.cyl(mat(RED, { shiny: 1 }), 0, 0, 1.4, 7.8, 2.8); m.chain(s, pts);
    m.cyl(mat(RED, { shiny: 1 }), 0, 0, 3.2 + 13.4 * k, 8, 2.8); m.cyl(mat('#ffd23a', { shiny: 1 }), 0, 0, 4.9 + 13.4 * k, 6, 0.8);
  }, { pitch: 14 }],
  otto: [joker, { yaw: 10, pitch: 6, roll: -10 }],
  // Mosse dei rivali: lingue di fuoco basse, bolla di sapone, cuscino, onda (in pista è un anello a terra), botta.
  scia: [(m, f) => { for (const [x, y, k, p] of [[-7, 2, 0.62, 0], [7, 1, 0.66, 0.35], [0, -3, 0.8, 0.7]]) flame(m.group('obj', [x, y, 0]), (f + p) % 1, k); m.group('obj', [0, 0, 0]); }, { pitch: 8 }],
  bolla: [(m) => { const shine = mat('#ffffff', { glow: 3 }), low = mat('#5aa8e8'); m.ball(mat('#8fe0f5', { shiny: 2, glow: 1 }), 0, 0, 11, 10, 10, 10, { tex: (x, y, z) => (x < -3 && z > 3 && (x + 6) ** 2 + (z - 6) ** 2 < 7 ? shine : z < -6 ? low : 0) }); }, { pitch: 6 }],
  cuscino: [(m) => {
    const cloth = mat('#ff8fb8', { shiny: 1 }), stripe = mat('#fff3e0'), edge = mat('#fff3e0', { glow: 1 });
    m.box(cloth, 0, 0, 5.4, 21, 21, 8.4, { b: 3.6, tex: (x) => (Math.abs(Math.abs(x) - 4.6) < 1.5 ? stripe : 0) });
    for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) m.ball(edge, x * 10, y * 10, 4.6, 2.6, 2.6, 2.6);
  }, { yaw: 24, pitch: 26 }],
  onda: [(m) => { const n = 24; m.chain(mat('#ffffff', { glow: 2 }), Array.from({ length: n + 1 }, (_, i) => [Math.cos((i / n) * TAU) * 11, Math.sin((i / n) * TAU) * 11, 3, 1.8])); }, { pitch: 30 }],
  urto: [(m) => { star(m, RED, 0, 0, 11, 13, 6.4, 1.6); star(m, GOLD, 0, -1.8, 11, 7.6, 3.6, 1.4, { glow: 2 }); }, { pitch: 4, roll: 12 }],
  // Baule di latta con un quadrante su ogni fianco e la chiave della carica in cima: la lancetta gira.
  cassa: [(m, f) => {
    const teal = mat('#23a79b', { shiny: 1 }), rim = mat('#ff9a3c', { shiny: 1 }), face = mat('#fff6df', { glow: 1 }), dark = mat('#3a2440'), hand = mat('#e2323c', { glow: 2 }), S = 9.4;
    const a = f * TAU, hx = Math.sin(a), hz = Math.cos(a);
    m.box(teal, 0, 0, S, 2 * S, 2 * S, 2 * S, { b: 1.6, tex: (x, y, z, side) => {
      const [u, v] = side < 2 ? [x, y] : side < 4 ? [y * (side === 2 ? 1 : -1), z] : [x * (side === 4 ? -1 : 1), z];
      if (Math.max(Math.abs(u), Math.abs(v)) > S - 2.2) return rim;
      if (side < 2) return 0;
      const q = Math.hypot(u, v);
      if (q > 6.4) return 0;
      if (q > 5.2) return dark;
      const along = u * hx + v * hz, off = Math.abs(u * hz - v * hx);
      if (q < 1.3 || (along > 0 && along < 4.8 && off < 1)) return hand;
      return q > 3.9 && Math.min(Math.abs(u), Math.abs(v)) < 0.8 ? dark : face;
    } });
    const k = mat('#ffd23a', { shiny: 1 });
    m.cyl(k, 0, 0, 2 * S + 1.4, 1.5, 3);
    for (const s of [-1, 1]) ring(m, k, s * 3.2, 0, 2 * S + 4.6, 2.5, 1.1, { n: 9 });
  }, { yaw: 28, pitch: 20, f: 0.12 }],
  // Cassa instabile: rossa e irta di punte su ogni lato, col segno di pericolo; trema. La sagoma a stella si riconosce anche senza colori.
  instabile: [(m, f) => {
    const red = mat('#d8204a', { shiny: 1, glow: 1 }), dark = mat('#4a0f2c'), plate = mat('#fff4e0', { glow: 2 }), spike = mat('#f3ecff', { shiny: 2 }), S = 8, Z = 14 + Math.sin(f * TAU * 2) * 0.7, x0 = Math.sin(f * TAU * 3) * 0.6;
    m.box(red, x0, 0, Z, 2 * S, 2 * S, 2 * S, { b: 1.4, tex: (x, y, z, side) => {
      const [u, v] = side < 2 ? [x, y] : side < 4 ? [y * (side === 2 ? 1 : -1), z] : [x * (side === 4 ? -1 : 1), z];
      if (Math.max(Math.abs(u), Math.abs(v)) > S - 1.7) return dark;
      if (side < 2 || Math.abs(u) + Math.abs(v) > 7.6) return 0;
      return Math.abs(u) < 1.2 && (v > -1 || (v < -2.4 && v > -4.6)) && v < 4.8 ? dark : plate;
    } });
    const tip = (dx, dy, dz) => m.chain(spike, [[x0 + dx * S * 0.9, dy * S * 0.9, Z + dz * S * 0.9, 2.7], [x0 + dx * (S + 7), dy * (S + 7), Z + dz * (S + 7), 0.4]]);
    for (const [a, b, c] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -0.75]]) tip(a, b, c);
    for (const a of [-1, 1]) for (const c of [-1, 1]) for (const b of [-1, 1]) tip(a * 0.78, b * 0.78, c * 0.78);
  }, { yaw: 24, pitch: 14, f: 0.12 }],
  // Bolla: sfera chiara con l'orlo iridescente, due riflessi e una scintilla.
  scudo: [(m) => {
    const rim = ['#38b6f0', '#7a7cf5', '#e07ae0', '#4fd8c8'].map((c) => mat(c, { shiny: 1, glow: 1, contrast: 0.6 })), pale = mat('#c9f2ff', { glow: 1, contrast: 0.45 }), glint = mat('#ffffff', { glow: 4 });
    m.ball(pale, 0, 0, 10, 10, 10, 10, { tex: (x, y, z) => { const q = Math.hypot(x, z); return q > 7.4 ? rim[(Math.floor((Math.atan2(z, x) / TAU + 0.5) * 8) + 4) % 4] : 0; } });
    m.ball(glint, -4, -8.4, 14.4, 2.2, 0.8, 1.5); m.ball(glint, -6.2, -7.6, 10.8, 0.8, 0.6, 1.1); m.ball(glint, 4.4, -8, 6, 1.2, 0.6, 0.8);
  }, { yaw: 0, pitch: 4 }],
  // Fiasco tondo col tappo: il liquido viola arriva a metà e ribolle.
  ampolla: [(m, f) => {
    const glass = mat('#d5f3ee', { shiny: 2, contrast: 0.6 }), brew = mat('#9a4be0', { shiny: 1, glow: 1 }), foam = mat('#e6a8ff', { glow: 2 }), cork = mat('#b9814c'), level = 9 + Math.sin(f * TAU) * 0.5;
    m.ball(glass, 0, 0, 7.6, 7.8, 7.8, 7.6, { tex: (x, y, z) => { const h = z + 7.6 + Math.sin(x * 0.9 + f * TAU) * 0.5; return h < level ? brew : h < level + 1.2 ? foam : 0; } });
    m.cyl(glass, 0, 0, 16.4, 2.9, 5); m.cyl(mat('#8fd6cc', { shiny: 1 }), 0, 0, 18.4, 3.7, 1.4); m.cyl(cork, 0, 0, 20.4, 2.6, 3.4);
    m.ball(mat('#ffffff', { glow: 4 }), -3.6, -6.4, 9.6, 1.1, 0.6, 1.9);
    for (const [x, z, p] of [[2.6, 4, 0], [-1.6, 5.4, 0.4], [0.8, 2.6, 0.7]]) m.ball(foam, x, -7, z + ((f + p) % 1) * 2.4, 0.9, 0.7, 0.9);
  }, { yaw: 0, pitch: 8, roll: 14 }],
  // Occhio sbarrato: palpebre celesti, iride viola e una sbarra rosa di traverso, staccata dal resto da un filo scuro.
  velo: [(m) => {
    const lid = mat('#4fa8e8', { shiny: 1 }), eye = mat('#fffdf6', { contrast: 0.5 }), iris = mat('#6a3fd8', { shiny: 1 }), bar = mat('#ff5f9e', { shiny: 1, glow: 1 });
    m.ball(lid, 0, 1, 11, 13, 3.4, 10.4); m.ball(eye, 0, -1.4, 10.6, 11, 3.4, 7.8);
    m.ball(iris, 0, -3.6, 10.6, 6.2, 2.2, 6.2); m.ball(black(), 0, -5.4, 10.6, 3.2, 1.2, 3.2); m.ball(mat('#ffffff', { glow: 4 }), -2.6, -6.4, 13.4, 1.6, 0.6, 1.6);
    m.chain(black(), [[-11, -7, 1.4, 1.9], [11, -7, 20.4, 1.9]]); m.chain(bar, [[-11, -9.4, 1.4, 1.1], [11, -9.4, 20.4, 1.1]]);
  }, { yaw: 0, pitch: 4 }],
};

/** Modello di un oggetto alla fase f, già cotto con rotazione propria (imbardata) e inclinazione sullo schermo. */
function objPrims(id, f, spin = 0) {
  const m = new Model(); m.group('obj', [0, 0, 0]); OBJ[id][0](m, f);
  return bake(m, spin ? { obj: pose([0, 0, 0], 0, 0, spin) } : {});
}

/** Fotogrammi dell'entità in pista. */
const ENT = {
  buccia: { n: 1 }, disco: { n: 8, pitch: 24 }, cacciatore: { n: 8, pitch: 22 }, corona: { n: 8 }, bomba: { n: 6 }, fuoco: { n: 8, s: 0.92 },
  boomerang: { n: 12, spin: 1 }, moneta: { n: 12, spin: 0.5 }, razzo: { n: 1 }, fantasma: { n: 8 }, stella: { n: 12, spin: 0.5 }, pianta: { n: 10 },
  peperone: { n: 1 }, peperoneoro: { n: 1 }, molla: { n: 6 }, megafono: { n: 1 }, fulmine: { n: 1 }, inchiostro: { n: 1 }, otto: { n: 1 },
  scia: { n: 8 }, bolla: { n: 1 }, cuscino: { n: 1, pitch: 26, s: 1.1 }, onda: { n: 1, pitch: 30 }, urto: { n: 1 },
  cassa: { n: 12, pitch: 18, s: 1.05 }, instabile: { n: 12, pitch: 14, s: 1.05 }, scudo: { n: 1 }, ampolla: { n: 8, s: 1.05 }, velo: { n: 1 },
};
/** La bolla è trasparente: dentro resta un pixel sì e uno no, il bordo e i riflessi pieni. */
function seeThrough(b) {
  const { w, h, px } = b, cx = w / 2, cy = h / 2, R = Math.min(w, h) / 2 - 3;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = y * w + x, c = px[o];
    if ((x + y) & 1 && Math.hypot(x + 0.5 - cx, y + 0.5 - cy) < R && (c & 255) < 250) px[o] = 0;
  }
}
export function entityFrames(id, scale = 1) {
  const e = ENT[id], ppu = 2.4 * scale * (e.s || 1), list = [];
  for (let i = 0; i < e.n; i++) {
    const f = i / e.n;
    let prims;
    if (id === 'boomerang') { // gira di piatto
      const m = new Model(); m.group('obj', [0, 0, 0]); OBJ[id][0](m, f);
      prims = bake(m, { obj: [pose([0, 0, 10], 0, f * 360, 0), pose([0, 0, 10], -62, 0, 0)] });
    } else prims = objPrims(id, f, (e.spin || 0) * f * 360);
    list.push(render(prims, { w: 100, h: 110, ax: 50, ay: 88, ppu, pitch: e.pitch || 16, light: FRONT_LIGHT }));
  }
  const px = cropAll(list);
  px.forEach((s) => { s.ppu = 2.4 * (e.s || 1); if (id === 'bolla') seeThrough(s); });
  return px;
}

const QM = ['.####.', '##..##', '....##', '...##.', '..##..', '......', '..##..'];
/** Scatola oggetti: cubo di cristallo iridescente che gira; un quarto di giro basta a chiudere il ciclo. */
export function boxFrames(n = 20) {
  const list = [], hue = Array.from({ length: 24 }, (_, i) => mat(['#ff5a6a', '#ff8a3c', '#ffc93a', '#9be04a', '#3fd68a', '#3ccfe0', '#4a9cff', '#7f78ff', '#b466ff', '#f060d0', '#ff5c9c', '#ff5a80'][i >> 1], { shiny: 1, glow: 1, contrast: 0.7 }));
  const edge = mat('#ffffff', { glow: 3 }), S = 10;
  for (let i = 0; i < n; i++) {
    const f = i / n, m = new Model().group('obj', [0, 0, 0]);
    m.box(hue[0], 0, 0, 15, 2 * S, 2 * S, 2 * S, { b: 1.2, tex: (x, y, z, face) => {
      const [u, v] = face < 2 ? [x, y] : face < 4 ? [y * (face === 2 ? 1 : -1), z] : [x * (face === 4 ? -1 : 1), z];
      if (Math.max(Math.abs(u), Math.abs(v)) > S - 1.7) return edge;
      const q = QM[Math.floor((6.2 - v) / 1.8)]?.[Math.floor((u + 5.4) / 1.8)];
      if (q === '#') return edge;
      const s = QM[Math.floor((6.2 - v - 1) / 1.8)]?.[Math.floor((u + 5.4 - 1) / 1.8)];
      const h = hue[(((Math.floor((x + y) * 0.35 + z * 0.55 + f * 24) % 24) + 24) % 24)];
      return s === '#' ? mat('#5a3a8c') : h;
    } });
    list.push(render(bake(m, { obj: pose([0, 0, 0], 0, 0, 12 + f * 90) }), { w: 80, h: 90, ax: 40, ay: 80 - Math.sin(f * TAU) * 1.4, ppu: 2.4, pitch: 18, light: FRONT_LIGHT }));
  }
  list.forEach((s) => { s.ay = 80; });
  return cropAll(list);
}

/** Icona quadrata: il modello riempie il riquadro, contorno compreso. Le triple sono tre copie. */
export function iconBmp(id, size = 24) {
  const base = id.endsWith('3') ? id.slice(0, -1) : id, [, view] = OBJ[base];
  const m = new Model(); m.group('obj', [0, 0, 0]);
  const triple = id !== base;
  if (triple) {
    const [dx, dz] = base === 'peperone' ? [8.4, 11] : base === 'buccia' ? [8.6, 10.6] : [7.6, 9];
    for (const [x, y, z] of [[0, 14, dz], [-dx, 0, 0], [dx, 0, 0]]) { m.group('obj', [x, y, z]); OBJ[base][0](m, view.f ?? 0.1, true); }
  } else OBJ[base][0](m, view.f ?? 0.1, true);
  const prims = bake(m, view.roll ? { obj: pose([0, 0, 10], 0, view.roll, 0) } : {});
  const at = (ppu, w, ax, ay) => render(prims, { w, h: w, ax, ay, ppu, yaw: view.yaw || 0, pitch: view.pitch ?? 12, edge: Math.max(1.6, 3.4 / ppu), light: FRONT_LIGHT });
  // Prima una misura larga per centrare e scalare, poi la resa definitiva alla scala esatta: niente ricampionamenti.
  const probe = trim(at(2, 160, 80, 110)), span = Math.max(probe.w, probe.h) - 2;
  const ppu = 2 * (size - 2.4) / span;
  const cx = (probe.ax - probe.w / 2) * ppu / 2, cy = (probe.ay - probe.h / 2) * ppu / 2;
  return at(ppu, size, size / 2 + cx, size / 2 + cy);
}
