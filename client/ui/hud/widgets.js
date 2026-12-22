// Pezzi fissi del HUD: posizione, giri, monete, tempo, slot, classifica laterale, resoconto dei colpi.
import { ITEMS, ITEM_IDS, MAX_COINS, BATTLE, TICK, PHASE, COUNTDOWN_TICKS } from '/shared/constants.js';
import { C, chip, rect, ease, RANK_COLORS } from '../kit.js';
import { fmtTime, fmtDelta } from '../../game/format.js';
import { drawLettering, INK } from './lettering.js';
import { rankPaint, colorOf } from './layout.js';

export const clock = (ticks) => (ticks > 0 ? fmtTime(ticks) : '0:00.000');
const small = (color, align = 'left') => ({ color, shadow: null, align, font: 'small' });
const PANEL = 'rgba(21,15,43,.86)';

/** Tempo allineato a destra con le cifre tutte larghe uguali: scorrendo non trema. */
function digits(ctx, art, s, right, y, color) {
  const o = { font: 'small' }, zero = Math.round(art.measure('0', o)), gap = Math.max(1, Math.round(art.measure('00', o)) - zero * 2);
  let x = right + gap;
  for (const c of [...s].reverse()) {
    const own = Math.round(art.measure(c, o)), wide = c >= '0' && c <= '9' ? zero : own;
    x -= wide + gap;
    art.text(ctx, c, x + ((wide - own) >> 1), y, small(color));
  }
}

/** Tempo di gara del kart, in tick dal via; fermo all'arrivo. */
export function raceTicks(kart, frame) {
  if (frame.phase === PHASE.COUNTDOWN) return 0;
  return Math.max(0, (kart.finished ? kart.finishTick : frame.tick) - (frame.race?.goTick ?? COUNTDOWN_TICKS));
}
/** Tempi sul giro. In rete lo stato non li porta: valgono quelli raccolti dagli eventi. */
export const lapsOf = (kart, st) => ((kart.lapTimes?.length || 0) >= st.laps.length ? kart.lapTimes || [] : st.laps);

export function drawRank(ctx, L, rank, anim) {
  const { x, y, h } = L.rank, p = Math.min(1, anim.t / 0.45), hop = anim.t < 0.45 ? Math.round(Math.sin(p * Math.PI) * h * 0.28) * (L.compact ? -1 : 1) : 0;   // in alto salta verso il basso: sopra c'è il bordo
  const o = { h, paint: rankPaint(rank), flash: anim.t < 0.09, border: L.compact ? 1 : 2, depth: L.compact ? 1 : 2 };
  const w = drawLettering(ctx, String(rank), x, y - hop, o);
  // Nel quarto di schermo due cifre riempiono già il posto.
  if (!L.narrow || rank < 10) drawLettering(ctx, '°', x + w - (L.compact ? 2 : 4), y - hop, { ...o, h: Math.round(h * 0.82), weight: 0.12 });
  if (anim.t < 0.9 && anim.dir && !L.compact) {
    // Freccia che sale o scende accanto al numero: verde se si guadagna, rossa se si perde.
    const up = anim.dir > 0, ax = x + w + 9, ay = y + h * 0.62 + (up ? -1 : 1) * Math.round(ease.out(anim.t / 0.5) * 5);
    ctx.fillStyle = INK; for (let i = 0; i < 6; i++) ctx.fillRect(ax - i, Math.round(ay) + (up ? i : 5 - i), i * 2 + 1, 2);
    ctx.fillStyle = up ? C.green : C.red; for (let i = 1; i < 5; i++) ctx.fillRect(ax - i + 1, Math.round(ay) + (up ? i : 5 - i), i * 2 - 1, 1);
  }
}

function coin(ctx, x, y, spin) {
  // Moneta di 7 pixel che gira quando se ne prende una.
  const w = [7, 5, 3, 1, 3, 5][spin % 6], ox = x + (7 - w) / 2;
  const oval = (color, grow, dy = 0) => {
    ctx.fillStyle = color;
    for (let r = 0; r < 9; r++) { const cut = w < 4 ? 0 : [2, 1, 0, 0, 0, 0, 0, 1, 2][r]; if (w - cut * 2 > 0) ctx.fillRect(ox + cut - grow, y + r + dy, w - cut * 2 + grow * 2, 1); }
  };
  oval(INK, 1); oval(INK, 0, -1); oval(INK, 0, 1);
  oval(C.amber, 0);
  if (w > 3) {
    ctx.fillStyle = C.yellow; ctx.fillRect(ox + 1, y + 1, w - 3, 6); ctx.fillRect(ox, y + 2, 1, 4);
    ctx.fillStyle = C.cream; ctx.fillRect(ox + 1, y + 2, 1, 3); ctx.fillRect(ox + 2, y + 1, 1, 1);
    ctx.fillStyle = C.amber; ctx.fillRect(ox + (w >> 1), y + 2, 1, 5);
  }
}

/** Monete e giro (o palloncini e punti) in fila accanto alla posizione. */
export function drawChips(ctx, art, L, kart, st, race) {
  const { y, h } = L.chips, ty = y + (h >> 1) - 4;
  let x = L.chips.x;
  if (race.config.mode === 'battle') {
    const w = BATTLE.balloons * 9 + 8;
    chip(ctx, x, y, w, h, PANEL, 2);
    for (let i = 0; i < BATTLE.balloons; i++) balloon(ctx, x + 5 + i * 9, y + (h >> 1) - 5, i < kart.balloons ? kart.color || colorOf(kart.char) : null, st.balloonPop > 0 && i === kart.balloons);
    x += w + 4;
    const s = `${kart.score ?? 0} pt`, sw = Math.ceil(art.measure(s, { font: 'small' })) + 12;
    chip(ctx, x, y, sw, h, PANEL, 2);
    art.text(ctx, s, x + 6, ty, small(C.yellow));
    return;
  }
  const full = kart.coins >= MAX_COINS, lost = st.coinFx < 0;
  chip(ctx, x, y, 34, h, PANEL, 2);
  coin(ctx, x + 6, y + (h >> 1) - 4, st.coinFx > 0 ? Math.floor(st.coinFx * 20) : 0);
  art.text(ctx, String(kart.coins).padStart(2, '0'), x + 30, ty, small(lost && Math.floor(st.coinFx * 14) % 2 ? C.red : full ? C.yellow : C.cream, 'right'));
  x += 38;
  const lap = `${Math.min(race.config.laps, Math.max(1, kart.lap))}/${race.config.laps}`;
  const last = kart.lap >= race.config.laps, w = Math.ceil(art.measure(lap, { font: 'small' })) + 26;
  chip(ctx, x, y, w, h, PANEL, 2);
  // Bandierina a scacchi al posto della parola «giro».
  rect(ctx, x + 5, ty - 1, 1, 10, C.sand);
  for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) rect(ctx, x + 6 + i * 2, ty - 1 + j * 2, 2, 2, (i + j) & 1 ? INK : C.white);
  art.text(ctx, lap, x + w - 5, ty, small(last ? C.yellow : C.cream, 'right'));
}

export function balloon(ctx, x, y, color, pop) {
  if (pop) { ctx.fillStyle = C.white; for (const [a, b] of [[0, 1], [6, 1], [3, 3], [0, 6], [6, 6]]) ctx.fillRect(x + a, y + b, 1, 1); return; }
  ctx.fillStyle = INK; ctx.fillRect(x + 1, y - 1, 5, 9); ctx.fillRect(x, y, 7, 7); ctx.fillRect(x + 2, y + 8, 3, 2);
  ctx.fillStyle = color || '#3a2f5c'; ctx.fillRect(x + 2, y, 3, 7); ctx.fillRect(x + 1, y + 1, 5, 5);
  if (color) { ctx.fillRect(x + 3, y + 8, 1, 1); ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.fillRect(x + 2, y + 1, 1, 2); }
}

export function drawTime(ctx, art, L, kart, frame, race, session, st) {
  const { x, y, h } = L.time, battle = race.config.mode === 'battle';
  const left = battle ? Math.ceil((race.timeLeft || 0) / TICK) : 0;
  const s = battle ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : clock(raceTicks(kart, frame));
  // Larghezza fissata sulle cifre più larghe: il riquadro non balla mentre il tempo scorre.
  const w = Math.max(Math.ceil(art.measure(s.replace(/\d/g, '0'), { font: 'small' })), battle ? 24 : 0) + 24;
  chip(ctx, x - w, y, w, h, PANEL, 2);
  const cx = x - w + 9, cy = y + (h >> 1), a = (frame.tick / TICK) * 2;
  ctx.fillStyle = C.cream; ctx.fillRect(cx - 2, cy - 4, 5, 9); ctx.fillRect(cx - 4, cy - 2, 9, 5); ctx.fillRect(cx - 3, cy - 3, 7, 7);
  ctx.fillStyle = INK; ctx.fillRect(cx - 2, cy - 2, 5, 5);
  ctx.fillStyle = C.yellow; ctx.fillRect(cx, cy, 1, 1); ctx.fillRect(cx + Math.round(Math.cos(a) * 2), cy + Math.round(Math.sin(a) * 2), 1, 1);
  const hurry = battle && left <= 30 && frame.phase === 'racing' && Math.floor(frame.tick / 15) % 2;
  digits(ctx, art, s, x - 4, y + (h >> 1) - 4, hurry ? C.red : C.cream);
  if (battle) return;
  let ly = y + h + 3;
  if (typeof session.ghostDelta === 'number' && !kart.finished) {
    const d = session.ghostDelta, t = fmtDelta(d), dw = Math.ceil(art.measure(t, { font: 'small' })) + 10;
    chip(ctx, x - dw, ly, dw, 12, d <= 0 ? '#1f7a3a' : C.wine, 2);
    art.text(ctx, t, x - 5, ly + 2, small(C.white, 'right'));
    ly += 15;
  }
  if (!L.time.laps) return;
  const laps = lapsOf(kart, st), best = Math.min(...laps);
  const shown = Math.min(3, laps.length);
  if (shown) chip(ctx, x - w, ly - 2, w, shown * 10 + 3, PANEL, 2);
  laps.slice(-3).forEach((t, i, list) => {
    const n = laps.length - list.length + i + 1, color = t === best && laps.length > 1 ? C.yellow : C.cream;
    art.text(ctx, String(n), x - w + 9, ly + i * 10, small(color, 'center'));
    digits(ctx, art, clock(t), x - 4, ly + i * 10, color);
  });
  st.lapsBottom = ly + shown * 10;
}

const frameCache = new Map();
function slotFrame(size, lit) {
  const key = size * 2 + (lit ? 1 : 0);
  if (frameCache.has(key)) return frameCache.get(key);
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = c.height = size;
  chip(g, 0, 0, size, size, INK, 4);
  chip(g, 1, 1, size - 2, size - 2, lit ? C.yellow : C.cream, 3);
  chip(g, 1, 2, size - 2, size - 3, lit ? C.amber : C.lilac, 3);
  chip(g, 2, 2, size - 4, size - 4, lit ? C.yellow : C.cream, 3);
  chip(g, 3, 3, size - 6, size - 6, '#2b2050', 2);
  chip(g, 3, 3, size - 6, Math.round(size * 0.3), '#3a2d6b', 2);
  frameCache.set(key, c);
  return c;
}

/** Un oggetto che scorre: la posizione decresce col quadrato del tempo rimasto, quindi rallenta e si ferma sul suo. */
function reel(ctx, art, slot, left, x, y, size, icon, seed) {
  const step = icon + 4, off = (left * left) / 34, n = Math.floor(off / step), rest = off - n * step;
  ctx.save(); ctx.beginPath(); ctx.rect(x + 3, y + 3, size - 6, size - 6); ctx.clip();
  const o = Math.round((size - icon) / 2);
  for (let i = 0; i < 2; i++) {
    const j = n + i, id = j === 0 ? slot.id : ITEM_IDS[(j * 7 + seed * 5) % ITEM_IDS.length];
    ctx.drawImage(art.icon(id, icon), x + o, Math.round(y + o + rest - i * step), icon, icon);
  }
  ctx.restore();
}

export function drawSlots(ctx, art, L, kart, st) {
  const S = L.slots;
  const one = (i, x, y, size, icon) => {
    const slot = kart.items[i], left = kart.roulette?.[i] || 0, pop = st.slotPop[i];
    ctx.drawImage(slotFrame(size, pop > 0 && Math.floor(pop * 16) % 2 === 1), x, y);
    if (!slot) return;
    if (left > 0) { reel(ctx, art, slot, left, x, y, size, icon, kart.idx + i); return; }
    const o = Math.round((size - icon) / 2), lift = pop > 0.25 ? 1 : 0;
    ctx.drawImage(art.icon(slot.id, icon), x + o, y + o - lift, icon, icon);
    if (slot.charges > 1 || ITEMS[slot.id].charges > 1) drawLettering(ctx, String(slot.charges), x + size + 1, y + size - 11, { align: 'right', h: 9, weight: 0.22, border: 1, depth: 0, slant: 0, paint: 'cream' });
  };
  one(1, S.x + S.main + 2, S.y, S.sub, S.subIcon);
  one(0, S.x, S.y, S.main, S.icon);
}

/** Targhetta «G1» nel colore del giocatore. Ritorna lo spazio occupato. */
export function drawTag(ctx, art, L, player, colors) {
  const { x, y, h } = L.chips;
  chip(ctx, x, y, 19, h, INK, 2); chip(ctx, x + 1, y + 1, 17, h - 2, colors[player], 2);
  art.text(ctx, `G${player + 1}`, x + 10, y + (h >> 1) - 4, small(INK, 'center'));
  return 22;
}

/** Classifica in fila, per i comandi a tocco: il primo a sinistra. */
function boardRow(ctx, art, B, frame, rows, locals) {
  const s = B.row - 2;
  for (const { k, at } of rows) {
    if (!k) continue;
    const x = Math.round(B.x + at * B.row), mine = locals.includes(k.idx);
    if (k.out) ctx.globalAlpha = 0.4;
    chip(ctx, x, B.y, B.row - 1, B.row - 1, mine ? C.yellow : PANEL, 2);
    ctx.drawImage(art.portrait(k.char, s), x, B.y, s, s);
    ctx.globalAlpha = 1;
  }
}

/** Colonna dei ritratti in ordine di gara; le righe scorrono quando qualcuno sorpassa. */
export function drawBoard(ctx, art, L, frame, order, locals, st, dt) {
  const B = L.board, n = order.length;
  if (!B || n < 2) return;
  const pitch = B.row ? B.row : Math.min(17, Math.floor((B.bottom - B.y) / n)), size = Math.min(16, pitch + 2), battle = frame.race?.config.mode === 'battle';
  const lerp = 1 - Math.exp(-dt * 11), rows = order.map((idx, i) => {
    st.rows[idx] = st.rows[idx] === undefined ? i : st.rows[idx] + (i - st.rows[idx]) * lerp;
    return { k: frame.karts[idx], i, at: st.rows[idx] };
  });
  if (B.row) return boardRow(ctx, art, B, frame, rows.reverse(), locals);
  for (const { k, i, at } of rows.reverse()) {
    if (!k) continue;
    const y = Math.round(B.y + at * pitch), mine = locals.includes(k.idx), w = 17 + size;
    if (k.out) ctx.globalAlpha = 0.4;
    chip(ctx, B.x, y + 1, w, pitch - 1, mine ? C.yellow : PANEL, 1);
    art.text(ctx, String(i + 1), B.x + 8, y + (pitch >> 1) - 3, small(mine ? INK : RANK_COLORS[i] || C.lilac, 'center'));
    ctx.drawImage(art.portrait(k.char, size), B.x + 15, y + ((pitch - size) >> 1), size, size);
    if (battle && !k.out && k.balloons > 0) chip(ctx, B.x + w + 1, y + (pitch >> 1) - 3, k.balloons * 4 + 3, 8, INK, 1);
    if (battle && !k.out) for (let b = 0; b < k.balloons; b++) rect(ctx, B.x + w + 3 + b * 4, y + (pitch >> 1) - 1, 3, 4, k.color || colorOf(k.char));
    else if (k.finished) for (let j = 0; j < 6; j++) rect(ctx, B.x + w + 2 + (j % 3) * 2, y + (pitch >> 1) - 2 + (j > 2) * 2, 2, 2, j & 1 ? INK : C.white);
    ctx.globalAlpha = 1;
  }
}

/** Chi ha colpito chi: ritratto, oggetto, ritratto. Le righe entrano da destra e si spengono. */
export function drawFeed(ctx, art, L, frame, st, me, locals) {
  const F = L.feed, s = F.icon, y0 = Math.max(F.y, st.lapsBottom ? st.lapsBottom + 4 : 0);
  // In due sullo stesso schermo ognuno legge i colpi suoi e quelli che non riguardano l'altro.
  const others = locals.filter((i) => i !== me), rows = st.feed.filter((f) => f.k === me || f.by === me || !(others.includes(f.k) || others.includes(f.by)));
  rows.slice(-F.rows).forEach((f, i) => {
    const a = frame.karts[f.by], b = frame.karts[f.k];
    if (!b) return;
    const w = (a ? s + 3 : 0) + s + 3 + s + 8, inn = ease.out(f.t / 0.18) * (1 - ease.out((f.t - 3) / 0.3));
    const x = Math.round(F.x - w * inn + (1 - inn) * 10), y = y0 + i * (s + 4), good = f.by === me, bad = f.k === me;
    ctx.globalAlpha = Math.min(1, inn * 1.4);
    if (good || bad) chip(ctx, x - 1, y - 1, w + 2, s + 4, good ? C.green : C.red, 3);
    chip(ctx, x, y, w, s + 2, good || bad ? INK : PANEL, 2);
    let q = x + 4;
    if (a) { ctx.drawImage(art.portrait(a.char, s), q, y + 1, s, s); q += s + 3; }
    ctx.drawImage(art.icon(f.item, s), q, y + 1, s, s); q += s + 3;
    ctx.drawImage(art.portrait(b.char, s), q, y + 1, s, s);
    ctx.globalAlpha = 1;
  });
}
