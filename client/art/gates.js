// Varchi delle terre: portali delle piste con la loro sagoma dentro il vortice, tane dei boss (dens-own.js), cristalli, gemme, porte e finale.
// Ogni varco è una lista di fotogrammi {w, h, ax, ay, ppu, px}: la cornice è un modello solido, il vortice si dipinge nel suo buco.
import { Model, bake, mat, render, FRONT_LIGHT } from './solid.js';
import { bayer, hash2, hex, mix, shade, trim } from './pix.js';
import { portraitBmp } from './extras.js';
import { star } from './objects.js';
import { signOf } from './signs.js';
import { GOLD } from './dens.js';
import { DENS } from './dens-own.js';
import { RIVALS } from '/shared/constants.js';

const TAU = Math.PI * 2, FRAMES = 12, PITCH = 6;
const grain = (c, k) => (x, y, z) => { const h = hash2(Math.floor(x / c), Math.floor(z / c), Math.floor(y / c)); return h < k ? -1 : h > 1 - k * 0.6 ? 1 : 0; };

/** Semicerchio di conci: pietra chiara con la fascia del colore del varco. */
function archway(m, { R, z, col, stone, legs = 14, lit }) {
  const n = 13, s = mat(stone), c = mat(col, { shiny: 1, glow: lit ? 1 : -9 }), t = grain(3, 0.14);
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * Math.PI, x = Math.cos(a) * R, y = Math.sin(a) * R;
    m.box(i % 2 ? s : mat(shade(hex(stone), 0.05)), x, 0, z + y, (Math.PI * R) / n + 1.5, 15, legs, { b: 1.4, rot: [0, 90 - (a * 180) / Math.PI, 0], tex: t });
  }
  for (let i = 0; i <= 24; i++) { const a = (i / 24) * Math.PI; if (i) { const b = ((i - 1) / 24) * Math.PI; m.chain(c, [[Math.cos(b) * (R - 7), -6, z + Math.sin(b) * (R - 7), 2.4], [Math.cos(a) * (R - 7), -6, z + Math.sin(a) * (R - 7), 2.4]]); } }
  m.pair((k) => { m.box(s, k * R, 0, z / 2 + 3, legs, 15, z - 6, { b: 1.4, tex: (x, y, q) => (Math.abs(((q + 60) % 12) - 6) > 5.4 ? -2 : t(x, y, q)) }); m.box(mat(shade(hex(stone), -0.08)), k * R, 0, 4, legs + 8, 21, 8, { b: 1.6 }); m.chain(c, [[k * (R - 7), -6, 8, 2.4], [k * (R - 7), -6, z, 2.4]]); });
}
const gemAt = (m, c, x, y, z, r, o = {}) => { // diamante: cono sotto, tronco sopra
  const g = mat(c, { shiny: 1, glow: 1, ...o }), facet = (px, py) => (Math.sin(Math.atan2(py, px) * 6) > 0.2 ? 1 : Math.sin(Math.atan2(py, px) * 6) < -0.6 ? -1 : 0);
  m.cyl(g, x, y, z - r * 0.55, 0.4, r * 1.1, { r2: r, tex: facet }); m.cyl(g, x, y, z + r * 0.22, r, r * 0.44, { r2: r * 0.62, tex: facet });
};
const crystal = (m, c, x, y, h, r, lean = 0) => { const g = mat(c, { shiny: 2, glow: 1 }); m.cyl(g, x + lean * h * 0.2, y, h * 0.36, r, h * 0.72, { r2: r * 0.9, rot: [0, lean * 22, 0], tex: (a, b) => (Math.sin(Math.atan2(b, a) * 3) > 0.3 ? 1 : 0) }); m.cone(g, x + lean * h * 0.5, y, h * 0.84, r * 0.9, h * 0.34, { rot: [0, lean * 22, 0], tex: (a, b) => (Math.sin(Math.atan2(b, a) * 3) > 0.3 ? 1 : -1) }); };

const STONE = { prato: '#d8d0bc', spiaggia: '#d8b48a', fabbrica: '#9c9894', bosco: '#6c6484', ghiaccio: '#bcd8f0', vulcano: '#6e5458', neon: '#433c78', stelle: '#7a68c8', rovine: '#c8a87c', laguna: '#9aa69c', scalo: '#7c8896', crinale: '#96949e' };

/** Che cosa c'è dentro: disco o arco da riempire {x, z, r, foot}: `foot` è dove l'arco tocca terra. */
const KINDS = {
  pista: ({ theme, color, open, state }) => {
    const m = new Model(), R = 45, z = 42;
    archway(m, { R, z, col: open ? color : '#6a6878', stone: STONE[theme] ?? STONE.prato, lit: open });
    m.box(mat('#5c5870', { shiny: 1 }), 0, -3, z + R + 2, 20, 17, 18, { b: 2.4 }); if (!state) star(m, '#8c889c', 0, -13, z + R + 2, 7.4, 3.4, 2, { glow: -9 });
    return { m, hole: { x: 0, z, r: R - 6, foot: 3 } };
  },
  porta: ({ color, open }) => {
    const m = new Model(), R = 56, z = 46;
    archway(m, { R, z, col: open ? color : '#6a6878', stone: '#c8c0b4', legs: 18, lit: open });
    m.pair((k) => { m.cyl(mat('#e4dccc'), k * 82, 0, 36, 7, 66, { r2: 6, tex: (x, y) => (Math.sin(Math.atan2(y, x) * 8) < -0.4 ? -1 : 0) }); m.box(mat('#b8b0a4'), k * 82, 0, 4, 20, 18, 8, { b: 1.4 }); m.box(mat('#b8b0a4'), k * 82, 0, 71, 20, 18, 6, { b: 1.4 }); m.ball(mat(open ? color : '#6a6878', { shiny: 1, glow: open ? 2 : -9 }), k * 82, 0, 82, 8.4); });
    return { m, hole: { x: 0, z, r: R - 8, foot: 3 } };
  },
  rivale: (spec) => { const { m, sign, ...face } = DENS[spec.id](spec); return { m, sign, face: { char: RIVALS.find((r) => r.id === spec.id).char, ...face } }; },
  cristalli: ({ color, open }) => {
    const m = new Model(), R = 38, z = 44, c = open ? color : '#6c6880', c2 = open ? '#7ad8ff' : '#7c7890';
    for (let i = 0; i < 11; i++) { const a = -0.35 + (i / 10) * (Math.PI + 0.7), b = i ? -0.35 + ((i - 1) / 10) * (Math.PI + 0.7) : a; m.chain(mat('#5a5470'), [[Math.cos(b) * R, 0, z + Math.sin(b) * R, 6], [Math.cos(a) * R, 0, z + Math.sin(a) * R, 6]], { tex: grain(3, 0.2) }); }
    for (const [x, h, r, l, q] of [[-52, 58, 9, -0.7, 0], [-64, 34, 7, -1.2, 1], [-40, 36, 7, -0.2, 1], [52, 62, 9, 0.7, 0], [66, 36, 7, 1.2, 1], [40, 32, 7, 0.2, 1], [-54, 22, 6, 0.4, 0], [54, 22, 6, -0.4, 0]]) crystal(m, q ? c2 : c, x, -4 + q * 6 - (h < 30 ? 9 : 0), h, r, l);
    for (const [a, h] of [[0.8, 20], [1.57, 27], [2.34, 20]]) { const g = mat(a === 1.57 ? c : c2, { shiny: 2, glow: 1 }); m.cone(g, Math.cos(a) * (R + 12), 0, z + Math.sin(a) * (R + 12), 6, h, { rot: [0, 90 - (a * 180) / Math.PI, 0] }); }
    m.ball(mat('#5a5470'), 0, 2, 2, 62, 16, 9, { tex: grain(4, 0.2) });
    return { m, hole: { x: 0, z, r: R - 4, foot: 9 } };
  },
  gemma: ({ color, open, won }, f) => {
    const m = new Model(), s = mat('#cfc8dc'), t = grain(3, 0.12), bob = Math.sin((f / FRAMES) * TAU) * 2.4;
    m.box(mat('#a8a0b8'), 0, 0, 4, 44, 40, 8, { b: 1.6, tex: t }); m.cyl(s, 0, 0, 22, 13, 28, { r2: 11, tex: (x, y, z) => (Math.sin(Math.atan2(y, x) * 8) < -0.4 ? -1 : t(x, y, z)) }); m.box(s, 0, 0, 39, 34, 32, 7, { b: 1.4, tex: t });
    m.box(mat(color, { shiny: 1, glow: open || won ? 1 : -9 }), 0, -16.4, 39, 22, 1.6, 3.4);
    // Presa: la gemma è lì. Aperta: gira sospesa. Chiusa: solo l'ombra di vetro.
    if (won) { gemAt(m, color, 0, 0, 58, 15); m.pair((k) => star(m, GOLD, k * 13, -17, 10, 5, 2.2, 1.4, { glow: 2 })); } else if (open) gemAt(m, color, 0, 0, 66 + bob, 14); else gemAt(m, '#8a869c', 0, 0, 58, 12, { glow: -9, shiny: 0 });
    return { m, moving: open && !won };
  },
  finale: (spec) => KINDS.rivale({ ...spec, id: RIVALS.find((r) => !r.land).id }),   // il finale è il rivale senza terra
};

/** Vortice: spirali a quattro tinte che girano; da chiuso è vetro scuro con un lucchetto. */
function vortex(sp, hole, f, { color, open, icon }) {
  const k = sp.ppu, cx = sp.ax + hole.x * k, cy = sp.ay - hole.z * k * 0.99, r = hole.r * k, foot = sp.ay - hole.foot * k, turn = (f / FRAMES) * TAU;
  const cols = open ? [shade(hex(color), -0.3), shade(hex(color), -0.14), hex(color), mix(color, '#ffffff', 0.55)] : ['#1c1a2a', '#242234', '#2e2b40', '#3a3650'].map(hex);
  for (let y = Math.max(0, Math.floor(cy - r)); y < Math.min(sp.h, foot); y++) for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(sp.w - 1, cx + r); x++) {
    const o = y * sp.w + x, dx = (x - cx) / r, dy = (y - cy) / r;
    if (sp.px[o] || (dy < 0 && dx * dx + dy * dy > 1)) continue;
    const d = Math.min(1.4, Math.hypot(dx, dy)), a = Math.atan2(dy, dx), v = open ? 0.5 + 0.34 * Math.sin(3 * a + d * 7 - turn * 3) * Math.min(1, d * 2.2) + (0.32 - d * 0.42) : 0.35 + 0.3 * Math.sin((dx - dy) * 5) * (dx - dy > 0.2 && dx - dy < 0.9 ? 1 : 0);
    sp.px[o] = cols[Math.max(0, Math.min(3, Math.floor(v * 3.4 + (bayer(x, y) - 0.5) * 0.7 + 0.3)))];
  }
  icon?.(sp, cx, cy, r);
}

const LOCK = ['..####..', '.##..##.', '.#....#.', '.#....#.', '########', '###..###', '###..###', '########', '########'];
function padlock(sp, cx, cy, q = Math.max(2, Math.round(sp.ppu * 2.6))) {
  const x0 = Math.round(cx - q * 4), y0 = Math.round(cy - q * 4);
  for (const [dx, dy, c] of [[q, q, '#120f1c'], [0, 0, '#c8c4d4']]) LOCK.forEach((row, j) => [...row].forEach((ch, i) => { if (ch === '#') for (let v = 0; v < q; v++) for (let u = 0; u < q; u++) put(sp, x0 + i * q + u + dx, y0 + j * q + v + dy, c); }));
}
/** Dove sta il segno dello stato {x, z, q: pixel per punto}, e il lucchetto di chi da chiuso non ha il vetro. In cima, o sulla colonna delle gemme; le tane lo dicono da sé. */
const SIGN_AT = { pista: { x: 0, z: 90, q: 5 }, cristalli: { x: 0, z: 90, q: 5 }, gemma: { x: 0, z: 22, q: 4, lock: 22 } };
/** Il segno dipinto sul varco: solo ciò che è nuovo saltella. */
function paintSign(sp, at, { state }, f) {
  const { x, z, q, lock } = at, cx = sp.ax + x * sp.ppu, cy = sp.ay - z * sp.ppu * 0.99;
  if (state === 'shut') { if (lock) padlock(sp, cx - x * sp.ppu, sp.ay - lock * sp.ppu * 0.99, q - 1); return; }
  const draw = (s, dx, dy) => { const { rows, ink } = signOf(s), h = (rows.length * q) / 2, x0 = Math.round(cx - h + dx), y0 = Math.round(cy - h + dy); rows.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '.') for (let v = 0; v < q; v++) for (let u = 0; u < q; u++) put(sp, x0 + i * q + u, y0 + j * q + v, ink[ch]); })); };
  draw(state, 0, state === 'todo' ? -Math.round(Math.abs(Math.sin((f / FRAMES) * TAU)) * q * 1.6) : 0);
}
const put = (sp, x, y, c) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < sp.w && y < sp.h) sp.px[y * sp.w + x] = hex(c); };
/** Sagoma chiusa (punti 0..1) spessa, bordata di scuro. */
const outline = (pts) => (sp, cx, cy, r) => {
  const s = r * 1.36, P = pts.map(([x, y]) => [cx + (x - 0.5) * s, cy + (y - 0.5) * s + r * 0.06]);
  for (const [th, c] of [[4.4, '#1c1430'], [2.2, '#ffffff']]) P.forEach((p, i) => {
    const q = P[(i + 1) % P.length], n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1])) || 1, R = (th * sp.ppu) / 2;
    for (let j = 0; j < n; j++) { const x = p[0] + ((q[0] - p[0]) * j) / n, y = p[1] + ((q[1] - p[1]) * j) / n; for (let v = -R; v <= R; v++) for (let u = -R; u <= R; u++) if (u * u + v * v <= R * R) put(sp, x + u, y + v, c); }
  });
};

/** Fotogrammi di un varco. spec: { kind, id, theme?, color, open, state?, won?, keys?, shape?: punti 0..1 }. `state` e `won` dalla guida: senza, niente segno. */
export function gateFrames({ color = '#ff7a3a', ...rest }) {
  const spec = { ...rest, color };
  const make = (f) => {
    const d = KINDS[spec.kind](spec, f), g = d.m, W = 460, H = 340, ppu = 2;
    const sp = render(bake(g), { w: W, h: H, ax: W / 2, ay: H - 40, ppu, pitch: PITCH, edge: 2.6, floor: -0.6, light: FRONT_LIGHT, sort: ['rivale', 'finale'].includes(spec.kind) });   // le tane sono fitte: ordinate costano meno
    sp.ax = W / 2; sp.ay = H - 40; sp.ppu = ppu;
    if (d.face) {
      const { char, z, size } = d.face, b = portraitBmp(char, size * ppu), x0 = Math.round(sp.ax - b.w / 2), y0 = Math.round(sp.ay - z * ppu * 0.995 - b.h / 2);
      for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (b.px[y * b.w + x]) sp.px[(y0 + y) * W + x0 + x] = spec.open || spec.won ? b.px[y * b.w + x] : mix(b.px[y * b.w + x], '#4a4660', 0.62);
    }
    return { sp, d };
  };
  const base = make(0), copy = (sp) => ({ ...sp, px: sp.px.slice() });
  const sign = (sp, f) => { if (spec.state) paintSign(sp, base.d.sign ?? SIGN_AT[spec.kind], spec, f); return trim(sp); };
  if (base.d.moving) return Array.from({ length: FRAMES }, (_, f) => (f ? make(f) : base)).map(({ sp }, f) => sign(sp, f));
  if (!base.d.hole) return Array.from({ length: spec.state === 'todo' ? FRAMES : 1 }, (_, f) => sign(copy(base.sp), f));
  const icon = !spec.open ? (sp, cx, cy) => padlock(sp, cx, cy) : spec.shape ? outline(spec.shape) : null;
  return Array.from({ length: spec.open ? FRAMES : 1 }, (_, f) => { const s = copy(base.sp); vortex(s, base.d.hole, f, { ...spec, icon }); return sign(s, f); });
}
export const GATE_FPS = 10;
