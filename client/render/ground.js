// Suolo Mode 7: per ogni riga la distanza è costante, quindi lo sono anche nebbia e livello di dettaglio.
import { FOG_LEVELS, IDX_VOID } from './palette.js';
import { WORLD } from '/shared/constants.js';

const FIX = 262144;                 // 2^18: il mondo intero sta in un intero a 32 bit con segno
const VOID_DEPTH = 230, SLAB = 34;  // quanto è lontano il fondo del vuoto e quanto è spessa la strada sospesa
const WATER_DEPTH = 7, BANK = 7;

export const fogLevel = (dist, fog) => {
  const f = (dist - fog.start) / (fog.end - fog.start);
  return f <= 0 ? 0 : f >= 1 ? FOG_LEVELS - 1 : Math.floor(Math.pow(f, 0.85) * (FOG_LEVELS - 1));
};

/** Livello di riduzione: compromesso tra nitidezza orizzontale e compressione verticale delle righe lontane. */
function mipFor(dist, cam) {
  const across = dist / cam.focal, down = (dist * dist) / (cam.z * cam.focal);
  const f = Math.max(across, Math.sqrt(across * down) * 0.62);
  return f < 1.15 ? 0 : f < 2.3 ? 1 : f < 4.6 ? 2 : f < 9 ? 3 : f < 18 ? 4 : f < 36 ? 5 : 6;
}

export function drawGround(target, view, cam, baked, fog, time) {
  const { px, solid, stride } = target;
  const { levels, pal, pit, outMips, side } = baked;
  const map = pal.map, W = view.w, cs = Math.cos(cam.ang), sn = Math.sin(cam.ang);
  const top = Math.max(view.y, Math.floor(view.y + cam.hy) + 1), bottom = view.y + view.h;
  const camz = Math.max(6, cam.z);
  const fine = levels[1].data;   // 2 unità per campione: il ciglio della lastra resta netto
  const isVoid = baked.hasVoid && !baked.hasWater;
  const animated = pit[Math.floor(time * (baked.lava ? 4 : 5)) % pit.length];
  const deep = isVoid ? VOID_DEPTH : WATER_DEPTH, slab = isVoid ? SLAB : BANK;
  const kPit = (camz + deep) / camz, kTop = (camz + slab * 0.3) / camz, kLow = (camz + slab) / camz;
  const drift = isVoid ? time * 3 : time * 7;
  const camx = cam.x, camy = cam.y;

  for (let y = top; y < bottom; y++) {
    const dist = (camz * cam.focal) / (y + 0.5 - view.y - cam.hy);
    const lvl = mipFor(dist, cam), fl = fogLevel(dist, fog) << 8;
    const unit = dist / cam.focal;
    const dx = -sn * unit, dy = cs * unit;
    const wx = camx + cs * dist + dx * (0.5 - W / 2), wy = camy + sn * dist + dy * (0.5 - W / 2);
    const row = y * stride + view.x;

    // Tratto di riga che cade dentro il mondo.
    let a = 0, b = W;
    const cut = (o, d) => {
      if (Math.abs(d) < 1e-9) { if (o < 0 || o >= WORLD) b = a; return; }
      let t0 = -o / d, t1 = (WORLD - o) / d;
      if (t0 > t1) { const t = t0; t0 = t1; t1 = t; }
      a = Math.max(a, Math.ceil(t0 + 0.001)); b = Math.min(b, Math.ceil(t1 - 0.001));
    };
    cut(wx, dx); cut(wy, dy);
    if (b < a) b = a = 0;

    const pitDist = dist * kPit, pitLvl = Math.min(6, mipFor(pitDist, cam)), pt = animated[pitLvl];
    const ptBits = pt.bits, ptData = pt.data, ptMask = (1 << ptBits) - 1, ptSh = pitLvl;
    const pfl = isVoid ? fogLevel(dist * 1.25, fog) << 8 : fl;

    // Oltre il mondo: stesso terreno del bordo, o il vuoto.
    if (a > 0 || b < W) {
      const tile = outMips ? outMips[Math.min(6, lvl)] : null;
      for (let part = 0; part < 2; part++) {
        const from = part ? Math.max(b, a) : 0, to = part ? W : a;
        for (let x = from; x < to; x++) {
          const ux = wx + dx * x, uy = wy + dy * x;
          if (tile) {
            const m = (1 << tile.bits) - 1, s = 6 - tile.bits;
            px[row + x] = map[fl + tile.data[(((uy >> s) & m) << tile.bits) | ((ux >> s) & m)]];
            solid[row + x] = 1;
          } else {
            const qx = camx + (ux - camx) * kPit + drift, qy = camy + (uy - camy) * kPit + drift * 0.6;
            px[row + x] = map[pfl + ptData[(((qy >> ptSh) & ptMask) << ptBits) | ((qx >> ptSh) & ptMask)]];
            solid[row + x] = 0;
          }
        }
      }
    }

    const L = levels[lvl], data = L.data, sh = 18 + lvl, bits = L.bits;
    let u = Math.floor((wx + dx * a) * FIX) | 0, v = Math.floor((wy + dy * a) * FIX) | 0;
    const du = Math.round(dx * FIX) | 0, dv = Math.round(dy * FIX) | 0, m = L.size - 1;
    for (let x = a, p = row + a; x < b; x++, p++) {
      const i = data[(((v >> sh) & m) << bits) | ((u >> sh) & m)];
      if (i !== IDX_VOID) { px[p] = map[fl + i]; solid[p] = 1; }
      else {
        solid[p] = 0;
        // Il raggio prosegue sotto il piano: se incontra terreno più avanti, si vede il fianco della lastra.
        const rx = u / FIX - camx, ry = v / FIX - camy;
        let gx = camx + rx * kTop, gy = camy + ry * kTop, band = 0;
        let hit = gx >= 0 && gy >= 0 && gx < WORLD && gy < WORLD && fine[((gy >> 1) << 11) | (gx >> 1)] !== IDX_VOID;
        if (!hit) {
          gx = camx + rx * kLow; gy = camy + ry * kLow; band = 1;
          hit = gx >= 0 && gy >= 0 && gx < WORLD && gy < WORLD && fine[((gy >> 1) << 11) | (gx >> 1)] !== IDX_VOID;
        }
        if (hit) px[p] = map[fl + side[band + (isVoid ? 0 : 1)]];
        else {
          const qx = camx + rx * kPit + drift, qy = camy + ry * kPit + drift * 0.6;
          px[p] = map[pfl + ptData[(((qy >> ptSh) & ptMask) << ptBits) | ((qx >> ptSh) & ptMask)]];
        }
      }
      u = (u + du) | 0; v = (v + dv) | 0;
    }
  }
}

/** Ellisse a terra: f(pixel) sui soli punti dove c'è terreno. mode: 'dark' scurisce, altrimenti schiarisce verso `color`.
 * `hole`: parte interna lasciata vuota, da 0 a 1 (un anello). */
export function groundEllipse(target, view, cam, x, y, rx, ry, mode, color = 0, dither = false, hole = 0) {
  const cs = Math.cos(cam.ang), sn = Math.sin(cam.ang), dx = x - cam.x, dy = y - cam.y;
  const f = dx * cs + dy * sn, r = -dx * sn + dy * cs;
  if (f < 12) return;
  const camz = Math.max(6, cam.z), { px, solid, depth, stride } = target;
  const sx = view.x + view.w / 2 + (r * cam.focal) / f;
  const yA = view.y + cam.hy + (camz * cam.focal) / (f + ry), yB = view.y + cam.hy + (camz * cam.focal) / Math.max(8, f - ry);
  const x0v = view.x, x1v = view.x + view.w;
  for (let yy = Math.max(view.y, Math.floor(yA)); yy <= Math.min(view.y + view.h - 1, Math.ceil(yB)); yy++) {
    const h = yy + 0.5 - view.y - cam.hy;
    if (h <= 0) continue;
    const dist = (camz * cam.focal) / h, q = (dist - f) / ry;
    if (q * q >= 1) continue;
    const half = (Math.sqrt(1 - q * q) * rx * cam.focal) / dist, mid = view.x + view.w / 2 + (r * cam.focal) / dist, iz = 1 / dist;
    const a = Math.max(x0v, Math.round(mid - half)), b = Math.min(x1v, Math.round(mid + half));
    const void2 = hole * hole - q * q, gap = void2 > 0 ? half * Math.sqrt(void2 / (1 - q * q)) : 0, g0 = Math.round(mid - gap), g1 = Math.round(mid + gap);
    for (let xx = a, p = yy * stride + a; xx < b; xx++, p++) {
      if (xx >= g0 && xx < g1) continue;
      if (!solid[p] || depth[p] > iz || (dither && (xx + yy) & 1)) continue;
      const c = px[p];
      px[p] = mode === 'dark'
        ? (0xff000000 | (((c & 0xff00ff) * 9 >>> 4) & 0xff00ff) | (((c & 0xff00) * 9 >>> 4) & 0xff00)) >>> 0
        : addColor(c, color);
    }
  }
  return sx;
}

/** Somma con saturazione per canale. */
export function addColor(c, k) {
  let r = (c & 255) + (k & 255), g = ((c >> 8) & 255) + ((k >> 8) & 255), b = ((c >> 16) & 255) + ((k >> 16) & 255);
  if (r > 255) r = 255; if (g > 255) g = 255; if (b > 255) b = 255;
  return (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;
}
