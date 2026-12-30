// Minimappa: il tracciato dalla linea centrale (o la pianta dell'arena dalla griglia) e i piloti sopra.
import { SURF, GRID, CELL } from '/shared/constants.js';
import { C, chip, face } from '../kit.js';
import { INK } from './lettering.js';
import { colorOf } from './layout.js';
import { drawTrialDots } from './trials.js';
import { teamMark } from './teams.js';

function bounds(track) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const add = (x, y, r) => { x0 = Math.min(x0, x - r); x1 = Math.max(x1, x + r); y0 = Math.min(y0, y - r); y1 = Math.max(y1, y + r); };
  if (track.arena || !track.path?.length) {
    for (let j = 0; j < GRID; j += 4) for (let i = 0; i < GRID; i += 4) {
      const s = track.surf[j * GRID + i];
      if (s !== SURF.VOID && s !== SURF.WATER && s !== SURF.OFFROAD && s !== SURF.WALL) add(i * CELL, j * CELL, 12);
    }
    if (x0 === Infinity) add(GRID * CELL * 0.5, GRID * CELL * 0.5, GRID * CELL * 0.4);
  } else for (const p of track.path) add(p.x, p.y, p.hw || 60);
  return { x0, y0, x1, y1 };
}

/** → {canvas, at(x,y) → [px,py]} per un riquadro di lato `size`. `states`: le versioni della pista; la scala le contiene tutte, così al cambio non salta. */
export function buildMinimap(track, size, states = [track]) {
  const all = [...new Set([track, ...states])].map(bounds), b = { x0: Math.min(...all.map((q) => q.x0)), y0: Math.min(...all.map((q) => q.y0)), x1: Math.max(...all.map((q) => q.x1)), y1: Math.max(...all.map((q) => q.y1)) };
  const pad = 4, k = (size - pad * 2) / Math.max(b.x1 - b.x0, b.y1 - b.y0);
  const ox = size / 2 - ((b.x0 + b.x1) / 2) * k, oy = size / 2 - ((b.y0 + b.y1) / 2) * k;
  const at = (x, y) => [x * k + ox, y * k + oy];
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
  canvas.width = canvas.height = size;
  const mask = new Uint8Array(size * size);
  if (track.arena || !track.path?.length) {
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const gx = Math.floor((x + 0.5 - ox) / k / CELL), gy = Math.floor((y + 0.5 - oy) / k / CELL);
      const s = gx >= 0 && gy >= 0 && gx < GRID && gy < GRID ? track.surf[gy * GRID + gx] : SURF.VOID;
      if (s !== SURF.VOID && s !== SURF.WATER && s !== SURF.WALL && s !== SURF.OFFROAD) mask[y * size + x] = 1;
    }
  } else {
    // Le scorciatoie asfaltate sono strada anche loro, un po' più sottili.
    const paved = (track.shortcuts || []).filter((c) => c.surf === SURF.ROAD).flatMap((c) => c.pts.flatMap(([x, y], i) => {
      const [x0, y0] = c.pts[Math.max(0, i - 1)];
      return [{ x, y, slim: true }, { x: (x + x0) / 2, y: (y + y0) / 2, slim: true }];
    }));
    for (const p of [...track.path, ...paved]) {
      const [cx, cy] = at(p.x, p.y), r = p.slim ? Math.max(0.8, size / 80) : Math.max(1.3, Math.min(size / 34, (p.hw || 60) * k));
      for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
        if (x >= 0 && y >= 0 && x < size && y < size && (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r) mask[y * size + x] = 1;
      }
    }
  }
  const on = (x, y) => x >= 0 && y >= 0 && x < size && y < size && mask[y * size + x];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    if (on(x, y)) ctx.fillStyle = on(x, y + 1) ? '#fff6e4' : C.sand;
    else if (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1) || on(x, y - 2)) ctx.fillStyle = 'rgba(21,15,43,.9)';
    else continue;
    ctx.fillRect(x, y, 1, 1);
  }
  if (!track.arena && track.finish) {
    // Traguardo: trattino a scacchi di traverso alla strada.
    const [fx, fy] = at(track.finish.x, track.finish.y), a = track.finish.ang + Math.PI / 2;
    for (let i = -4; i <= 4; i++) { ctx.fillStyle = i & 1 ? '#ffffff' : INK; ctx.fillRect(Math.round(fx + Math.cos(a) * i), Math.round(fy + Math.sin(a) * i), 1, 1); }
  }
  return { canvas, at, size };
}

function dot(ctx, x, y, color, r = 1) {
  ctx.fillStyle = INK; ctx.fillRect(x - r - 1, y - r, r * 2 + 3, r * 2 + 1); ctx.fillRect(x - r, y - r - 1, r * 2 + 1, r * 2 + 3);
  ctx.fillStyle = color; ctx.fillRect(x - r, y - r, r * 2 + 1, r * 2 + 1);
  ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fillRect(x - r, y - r, 1, 1);
}

/** Lampeggia dove la pista sta per cambiare (`warn`) o è appena cambiata. */
function drawSignal(ctx, map, x, y, { marks, warn }, time) {
  const beat = (time * (warn ? 2.5 : 3)) % 1;
  for (const m of marks) {
    const [a, b] = map.at(m.x, m.y).map(Math.round), r = Math.max(2, Math.round(map.size / 26)), R = r + Math.round(beat * 3);
    ctx.fillStyle = warn ? '#ff5a3c' : '#6cf06a';
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const d = Math.hypot(i, j); if (Math.abs(d - R) < 0.6 || (d <= r - 1 && beat < 0.6)) ctx.fillRect(x + a + i, y + b + j, 1, 1); }
  }
}

/** `visible`: di chi si può mostrare il punto a chi guarda (chi è invisibile no); il proprio, da invisibili, è in trasparenza. */
export function drawMinimap(ctx, art, map, L, frame, order, locals, me, time, colors = [], signal = null, people = null, visible = null) {
  const { x, y, size } = L.map, blink = Math.floor(time * 8) % 2;
  ctx.drawImage(map.canvas, x, y);
  if (signal) drawSignal(ctx, map, x, y, signal, time);
  drawTrialDots(ctx, map, x, y, frame.race, frame.race?.track);
  const pos = (e) => { const [a, b] = map.at(e.x, e.y); return [Math.round(x + Math.max(2, Math.min(size - 3, a))), Math.round(y + Math.max(2, Math.min(size - 3, b)))]; };
  const ghost = frame.karts.find((k) => k.isGhost);
  if (ghost) { ctx.globalAlpha = 0.7; dot(ctx, ...pos(ghost), '#cfe4ff'); ctx.globalAlpha = 1; }
  for (const idx of [...order].reverse()) {
    const k = frame.karts[idx];
    if (!k || k.out || locals.includes(idx) || (visible && !visible(k))) continue;
    const [a, b] = pos(k);
    if (k.team != null) { teamMark(ctx, k.team, a - 2, b - 2, 5); continue; }
    dot(ctx, a, b, people?.get(idx) || colorOf(k.char), people?.has(idx) ? 2 : 1);
    if (idx === order[0] && order.length > 2 && frame.phase !== 'countdown' && frame.race?.config?.mode !== 'cristalli') crown(ctx, a, b - 4);
  }
  for (const e of frame.entities || []) {
    if (e.type !== 'corona') continue;
    const [a, b] = pos(e);
    ctx.fillStyle = INK; ctx.fillRect(a - 3, b - 3, 7, 7);
    ctx.fillStyle = blink ? '#ffffff' : '#8a4be0';
    for (let i = -2; i <= 2; i++) { const w = 2 - Math.abs(i); ctx.fillRect(a - w, b + i, w * 2 + 1, 1); }
    ctx.fillStyle = blink ? '#8a4be0' : '#ffffff'; ctx.fillRect(a, b, 1, 1);
  }
  // I giocatori di questo schermo hanno il ritratto; chi guarda questa vista sta sopra a tutti.
  const s = L.compact ? 11 : 14;
  for (const idx of [...locals.filter((i) => i !== me), me]) {
    const k = frame.karts[idx];
    if (!k || k.out || (visible && !visible(k))) continue;
    const [a, b] = pos(k), h = s >> 1;
    ctx.globalAlpha = k.veilT > 0 ? 0.55 : 1;
    chip(ctx, a - h - 1, b - h - 1, s + 2, s + 2, INK, 3);
    chip(ctx, a - h, b - h, s, s, idx === me && blink ? C.white : locals.length > 1 ? colors[locals.indexOf(idx)] || C.lilac : C.amber, 3);
    ctx.drawImage(face(art, k, s - 2), a - h + 1, b - h + 1, s - 2, s - 2);
    ctx.globalAlpha = 1;
    if (k.team != null) { teamMark(ctx, k.team, a - 2, b + h - 1, 5); continue; }
    if (idx === order[0] && order.length > 2 && frame.phase !== 'countdown' && frame.race?.config?.mode !== 'cristalli') crown(ctx, a, b - h - 3);
  }
}
function crown(ctx, x, y) {
  ctx.fillStyle = INK; ctx.fillRect(x - 3, y - 2, 7, 4);
  ctx.fillStyle = C.yellow; ctx.fillRect(x - 2, y, 5, 1); ctx.fillRect(x - 2, y - 1, 1, 1); ctx.fillRect(x, y - 1, 1, 1); ctx.fillRect(x + 2, y - 1, 1, 1);
}
