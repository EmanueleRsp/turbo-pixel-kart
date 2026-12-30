// Resa software di solidi convessi (quadrica ∩ semispazi) in pixel art: proiezione parallela, profondità per pixel,
// luce a gradini, bordi interni sulle discontinuità e contorno tinto.
// Si risolve il raggio in forma chiusa invece di riempire una griglia di voxel: niente buchi né gradini quando il
// modello gira, e un kart intero (72 fotogrammi) sta in poche decine di millisecondi.
// Spazio del modello: x destra, y avanti, z su, in unità di mondo.
import { ramp, shade, hex } from './pix.js';

const MATS = [];
const byKey = new Map();
/**
 * Materiale in cache. shiny: 0 opaco, 1 vernice, 2 metallo. glow: livello minimo (oggetti luminosi). `tones`: le sei sfumature e il contorno già
 * pronti (la tinta che cambia, in cangiante.js); `color` allora dice solo quanto è chiaro.
 */
export function mat(color, { shiny = 0, glow = -9, contrast = 1, line } = {}, tones = null) {
  const key = `${color}|${shiny}|${glow}|${contrast}|${line || ''}${tones ? `|${tones[0]}` : ''}`;
  let m = byKey.get(key);
  if (!m) {
    const r = tones ?? ramp(color, contrast);
    m = { id: MATS.length, ramp: r, line: tones ? tones[6] : line ? hex(line) : shade(r[0], -0.1), shiny, glow, src: [color, { shiny, glow, contrast, line }] };
    MATS.push(m); byKey.set(key, m);
  }
  return m;
}
const toned = new WeakMap();
/** Lo stesso materiale con la tinta cambiata da `tone(colore) → colore`; in cache per funzione. */
export function remat(m, tone) {
  let seen = toned.get(tone);
  if (!seen) toned.set(tone, (seen = new Map()));
  let r = seen.get(m);
  if (!r) { const [color, o] = m.src; seen.set(m, (r = mat(tone(color), o))); }
  return r;
}

const D2R = Math.PI / 180;
/** Rotazione da angoli in gradi: prima x (beccheggio), poi y (rollio), poi z (imbardata). Colonne = assi locali. */
export function rot(rx = 0, ry = 0, rz = 0) {
  const a = Math.cos(rx * D2R), b = Math.sin(rx * D2R), c = Math.cos(ry * D2R), d = Math.sin(ry * D2R);
  const e = Math.cos(rz * D2R), f = Math.sin(rz * D2R);
  return [e * c, e * d * b - f * a, e * d * a + f * b, f * c, f * d * b + e * a, f * d * a - e * b, -d, c * b, c * a];
}
const mul = (A, B) => {
  const r = new Array(9);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r[i * 3 + j] = A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j];
  return r;
};
const ID = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const S = Math.SQRT1_2;
const BEV = [];
for (const a of [-1, 1]) for (const b of [-1, 1]) BEV.push([a, b, 0], [a, 0, b], [0, a, b]);

/** Raccolta di solidi. o = {rot:[x,y,z], g:gruppo, cut:[[nx,ny,nz,h]], tex:(x,y,z,nz)=>mat|delta, lum:±livelli}. */
export class Model {
  constructor() { this.prims = []; this.g = 'body'; this.off = [0, 0, 0]; }
  group(g, off) { this.g = g; if (off) this.off = off; return this; }
  add(q, m, x, y, z, half, planes, o = {}) {
    const [ox, oy, oz] = this.off;
    const cut = o.cut ? o.cut.map(([a, b, c, h]) => { const l = Math.hypot(a, b, c); return [a / l, b / l, c / l, h / l]; }) : [];
    this.prims.push({ q, m, c: [x + ox, y + oy, z + oz], A: o.rot ? rot(...o.rot) : ID, half, planes: [...planes, ...cut],
      g: o.g || this.g, tex: o.tex || null, lum: o.lum || 0, r1: 0, k: 0, soft: o.soft || 0 });
    return this.prims[this.prims.length - 1];
  }
  /** Ellissoide. */
  ball(m, x, y, z, rx, ry = rx, rz = rx, o) { this.add(1, m, x, y, z, [rx, ry, rz], [], o); return this; }
  /** Parallelepipedo smussato; tx,ty rastremano la faccia superiore, sy la sposta in avanti. */
  box(m, x, y, z, w, l, h, o = {}) {
    const { b = 0, tx = 1, ty = 1, sy = 0 } = o, hx = w / 2, hy = l / 2, hz = h / 2;
    const P = [[0, 0, 1, hz], [0, 0, -1, hz]];
    const side = (nx, ny, base, top) => { // piano per (base,-hz) e (top,hz)
      const k = (base - top) / h, len = Math.hypot(1, k);
      P.push([nx / len, ny / len, k / len, (base + top) / 2 / len]);
    };
    side(1, 0, hx, hx * tx); side(-1, 0, hx, hx * tx);
    side(0, 1, hy, hy * ty + sy); side(0, -1, hy, hy * ty - sy);
    if (b) for (const [i, j, k] of BEV) P.push([i * S, j * S, k * S, (Math.abs(i) * hx + Math.abs(j) * hy + Math.abs(k) * hz) * S - b * S]);
    const ex = Math.max(1, tx), ey = Math.max(1, ty);
    this.add(0, m, x, y, z, [hx * ex, hy * ey + Math.abs(sy), hz], P, o);
    return this;
  }
  /** Cilindro o tronco di cono lungo l'asse dato; r2 = raggio all'estremo positivo; ry = secondo semiasse. */
  cyl(m, x, y, z, r, h, o = {}) {
    const ax = o.axis || 'z', r2 = o.r2 ?? r;
    const base = ax === 'x' ? rot(0, 90, 0) : ax === 'y' ? rot(-90, 0, 0) : ID;
    const p = this.add(2, m, x, y, z, [Math.max(r, r2), Math.max(r, r2) * (o.flat || 1), h / 2], [[0, 0, 1, h / 2], [0, 0, -1, h / 2]], o);
    p.A = o.rot ? mul(rot(...o.rot), base) : base;
    p.r1 = (r + r2) / 2; p.k = (r2 - r) / h; p.flat = o.flat || 1;
    return this;
  }
  cone(m, x, y, z, r, h, o = {}) { return this.cyl(m, x, y, z, r, h, { r2: 0.01, ...o }); }
  /** Poliedro convesso da semispazi [nx,ny,nz,h] in coordinate locali. */
  hull(m, x, y, z, half, planes, o = {}) { this.add(0, m, x, y, z, half, [], { ...o, cut: planes }); return this; }
  /** Prisma di un poligono convesso nel piano locale xz (antiorario visto da dietro), spessore lungo y. */
  prism(m, x, y, z, pts, th, o = {}) {
    let area = 0;
    for (let i = 0; i < pts.length; i++) { const [a, b] = pts[i], [c, d] = pts[(i + 1) % pts.length]; area += a * d - b * c; }
    const P = [[0, 1, 0, th / 2], [0, -1, 0, th / 2]], s = Math.sign(area);
    let hx = 0, hz = 0;
    for (let i = 0; i < pts.length; i++) {
      const [a, b] = pts[i], [c, d] = pts[(i + 1) % pts.length], nx = (d - b) * s, nz = (a - c) * s, l = Math.hypot(nx, nz);
      if (l) P.push([nx / l, 0, nz / l, (nx * a + nz * b) / l]);
      hx = Math.max(hx, Math.abs(a)); hz = Math.max(hz, Math.abs(b));
    }
    this.add(0, m, x, y, z, [hx, th / 2, hz], P, o);
    return this;
  }
  /** Tubo a spezzata con giunti sferici: code, tentacoli, corna, rami. pts = [[x,y,z,r]...]; m può essere (t 0..1)=>materiale. */
  chain(m, pts, o = {}) {
    const fn = typeof m === 'function' ? m : () => m, n = pts.length - 1;
    pts.forEach(([x, y, z, r], i) => {
      this.ball(fn(i / n), x, y, z, r, r, r, o);
      if (i === n) return;
      const [X, Y, Z, R] = pts[i + 1], dx = X - x, dy = Y - y, dz = Z - z, l = Math.hypot(dx, dy, dz);
      if (l < 0.01) return;
      this.cyl(fn((i + 0.5) / n), (x + X) / 2, (y + Y) / 2, (z + Z) / 2, r, l, { ...o, r2: R });
      // Base ortonormale con l'asse locale z lungo il segmento.
      const w = [dx / l, dy / l, dz / l], ref = Math.abs(w[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
      let u = [w[1] * ref[2] - w[2] * ref[1], w[2] * ref[0] - w[0] * ref[2], w[0] * ref[1] - w[1] * ref[0]];
      const k = Math.hypot(...u); u = u.map((v) => v / k);
      const v = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]];
      this.prims[this.prims.length - 1].A = [u[0], v[0], w[0], u[1], v[1], w[1], u[2], v[2], w[2]];
    });
    return this;
  }
  /** Ripete per i due lati (s = -1 sinistra, 1 destra). */
  pair(fn) { fn(-1); fn(1); return this; }
}

/** Trasformazione di gruppo: ruota di (rx,ry,rz) gradi attorno al perno e trasla. */
export const pose = (pivot, rx = 0, ry = 0, rz = 0, t = [0, 0, 0]) => ({ R: rot(rx, ry, rz), pivot, t });
/** Applica le pose ai gruppi: restituisce le primitive pronte per la resa. poses = {gruppo: posa | [pose]}. */
export function bake(model, poses = {}) {
  return model.prims.map((p) => {
    let A = p.A, c = p.c;
    const list = poses[p.g] ? [].concat(poses[p.g]) : [];
    for (const { R, pivot, t } of list) {
      const d = [c[0] - pivot[0], c[1] - pivot[1], c[2] - pivot[2]];
      c = [0, 1, 2].map((i) => R[i * 3] * d[0] + R[i * 3 + 1] * d[1] + R[i * 3 + 2] * d[2] + pivot[i] + t[i]);
      A = mul(R, A);
    }
    return { ...p, A, c };
  });
}

/** Quota più alta toccata dalle primitive non ancora ruotate da una posa. */
export const topOf = (prims) => prims.reduce((top, { A, c, half: [x, y, z], q }) => {
  const a = A[6] * x, b = A[7] * y, d = A[8] * z;
  return Math.max(top, c[2] + (q === 1 ? Math.hypot(a, b, d) : Math.abs(a) + Math.abs(b) + Math.abs(d)));
}, 0);

let zb = new Float32Array(0), mb = new Uint16Array(0), lb = new Int8Array(0);
const TH = [-0.28, 0.12, 0.5, 0.84]; // soglie dei gradini di luce
const level = (l) => (l < TH[0] ? 0 : l < TH[1] ? 1 : l < TH[2] ? 2 : l < TH[3] ? 3 : 4);
const DEF_LIGHT = [-0.5, 0.72, -0.48];
/** Luce più frontale: per ciò che si vede sempre di faccia (scenario, oggetti, icone). */
export const FRONT_LIGHT = [-0.46, 0.6, -0.66];

/**
 * Rende le primitive in uno sprite. yaw in gradi: 0 = visto da dietro, crescente = il modello gira in senso orario.
 * floor: quota sotto la quale non si disegna niente (oggetti piantati nel terreno).
 * edge: salto di profondità (unità, predefinito sopra la pendenza di un piano orizzontale) che disegna un bordo interno. line: false = niente contorno esterno.
 * sort: prima i solidi vicini, così ciò che resta nascosto si scarta subito; conviene ai modelli fitti e senza facce complanari, dove a parità vince il primo.
 */
export function render(prims, { w, h, ax = w / 2, ay = h - 2, ppu = 2.4, yaw = 0, pitch = 20, light = DEF_LIGHT, edge = 3.9 / ppu, line = true, floor = -1e9, sort = false, out }) {
  const N = w * h;
  if (zb.length < N) { zb = new Float32Array(N); mb = new Uint16Array(N); lb = new Int8Array(N); }
  zb.fill(1e9, 0, N);
  const th = yaw * D2R, ph = pitch * D2R, ct = Math.cos(th), st = Math.sin(th), cp = Math.cos(ph), sp = Math.sin(ph);
  const r0 = ct, r1 = st, u0 = -st * sp, u1 = ct * sp, u2 = cp, d0 = -st * cp, d1 = ct * cp, d2 = -sp;
  const ll = Math.hypot(...light), Lx = light[0] / ll, Lu = light[1] / ll, Ld = light[2] / ll;
  // Vettore a metà fra luce e osservatore, per i riflessi.
  const hl = Math.hypot(Lx, Lu, Ld - 1), Hx = Lx / hl, Hu = Lu / hl, Hd = (Ld - 1) / hl;
  const inv = 1 / ppu;
  let top = h, bot = -1, left = w, right = -1; // riquadro toccato: fuori da lì non c'è niente da contornare
  if (sort) { const far = ({ c }) => c[0] * d0 + c[1] * d1 + c[2] * d2; prims = [...prims].sort((a, b) => far(a) - far(b)); }
  for (const p of prims) {
    const { A, c, half, planes, q, m, tex, lum } = p;
    const a0 = A[0] * r0 + A[3] * r1, a1 = A[1] * r0 + A[4] * r1, a2 = A[2] * r0 + A[5] * r1;
    const b0 = A[0] * u0 + A[3] * u1 + A[6] * u2, b1 = A[1] * u0 + A[4] * u1 + A[7] * u2, b2 = A[2] * u0 + A[5] * u1 + A[8] * u2;
    const e0 = A[0] * d0 + A[3] * d1 + A[6] * d2, e1 = A[1] * d0 + A[4] * d1 + A[7] * d2, e2 = A[2] * d0 + A[5] * d1 + A[8] * d2;
    const cX = c[0] * r0 + c[1] * r1, cU = c[0] * u0 + c[1] * u1 + c[2] * u2, cD = c[0] * d0 + c[1] * d1 + c[2] * d2;
    const [hx, hy, hz] = half;
    const ex = q === 1 ? Math.hypot(a0 * hx, a1 * hy, a2 * hz) : Math.abs(a0) * hx + Math.abs(a1) * hy + Math.abs(a2) * hz;
    const eu = q === 1 ? Math.hypot(b0 * hx, b1 * hy, b2 * hz) : Math.abs(b0) * hx + Math.abs(b1) * hy + Math.abs(b2) * hz;
    const x0 = Math.max(0, Math.ceil((cX - ex) * ppu + ax - 0.5)), x1 = Math.min(w - 1, Math.floor((cX + ex) * ppu + ax - 0.5));
    const y0 = Math.max(0, Math.ceil(ay - (cU + eu) * ppu - 0.5)), y1 = Math.min(h - 1, Math.floor(ay - (cU - eu) * ppu - 0.5));
    if (x0 > x1 || y0 > y1) continue;
    if (y0 < top) top = y0; if (y1 > bot) bot = y1; if (x0 < left) left = x0; if (x1 > right) right = x1;
    // Il punto più vicino che il solido può avere: dove c'è già qualcosa più avanti non serve risolvere il raggio.
    const near = cD - (q === 1 ? Math.hypot(e0 * hx, e1 * hy, e2 * hz) : Math.abs(e0) * hx + Math.abs(e1) * hy + Math.abs(e2) * hz) - 1e-6;
    // Luce e riflesso nel riferimento locale.
    const l0 = Lx * a0 + Lu * b0 + Ld * e0, l1 = Lx * a1 + Lu * b1 + Ld * e1, l2 = Lx * a2 + Lu * b2 + Ld * e2;
    const h0 = Hx * a0 + Hu * b0 + Hd * e0, h1 = Hx * a1 + Hu * b1 + Hd * e1, h2 = Hx * a2 + Hu * b2 + Hd * e2;
    const np = planes.length, nd = [], nx = [], nu = [], nh = [], pl = [];
    for (let i = 0; i < np; i++) {
      const P = planes[i];
      nd.push(P[0] * e0 + P[1] * e1 + P[2] * e2); nx.push(P[0] * a0 + P[1] * a1 + P[2] * a2);
      nu.push(P[0] * b0 + P[1] * b1 + P[2] * b2); nh.push(P[3]);
      const hh = P[0] * h0 + P[1] * h1 + P[2] * h2;
      pl.push(m.shiny && hh > 0.975 ? 5 : level(P[0] * l0 + P[1] * l1 + P[2] * l2));
    }
    const i0 = 1 / hx, i1 = 1 / (q === 2 ? hx * p.flat : hy), i2 = 1 / hz;
    const k = p.k * i0, rr = p.r1 * i0; // cono in coordinate normalizzate sul raggio massimo
    const spec = m.shiny === 2 ? 0.955 : 0.982;
    const qa = q === 1 ? (e0 * i0) ** 2 + (e1 * i1) ** 2 + (e2 * i2) ** 2 : q === 2 ? (e0 * i0) ** 2 + (e1 * i1) ** 2 - (k * e2) ** 2 : 0;
    for (let y = y0; y <= y1; y++) {
      const U = (ay - y - 0.5) * inv - cU;
      for (let x = x0, o = y * w + x0; x <= x1; x++, o++) {
        if (zb[o] <= near) continue;
        const X = (x + 0.5 - ax) * inv - cX;
        let t0 = -1e6, t1 = 1e6, face = -1;
        const px = X * a0 + U * b0, py = X * a1 + U * b1, pz = X * a2 + U * b2;
        if (q === 1) {
          const u = px * i0, v = py * i1, s = pz * i2, B = u * e0 * i0 + v * e1 * i1 + s * e2 * i2;
          const disc = B * B - qa * (u * u + v * v + s * s - 1);
          if (disc < 0) continue;
          const sq = Math.sqrt(disc);
          t0 = (-B - sq) / qa; t1 = (-B + sq) / qa;
        } else if (q === 2) {
          const u = px * i0, v = py * i1, R = rr + k * pz, B = u * e0 * i0 + v * e1 * i1 - R * k * e2, C = u * u + v * v - R * R;
          if (Math.abs(qa) < 1e-7) { if (C > 0) continue; } else {
            const disc = B * B - qa * C;
            if (disc < 0) { if (qa > 0) continue; } else {
              const sq = Math.sqrt(disc);
              if (qa > 0) { t0 = (-B - sq) / qa; t1 = (-B + sq) / qa; } else {
                // Raggio quasi parallelo all'asse di un cono: fuori dall'intervallo fra le radici, dal lato giusto.
                const ra = (-B + sq) / qa, rb = (-B - sq) / qa;
                if (k * e2 > 0) t0 = Math.max(ra, rb); else t1 = Math.min(ra, rb);
              }
            }
          }
        }
        for (let i = 0; i < np; i++) {
          const no = X * nx[i] + U * nu[i], n = nd[i];
          if (n < -1e-6) { const t = (nh[i] - no) / n; if (t > t0) { t0 = t; face = i; } } else if (n > 1e-6) { const t = (nh[i] - no) / n; if (t < t1) t1 = t; } else if (no > nh[i]) { t1 = -1e9; break; }
          if (t0 >= t1) break;
        }
        if (t0 >= t1) continue;
        const D = t0 + cD;
        if (D >= zb[o] || (ay - y - 0.5) * inv * cp - D * sp < floor) continue;
        let L, mm = m;
        const qx = px + t0 * e0, qy = py + t0 * e1, qz = pz + t0 * e2;
        if (face >= 0) L = pl[face]; else {
          let n0 = qx * i0 * i0, n1 = qy * i1 * i1, n2 = q === 1 ? qz * i2 * i2 : -k * (rr + k * qz);
          const nl = 1 / Math.sqrt(n0 * n0 + n1 * n1 + n2 * n2); n0 *= nl; n1 *= nl; n2 *= nl;
          L = m.shiny && n0 * h0 + n1 * h1 + n2 * h2 > spec ? 5 : level(n0 * l0 + n1 * l1 + n2 * l2);
        }
        if (tex) {
          const r = tex(qx, qy, qz, face);
          if (r === null) continue; // foro
          if (typeof r === 'number') L += r; else if (r) mm = r;
        }
        L += lum;
        zb[o] = D; mb[o] = mm.id;
        lb[o] = L < mm.glow ? mm.glow : L < 0 ? 0 : L > 5 ? 5 : L;
      }
    }
  }
  const px = out || new Uint32Array(N), big = edge * 3.2;
  top = Math.max(0, top - 1); bot = Math.min(h - 1, bot + 1); left = Math.max(0, left - 1); right = Math.min(w - 1, right + 1);
  for (let y = top; y <= bot; y++) for (let x = left, o = y * w + left; x <= right; x++, o++) {
    const D = zb[o];
    if (D > 1e8) {
      if (!line) continue;
      const n = y + 1 < h && zb[o + w] < 1e8 ? o + w : x + 1 < w && zb[o + 1] < 1e8 ? o + 1 : x > 0 && zb[o - 1] < 1e8 ? o - 1 : y > 0 && zb[o - w] < 1e8 ? o - w : -1;
      if (n >= 0) px[o] = MATS[mb[n]].line;
      continue;
    }
    // Il pixel più lontano si scurisce lungo il bordo di ciò che gli sta davanti.
    let gap = 0, g;
    if (y > 0 && (g = D - zb[o - w]) > gap) gap = g;
    if (x > 0 && (g = D - zb[o - 1]) > gap) gap = g;
    if (x + 1 < w && (g = D - zb[o + 1]) > gap) gap = g;
    if (y + 1 < h && (g = (D - zb[o + w]) * 0.7) > gap) gap = g;
    const M = MATS[mb[o]];
    let L = lb[o];
    if (gap > big) { px[o] = M.glow >= 3 ? M.ramp[1] : M.line; continue; }
    if (gap > edge) L = Math.max(0, L - 2);
    else if (y > 1 && D - zb[o - 2 * w] > edge * 1.6) L = Math.max(0, L - 1); // ombra di contatto
    px[o] = M.ramp[L < M.glow ? M.glow : L];
  }
  return { w, h, px, ax, ay, ppu };
}
