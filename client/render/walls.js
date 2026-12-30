// Geometria verticale: pareti con spessore, rampe a cuneo, arco del traguardo.
import { average, mix, shade } from './color.js';
import { mipOf } from './blit.js';
import { drawPoly, forward, lateral } from './poly.js';
import { fogLevel } from './ground.js';
import { CYCLE, FOG_LEVELS } from './palette.js';
import { SURF, CELL, GRID } from '/shared/constants.js';

const SHADES = [0.72, 0.86, 1];
const THICK = { barrier: 9, rock: 12, ice: 11, wood: 8, neon: 5, gate: 8, roadblock: 7, fence: 0 };
const MAX_LEN = 56;                    // oltre, il gradino di nebbia lungo una parete si vedrebbe
const V = new Float32Array(60);

/** Texture già in ombra e annebbiata: la lettura per pixel resta una sola. */
const variants = new WeakMap();
export function shadedTex(tex, scale, shadeIdx, fogL, fogColor, maxFog = 256) {
  const src = mipOf(tex, scale);
  let byKey = variants.get(src);
  if (!byKey) variants.set(src, (byKey = new Map()));
  const key = shadeIdx * 100 + fogL + fogColor * 1000;
  let t = byKey.get(key);
  if (!t) {
    const m = SHADES[shadeIdx], f = Math.round((fogL / (FOG_LEVELS - 1)) * maxFog), px = new Uint32Array(src.px.length);
    for (let i = 0; i < px.length; i++) { const c = src.px[i]; if (c) px[i] = mix(m === 1 ? c : shade(c, m), fogColor, f); }
    byKey.set(key, (t = { w: src.w, h: src.h, px }));
  }
  return t;
}

const quad = (ax, ay, az, au, av, bx, by, bz, bu, bv, cx, cy, cz, cu, cv, dx, dy, dz, du, dv) => {
  V[0] = ax; V[1] = ay; V[2] = az; V[3] = au; V[4] = av; V[5] = bx; V[6] = by; V[7] = bz; V[8] = bu; V[9] = bv;
  V[10] = cx; V[11] = cy; V[12] = cz; V[13] = cu; V[14] = cv; V[15] = dx; V[16] = dy; V[17] = dz; V[18] = du; V[19] = dv;
};

export function prepareWalls(track, art) {
  const segs = [], texs = new Map();
  for (const wl of track.walls || []) {
    if (!texs.has(wl.tex)) {
      const t = art.wall(wl.tex), sp = { w: t.w, h: t.h, px: t.px };
      texs.set(wl.tex, { sp, rim: shade(average(t.px), 0.5), thick: THICK[wl.tex] ?? 8 });
    }
    const T = texs.get(wl.tex), src = wl.pts, pts = [];
    for (let i = 0; i < src.length; i++) {
      if (i) {
        const [ax, ay] = src[i - 1], [bx, by] = src[i], n = Math.ceil(Math.hypot(bx - ax, by - ay) / MAX_LEN);
        for (let k = 1; k < n; k++) pts.push([ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n]);
      }
      pts.push(src[i]);
    }
    const n = pts.length, closed = n > 3 && Math.hypot(pts[0][0] - pts[n - 1][0], pts[0][1] - pts[n - 1][1]) < 1;
    const L = [], R = [], half = T.thick / 2;
    for (let i = 0; i < n; i++) {
      const p = pts[i], a = i ? pts[i - 1] : closed ? pts[n - 2] : p, b = i < n - 1 ? pts[i + 1] : closed ? pts[1] : p;
      let tx = b[0] - a[0], ty = b[1] - a[1];
      const m = Math.hypot(tx, ty) || 1;
      tx /= m; ty /= m;
      L.push([p[0] + ty * half, p[1] - tx * half]); R.push([p[0] - ty * half, p[1] + tx * half]);
    }
    let u = 0;
    const k = T.sp.h / wl.h;
    for (let i = 1; i < n; i++) {
      const dx = pts[i][0] - pts[i - 1][0], dy = pts[i][1] - pts[i - 1][1], len = Math.hypot(dx, dy);
      if (len < 0.01) continue;
      const nx = -dy / len, ny = dx / len, sun = -(nx * 0.55 + ny * 0.83);   // sole da nord-ovest
      const lum = (d) => (d > 0.3 ? 2 : d > -0.35 ? 1 : 0);
      segs.push({
        T, h: wl.h, x: (pts[i][0] + pts[i - 1][0]) / 2, y: (pts[i][1] + pts[i - 1][1]) / 2, half: len / 2,
        l0: L[i - 1], l1: L[i], r0: R[i - 1], r1: R[i], nx, ny, u0: u * k, u1: (u + len) * k, k,
        shR: lum(sun), shL: lum(-sun), cap0: i === 1 && !closed, cap1: i === n - 1 && !closed,
      });
      u += len;
    }
  }
  return segs;
}

/** A ogni oggetto dello scenario largo più della sua distanza da una parete associa i tratti che potrebbe attraversare. */
export function linkWalls(segs, list) {
  for (const s of list) {
    const hw = (s.sp.w / s.sp.ppu) * (s.scale || 1) / 2;
    const near = segs.filter((w) => {
      const dx = s.x - w.x, dy = s.y - w.y, along = Math.max(0, Math.abs(dx * w.ny - dy * w.nx) - w.half);
      return Math.hypot(along, dx * w.nx + dy * w.ny) < hw;
    });
    s.beside = near.length ? { hw, near } : null;
  }
}

/**
 * Un cartellone è piatto e girato verso la telecamera: accanto a una parete obliqua un suo lembo la bucherebbe.
 * Restituisce di quanto spostarlo in profondità, solo nel confronto con le pareti, perché resti tutto dal suo lato.
 */
export function wallShift({ x, y, beside: { hw, near } }, cam) {
  const vx = x - cam.x, vy = y - cam.y, m = Math.hypot(vx, vy) || 1;
  let behind = 0, front = 0;
  for (const w of near) {
    const side = (x - w.x) * w.nx + (y - w.y) * w.ny, eye = (cam.x - w.x) * w.nx + (cam.y - w.y) * w.ny;
    const across = Math.max(0.12, Math.abs(vx * w.nx + vy * w.ny) / m), along = Math.sqrt(Math.max(0, 1 - across * across));
    const d = Math.min(hw * 2, Math.max(0, (hw * along - Math.abs(side) + w.T.thick) / across));
    if (side * eye < 0) behind = Math.max(behind, d); else front = Math.max(front, d);
  }
  return behind || -front;
}

/** `kart` = kart seguito, a distanza `kartDist`: le pareti che lo coprirebbero diventano a retino. */
export function drawWalls(segs, cam, W, fog, pal, kart, kartDist) {
  const reach = fog.end * 1.05, spread = W / 2 / cam.focal;
  for (const s of segs) {
    const f = forward(s.x, s.y);
    if (f < -s.half || f > reach) continue;
    const r = lateral(s.x, s.y);
    if (Math.abs(r) - s.half - 12 > (f + s.half) * spread + 8) continue;
    const near = Math.max(10, f), fl = fogLevel(near, fog), scale = cam.focal / near / s.k, T = s.T;
    const right = (cam.x - s.x) * s.nx + (cam.y - s.y) * s.ny > 0;
    let see = 0;
    if (kartDist > 0 && f < kartDist + s.half) {
      const kartRight = (kart.x - s.x) * s.nx + (kart.y - s.y) * s.ny > 0;
      see = kartRight === right ? 0 : Math.abs(r) - s.half < 40 ? 2 : 1;
    }
    const tex = shadedTex(T.sp, scale, right ? s.shR : s.shL, fl, pal.fog, pal.maxFog), q = tex.w / T.sp.w, vh = tex.h - 0.01;
    const a = right ? s.r0 : s.l0, b = right ? s.r1 : s.l1;
    quad(a[0], a[1], s.h, s.u0 * q, 0, b[0], b[1], s.h, s.u1 * q, 0, b[0], b[1], 0, s.u1 * q, vh, a[0], a[1], 0, s.u0 * q, vh);
    drawPoly(V, 4, tex, 0, see);
    if (!T.thick || f > 1100) continue;
    const fogF = Math.round((fl / (FOG_LEVELS - 1)) * pal.maxFog);
    if (cam.z > s.h) {
      // La cresta prosegue i colori del bordo: con la loro media i blocchi bianchi e rossi darebbero una lastra rosa.
      const a = s.u0 * q, b = s.u1 * q;
      quad(s.l0[0], s.l0[1], s.h, a, 0.5, s.l1[0], s.l1[1], s.h, b, 0.5, s.r1[0], s.r1[1], s.h, b, 0.5, s.r0[0], s.r0[1], s.h, a, 0.5);
      drawPoly(V, 4, shadedTex(T.sp, scale, 2, fl, pal.fog, pal.maxFog), 0, see);
    }
    for (const [on, p, o] of [[s.cap0, s.l0, s.r0], [s.cap1, s.l1, s.r1]]) {
      if (!on) continue;
      quad(p[0], p[1], s.h, 0, 0, o[0], o[1], s.h, 0, 0, o[0], o[1], 0, 0, 0, p[0], p[1], 0, 0, 0);
      drawPoly(V, 4, null, mix(T.rim, pal.fog, fogF), see);
    }
  }
}

export const rampHeight = (r) => (r.kind === 'glide' ? Math.min(20, r.l * 0.4) : Math.min(15, r.l * 0.33));

/** Le ali dipinte sulla rampa di planata, tre penne per lato: 1 dentro, 2 sul contorno. `a` va da 0 al centro a 1 al bordo, dove il kart che si guida non le copre; `y` da 0 in cima a 1. */
const FEATHERS = [[0.16, 0.36, 0.88], [0.42, 0.6, 0.7], [0.66, 0.84, 0.52]];
const inWing = (a, y, m, n) => FEATHERS.some(([y0, y1, tip]) => y > y0 - n && y < y1 + n && a > 0.16 - m && a < tip + m - (y - y0) * 0.35);
const wingAt = (a, y, w, l) => (inWing(a, y, 0, 0) ? 1 : inWing(a, y, 2.5 / w, 1.2 / l) ? 2 : 0);

export function prepareRamps(track) {
  return (track.ramps || []).map((r) => {
    const w = Math.max(8, Math.round(r.w / 2)), l = Math.max(6, Math.round(r.l / 2)), idx = new Uint8Array(w * l);
    const wings = r.kind === 'glide', base = wings ? CYCLE.glide : CYCLE.ramp;
    for (let y = 0; y < l; y++) {
      for (let x = 0; x < w; x++) {
        const a = Math.abs(x + 0.5 - w / 2) * 2, f = (l - y) * 2, rim = Math.min(x, w - 1 - x, y, l - 1 - y);
        const mark = wings && wingAt(a / r.w * 2, (y + 0.5) / l, w, l);
        idx[y * w + x] = rim < 1 || mark === 1 ? 0 : mark ? 1 : base + (((Math.floor((f + (a % 40)) / 5) % 8) + 8) % 8);
      }
    }
    return { r, h: rampHeight(r), idx, tex: { w, h: l, px: new Uint32Array(w * l) }, c: Math.cos(r.ang), s: Math.sin(r.ang) };
  });
}

/** Altezza del cuneo sotto un punto: chi ci passa sopra non ci affonda. */
export function rampFloor(ramps, x, y) {
  for (const { r, h, c, s } of ramps) {
    const dx = x - r.x, dy = y - r.y, f = dx * c + dy * s;
    if (Math.abs(f) < r.l / 2 && Math.abs(-dx * s + dy * c) < r.w / 2) return h * (f / r.l + 0.5);
  }
  return 0;
}

export function drawRamps(ramps, cam, W, fog, pal) {
  for (const R of ramps) {
    const { r, h, c, s, tex, idx } = R, f = forward(r.x, r.y);
    if (f < -r.l || f > fog.end) continue;
    if (Math.abs(lateral(r.x, r.y)) - r.w / 2 > (f + r.l) * (W / 2 / cam.focal)) continue;
    const fl = fogLevel(Math.max(1, f), fog), map = pal.map, o = fl * 256, fogF = Math.round((fl / (FOG_LEVELS - 1)) * pal.maxFog);
    const edge = mix(0xfff4f4f4, pal.fog, fogF), body = mix(0xff7a3a20, pal.fog, fogF), low = mix(shade(0xff7a3a20, 0.65), pal.fog, fogF);
    for (let i = 0; i < idx.length; i++) tex.px[i] = idx[i] > 1 ? map[o + idx[i]] : idx[i] ? low : edge;
    const hl = r.l / 2, hw = r.w / 2, P = (a, b) => [r.x + c * a - s * b, r.y + s * a + c * b];
    const nl = P(-hl, -hw), nr = P(-hl, hw), fL = P(hl, -hw), fr = P(hl, hw), vh = tex.h - 0.01, uw = tex.w - 0.01;
    // fronte alto (si vede tornando indietro) e fianchi
    quad(fL[0], fL[1], h, 0, 0, fr[0], fr[1], h, 0, 0, fr[0], fr[1], 0, 0, 0, fL[0], fL[1], 0, 0, 0);
    drawPoly(V, 4, null, low);
    for (const [a, b] of [[nl, fL], [nr, fr]]) {
      quad(a[0], a[1], 0.2, 0, 0, b[0], b[1], h, 0, 0, b[0], b[1], 0, 0, 0, 0, 0, 0, 0, 0);
      drawPoly(V, 3, null, body);
    }
    quad(nl[0], nl[1], 0.2, 0, vh, nr[0], nr[1], 0.2, uw, vh, fr[0], fr[1], h, uw, 0, fL[0], fL[1], h, 0, 0);
    drawPoly(V, 4, tex, 0);
  }
}

const RIM_W = 6;                       // mezza larghezza del nastro attorno a un buco
/** Nastro a strisce sul bordo dei buchi nuovi: lungo i due lati e di traverso, prima e dopo il vuoto. */
export function drawRims(holes, rim, cam, W, fog, pal) {
  for (const { edges: [l, r] } of holes) {
    const f = forward((l[0][0] + r[0][0]) / 2, (l[0][1] + r[0][1]) / 2);
    if (f < -200 || f > 900) continue;
    const tex = shadedTex(rim, cam.focal / Math.max(20, f) / 2, 2, fogLevel(Math.max(1, f) * 0.6, fog), pal.fog, pal.maxFog), tw = tex.w - 0.01, th = tex.h - 0.01;
    const across = (i) => [0, 1, 2, 3].map((j) => [0, 1].map((c) => l[i][c] + ((r[i][c] - l[i][c]) * j) / 3));
    for (const line of [l, r, across(0), across(l.length - 1)]) for (let i = 1; i < line.length; i++) {
      const [ax, ay] = line[i - 1], [bx, by] = line[i], m = Math.hypot(bx - ax, by - ay) || 1, nx = (-(by - ay) / m) * RIM_W, ny = ((bx - ax) / m) * RIM_W;
      if (Math.abs(lateral(ax, ay)) - 60 > (Math.max(0, forward(ax, ay)) + 60) * (W / 2 / cam.focal)) continue;
      quad(ax - nx, ay - ny, 0, 0, 0, bx - nx, by - ny, 0, tw, 0, bx + nx, by + ny, 0, tw, th, ax + nx, ay + ny, 0, 0, th);
      drawPoly(V, 4, tex, 0);
    }
  }
}

/** Pannello piano orientato (arco del traguardo): uno sprite fermo nel mondo invece che girato verso la telecamera. */
export function drawPanel(sp, x, y, ang, scale, cam, fog, pal, z = 0) {
  const f = forward(x, y);
  if (f < -300 || f > fog.end) return;
  const fl = fogLevel(Math.max(1, f), fog), tex = shadedTex(sp, cam.focal / Math.max(20, f) / sp.ppu * scale, 2, fl, pal.fog, pal.maxFog);
  const k = scale / sp.ppu, facing = Math.cos(ang) * (x - cam.x) + Math.sin(ang) * (y - cam.y) >= 0 ? 1 : -1;
  const rx = -Math.sin(ang) * facing, ry = Math.cos(ang) * facing, l = -sp.ax * k, r = (sp.w - sp.ax) * k, top = z + sp.ay * k, bot = z - (sp.h - sp.ay) * k;
  quad(x + rx * l, y + ry * l, top, 0, 0, x + rx * r, y + ry * r, top, tex.w - 0.01, 0, x + rx * r, y + ry * r, bot, tex.w - 0.01, tex.h - 0.01, x + rx * l, y + ry * l, bot, 0, tex.h - 0.01);
  drawPoly(V, 4, tex, 0, f > fog.end * 0.93 ? 2 : 0);
}

const DIGITS = { 1: ['.#.', '##.', '.#.', '.#.', '###'], 2: ['##.', '..#', '.#.', '#..', '###'], 3: ['##.', '..#', '.#.', '..#', '##.'] };
/** Faccia del gradino col numero, larga w e alta h unità, a due pixel per unità. */
function stepFace(n, w, h, [light, mid, dark]) {
  const W = Math.round(w * 2), H = Math.round(h * 2), px = new Uint32Array(W * H).fill(mid), q = Math.max(2, Math.floor((H - 6) / 6));
  for (let x = 0; x < W; x++) { px[x] = px[W + x] = light; px[(H - 1) * W + x] = px[(H - 2) * W + x] = dark; }
  for (let y = 0; y < H; y++) { px[y * W] = light; px[y * W + W - 1] = dark; }
  const x0 = Math.round(W / 2 - q * 1.5), y0 = Math.round(H / 2 - q * 2.5);
  for (const [c, o] of [[dark, 1], [0xffffffff, 0]]) for (let y = 0; y < q * 5; y++) for (let x = 0; x < q * 3; x++) if (DIGITS[n][(y / q) | 0][(x / q) | 0] === '#') px[(y0 + y + o) * W + x0 + x + o] = c;
  return { w: W, h: H, px };
}
const faces = new Map();

/** Gradino del podio: parallelepipedo a tinte piatte col numero sul lato verso il pubblico. */
export function drawStep(n, x, y, ang, w, l, z1, colors) {
  if (!faces.has(n)) faces.set(n, stepFace(n, w, z1, colors));
  const z0 = 0, face = faces.get(n);
  const c = Math.cos(ang), s = Math.sin(ang), hw = w / 2, hl = l / 2;
  const P = (a, b) => [x + c * a - s * b, y + s * a + c * b];
  const K = [P(-hl, -hw), P(-hl, hw), P(hl, hw), P(hl, -hw)];
  for (let i = 0; i < 4; i++) {
    const a = K[i], b = K[(i + 1) % 4];
    if (i === 0) { quad(a[0], a[1], z1, 0, 0, b[0], b[1], z1, face.w - 0.01, 0, b[0], b[1], z0, face.w - 0.01, face.h, a[0], a[1], z0, 0, face.h); drawPoly(V, 4, face, 0); continue; }
    quad(a[0], a[1], z1, 0, 0, b[0], b[1], z1, 0, 0, b[0], b[1], z0, 0, 0, a[0], a[1], z0, 0, 0);
    drawPoly(V, 4, null, i & 1 ? colors[2] : colors[1]);
  }
  quad(K[0][0], K[0][1], z1, 0, 0, K[1][0], K[1][1], z1, 0, 0, K[2][0], K[2][1], z1, 0, 0, K[3][0], K[3][1], z1, 0, 0);
  drawPoly(V, 4, null, colors[0]);
}

export const surfaceAt = (track, x, y) => (x < 0 || y < 0 || x >= GRID * CELL || y >= GRID * CELL ? SURF.VOID : track.surf[((y / CELL) | 0) * GRID + ((x / CELL) | 0)]);
