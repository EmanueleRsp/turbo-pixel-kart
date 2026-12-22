// Scritte al centro: semaforo e conto alla rovescia, giro concluso, ultimo giro, contromano, cartello d'arrivo.
import { TICK, MODE } from '/shared/constants.js';
import { C, W, chip, rect, ease } from '../kit.js';
import { fmtDelta } from '../../game/format.js';
import { drawLettering, lettering, INK } from './lettering.js';
import { rankPaint } from './layout.js';
import { clock, raceTicks, lapsOf } from './widgets.js';

const small = (color, align = 'left') => ({ color, shadow: null, align, font: 'small' });

function lamp(ctx, cx, cy, r, color, glow) {
  for (let y = -r; y <= r; y++) {
    const hw = Math.round(Math.sqrt(r * r - y * y + r * 0.6));
    ctx.fillStyle = INK; ctx.fillRect(cx - hw - 1, cy + y, hw * 2 + 2, 1);
    ctx.fillStyle = color; if (Math.abs(y) < r) ctx.fillRect(cx - hw + 1, cy + y, hw * 2 - 2, 1);
  }
  if (!glow) return;
  ctx.fillStyle = glow; ctx.fillRect(cx - 5, cy - 6, 6, 2); ctx.fillRect(cx - 7, cy - 4, 3, 4);
}

/** Semaforo in cima allo schermo intero, uno per tutti i giocatori. `go`: secondi dal via, o null. */
export function drawCountdown(ctx, H, countdown, go) {
  const n = Math.ceil(countdown / TICK), age = go !== null ? go : 0;
  const down = go === null ? ease.back(Math.min(1, (4 * TICK - countdown) / 30)) : 1 - ease.out((age - 0.55) / 0.35);
  const w = 98, h = 34, x = (W - w) / 2, y = Math.round(-44 + 50 * down);
  if (y > -44) {
    rect(ctx, x + 22, 0, 4, y + 2, INK); rect(ctx, x + w - 26, 0, 4, y + 2, INK);
    rect(ctx, x + 23, 0, 2, y + 2, C.lilac); rect(ctx, x + w - 25, 0, 2, y + 2, C.lilac);
    chip(ctx, x - 1, y - 1, w + 2, h + 3, INK, 4); chip(ctx, x, y, w, h, '#4a3d74', 3); chip(ctx, x + 2, y + 2, w - 4, h - 5, '#2b2050', 3);
    for (let i = 0; i < 3; i++) {
      const lit = go !== null || (n <= 3 && i <= 3 - n);
      lamp(ctx, x + 19 + i * 30, y + 16, 11, go !== null ? '#54e05a' : lit ? '#ff3b4e' : '#451a35', go !== null ? '#dcffc4' : lit ? '#ffd0c8' : null);
    }
  }
  const mid = Math.round(H * 0.44);
  if (go !== null) {
    if (age < 0.95) {
      const out = ease.out((age - 0.65) / 0.3), c = lettering('VIA!', { h: age < 0.05 ? 74 : 64, paint: 'green', border: 3, depth: 4, flash: age < 0.05 });
      if (out < 1) { ctx.globalAlpha = 1 - out; ctx.drawImage(c, Math.round((W - c.width) / 2), Math.round(mid - c.height / 2 - out * 24)); ctx.globalAlpha = 1; }
    }
  } else if (n >= 1 && n <= 3) {
    // La cifra arriva grande e si assesta in pochi fotogrammi.
    const t = 1 - (countdown / TICK - (n - 1)), size = t < 0.05 ? 88 : t < 0.1 ? 76 : 64, fade = ease.out((t - 0.72) / 0.28);
    const c = lettering(String(n), { h: size, paint: n === 1 ? 'gold' : n === 2 ? 'bronze' : 'red', border: 3, depth: 4, flash: t < 0.05 });
    ctx.globalAlpha = 1 - fade; ctx.drawImage(c, Math.round((W - c.width) / 2), Math.round(mid - c.height / 2)); ctx.globalAlpha = 1;
  }
}

/** Entra da sinistra, si ferma, esce a destra. → x del centro oppure null se è finita. */
function sweep(w, t, hold) {
  if (t > hold + 0.7) return null;
  return w / 2 - (1 - ease.out(t / 0.3)) * w * 0.8 + ease.out((t - hold - 0.35) / 0.35) ** 2 * w * 0.9;
}

export function drawLapFlash(ctx, art, L, st) {
  const f = st.lap;
  let y = L.title.y;
  if (f.final) {
    const x = sweep(L.w, f.t, 1.7);
    if (x !== null) {
      const c = lettering('ULTIMO GIRO!', { h: L.title.h, paint: Math.floor(f.t * 7) % 2 && f.t < 1.2 ? 'red' : 'gold', border: L.compact ? 1 : 2, depth: L.compact ? 2 : 3 });
      ctx.drawImage(c, Math.round(x - c.width / 2), y);
    }
    y += L.title.h + (L.compact ? 8 : 12);
  }
  const k = ease.out(f.t / 0.2) * (1 - ease.out((f.t - 2.5) / 0.25));
  if (k <= 0.02 || !(f.n > 0)) return;
  const a = `Giro ${f.n}`, b = clock(f.time), d = f.delta === null ? '' : fmtDelta(f.delta / TICK), m = (s) => Math.ceil(art.measure(s, { font: 'small' }));
  const w = m(a) + m(b) + (d ? m(d) + 8 : 0) + 26, x = Math.round((L.w - w) / 2);
  ctx.globalAlpha = k;
  chip(ctx, x - 1, y - 1, w + 2, 17, INK, 3); chip(ctx, x, y, w, 15, f.best ? C.yellow : C.cream, 2);
  chip(ctx, x, y, m(a) + 12, 15, f.best ? C.orange : C.red, 2);
  art.text(ctx, a, x + 6, y + 4, small(C.white));
  art.text(ctx, b, x + m(a) + 18, y + 4, small(INK));
  if (d) art.text(ctx, d, x + w - 6, y + 4, small(f.delta <= 0 ? '#1f7a3a' : C.wine, 'right'));
  ctx.globalAlpha = 1;
}

export function drawWrongWay(ctx, L, time) {
  const on = Math.floor(time * 5) % 2, h = L.title.h - (L.compact ? 3 : 4);
  const c = lettering('CONTROMANO!', { h, paint: on ? 'red' : 'cream', border: L.compact ? 1 : 2, depth: 2 });
  const y = L.title.y + (L.compact ? 6 : 4);
  ctx.drawImage(c, Math.round((L.w - c.width) / 2), y);
  // Cartello con l'inversione a U ai due lati.
  if (L.narrow) return;
  const rows = ['..#####..', '.##...##.', '.#.....#.', '.#.....#.', '.#...#####', '.#....###.', '.#.....#..'];
  for (const sx of [L.w / 2 - c.width / 2 - 26, L.w / 2 + c.width / 2 + 6]) {
    const x = Math.round(sx), sy = Math.round(y + c.height / 2 - 10);
    chip(ctx, x - 1, sy - 1, 22, 22, INK, 5); chip(ctx, x, sy, 20, 20, C.white, 5); chip(ctx, x + 1, sy + 1, 18, 18, C.red, 4);
    ctx.fillStyle = C.white;
    rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] === '#') ctx.fillRect(x + 5 + i, sy + 7 + j, 1, 1); });
  }
}

export function drawEliminated(ctx, L, t) {
  if (t > 3) return;
  const c = lettering('ELIMINATO!', { h: L.title.h, paint: 'red', border: L.compact ? 1 : 2, depth: 2, flash: t < 0.08 });
  const drop = t < 0.35 ? Math.round((1 - ease.back(t / 0.35)) * -60) : 0;
  ctx.globalAlpha = 1 - ease.out((t - 2.6) / 0.4);
  ctx.drawImage(c, Math.round((L.w - c.width) / 2), L.title.y + drop);
  ctx.globalAlpha = 1;
}

/** Cartello d'arrivo: posizione, tempo, giro migliore; in battaglia i punti; nella prova a tempo il confronto col fantasma. */
export function drawFinishCard(ctx, art, L, kart, frame, session, st) {
  const race = session.race, mode = race.config.mode, trial = mode === MODE.TRIAL, battle = mode === MODE.BATTLE;
  const { t } = st.card, laps = lapsOf(kart, st);
  const inn = ease.back(t / 0.4) * (1 - ease.out((t - 4.2) / 0.3)), total = raceTicks(kart, frame), best = Math.min(...laps);
  const lines = [];
  if (battle) lines.push(['Punti', String(kart.score ?? 0)], ['Palloncini', String(Math.max(0, kart.balloons))]);
  else {
    lines.push(['Tempo', clock(total)]);
    if (laps.length) lines.push([L.narrow ? 'Migliore' : 'Giro migliore', clock(best)]);
    const ghost = session.ghost?.total;
    if (trial && ghost > 0) lines.push([total < ghost ? 'Fantasma battuto' : 'Dal fantasma', fmtDelta((total - ghost) / TICK), total < ghost ? C.green : '#ff8a7a']);
    else if (!trial) lines.push(['Monete', String(kart.coins)]);
  }
  const title = battle ? (kart.rank === 1 ? 'VITTORIA!' : 'FINE!') : trial ? 'TRAGUARDO!' : kart.rank === 1 ? 'VITTORIA!' : 'ARRIVO!';
  const cw = L.narrow ? 176 : L.compact ? 236 : 262, ch = L.compact ? 54 : 74, x = Math.round((L.w - cw) / 2 - (1 - inn) * L.w), y = L.card.y + (L.compact ? 14 : 22);
  chip(ctx, x + 3, y + 4, cw, ch, 'rgba(12,8,28,.5)', 5);
  chip(ctx, x - 2, y - 2, cw + 4, ch + 4, INK, 5); chip(ctx, x, y, cw, ch, C.cream, 4); chip(ctx, x + 2, y + 2, cw - 4, ch - 4, '#2b2050', 3);
  // Striscia a scacchi del traguardo in fondo al cartello.
  const s = L.compact ? 3 : 4;
  for (let i = 0; i * s < cw - 8; i++) for (let j = 0; j < 2; j++) rect(ctx, x + 4 + i * s, y + ch - 4 - (2 - j) * s, Math.min(s, cw - 8 - i * s), s, (i + j) & 1 ? C.white : INK);
  const head = lettering(title, { h: L.compact ? 18 : 27, paint: kart.rank === 1 || trial ? 'gold' : 'cream', border: 2, depth: 2 });
  ctx.drawImage(head, Math.round(x + cw / 2 - head.width / 2), y - Math.round(head.height * 0.6));
  let left = x + 16;
  const top = y + (L.compact ? 11 : 17);
  if (!trial) {
    const h = L.compact ? 27 : 38, o = { h, paint: rankPaint(kart.rank), border: 1, depth: 2 };
    const a = drawLettering(ctx, String(kart.rank), x + 14, top, o), b = drawLettering(ctx, '°', x + 12 + a, top, { ...o, h: Math.round(h * 0.82), weight: 0.12 });
    left = x + 24 + a + b;
  } else { const p = L.compact ? 24 : 36; ctx.drawImage(art.portrait(kart.char, p), x + 14, top, p, p); left = x + 26 + p; }
  const step = L.compact ? 11 : 14;
  lines.slice(0, 3).forEach(([k, v, color], i) => {
    if (L.narrow && i > 1) return;
    const ly = top + 1 + i * step + (lines.length < 3 ? step / 2 : 0);
    art.text(ctx, k, left, Math.round(ly), small(C.lilac)); art.text(ctx, v, x + cw - 14, Math.round(ly), small(color || C.white, 'right'));
  });
}
