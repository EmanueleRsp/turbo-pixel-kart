// Effetti sullo schermo: linee di velocità, dischi e rivali in arrivo, coriandoli.
import { Rng, clamp } from '/shared/math.js';
import { C, chip, face, rect } from '../kit.js';
import { CRATE_HOPS } from '/shared/sim/items/tuning.js';
import { POW, hasPow } from '/shared/sim/items/power.js';
import { VEIL_END } from '/shared/sim/items/veil.js';
import { INK, drawLettering } from './lettering.js';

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

/** Dove sta `o` visto dal kart: {side -1..1 (destra positiva), front -1..1, dist}. */
function bearing(kart, o) {
  const d = Math.hypot(o.x - kart.x, o.y - kart.y), dx = (o.x - kart.x) / (d || 1), dy = (o.y - kart.y) / (d || 1), c = Math.cos(kart.ang), s = Math.sin(kart.ang);
  return { side: dx * -s + dy * c, front: dx * c + dy * s, dist: d };
}
/** Da che parte arriva il disco più vicino di quel tipo. */
export function threatDirection(kart, entities, type) {
  let best = null, bd = Infinity;
  for (const e of entities || []) {
    if (e.type !== type || (e.target !== undefined && e.target !== null && e.target !== kart.idx && type === 'cacciatore')) continue;
    if (e.owner === kart.idx && e.target !== kart.idx) continue;
    const d = Math.hypot(e.x - kart.x, e.y - kart.y);
    if (d < bd) { bd = d; best = e; }
  }
  return best ? bearing(kart, best) : { side: 0, front: -1, dist: null };
}
const SEEN = 900;                  // da quanto lontano conta ciò che un rivale ha tirato
/** La mossa è già partita e viene in avanti: la carica, i fuochi, o un rivale gonfio appena superato. */
const striking = ({ cueT, runT, move, size }) => !(cueT > 0) && runT > 0 && (move === 'back' || size > 1);
/** Qualcosa che gli ha tirato `rival` è ancora alle sue spalle e lo sta raggiungendo. */
const chased = (kart, rival, entities) => entities.some((e) => {
  const dx = kart.x - e.x, dy = kart.y - e.y;
  return e.owner === rival.idx && !e.dead && Math.hypot(dx, dy) < SEEN && dx * Math.cos(kart.ang) + dy * Math.sin(kart.ang) > 0 && dx * ((e.vx || 0) - (kart.vx || 0)) + dy * ((e.vy || 0) - (kart.vy || 0)) > 0;
});
/** Il rivale che sta per colpire chi guida `kart` venendogli da dietro, dove non si vede; null se non c'è. Vale fino al colpo, non solo per il preavviso: anche per ciò che ha già tirato. */
export const rivalBehind = (kart, karts, entities = []) => karts.find((k) => k.duel && k.duel.foe === kart.idx && k.prog < kart.prog && (k.duel.cueT > 0 || striking(k.duel) || chased(kart, k, entities))) || null;
/** Da che parte arriva: -1 sinistra, 0 centro, 1 destra. `was`: la parte di prima, che cambia solo quando è chiaro. */
export const sideOf = (side, was = 0) => (Math.abs(side) > (was ? 0.2 : 0.34) ? Math.sign(side) : 0);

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

/** Riquadro d'avviso con la freccia verso il pericolo. `on`: il momento chiaro del lampeggio; `cut`: quanto sono tagliati gli angoli. */
function badge(ctx, img, cx, y, s, box, [light, base, dark], on, side, front, bob, cut = 3) {
  chip(ctx, cx - box / 2 - 1, y - 1, box + 2, box + 2, INK, cut + 1);
  chip(ctx, cx - box / 2, y, box, box, on ? light : base, cut);
  chip(ctx, cx - box / 2 + 2, y + 2, box - 4, box - 4, on ? base : dark, cut - 1);
  ctx.drawImage(img, Math.round(cx - s / 2), y + ((box - s) >> 1), s, s);
  if (Math.abs(side) > 0.72) arrow(ctx, side > 0 ? cx + box / 2 + 3 + bob : cx - box / 2 - 3 - bob, y + box / 2, side > 0 ? 'right' : 'left');
  else if (front > 0) arrow(ctx, cx, y - 4 - bob, 'up');
  else arrow(ctx, cx, y + box + 3 + bob, 'down');
}

/** Lo stesso punto esclamativo che il rivale ha sulla testa, in piccolo; (x, y) è l'angolo in alto a sinistra. */
function bang(ctx, x, y, h) {
  const stem = h - 5;
  for (const [color, grow] of [[INK, 2], [C.white, 1], [C.red, 0]]) {
    rect(ctx, x + 2 - grow, y + 2 - grow, 4 + grow * 2, stem - 2 + grow * 2, color); rect(ctx, x + 3 - grow, y + 2 - grow, 2 + grow * 2, stem + grow * 2, color);
    rect(ctx, x + 3 - grow, y + h - 1 - grow, 2 + grow * 2, 2 + grow * 2, color);
  }
}

/** Restituisce dove sta il riquadro, per chi deve stargli accanto. */
export function drawWarning(ctx, art, L, st, kart, frame, lookBack, time) {
  const w = st.warn, blue = w.kind === 'blue', th = threatDirection(kart, frame.entities, blue ? 'corona' : 'cacciatore');
  const dist = th.dist ?? w.dist ?? 400, near = clamp(1 - dist / 700, 0, 1), on = Math.floor(time * (6 + near * 12)) % 2;
  const flip = lookBack ? -1 : 1, side = th.side * flip, s = L.compact ? 14 : 20, box = s + 8;
  const cx = Math.round(L.w / 2 + side * (L.compact ? 90 : 110)), y = L.warn.y - (L.compact ? 6 : 12);
  badge(ctx, art.icon(blue ? 'corona' : 'cacciatore', s), cx, y, s, box, blue ? [C.white, '#8a4be0', '#43208a'] : [C.white, '#e0389a', '#6a1450'], on, side, th.front * flip, Math.round(Math.sin(time * 14) * 1.5));
  return cx;
}

/**
 * Un rivale attacca alle spalle di chi guida: il suo ritratto in basso, dalla parte da cui arriva. Lampeggia mentre prepara la mossa e resta acceso da quando
 * parte finché può colpire. Niente parole: che cosa farà si impara. Guardando indietro si vede lui, e il simbolo non serve. Angoli tagliati e punto
 * esclamativo, gli stessi che ha sulla testa, lo distinguono dal riquadro di un disco anche con la coda dell'occhio. `disc`: dov'è già l'avviso di un disco, o null.
 */
export function drawRivalWarning(ctx, art, L, st, kart, rival, time, calm, disc) {
  const { side, front } = bearing(kart, rival), s = L.compact ? 14 : 18, box = s + 6, mid = L.w / 2, gap = L.compact ? 26 : 32;
  st.rivalAt = sideOf(side, st.rivalAt);
  let cx = Math.round(mid + st.rivalAt * (L.narrow ? 50 : L.compact ? 90 : 110));
  if (disc !== null && Math.abs(cx - disc) < gap) cx = disc - (st.rivalAt || (disc > mid ? 1 : -1)) * gap;
  // Nel quarto di schermo al centro sta sotto al kart, ai lati sopra a monete e giri.
  const on = !(rival.duel.cueT > 0) || (!calm && Math.floor(time * 9) % 2 === 1), foot = L.narrow && cx !== mid ? 1 : L.compact ? 16 : 12;
  const y = L.warn.y + foot - box;
  badge(ctx, face(art, rival, s), cx, y, s, box, [C.yellow, C.red, C.wine], on, side, front, calm ? 0 : Math.round(Math.sin(time * 14) * 1.5), L.compact ? 6 : 7);
  bang(ctx, cx + box / 2 - 3, y - 6, L.compact ? 11 : 14);
}

/** Cassa sulla testa: secondi che mancano, che cosa fare e quanti saltelli servono ancora. */
export function drawCrate(ctx, art, L, kart, y, time) {
  const left = Math.max(1, Math.ceil(kart.crateT / 60)), hot = kart.crateT < 70 && Math.floor(time * 12) % 2, h = L.compact ? 20 : 26, ic = L.compact ? 16 : 20;
  const o = L.compact ? { font: 'small', shadow: null } : { shadow: null }, word = 'SALTELLA!', tw = Math.ceil(art.measure(word, o)), pips = CRATE_HOPS * 6 - 2;
  const mid = Math.max(tw, pips), w = ic + mid + (L.compact ? 34 : 42), x = Math.round((L.w - w) / 2);
  chip(ctx, x - 1, y - 1, w + 2, h + 2, INK, 4);
  chip(ctx, x, y, w, h, hot ? C.red : '#c8501e', 3); chip(ctx, x + 2, y + 2, w - 4, h - 4, hot ? '#7a1220' : '#43200f', 2);
  ctx.drawImage(art.icon('cassa', ic), x + 5, y + ((h - ic) >> 1), ic, ic);
  const mx = x + ic + 10 + (mid >> 1);
  art.text(ctx, word, mx, y + (L.compact ? 3 : 4), { ...o, color: Math.floor(time * 7) % 2 ? C.white : C.yellow, align: 'center' });
  for (let i = 0; i < CRATE_HOPS; i++) {
    ctx.fillStyle = i < CRATE_HOPS - kart.crateN ? C.green : 'rgba(255,255,255,.28)';
    ctx.fillRect(mx - (pips >> 1) + i * 6, y + h - (L.compact ? 6 : 7), 4, 3);
  }
  drawLettering(ctx, String(left), x + w - 6, y + (L.compact ? 3 : 4), { align: 'right', h: h - (L.compact ? 6 : 8), paint: left === 1 ? 'red' : 'gold', border: 1, depth: 1 });
}

/** Invisibile: quanto manca, su `full` tick. Dorata finché il primo attacco non tradisce; alla fine lampeggia come il kart. */
export function drawVeil(ctx, art, L, kart, y, full, time, calm = false) {
  const left = clamp(kart.veilT / full, 0, 1), end = kart.veilT <= VEIL_END, hot = end && (calm || Math.floor(time * 10) % 2), gold = hasPow(kart, POW.velo);
  const h = L.compact ? 15 : 19, ic = L.compact ? 12 : 16, bar = L.compact ? 54 : 76, w = ic + bar + 14, x = Math.round((L.w - w) / 2), bx = x + ic + 8, bh = L.compact ? 5 : 7, by = y + ((h - bh) >> 1);
  chip(ctx, x - 1, y - 1, w + 2, h + 2, INK, 4);
  chip(ctx, x, y, w, h, hot ? C.white : gold ? C.yellow : '#7fb8dc', 3); chip(ctx, x + 1, y + 1, w - 2, h - 2, hot ? '#7a1220' : '#22314f', 2);
  ctx.drawImage(art.icon('velo', ic), x + 4, y + ((h - ic) >> 1), ic, ic);
  ctx.fillStyle = INK; ctx.fillRect(bx - 1, by - 1, bar + 2, bh + 2);
  const n = Math.max(1, Math.round(bar * left));
  ctx.fillStyle = end ? C.red : gold ? C.yellow : '#a8e2ff'; ctx.fillRect(bx, by, n, bh);
  ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fillRect(bx, by, n, 2);
}

const PAPER = ['#ffd23e', '#e8354a', '#2fd3c4', '#4a9bff', '#ff7ab8', '#63cf4a'];
/** `bits`: i pezzi della festa scelta da chi ha vinto, liste di canvas; senza, i coriandoli di sempre. */
export function drawConfetti(ctx, w, h, t, bits = null) {
  const n = Math.round(w / (bits ? 11 : 4)), end = clamp((4.2 - t) / 0.8, 0, 1);
  for (let i = 0; i < n; i++) {
    const a = Math.abs(Math.sin(i * 127.1) * 43758.5) % 1, b = Math.abs(Math.sin(i * 311.7) * 24634.6) % 1;
    const y = -10 - b * h * 0.9 + t * (60 + a * 70), x = a * w + Math.sin(t * 3 + i) * 6;
    if (y < 0 || y > h || b > end) continue;
    if (bits) { const list = bits[i % bits.length], img = list[Math.floor(t * 9 + i) % list.length]; ctx.drawImage(img, Math.round(x - img.width / 2), Math.round(y - img.height / 2)); continue; }
    const turn = Math.floor(t * 9 + i) % 4;
    ctx.fillStyle = PAPER[i % PAPER.length];
    ctx.fillRect(Math.round(x), Math.round(y), turn === 1 ? 1 : 3, turn === 3 ? 1 : 3);
  }
}
