// Cartelloni: sprite scalati al pixel (nearest) con ritaglio, profondità, nebbia ed effetti.
import { halve, luma, mix, pack, RAINBOW } from './color.js';
import { addColor } from './ground.js';

/** Tremolio: al posto dello sprite, lo sfondo spostato di un pixel o due e appena più chiaro. Pesca sempre a destra, dove non si è ancora disegnato. */
function haze(px, p, x, y, view, time) {
  const d = Math.round(1 + Math.sin(y * 0.55 + time * 9) * 1.2);
  return mix(px[x + d < view.x + view.w ? p + d : p], 0xffffffff, 30);
}
const GLASS_OF = 118;       // quanto dello sprite resta nel vetro, su 256
/** Vetro: lo sprite in trasparenza, con la tinta del suo effetto (fantasma, stella, tinta piena, oro). */
function glass(under, c, x, y, fx, o) {
  return mix(under, fx === 1 ? mix(c, 0xffffd8b0, 110) : fx === 2 ? star(c, x, y, o.time || 0) : fx === 3 ? mix(c, o.color, o.amount ?? 256) : fx === 6 ? mix(c, GILT[luma(c)], o.amount) : c, GLASS_OF);
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const mips = new WeakMap();
/** Versione ridotta dello sprite: evita lo sfarfallio dei texel saltati quando è lontano. */
export function mipOf(sp, scale) {
  if (scale > 0.66 || sp.w < 6 || sp.h < 6) return sp;
  let list = mips.get(sp);
  // Una tinta che cambia (`dye`) invecchia anche le copie ridotte.
  if (!list || list.step !== sp.dye?.step) { mips.set(sp, (list = [sp])); if (sp.dye) list.step = sp.dye.step; }
  const want = scale > 0.33 ? 1 : scale > 0.165 ? 2 : 3;
  while (list.length <= want) {
    const l = list[list.length - 1];
    list.push(l.w > 3 && l.h > 3 ? halve(l.px, l.w, l.h) : l);
  }
  return list[want];
}

/**
 * Opzioni: fog 0..256 e fogColor · fx: 0 niente, 1 fantasma, 2 stella, 3 tinta piena, 4 additivo, 5 mezza trasparenza a retino, 6 oro, 7 tremolio dello sfondo · glass: in trasparenza, qualunque sia fx
 * · color per 3, amount per 3 e 6 · fade 0..16: quanti pixel su 16 mancano (chi affiora in lontananza) · time · flip · test: prova di profondità · below: lo sprite sta sotto il piano (cade): lo copre il terreno davanti
 */
export function blit(tgt, view, sp, sx, sy, w, h, axf, ayf, iz, o) {
  if (w < 1 || h < 1) return false;
  w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
  const X0 = Math.round(sx - w * axf), Y0 = Math.round(sy - h * ayf);
  const xa = Math.max(view.x, X0), xb = Math.min(view.x + view.w, X0 + w), ya = Math.max(view.y, Y0), yb = Math.min(view.y + view.h, Y0 + h);
  if (xa >= xb || ya >= yb) return false;
  const s = mipOf(sp, h / sp.h), { px, depth, solid, stride } = tgt, tp = s.px, tw = s.w, th = s.h;
  const fog = o.fog | 0, fc = o.fogColor, fx = o.fx | 0, flip = !!o.flip, below = o.below, bias = o.bias || 1;
  const ux = Math.floor((tw * 65536) / w), z = iz * bias, time = o.time || 0, fade = o.fade | 0, seeThrough = !!o.glass;
  let any = false;
  for (let y = ya; y < yb; y++) {
    const v = Math.min(th - 1, (((y - Y0 + 0.5) * th) / h) | 0) * tw;
    let u = Math.floor((xa - X0 + 0.5) * ux), p = y * stride + xa;
    const covers = below > 0 && y >= below;
    for (let x = xa; x < xb; x++, p++, u += ux) {
      const t = u >> 16, c = tp[v + (flip ? tw - 1 - t : t)];
      if (c === 0 || depth[p] > z || (covers && solid[p]) || (fade && BAYER[((y & 3) << 2) | (x & 3)] < fade)) continue;
      any = true;
      if (seeThrough) px[p] = glass(px[p], c, x, y, fx, o);
      else if (fx === 0) px[p] = fog ? mix(c, fc, fog) : c;
      else if (fx === 1) { if (!((x + y) & 1)) px[p] = mix(c, 0xffffd8b0, 110); }
      else if (fx === 2) px[p] = star(c, x, y, time);
      else if (fx === 3) px[p] = mix(c, o.color, o.amount ?? 256);
      else if (fx === 4) px[p] = addColor(px[p], c);
      else if (fx === 6) px[p] = mix(c, GILT[luma(c)], o.amount);
      else if (fx === 7) px[p] = haze(px, p, x, y, view, time);
      else if (!((x + y) & 1)) px[p] = fog ? mix(c, fc, fog) : c;
    }
  }
  return any;
}

/** Oro per ogni luminosità: ombre brune, mezzi toni dorati, luci quasi bianche. Così l'oggetto cambia colore ma resta riconoscibile. */
const GILT = Uint32Array.from({ length: 256 }, (_, l) => (l < 110 ? mix(pack(66, 30, 14), pack(240, 158, 22), Math.round(l * 2.33)) : mix(pack(240, 158, 22), pack(255, 250, 176), Math.round((l - 110) * 1.76))));

/** Stella: tinta arcobaleno che scorre, tenendo le ombre dello sprite. */
function star(c, x, y, time) {
  const l = luma(c), hue = RAINBOW[(((x * 0.4 + y) * 0.45 + time * 22) | 0) & 15];
  if (l < 42) return mix(c, hue, 90);
  const m = mix(c, hue, 150);
  return l > 170 ? mix(m, 0xffffffff, 100) : m;
}

/** Sprite ruotato di `rot` radianti attorno al suo centro (capriole e virate in planata). */
export function blitRot(tgt, view, sp, sx, sy, w, h, axf, ayf, iz, rot, o) {
  if (w < 1 || h < 1) return false;
  const c = Math.cos(rot), s = Math.sin(rot);
  const cx = sx + w * (0.5 - axf), cy = sy + h * (0.5 - ayf), R = Math.hypot(w, h) / 2;
  const xa = Math.max(view.x, Math.floor(cx - R)), xb = Math.min(view.x + view.w, Math.ceil(cx + R));
  const ya = Math.max(view.y, Math.floor(cy - R)), yb = Math.min(view.y + view.h, Math.ceil(cy + R));
  const { px, depth, solid, stride } = tgt, src = mipOf(sp, h / sp.h), kx = src.w / w, ky = src.h / h;
  const fog = o.fog | 0, fx = o.fx | 0, below = o.below, fade = o.fade | 0;
  for (let y = ya; y < yb; y++) {
    const covers = below > 0 && y >= below;
    for (let x = xa; x < xb; x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
      const u = Math.floor((dx * c + dy * s + w / 2) * kx), v = Math.floor((-dx * s + dy * c + h / 2) * ky);
      if (u < 0 || v < 0 || u >= src.w || v >= src.h) continue;
      const k = src.px[v * src.w + u], p = y * stride + x;
      if (k === 0 || depth[p] > iz || (covers && solid[p])) continue;
      if (((fx === 1 || fx === 5) && !o.glass && (x + y) & 1) || (fade && BAYER[((y & 3) << 2) | (x & 3)] < fade)) continue;
      px[p] = o.glass ? glass(px[p], k, x, y, fx, o) : fx === 1 ? mix(k, 0xffffd8b0, 110) : fx === 2 ? star(k, x, y, o.time || 0) : fx === 3 ? mix(k, o.color, o.amount ?? 256) : fx === 6 ? mix(k, GILT[luma(k)], o.amount) : fx === 7 ? haze(px, p, x, y, view, o.time || 0) : fog ? mix(k, o.fogColor, fog) : k;
    }
  }
  return true;
}

/**
 * Aura (vedi aura.js) dietro allo sprite `sp` disegnato con gli stessi sx, sy, w, h e rot: `halo` è il suo alone, `lut` i colori di adesso.
 * Segue gli arrotondamenti di blit, così il contorno resta spesso uguale da ogni lato.
 */
export function blitAura(tgt, view, sp, halo, lut, sx, sy, w, h, rot, iz, o) {
  if (w < 1 || h < 1) return false;
  const pad = (halo.w - sp.w) / 2, c = Math.cos(rot), s = Math.sin(rot);
  if (!rot) { w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h)); }
  const x0 = sx - (w * sp.ax) / sp.w, y0 = sy - (h * sp.ay) / sp.h, cx = (rot ? x0 : Math.round(x0)) + w / 2, cy = (rot ? y0 : Math.round(y0)) + h / 2;
  const kx = sp.w / w, ky = sp.h / h, hw = w / 2 + pad / kx, hh = h / 2 + pad / ky, R = Math.hypot(hw, hh);
  const xa = Math.max(view.x, Math.floor(cx - (rot ? R : hw))), xb = Math.min(view.x + view.w, Math.ceil(cx + (rot ? R : hw)));
  const ya = Math.max(view.y, Math.floor(cy - (rot ? R : hh))), yb = Math.min(view.y + view.h, Math.ceil(rot ? cy + R : cy - hh + halo.h / ky));
  const { px, depth, stride } = tgt, fog = o.fog | 0, fade = o.fade | 0, src = halo.px;
  for (let y = ya; y < yb; y++) {
    const dy = y + 0.5 - cy;
    for (let x = xa, p = y * stride + xa; x < xb; x++, p++) {
      const dx = x + 0.5 - cx, u = Math.floor((dx * c + dy * s + w / 2) * kx + pad), v = Math.floor((dy * c - dx * s + h / 2) * ky + pad);
      if (u < 0 || v < 0 || u >= halo.w || v >= halo.h) continue;
      const k = lut[src[v * halo.w + u]];
      if (k === 0 || depth[p] > iz || (fade && BAYER[((y & 3) << 2) | (x & 3)] < fade)) continue;
      px[p] = fog ? mix(k, o.fogColor, fog) : k;
    }
  }
  return true;
}

/** Quadratino pieno (scintille, coriandoli), con profondità. */
export function dot(tgt, view, sx, sy, size, iz, color, additive) {
  const n = Math.max(1, Math.round(size)), X0 = Math.round(sx - n / 2), Y0 = Math.round(sy - n / 2);
  for (let y = Math.max(view.y, Y0); y < Math.min(view.y + view.h, Y0 + n); y++) {
    for (let x = Math.max(view.x, X0); x < Math.min(view.x + view.w, X0 + n); x++) {
      const p = y * tgt.stride + x;
      if (tgt.depth[p] > iz) continue;
      tgt.px[p] = additive ? addColor(tgt.px[p], color) : color;
    }
  }
}

/** Alone tondo a tre gradini, additivo; generato una volta per colore. */
const glows = new Map();
export function glowSprite(color) {
  let g = glows.get(color);
  if (g) return g;
  const n = 96, px = new Uint32Array(n * n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const d = Math.hypot(x - 47.5, y - 47.5) / 48, k = d < 0.32 ? 0.42 : d < 0.62 ? 0.24 : d < 0.96 ? 0.1 : 0;
      if (k) px[y * n + x] = pack(((color & 255) * k) | 0, (((color >> 8) & 255) * k) | 0, (((color >> 16) & 255) * k) | 0);
    }
  }
  glows.set(color, (g = { w: n, h: n, px, ax: 48, ay: 48, ppu: 3 }));
  return g;
}
