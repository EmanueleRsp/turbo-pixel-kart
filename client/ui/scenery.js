// Fondale vivo dei menu: una strada verso l'orizzonte, con l'ora del giorno che cambia da una modalità all'altra.
import { W, H, C } from './kit.js';

const HORIZON = 122;
const PALETTES = {
  tramonto: { sky: ['#2b1b54', '#5a2a6e', '#9a3a72', '#e2616a', '#ff9a5e', '#ffd08a'], sun: '#fff1c0', far: '#7a3a78', near: '#4a2a62', grass: ['#3a5a4a', '#345244'], tar: ['#4a4160', '#453c5a'], line: '#e8d8c0', cloud: '#ffb08a' },
  giorno: { sky: ['#2a62c8', '#3a84e0', '#58a8f0', '#86caf8', '#b4e4fa', '#e4f8f4'], sun: '#fffbe0', far: '#5a9ac0', near: '#3a7a5a', grass: ['#5cb848', '#52aa42'], tar: ['#6a6a7e', '#636376'], line: '#fff8e8', cloud: '#ffffff' },
  alba: { sky: ['#1a3a5e', '#24607a', '#3a8c92', '#74b8a2', '#c4dcae', '#fff0c0'], sun: '#fff8d8', far: '#3a7a80', near: '#25525e', grass: ['#3f8a5e', '#387e56'], tar: ['#4c5468', '#474e62'], line: '#e8f0d8', cloud: '#d8f0d0' },
  incendio: { sky: ['#1e0f2e', '#3e1436', '#701c3a', '#aa2c36', '#e05030', '#ffa040'], sun: '#ffe080', far: '#561a3a', near: '#34122c', grass: ['#5a3034', '#522a30'], tar: ['#3c3040', '#372b3a'], line: '#ffcf90', cloud: '#c04038' },
  notte: { sky: ['#0c0a24', '#141238', '#1e1c52', '#2c2a70', '#443c90', '#7058b8'], sun: '#e8f0ff', far: '#241f56', near: '#17133c', grass: ['#1f3a4c', '#1c3445'], tar: ['#2e2c4a', '#2a2844'], line: '#8ae8f0', cloud: '#3a3480', stars: true },
};
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** Colline e prati innevati nelle feste d'inverno: [prato, colline vicine], quanto. */
const SNOW = { natale: ['#e6f0fa', 0.8], capodanno: ['#e6f0fa', 0.55] };
const cache = new Map();

const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

function buildSky(p) {
  const c = canvas(W, HORIZON + 2), ctx = c.getContext('2d'), img = ctx.createImageData(W, HORIZON + 2), cols = p.sky.map(hex);
  for (let y = 0; y < HORIZON + 2; y++) {
    const f = (y / (HORIZON + 2)) * (cols.length - 1), i = Math.min(cols.length - 2, Math.floor(f)), k = f - i;
    for (let x = 0; x < W; x++) {
      // Retino 4×4 solo nella fascia di passaggio: il resto resta campitura piena.
      const col = cols[(k - 0.5) * 2.2 + 0.5 > (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16 ? i + 1 : i], o = (y * W + x) * 4;
      img.data[o] = col[0]; img.data[o + 1] = col[1]; img.data[o + 2] = col[2]; img.data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  if (p.stars) for (let i = 0; i < 90; i++) {
    const x = (i * 197 + 31) % W, y = (i * 89 + (i % 7) * 13) % (HORIZON - 26);
    ctx.fillStyle = i % 5 ? '#8a86c8' : '#ffffff'; ctx.fillRect(x, y, 1, 1);
    if (i % 17 === 0) { ctx.fillRect(x - 1, y, 3, 1); ctx.fillRect(x, y - 1, 1, 3); }
  }
  ctx.fillStyle = p.sun;
  const sx = 356, sy = p.stars ? 34 : 92, r = p.stars ? 13 : 24;
  for (let y = -r; y <= r; y++) { const hw = Math.round(Math.sqrt(r * r - y * y + r * 0.6)); ctx.fillRect(sx - hw, sy + y, hw * 2, 1); }
  return c;
}

function buildHills(color, seed, amp, base) {
  const c = canvas(W, 60), ctx = c.getContext('2d');
  ctx.fillStyle = color;
  // Solo armoniche intere sulla larghezza: il bordo destro combacia col sinistro.
  for (let x = 0; x < W; x++) {
    const a = (x / W) * Math.PI * 2;
    const h = base + amp * (Math.sin(a * 2 + seed) * 0.5 + Math.sin(a * 5 + seed * 2.3) * 0.3 + Math.abs(Math.sin(a * 4.5 + seed)) * 0.5);
    ctx.fillRect(x, 60 - Math.round(h), 1, Math.round(h));
  }
  return c;
}

function buildCloud(color, seed) {
  const c = canvas(64, 18), ctx = c.getContext('2d');
  ctx.fillStyle = color;
  for (let i = 0; i < 5; i++) {
    const r = 4 + ((seed * (i + 3)) % 5), cx = 12 + i * 10;
    for (let y = -r; y <= 0; y++) { const hw = Math.round(Math.sqrt(r * r - y * y)); ctx.fillRect(cx - hw, 15 + y, hw * 2, 1); }
  }
  ctx.fillRect(6, 15, 52, 2);
  return c;
}

const blend = (a, b, k) => { const [x, y] = [hex(a), hex(b)]; return `#${x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join('')}`; };
/** L'ora del giorno, imbiancata se la stagione lo vuole; di notte la neve resta scura. */
function snowy(p, season) {
  const [white, k] = SNOW[season] || [];
  if (!white) return p;
  const tone = blend(white, p.sky[2], p.stars ? 0.5 : 0.16);
  return { ...p, grass: p.grass.map((c, i) => blend(blend(c, tone, k), '#40507a', i * 0.05)), near: blend(p.near, tone, k * 0.6) };
}

function get(name, season = '') {
  const key = `${name}|${SNOW[season] ? season : ''}`;
  let s = cache.get(key);
  if (!s) {
    const p = snowy(PALETTES[name], season);
    s = { p, sky: buildSky(p), far: buildHills(p.far, 1.3, 16, 20), near: buildHills(p.near, 4.1, 10, 10), clouds: [2, 5, 7].map((n) => buildCloud(p.cloud, n)) };
    cache.set(key, s);
  }
  return s;
}

/** Centro e semilarghezza della strada alla riga `y`, per appoggiarci sopra i kart. */
export function roadAt(y, t) {
  const d = Math.max(1, y - HORIZON), far = 1 - Math.min(1, d / (H - HORIZON));
  return { x: W / 2 + Math.sin(t * 0.22) * far * far * 90, hw: 6 + d * 1.25 };
}

export function drawRoad(ctx, name, t, { speed = 7, season = '' } = {}) {
  const { p, sky, far, near, clouds } = get(name, season);
  ctx.drawImage(sky, 0, 0);
  clouds.forEach((c, i) => { const x = ((i * 190 + t * (3 + i)) % (W + 80)) - 70; ctx.drawImage(c, Math.round(x), 22 + i * 19); });
  const turn = Math.sin(t * 0.22) * 40 + t * 1.5;
  for (const [img, k, y] of [[far, 0.4, HORIZON - 58], [near, 0.9, HORIZON - 57]]) {
    const o = Math.round((((turn * k) % W) + W) % W);
    ctx.drawImage(img, -o, y); ctx.drawImage(img, W - o, y);
  }
  for (let y = HORIZON; y < H; y++) {
    const z = 900 / (y - HORIZON + 2), a = Math.floor(z * 0.16 + t * speed * 0.6) & 1, b = Math.floor(z * 0.32 + t * speed * 1.2) & 1;
    const { x, hw } = roadAt(y, t), k = Math.max(1, Math.round(hw * 0.11));
    ctx.fillStyle = p.grass[a]; ctx.fillRect(0, y, W, 1);
    ctx.fillStyle = b ? C.red : C.cream; ctx.fillRect(Math.round(x - hw - k), y, Math.round(hw * 2 + k * 2), 1);
    ctx.fillStyle = p.tar[a]; ctx.fillRect(Math.round(x - hw), y, Math.round(hw * 2), 1);
    if (b) { const lw = Math.max(1, Math.round(hw * 0.03)); ctx.fillStyle = p.line; ctx.fillRect(Math.round(x - lw), y, lw * 2, 1); }
  }
}

/** Velo scuro a retino: spegne il fondale dietro ai pannelli senza sfocature estranee alla pixel art. */
let veil = null;
export function drawVeil(ctx, alpha = 0.5) {
  if (!veil) {
    veil = canvas(4, 4);
    const v = veil.getContext('2d'); v.fillStyle = C.ink;
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if ((x + y) & 1) v.fillRect(x, y, 1, 1);
    veil = ctx.createPattern(veil, 'repeat');
  }
  ctx.globalAlpha = alpha; ctx.fillStyle = C.ink; ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 1; ctx.fillStyle = veil; ctx.fillRect(0, 0, W, H);
}

/** Fondale condiviso dalle schermate: resta in moto passando dall'una all'altra e sfuma tra le ore del giorno. */
export function createBackdrop() {
  let cur = 'tramonto', old = null, mix = 1, season = '', bits = [], art = null;
  /** Pezzi della festa in caduta lenta dietro ai pannelli. */
  function drawBits(ctx, t) {
    for (let i = 0; i < 44 && bits.length; i++) {
      const list = bits[i % bits.length], p = (t * (0.05 + (i % 5) * 0.012) + i * 0.377) % 1, img = art.toCanvas(list[Math.floor(t * 6 + i) % list.length]);
      ctx.drawImage(img, Math.round(((i * 83) % W) + Math.sin(t * 0.8 + i) * 9 - img.width / 2), Math.round(-14 + p * (H + 28)));
    }
  }
  return {
    t: 0,
    /** `id`: festa dell'anno, '' per nessuna. */
    setSeason(id, a) { season = id; art = a; bits = id ? a.seasonBits() : []; },
    set(name) { if (name !== cur) { old = cur; cur = name; mix = 0; } },
    update(dt) { this.t += dt; mix = Math.min(1, mix + dt / 0.25); },
    draw(ctx) {
      if (mix < 1 && old) {
        drawRoad(ctx, old, this.t, { season });
        ctx.save();
        // La nuova ora entra dall'alto con un taglio netto: niente dissolvenze, che sporcherebbero la palette.
        ctx.beginPath(); ctx.rect(0, 0, W, Math.round(H * mix)); ctx.clip();
        drawRoad(ctx, cur, this.t, { season });
        ctx.restore();
      } else drawRoad(ctx, cur, this.t, { season });
      if (bits.length) drawBits(ctx, this.t);
    },
  };
}
