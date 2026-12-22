// Effetti sullo schermo: linee di velocità, dischi in arrivo, coriandoli.
import { Rng, clamp } from '/shared/math.js';
import { C, chip } from '../kit.js';
import { INK } from './lettering.js';

const FRAMES = 4;
const cache = new Map();

/** Quattro disegni di raggi bianchi che convergono verso l'orizzonte, da alternare. */
function speedFrames(w, h) {
  const key = `${w}x${h}`;
  if (cache.has(key)) return cache.get(key);
  const list = [], cx = w / 2, cy = h * 0.42;
  for (let f = 0; f < FRAMES; f++) {
    const c = document.createElement('canvas'), g = c.getContext('2d'), rng = new Rng(11 + f * 97);
    c.width = w; c.height = h;
    const n = w < 400 ? 18 : 34;
    for (let i = 0; i < n; i++) {
      const a = ((i + rng.next() * 0.8) / n) * Math.PI * 2, dx = Math.cos(a), dy = Math.sin(a);
      // Dal bordo verso il centro, senza arrivarci: la pista davanti resta libera.
      const edge = Math.min(Math.abs(cx / (dx || 1e-6)), Math.abs((dy > 0 ? h - cy : cy) / (dy || 1e-6)));
      const from = edge * rng.range(0.93, 1.02), len = edge * rng.range(0.1, 0.3), thick = rng.next() > 0.6 ? 2 : 1;
      for (let r = from; r > from - len; r--) {
        const p = 1 - (from - r) / len;
        g.fillStyle = `rgba(255,255,255,${(0.25 + 0.6 * p).toFixed(2)})`;
        g.fillRect(Math.round(cx + dx * r), Math.round(cy + dy * r), p > 0.5 ? thick : 1, p > 0.5 ? thick : 1);
      }
    }
    list.push(c);
  }
  if (cache.size > 8) cache.clear();
  cache.set(key, list);
  return list;
}
export function drawSpeedLines(ctx, w, h, strength, time) {
  if (strength <= 0.02) return;
  ctx.globalAlpha = Math.min(0.85, strength);
  ctx.drawImage(speedFrames(w, h)[Math.floor(time * 22) % FRAMES], 0, 0);
  ctx.globalAlpha = 1;
}

/** Da che parte arriva il disco, visto dal kart: {side -1..1 (destra positiva), front -1..1, dist}. */
export function threatDirection(kart, entities, type) {
  let best = null, bd = Infinity;
  for (const e of entities || []) {
    if (e.type !== type || (e.target !== undefined && e.target !== null && e.target !== kart.idx && type === 'cacciatore')) continue;
    if (e.owner === kart.idx && e.target !== kart.idx) continue;
    const d = Math.hypot(e.x - kart.x, e.y - kart.y);
    if (d < bd) { bd = d; best = e; }
  }
  if (!best) return { side: 0, front: -1, dist: null };
  const dx = (best.x - kart.x) / (bd || 1), dy = (best.y - kart.y) / (bd || 1), c = Math.cos(kart.ang), s = Math.sin(kart.ang);
  return { side: dx * -s + dy * c, front: dx * c + dy * s, dist: bd };
}

function arrow(ctx, x, y, dir) {
  // Punta di freccia di 11 pixel rivolta verso l'origine del pericolo.
  const put = (color, n) => {
    ctx.fillStyle = color;
    for (let i = 0; i < n; i++) {
      const w = (n - 1 - i) * 2 + 1;
      if (dir === 'down') ctx.fillRect(x - (w >> 1), y + i, w, 1);
      else if (dir === 'up') ctx.fillRect(x - (w >> 1), y - i, w, 1);
      else if (dir === 'left') ctx.fillRect(x - i, y - (w >> 1), 1, w);
      else ctx.fillRect(x + i, y - (w >> 1), 1, w);
    }
  };
  put(INK, 7); put(C.white, 5);
}

export function drawWarning(ctx, art, L, st, kart, frame, lookBack, time) {
  const w = st.warn, blue = w.kind === 'blue', th = threatDirection(kart, frame.entities, blue ? 'corona' : 'cacciatore');
  const dist = th.dist ?? w.dist ?? 400, near = clamp(1 - dist / 700, 0, 1), on = Math.floor(time * (6 + near * 12)) % 2;
  const flip = lookBack ? -1 : 1, side = th.side * flip, s = L.compact ? 14 : 20, box = s + 8;
  const cx = Math.round(L.w / 2 + side * (L.compact ? 90 : 110)), y = L.warn.y - (L.compact ? 6 : 12);
  const base = blue ? '#8a4be0' : '#e0389a', dark = blue ? '#43208a' : '#6a1450';
  chip(ctx, cx - box / 2 - 1, y - 1, box + 2, box + 2, INK, 4);
  chip(ctx, cx - box / 2, y, box, box, on ? C.white : base, 3);
  chip(ctx, cx - box / 2 + 2, y + 2, box - 4, box - 4, on ? base : dark, 2);
  ctx.drawImage(art.icon(blue ? 'corona' : 'cacciatore', s), Math.round(cx - s / 2), y + 4, s, s);
  const bob = Math.round(Math.sin(time * 14) * 1.5);
  if (Math.abs(side) > 0.72) arrow(ctx, side > 0 ? cx + box / 2 + 3 + bob : cx - box / 2 - 3 - bob, y + box / 2, side > 0 ? 'right' : 'left');
  else if (th.front * flip > 0) arrow(ctx, cx, y - 4 - bob, 'up');
  else arrow(ctx, cx, y + box + 3 + bob, 'down');
}

const PAPER = ['#ffd23e', '#e8354a', '#2fd3c4', '#4a9bff', '#ff7ab8', '#63cf4a'];
export function drawConfetti(ctx, w, h, t) {
  const n = Math.round(w / 4), end = clamp((4.2 - t) / 0.8, 0, 1);
  for (let i = 0; i < n; i++) {
    const a = Math.abs(Math.sin(i * 127.1) * 43758.5) % 1, b = Math.abs(Math.sin(i * 311.7) * 24634.6) % 1;
    const y = -10 - b * h * 0.9 + t * (60 + a * 70), x = a * w + Math.sin(t * 3 + i) * 6;
    if (y < 0 || y > h || b > end) continue;
    const turn = Math.floor(t * 9 + i) % 4;
    ctx.fillStyle = PAPER[i % PAPER.length];
    ctx.fillRect(Math.round(x), Math.round(y), turn === 1 ? 1 : 3, turn === 3 ? 1 : 3);
  }
}
