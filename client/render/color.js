// Colori come interi ABGR (little-endian), lo stesso formato degli sprite e di ImageData.
export const pack = (r, g, b) => ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;

/** Accetta '#rgb', '#rrggbb' o un intero ABGR. */
export function parseColor(c, fallback = 0xff000000) {
  if (typeof c === 'number') return (c | 0xff000000) >>> 0;
  if (typeof c !== 'string' || c[0] !== '#') return fallback >>> 0;
  let h = c.slice(1);
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const n = parseInt(h.slice(0, 6), 16);
  return Number.isNaN(n) ? fallback >>> 0 : pack(n >> 16, (n >> 8) & 255, n & 255);
}

/** Mescola due colori: f = 0 → a, f = 256 → b. */
export function mix(a, b, f) {
  const g = 256 - f;
  const rb = (((a & 0xff00ff) * g + (b & 0xff00ff) * f) >>> 8) & 0xff00ff;
  const gg = (((a & 0x00ff00) * g + (b & 0x00ff00) * f) >>> 8) & 0x00ff00;
  return (0xff000000 | rb | gg) >>> 0;
}

/** Moltiplica la luminosità (m = 1 invariato, >1 schiarisce con saturazione). */
export function shade(c, m) {
  const r = Math.min(255, (c & 255) * m), g = Math.min(255, ((c >> 8) & 255) * m), b = Math.min(255, ((c >> 16) & 255) * m);
  return pack(r | 0, g | 0, b | 0);
}

export const luma = (c) => ((c & 255) * 77 + ((c >> 8) & 255) * 150 + ((c >> 16) & 255) * 29) >> 8;

export function average(px) {
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < px.length; i++) {
    const c = px[i];
    if (c >>> 24 < 128) continue;
    r += c & 255; g += (c >> 8) & 255; b += (c >> 16) & 255; n++;
  }
  return n ? pack((r / n) | 0, (g / n) | 0, (b / n) | 0) : 0xff000000;
}

/** Arcobaleno a 16 tinte sature, per stella e coriandoli. */
export const RAINBOW = Uint32Array.from({ length: 16 }, (_, i) => {
  const f = (o) => Math.round(255 * Math.min(1, Math.max(0.12, Math.abs((((i / 16 + o) % 1) * 6) - 3) - 1)));
  return pack(f(0), f(2 / 3), f(1 / 3));
});

/** Metà risoluzione: media dei texel opachi, opaco se lo è almeno la metà. */
export function halve(src, w, h) {
  const W = Math.max(1, w >> 1), H = Math.max(1, h >> 1), out = new Uint32Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let r = 0, g = 0, b = 0, n = 0;
      for (let j = 0; j < 2; j++) {
        for (let i = 0; i < 2; i++) {
          const c = src[Math.min(h - 1, y * 2 + j) * w + Math.min(w - 1, x * 2 + i)];
          if (c >>> 24 < 128) continue;
          r += c & 255; g += (c >> 8) & 255; b += (c >> 16) & 255; n++;
        }
      }
      if (n >= 2) out[y * W + x] = pack((r / n) | 0, (g / n) | 0, (b / n) | 0);
    }
  }
  return { w: W, h: H, px: out };
}
