// Macchie d'inchiostro sullo schermo: forme procedurali che schizzano, colano e svaniscono a retino.
import { Rng, clamp } from '/shared/math.js';
import { bayer } from './dither.js';

const DARK = '#160d2c', MID = '#2a1c4e', LIGHT = '#5a479a', GLINT = '#c9bcf5';
const FADE_TICKS = 70;

/** Inchiostro d'oro: quello del calamaio potenziato. */
const PLAIN = { light: LIGHT, glint: GLINT, mid: MID }, GOLDEN = { light: '#f2a818', glint: '#fff0a0', mid: '#4a2f12' };

function blotCanvas(r, rng, ink) {
  const s = Math.ceil(r * 2.9), c = document.createElement('canvas'), ctx = c.getContext('2d'), m = s / 2;
  c.width = c.height = s;
  const waves = Array.from({ length: 5 }, (_, i) => [i + 2, rng.range(0.03, 0.13), rng.range(0, 6.28)]);
  const drops = Array.from({ length: 9 }, () => { const a = rng.range(0, 6.28), d = r * rng.range(0.95, 1.32); return [m + Math.cos(a) * d, m + Math.sin(a) * d, r * rng.range(0.05, 0.15)]; });
  const inside = (x, y) => {
    const dx = x - m, dy = y - m, a = Math.atan2(dy, dx);
    let R = r;
    for (const [n, k, p] of waves) R += r * k * Math.sin(n * a + p);
    return Math.hypot(dx, dy) < R * 0.86 || drops.some(([p, q, z]) => (x - p) ** 2 + (y - q) ** 2 < z * z);
  };
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    if (!inside(x, y)) continue;
    const lit = !inside(x - 2, y - 2), low = !inside(x + 2, y + 2), d = Math.hypot(x - m * 0.75, y - m * 0.7) / r;
    ctx.fillStyle = lit ? ink.light : low ? '#0d0720' : d < 0.42 + bayer(x, y) * 0.35 ? ink.mid : DARK;
    ctx.fillRect(x, y, 1, 1);
  }
  ctx.fillStyle = ink.glint; ctx.fillRect(Math.round(m - r * 0.42), Math.round(m - r * 0.48), Math.max(2, Math.round(r * 0.16)), 2);
  return c;
}

export function createInk() {
  let blots = [], age = 0, layer = null, prev = 0, ink = PLAIN;

  function splash(w, h, seed) {
    const rng = new Rng(seed), k = Math.min(1, h / 230), n = w < 400 ? 4 : 7;
    blots = []; age = 0;
    for (let i = 0; i < n; i++) {
      const r = rng.range(20, 40) * k, x = ((i + rng.range(0.2, 0.8)) / n) * w, y = h * rng.range(0.16, 0.66);
      blots.push({
        img: blotCanvas(r, rng, ink), x, y, r, delay: rng.range(0, 0.22),
        drips: Array.from({ length: 3 }, () => ({ dx: rng.range(-0.6, 0.6) * r, w: Math.max(2, Math.round(rng.range(2, 5) * k)), len: rng.range(18, 74) * k, sp: rng.range(0.25, 0.7) })),
      });
    }
  }

  return {
    clear() { blots = []; prev = 0; },
    draw(ctx, w, h, inkT, dt, seed, pow = false) {
      if (inkT > prev + 5) { ink = pow ? GOLDEN : PLAIN; splash(w, h, seed); }
      prev = inkT;
      if (!(inkT > 0) || !blots.length) return;
      age += dt;
      if (!layer || layer.width !== w || layer.height !== h) { layer = document.createElement('canvas'); layer.width = w; layer.height = h; }
      const g = layer.getContext('2d');
      g.globalCompositeOperation = 'source-over';
      g.clearRect(0, 0, w, h);
      g.imageSmoothingEnabled = false;
      for (const b of blots) {
        const t = age - b.delay;
        if (t < 0) continue;
        for (const d of b.drips) {
          const len = Math.round(d.len * (1 - Math.exp(-t * d.sp))), x = Math.round(b.x + d.dx), y = Math.round(b.y + b.r * 0.5);
          const full = Math.round(b.r * 0.35) + len;
          g.fillStyle = DARK; g.fillRect(x, y, d.w, full); g.fillRect(x - 1, y + full - 4, d.w + 2, 4); g.fillRect(x, y + full, d.w, 2);
          g.fillStyle = ink.light; g.fillRect(x, y, 1, full - 3);
        }
        const s = t < 0.05 ? 0.55 : t < 0.1 ? 1.12 : 1, W = Math.round(b.img.width * s);
        g.drawImage(b.img, Math.round(b.x - W / 2), Math.round(b.y - W / 2), W, W);
      }
      const gone = clamp(1 - inkT / FADE_TICKS, 0, 1);
      if (gone > 0) {
        g.globalCompositeOperation = 'destination-out';
        g.fillStyle = g.createPattern(ditherMask(Math.round(gone * 16)), 'repeat');
        g.fillRect(0, 0, w, h);
      }
      ctx.globalAlpha = 0.94; ctx.drawImage(layer, 0, 0); ctx.globalAlpha = 1;
    },
  };
}

const masks = [];
function ditherMask(level) {
  if (masks[level]) return masks[level];
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = c.height = 4;
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if (bayer(x, y) * 16 < level) g.fillRect(x, y, 1, 1);
  return (masks[level] = c);
}
