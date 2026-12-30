// Pianta delle piste a pixel per i menu, con il kart che la percorre.
import { trackPreview, getTrack } from '/shared/track/index.js';
import { TRACKS, ARENAS, SURF, GRID, CELL, TRACK_STATES } from '/shared/constants.js';
import { C } from './kit.js';

export const THEME = Object.freeze({
  prato: { ground: '#4fa53f', dark: '#3d8a35', road: '#77778c', edge: '#fff1d6', sky: 'giorno', accent: '#8be05a' },
  spiaggia: { ground: '#e8c878', dark: '#d2ac5c', road: '#8a7a70', edge: '#ffffff', sky: 'giorno', accent: '#ffd98a' },
  fabbrica: { ground: '#6a5a58', dark: '#56484a', road: '#a8a4a8', edge: '#ffb52e', sky: 'tramonto', accent: '#ffb52e' },
  bosco: { ground: '#2e3e44', dark: '#243238', road: '#7a6078', edge: '#c8a8f0', sky: 'notte', accent: '#b48af0' },
  ghiaccio: { ground: '#cfe8f4', dark: '#aed0e6', road: '#6a94c0', edge: '#ffffff', sky: 'alba', accent: '#a8e8ff' },
  vulcano: { ground: '#5a2a2c', dark: '#461e24', road: '#94706a', edge: '#ff8a3a', sky: 'incendio', accent: '#ff7a3a' },
  neon: { ground: '#221c4a', dark: '#191438', road: '#4a4a86', edge: '#38e8f0', sky: 'notte', accent: '#38e8f0' },
  stelle: { ground: '#15123a', dark: '#0e0b28', road: '#7a58c8', edge: '#ffe07a', sky: 'notte', accent: '#ff9ae8' },
  rovine: { ground: '#e0a070', dark: '#cc8a60', road: '#a88860', edge: '#fff0cc', sky: 'alba', accent: '#ffc85a' },
  laguna: { ground: '#d0bc84', dark: '#bca86e', road: '#7e6454', edge: '#fff2dc', sky: 'giorno', accent: '#6ce0d0' },
  scalo: { ground: '#867a74', dark: '#746a64', road: '#4e5462', edge: '#ff9a4a', sky: 'tramonto', accent: '#ff9a4a' },
  crinale: { ground: '#6aa05a', dark: '#588c4c', road: '#a49080', edge: '#ffffff', sky: 'giorno', accent: '#ff7a6a' },
});
export const themeOf = (id) => THEME[(TRACKS.find((t) => t.id === id) || ARENAS.find((t) => t.id === id))?.theme] || THEME.prato;
export const nameOf = (id) => (TRACKS.find((t) => t.id === id) || ARENAS.find((t) => t.id === id))?.name || id;
export const isArena = (id) => ARENAS.some((a) => a.id === id);

const cache = new Map();

/** Le arene non hanno un tracciato: la pianta si ricava dalle superfici vere, muri e rampe compresi. */
function buildArena(id, w, h) {
  const th = themeOf(id), track = getTrack(id), { surf } = track, c = document.createElement('canvas'), ctx = c.getContext('2d');
  c.width = w; c.height = h;
  let x0 = GRID, x1 = 0, y0 = GRID, y1 = 0;
  for (let y = 0; y < GRID; y += 4) for (let x = 0; x < GRID; x += 4) if (surf[y * GRID + x] === SURF.WALL) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const k = Math.max((x1 - x0) / (w - 12), (y1 - y0) / (h - 12)), ox = (x0 + x1) / 2 - (w / 2) * k, oy = (y0 + y1) / 2 - (h / 2) * k;
  const pit = track.theme === 'vulcano' ? '#f0642a' : track.theme === 'laguna' ? '#1c8c8c' : '#3a78c8';
  const paint = { [SURF.ROAD]: th.road, [SURF.WALL]: th.edge, [SURF.WATER]: pit, [SURF.VOID]: C.ink, [SURF.BOOST]: C.orange, [SURF.RAMP]: C.blue, [SURF.GLIDE]: C.blue, [SURF.ANTIGRAV]: '#a070f0', [SURF.MUD]: '#6a4a34', [SURF.ICE]: '#c8ecff', [SURF.SHALLOW]: '#7ab8e0' };
  // Ciò che è sottile vince sul fondo, altrimenti a questa scala sparirebbe.
  const rank = { [SURF.WALL]: 5, [SURF.BOOST]: 4, [SURF.RAMP]: 4, [SURF.GLIDE]: 4, [SURF.WATER]: 2, [SURF.ROAD]: 1 };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let best = SURF.OFFROAD, top = -1;
    for (let v = 0; v < k; v += 1) for (let u = 0; u < k; u += 1) {
      const gx = Math.floor(ox + x * k + u), gy = Math.floor(oy + y * k + v);
      if (gx < 0 || gy < 0 || gx >= GRID || gy >= GRID) continue;
      const s = surf[gy * GRID + gx], r = rank[s] ?? 0;
      if (r > top) { top = r; best = s; }
    }
    ctx.fillStyle = paint[best] || (((x >> 3) + (y >> 3)) & 1 ? th.ground : th.dark);
    ctx.fillRect(x, y, 1, 1);
  }
  if (h >= 40) for (const b of track.boxes) { const x = Math.round((b.x / CELL - ox) / k), y = Math.round((b.y / CELL - oy) / k); ctx.fillStyle = C.ink; ctx.fillRect(x - 2, y - 2, 4, 4); ctx.fillStyle = C.yellow; ctx.fillRect(x - 1, y - 1, 2, 2); }
  return { c, pts: [], cum: [], len: 0, arena: true };
}

function build(id, w, h, mirror, state) {
  if (isArena(id)) return buildArena(id, w, h);
  const th = themeOf(id), tiny = h < 40, pad = tiny ? 3 : Math.max(5, Math.round(h * 0.09));
  let raw = [];
  let every = [];
  try { raw = trackPreview(id, { state }).pts || []; every = lapsOf(id).flatMap((n) => trackPreview(id, { state: n }).pts); } catch (e) { console.warn(`Pianta di ${id} non disponibile:`, e); }
  // Si riempie il riquadro mantenendo le proporzioni della pista.
  const xs = every.map((p) => p[0]), ys = every.map((p) => p[1]);   // tutti i giri: la pianta non si sposta quando cambia la pista
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const k = raw.length ? Math.min((w - pad * 2) / Math.max(0.01, x1 - x0), (h - pad * 2) / Math.max(0.01, y1 - y0)) : 1;
  const pts = raw.map(([x, y]) => {
    const px = w / 2 + (x - (x0 + x1) / 2) * k;
    return [mirror ? w - px : px, h / 2 + (y - (y0 + y1) / 2) * k];
  });
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = th.ground; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = th.dark;
  for (let y = 0; y < h; y += 8) for (let x = (y / 8) % 2 ? 8 : 0; x < w; x += 16) ctx.fillRect(x, y, 8, 8);
  const thick = Math.max(3, Math.round(h / 15));
  const stroke = (color, r, dy = 0) => {
    ctx.fillStyle = color;
    pts.forEach((p, i) => {
      const q = pts[(i + 1) % pts.length], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1])));
      for (let s = 0; s < n; s++) {
        const x = Math.round(p[0] + ((q[0] - p[0]) * s) / n), y = Math.round(p[1] + ((q[1] - p[1]) * s) / n) + dy;
        for (let j = -r; j <= r; j++) { const hw = r && Math.round(Math.sqrt(r * r - j * j + 0.6)); ctx.fillRect(x - hw, y + j, hw * 2 + 1, 1); }
      }
    });
  };
  // In una figurina la strada a misura si chiuderebbe in una macchia: resta un filo chiaro.
  if (tiny && pts.length) { stroke(C.ink, 1); stroke(th.edge, 0); }
  else if (pts.length) {
    stroke('rgba(12,8,28,.35)', thick, 3); stroke(C.ink, thick + 1); stroke(th.edge, thick); stroke(th.road, thick - 1);
    const [a, b] = [pts[0], pts[2] || pts[1]], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / d, ny = (b[0] - a[0]) / d;
    for (let s = -thick - 1; s <= thick + 1; s++) for (let u = 0; u < 3; u++) {
      ctx.fillStyle = (s + u) & 1 ? C.ink : C.white;
      ctx.fillRect(Math.round(a[0] + nx * s + ((b[0] - a[0]) / d) * u), Math.round(a[1] + ny * s + ((b[1] - a[1]) / d) * u), 1, 1);
    }
  }
  let len = 0;
  const cum = pts.map((p, i) => { const q = pts[(i + 1) % pts.length], l = len; len += Math.hypot(q[0] - p[0], q[1] - p[1]); return l; });
  return { c, pts, cum, len, arena: false };
}

/** I giri che hanno una pista diversa da quella prima: [1] se non cambia mai, [1, 2, 3] di solito. */
export const lapsOf = (id) => (isArena(id) ? [1] : Array.from({ length: TRACK_STATES }, (_, i) => i + 1).filter((n) => n === 1 || trackPreview(id, { state: n }) !== trackPreview(id, { state: n - 1 })));

/** Tra quei giri, quelli in cui la pianta non è la stessa di prima: gli altri cambi si vedono solo in pista. */
export const plansOf = (id) => { const plan = (n) => JSON.stringify(trackPreview(id, { state: n }).pts), laps = lapsOf(id); return laps.filter((n, i) => !i || plan(n) !== plan(laps[i - 1])); };

/** Disegna la pianta in (x, y); con `t` ci corrono sopra tre puntini. `lap`: la pista di quel giro. */
export function drawMap(ctx, id, x, y, w, h, { mirror = false, t = null, lap = 1 } = {}) {
  const key = `${id}:${w}x${h}:${mirror}:${lap}`;
  if (!cache.has(key)) cache.set(key, build(id, w, h, mirror, lap));
  const m = cache.get(key);
  ctx.drawImage(m.c, x, y);
  if (t === null || m.arena || !m.pts.length) return;
  [[0, C.red], [0.05, C.yellow], [0.09, C.blue]].forEach(([lag, color]) => {
    const d = (((t * 0.09 - lag) % 1) + 1) % 1 * m.len;
    let i = m.cum.findIndex((v) => v > d) - 1; if (i < 0) i = m.pts.length - 1;
    const p = m.pts[i], q = m.pts[(i + 1) % m.pts.length], k = (d - m.cum[i]) / (Math.hypot(q[0] - p[0], q[1] - p[1]) || 1);
    const px = Math.round(x + p[0] + (q[0] - p[0]) * k), py = Math.round(y + p[1] + (q[1] - p[1]) * k);
    ctx.fillStyle = C.ink; ctx.fillRect(px - 2, py - 2, 5, 5); ctx.fillStyle = color; ctx.fillRect(px - 1, py - 1, 3, 3);
  });
}
