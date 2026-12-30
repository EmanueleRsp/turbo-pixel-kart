// Attrezzi per disegnare le terre: varchi, sponde dei ponti, cose in fila e in cerchio.
import { resample, smoothPolyline } from '../../spline.js';

const TAU = Math.PI * 2;
/** Varco di una pista: porta le sue tre prove. */
export const trackGate = (track, at, nook = 'fence') => ({ id: track, kind: 'pista', track, events: [`trofeo:${track}`, `reliquia:${track}`, `gettone:${track}`], at, nook });
export const gate = (kind, id, events, at, nook) => ({ id, kind, events, at, ...(nook && { nook }) });
/** Verso che va da un punto a un altro. */
export const toward = ([x0, y0], [x1, y1]) => Math.atan2(y1 - y0, x1 - x0);

/** Le due sponde di un ponte che corre lungo `pts`: ci sono solo dove `open(x, y)` dice che sotto non c'è terra. */
export function rails(pts, hw, tex, h, open) {
  const line = resample(smoothPolyline(pts, false, 6), 24), out = [];
  for (const s of [1, -1]) {
    let run = [];
    line.forEach(([x, y], i) => {
      const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, p = [x - ((b[1] - a[1]) / l) * hw * s, y + ((b[0] - a[0]) / l) * hw * s];
      if (open(...p)) run.push(p); else { if (run.length > 1) out.push(run); run = []; }
    });
    if (run.length > 1) out.push(run);
  }
  return out.map((p) => ({ pts: p, tex, h }));
}
/** Vero dove non arriva nessuna delle isole [x, y, r]. */
export const offshore = (isles, slack = 0.95) => (x, y) => isles.every(([a, b, r]) => Math.hypot(a - x, b - y) > r * slack);
/** n punti in cerchio. */
export const ring = (x, y, r, n, a0 = 0) => Array.from({ length: n }, (_, i) => [Math.round(x + Math.cos(a0 + (i / n) * TAU) * r), Math.round(y + Math.sin(a0 + (i / n) * TAU) * r)]);
/** n punti in fila tra due estremi. */
export const row = ([x0, y0], [x1, y1], n) => Array.from({ length: n }, (_, i) => [Math.round(x0 + ((x1 - x0) * i) / (n - 1)), Math.round(y0 + ((y1 - y0) * i) / (n - 1))]);
/** Triangolo di birilli con la punta in (x, y): `ang` è il verso da cui li si prende. */
export const pins = (x, y, ang, step = 24) => [0, 1, 2, 3].flatMap((r) => Array.from({ length: r + 1 }, (_, i) => {
  const f = r * step * 0.87, s = (i - r / 2) * step;
  return [Math.round(x + Math.cos(ang) * f - Math.sin(ang) * s), Math.round(y + Math.sin(ang) * f + Math.cos(ang) * s)];
}));
/** Oggetti di scenario solidi, uno per punto. */
export const solids = (kind, r, scale, pts) => pts.map((at) => ({ kind, at, solid: true, r, scale }));
export const things = (kind, scale, pts) => pts.map((at) => ({ kind, at, scale }));
