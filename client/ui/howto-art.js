// I disegni del manuale e delle schede del «?», fatti con la grafica del gioco. Stesso contratto di news-art.js, che li raccoglie:
// {nome: (g, t, ids) => …}. Stanno in riquadri diversi (392×122 nelle schede, 318×100 nel manuale): le misure partono da g.w e g.h.
import { CHARACTERS, FREE_KARTS, KART_ANGLES, DRIFT_LEVELS, CUPS, POINTS, MAX_COINS, MEDALS, TEAMS } from '/shared/constants.js';
import { C, rect, chip, plate, kerb, checker, stamp, star, statBar } from './kit.js';
import { drawMap } from './track-art.js';
import { drawMedal } from './medal-art.js';
import { drawLettering } from './hud/lettering.js';
import { balloon, drawCut, drawSlots } from './hud/widgets.js';
import { teamMark } from './hud/teams.js';
import { cupSkill, CLASSES, SKILLS } from '../game/setup.js';
import { NEEDLE, TINT, drawGauge } from './gauge.js';

const SIDE = KART_ANGLES / 4, who = (i, k = i) => ({ char: CHARACTERS[i % CHARACTERS.length].id, body: FREE_KARTS[k % FREE_KARTS.length].id });
const mod = (n, m) => ((n % m) + m) % m, clamp = (v) => Math.min(1, Math.max(0, v));

/** Un fotogramma di `art.fx` o `art.entity`, col suo punto d'appoggio in (x, y). */
function sprite({ ctx, art }, sp, x, y) { ctx.drawImage(art.toCanvas(sp), Math.round(x - (sp.ax ?? sp.w / 2)), Math.round(y - (sp.ay ?? sp.h))); }
const fx = (g, name, t, x, y) => { const list = g.art.fx(name); sprite(g, list[Math.floor(t * 14) % list.length], x, y); };
/** Etichetta breve su fondo scuro, centrata in x. */
function tag({ ctx, art, small }, text, x, y, color = C.yellow) {
  const w = Math.ceil(art.measure(text, { font: 'small' })) + 12;
  chip(ctx, x - w / 2, y, w, 15, C.ink, 2); small(text, Math.round(x), y + 4, color, 'center');
}
/** La pista vista di fianco: cielo, prato, cordoli, asfalto. `off`: di quanto è scorsa. Restituisce la riga su cui poggiano le ruote. */
function track(g, off, { sky = '#58a8f0', grass = '#5cb848', tar = '#6a6a7e', dash = '#8a8a9e' } = {}) {
  const { ctx, w, h } = g, top = h - 50;
  rect(ctx, 0, 0, w, h, sky); rect(ctx, 0, top - 16, w, 16, grass); rect(ctx, 0, top, w, 50, tar);
  kerb(ctx, 0, top - 2, w, 5, -off); kerb(ctx, 0, h - 8, w, 8, -off);
  for (let x = -mod(off, 36); x < w; x += 36) rect(ctx, x, top + 26, 18, 2, dash);
  return h - 16;
}
/** Le fiamme di un turbo dietro a un kart visto di fianco che va verso destra. */
function jet({ ctx }, x, y, t) {
  for (let i = 0; i < 3; i++) {
    const l = [16, 11, 6][i] + Math.round(Math.sin(t * 40 + i) * 3), hh = [8, 6, 2][i];
    rect(ctx, x - l, y - 11 - hh / 2, l, hh, ['#e8401e', '#ff9626', '#ffe25a'][i]);
  }
}
/** Strisce d'aria che scorrono all'indietro in un riquadro. */
function wind({ ctx }, x, y, w, h, t, n = 9) {
  for (let i = 0; i < n; i++) { const p = mod(t * 1.7 + i * 0.37, 1); rect(ctx, x + w * (1 - p), y + (i * 29) % h, 10, 1, i % 3 ? '#d6f0ff' : C.white); }
}

/** Nel riquadro più basso del manuale i kart si rimpiccioliscono: le targhette restano sopra alle teste. */
const fit = (h) => (h < 110 ? 0.8 : 1);

export const FIGURES_HOWTO = {
  /** 3, 2, 1, via: quando si preme e che cosa succede. */
  partenza(g, t) {
    const { ctx, w, h, road, kart } = g, p = mod(t, 5.6), n = Math.floor(p), go = p >= 3, x = Math.round(w * 0.6);
    road('giorno', go ? t : 0);
    const by = h - 14 - (go ? Math.round(clamp((p - 3) / 1.4) ** 2 * 26) : 0);
    if (go) for (const s of [-1, 1]) fx(g, 'fiamma', t, x + s * 9, by - 3);
    kart(who(0), 0, x, by, fit(h));
    drawLettering(ctx, go ? 'VIA!' : String(3 - n), Math.round(w * 0.24), Math.round(h / 2 - 24), { align: 'center', h: go ? 34 : 46, paint: go ? 'green' : ['red', 'bronze', 'gold'][n], border: 2, depth: 3 });
    tag(g, go ? 'Turbo!' : n ? 'Tieni premuto' : 'Aspetta', x, 8, go ? C.yellow : n ? C.green : C.pink);
  },
  derapata(g, t) {
    const { ctx, w, h, road, kart } = g, lv = Math.floor(t / 1.1) % 3, d = DRIFT_LEVELS[lv], x = Math.round(w * 0.42), by = h - 14;
    road('tramonto');
    kart(who(3, 1), 21, x, by);
    for (let i = 0; i < 20; i++) {
      const p = mod(t * 3 + i * 0.37, 1), s = i % 2 ? 1 : -1;
      rect(ctx, x + s * 20 + s * p * (12 + (i % 5) * 5), by - 1 - Math.sin(p * 3) * (9 + (i % 3) * 6), 2 + (i % 2), 2, p < 0.35 ? C.white : d.color);
    }
    const bx = Math.round(w * 0.72);
    chip(ctx, bx - 8, 12, 92, 52, C.ink, 3);
    DRIFT_LEVELS.forEach((l, i) => { chip(ctx, bx, 19 + i * 14, i <= lv ? 16 + l.boost / 2 : 8, 9, i <= lv ? l.color : C.violet, 2); });
  },
  scia(g, t) {
    const { w, kart } = g, p = mod(t, 3.6), hit = p > 2.2, by = track(g, t * 220), lead = Math.round(w * 0.68), x = Math.round(w * 0.24 + (hit ? clamp((p - 2.2) / 1.2) * w * 0.3 : 0));
    kart(who(1), SIDE, lead, by - 14);
    if (hit) jet(g, x - 18, by, t);
    kart(who(0), SIDE, x, by);
    if (!hit) wind(g, x - 10, by - 34, lead - x - 14, 30, t, 4 + Math.floor(p * 5));
    tag(g, hit ? 'Turbo!' : 'In scia', x, 8, hit ? C.yellow : C.cream);
  },
  acrobazia(g, t) {
    const { ctx, w, kart } = g, p = mod(t * 0.42, 1), by = track(g, t * 160), rx = Math.round(w * 0.3), up = clamp((p - 0.3) / 0.45), air = p > 0.3 && p < 0.75, k = fit(g.h);
    for (let i = 0; i < 40; i++) { const hh = Math.round((i / 40) ** 1.4 * 18); rect(ctx, rx - 40 + i, by - hh, 1, hh + 2, i % 8 < 4 ? C.blue : C.white); }
    const x = Math.round(p * (w + 60)) - 30, lift = air ? 16 * (1 - up) + Math.sin(up * Math.PI) * 22 : p < 0.3 && x > rx - 40 && x < rx ? ((x - rx + 40) / 40) ** 1.4 * 16 : 0;
    if (p >= 0.75) jet(g, x - 18, by, t);
    kart(who(4, 2), SIDE + (air ? up * KART_ANGLES : 0), x, by - lift, k);
    if (air) for (let i = 0; i < 6; i++) { const a = t * 6 + i * 1.05; star(ctx, x - 3 + Math.cos(a) * 28, by - lift - 20 + Math.sin(a) * 16, true); }
  },
  planata(g, t) {
    const { ctx, art, w, h, small, kart } = g, dive = Math.sin(t * 0.9), x = Math.round(w / 2), y = Math.round(h - 14 + dive * 8);
    rect(ctx, 0, 0, w, h, '#86caf8'); rect(ctx, 0, h - 14, w, 14, '#3a7a5a');
    for (let i = 0; i < 5; i++) { const cx = mod(i * 97 - t * (dive > 0 ? 60 : 26), w + 80) - 40, cy = 16 + (i * 31) % 60; chip(ctx, cx, cy, 38, 8, C.white, 3); chip(ctx, cx + 8, cy - 5, 18, 8, C.white, 3); }
    kart(who(7, 0), 1, x, y);
    sprite(g, art.glider(who(7).char)[1], x, y);
    const lit = dive > 0;
    chip(ctx, 12, 12, 82, 32, C.ink, 3); small('↑ avanti', 20, 18, !lit ? C.lilac : C.yellow); small('più veloce', 20, 30, !lit ? C.lilac : C.cream);
    chip(ctx, w - 94, 12, 82, 32, C.ink, 3); small('↓ indietro', w - 86, 18, lit ? C.lilac : C.yellow); small('più a lungo', w - 86, 30, lit ? C.lilac : C.cream);
  },
  monete(g, t) {
    const { ctx, art, w, h, road, kart, small } = g, n = Math.min(MAX_COINS, Math.floor(mod(t * 2.4, MAX_COINS + 5))), full = n === MAX_COINS;
    road('giorno');
    for (let i = 0; i < 3; i++) { const p = mod(t * 0.8 + i / 3, 1); if (!full) sprite(g, art.entity('monetapista', t + i * 0.2), w / 2 + 1, 50 + p * p * (h - 66)); }
    kart(who(5), 0, w / 2, h - 12);
    chip(ctx, 14, 12, 62, 20, C.ink, 3); ctx.drawImage(art.icon('moneta', 14), 19, 15); small(`${n} su ${MAX_COINS}`, 38, 18, full ? C.yellow : C.cream);
    hudSlots(g, w - 86, 12, t, [{ id: 'stella', charges: 1 }, null], full ? MAX_COINS : 0);
  },
  caselle(g, t) {
    const { w, h, road, kart, small, ctx } = g, p = mod(t, 5), roll = p < 1.6, used = p > 3.4;
    road('tramonto');
    kart(who(2), 0, Math.round(w * 0.72), h - 12);
    const items = used ? [{ id: 'peperone', charges: 1 }, null] : [{ id: 'disco', charges: 1 }, { id: 'peperone', charges: 1 }];
    hudSlots(g, 22, 14, t, items, 0, roll ? [Math.round((1.6 - p) * 90) + 8, 0] : [0, 0]);
    chip(ctx, 16, h - 34, 132, 24, C.ink, 3); small(roll ? 'La ruota gira' : used ? 'Il secondo passa avanti' : 'Pronto: parte il grande', 82, h - 26, C.yellow, 'center');
  },
  difesa(g, t) {
    const { ctx, art, w, kart } = g, p = mod(t, 2.8), hit = p > 1.5, by = track(g, t * 200), x = Math.round(w * 0.6);
    kart(who(0), SIDE, x, by);
    if (!hit) { sprite(g, art.entity('buccia', t), x - 32, by); sprite(g, art.entity('cacciatore', t), Math.round(p / 1.5 * (x - 50)), by); }
    else if (p < 2) { const s = Math.round((p - 1.5) * 50); for (let i = 0; i < 8; i++) { const a = i * 0.785; star(ctx, x - 40 + Math.cos(a) * s, by - 12 + Math.sin(a) * s, true, i % 2 ? C.yellow : C.white); } }
    tag(g, hit ? 'Parato!' : 'Tieni premuto', x, 8, hit ? C.green : C.yellow);
  },
  lanci(g, t) {
    const { art, w, kart } = g, p = mod(t, 2.4), by = track(g, t * 160), x = Math.round(w / 2), far = Math.round(p * w * 0.32);
    if (p < 1.6) { sprite(g, art.entity('disco', t), x + 34 + far, by); sprite(g, art.entity('buccia', t), x - 34 - far * 0.7, by); }
    kart(who(6, 3), SIDE, x, by);
    tag(g, '← indietro', w * 0.2, 8); tag(g, 'avanti →', w * 0.8, 8);
  },
  erba(g, t) {
    const { w, h, road, kart } = g, by = h - 12, slow = Math.round(w * 0.15), fast = Math.round(w * 0.85);
    road('giorno');
    for (let i = 0; i < 4; i++) fx(g, 'polvere', t + i * 0.13, slow + (i - 1.5) * 13, by + 2);
    kart(who(5), 1, slow, by);
    for (const s of [-1, 1]) fx(g, 'fiamma', t, fast + s * 9, by - 3);
    kart(who(5), -1, fast, by);
    tag(g, '← metà velocità', w / 2, 8, C.pink); tag(g, 'col turbo no →', w / 2, 27, C.green);
  },
  caduta(g, t) {
    const { ctx, art, w, h, kart, small } = g, p = mod(t, 3.6), by = track(g, 0), gap = Math.round(w * 0.5);
    rect(ctx, gap, h - 66, 74, 66, '#1a3a7e'); for (let i = 0; i < 3; i++) rect(ctx, gap + 6 + i * 24, h - 40 + Math.round(Math.sin(t * 3 + i) * 2), 16, 2, '#6fb4ff');
    const safe = gap - 60, fall = p < 1.5, x = p < 0.9 ? safe - 60 + (p / 0.9) * 150 : fall ? gap + 32 : safe, y = p < 0.9 ? by : fall ? by + (p - 0.9) ** 2 * 300 : p < 2.6 ? by - 60 + ((p - 1.5) / 1.1) * 60 : by;
    ctx.save(); if (fall) { ctx.beginPath(); ctx.rect(0, 0, w, p < 0.9 ? h : h - 22); ctx.clip(); }
    kart(who(1), SIDE, x, y); ctx.restore();
    if (p > 1.1 && p < 3) { chip(ctx, gap + 84, 12, 44, 20, C.ink, 3); ctx.drawImage(art.icon('moneta', 14), gap + 88, 15); small('-3', gap + 108, 18, C.pink); }
  },
  /** Chi è stato appena colpito, con l'anello a terra: gli altri gli passano attraverso. */
  tregua(g, t) {
    const { ctx, w, kart } = g, p = mod(t * 0.4, 1), by = track(g, t * 160), x = Math.round(w / 2), r = 54 - p * 18;
    if (p < 0.85 || Math.floor(t * 12) % 2) for (let i = 0; i < 44; i++) { const a = (i / 44) * Math.PI * 2; rect(ctx, x + Math.cos(a) * r, by - 2 + Math.sin(a) * r * 0.3, 3, 2, i % 3 ? '#ffe27a' : C.white); }
    ctx.globalAlpha = 0.6; kart(who(2), SIDE, Math.round(-30 + p * (w + 60)), by - 3); ctx.globalAlpha = 1;
    kart(who(0), SIDE, x, by);
  },
  antigrav(g, t) {
    const { ctx, w, h, kart } = g, p = mod(t * 0.7, 1), near = Math.abs(p - 0.5) * 2, by = track(g, t * 180, { sky: '#141238', grass: '#241f56', tar: '#2c2676', dash: '#7a5cf0' }) - 3, x = Math.round(w / 2);
    for (let i = 0; i < 16; i++) rect(ctx, mod(i * 53 - t * 20, w), (i * 23) % (h - 70), 1, 1, C.white);
    for (let k = 0; k < 2; k++) for (let i = -mod(t * 180, 24); i < w; i += 24) rect(ctx, i, h - 42 + k * 28, 8, 3, (Math.floor(i / 24) + k) & 1 ? '#e8d8ff' : '#b48cff');
    if (p > 0.5) for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2, r = 8 + (p - 0.5) * 70; rect(ctx, x + Math.cos(a) * r, by - 14 + Math.sin(a) * r * 0.6, 2, 2, '#be82ff'); }
    const d = 17 + near * 34;
    if (p > 0.5) { jet(g, x - d - 18, by, t); jet(g, x + d - 18, by, t); }
    kart(who(3), SIDE, x - d, by); kart(who(6), SIDE, x + d, by);
  },
  /** Le barre: senza nome la somma di chi guida e del kart; con una statistica, chi ne ha di più e chi ne ha di meno. */
  barre(g, t, [id]) {
    const { ctx, w, h, road, kart, small } = g, names = { speed: 'Velocità', accel: 'Scatto', weight: 'Peso', handling: 'Sterzo', traction: 'Tenuta' };
    road('alba');
    if (!names[id]) {
      const c = CHARACTERS[Math.floor(t / 2.4) % CHARACTERS.length], k = FREE_KARTS[Math.floor(t / 4.8) % FREE_KARTS.length];
      kart({ char: c.id, body: k.id }, t * 4, Math.round(w * 0.24), h - 14);
      chip(ctx, w - 170, 8, 160, 84, C.ink, 3);
      Object.entries(names).forEach(([s, label], i) => { const y = 14 + i * 13; small(label, w - 162, y, C.sand); statBar(ctx, w - 110, y + 1, c.stats[s] + k.stats[s], { color: C.teal }); statBar(ctx, w - 110, y + 1, c.stats[s], { color: C.orange, n: c.stats[s] }); });
      rect(ctx, w - 162, 81, 6, 6, C.orange); small('pilota', w - 153, 80, C.lilac); rect(ctx, w - 88, 81, 6, 6, C.teal); small('kart', w - 79, 80, C.lilac);
      return;
    }
    const end = (list, s) => [...list].sort((a, b) => s * (b.stats[id] - a.stats[id]))[0];
    [1, -1].forEach((s, i) => {
      const c = end(CHARACTERS, s), k = end(FREE_KARTS, s), x = Math.round(w * (i ? 0.74 : 0.26));
      kart({ char: c.id, body: k.id }, 15 + Math.sin(t + i) * 3, x, h - 8, fit(h));
      chip(ctx, x - 40, 6, 80, 24, C.ink, 3); small(names[id], x, 10, i ? C.lilac : C.yellow, 'center'); statBar(ctx, x - 35, 21, c.stats[id] + k.stats[id], { color: i ? C.lilac : C.orange });
    });
  },
  /** I punti dei primi tre e le tre coppe. */
  coppa(g, t) {
    const { ctx, art, w, h, road } = g, cup = CUPS[0].id;
    road('tramonto');
    [1, 0, 2].forEach((r, i) => {
      const x = Math.round(w / 2 + (i - 1) * 84), top = h - [58, 46, 40][r] + 14, img = art.cup(cup, r + 1);
      plate(ctx, x - 36, top, 72, h, { screws: false });
      ctx.drawImage(img, Math.round(x - img.width / 2), top - img.height - (r ? 0 : Math.round(Math.abs(Math.sin(t * 3)) * 3)));
      drawLettering(ctx, String(POINTS[r]), x, top + 5, { align: 'center', h: 18, paint: ['gold', 'silver', 'bronze'][r], border: 1, depth: 1 });
    });
  },
  /** Le stelle di una coppa vinta, che si accendono una alla volta. */
  stelle({ ctx, art, w, h, road, small }, t) {
    road('tramonto');
    const n = Math.floor(t / 0.9) % 5;
    CUPS.forEach((cup, i) => {
      const x = Math.round(w / 2 + (i - (CUPS.length - 1) / 2) * 112), img = art.cup(cup.id, 1);
      plate(ctx, x - 48, 12, 96, h - 22, { screws: false }); ctx.drawImage(img, Math.round(x - img.width / 2), h - 42 - img.height);
      for (let k = 0; k < 3; k++) star(ctx, x - 17 + k * 14, h - 36, k < n);
      small(cup.name.split(' ').at(-1), x, h - 24, C.cream, 'center');
    });
  },
  gara({ ctx, w, h, road, kart }, t) {
    road('giorno');
    checker(ctx, w / 2 - 74, 14, 148, 16, 8, C.ink, C.cream); rect(ctx, w / 2 - 76, 12, 3, 48, C.sand); rect(ctx, w / 2 + 73, 12, 3, 48, C.sand);
    kart(who(6, 3), 0, w / 2 - 28, 64 + Math.sin(t * 2) * 2); kart(who(1), 0, w / 2 + 34, 72 + Math.sin(t * 1.7) * 2); kart(who(0), 0, w / 2 - 4 + Math.sin(t) * 6, h - 10);
  },
  /** Prova a tempo: il fantasma, il cronometro e i tre scatti. */
  prova(g, t) {
    const { ctx, w, h, art, road, kart, small } = g, s = mod(t, 60);
    road('alba');
    ctx.globalAlpha = 0.45; kart(who(0), 0, w / 2 + 40, 74 + Math.sin(t) * 4); ctx.globalAlpha = 1;
    kart(who(0), 0, w / 2 - 14, h - 10);
    chip(ctx, 12, 12, 74, 20, C.ink, 3); small(`1:${s.toFixed(2).padStart(5, '0')}`, 49, 18, C.cream, 'center');
    hudSlots(g, w - 86, 12, t, [{ id: 'peperone3', charges: 3 - Math.floor(t / 2) % 3 }, null], 0);
  },
  battaglia(g, t) {
    const { ctx, art, w, h, kart } = g, p = mod(t, 2.6), hit = p > 1, by = track(g, 0, { sky: '#3e1436', grass: '#5a3034', tar: '#3c3040', dash: '#54465a' }), a = Math.round(w * 0.26), b = Math.round(w * 0.74), left = hit ? 3 : 4;
    kart(who(5), SIDE, a, by, fit(h)); kart(who(1), hit ? mod(t * 20, KART_ANGLES) : 18, b, by, fit(h));
    if (!hit) sprite(g, art.entity('disco', t), a + 26 + p * (b - a - 40), by);
    for (let i = 0; i < 5; i++) { balloon(ctx, a - 22 + i * 9, 8, C.orange); if (i <= left) balloon(ctx, b - 22 + i * 9, 8, C.green, hit && i === left && p < 1.25); }
    if (hit) drawLettering(ctx, '+1', a + 46, 6, { align: 'center', h: 18, paint: 'gold', border: 1, depth: 1 });
  },
  squadre(g, t) {
    const { ctx, w, h, road, kart } = g;
    road('alba');
    TEAMS.forEach((team, s) => {
      const x = Math.round(w * (s ? 0.76 : 0.24)), n = [4, 3][s] + Math.floor(t / 1.6 + s * 0.5) % 4;
      kart(who(s * 3), 0, x - 24, h - 12, fit(h)); kart(who(s * 3 + 1), 0, x + 24, h - 6, fit(h));
      chip(ctx, x - 50, 6, 100, 22, C.ink, 3); teamMark(ctx, s, x - 44, 9, 15); drawLettering(ctx, `${team.name} ${n}`, x + 6, 10, { align: 'center', h: 12, paint: 'cream', border: 1, depth: 1, slant: 0 });
    });
  },
  /** I tachimetri delle quattro cilindrate. */
  cilindrate({ ctx, w, h, road, small }, t) {
    road('giorno');
    const list = CLASSES.filter((c) => !c.mirror), cell = Math.floor((w - 16) / list.length);
    list.forEach((c, i) => { const x = 8 + i * cell, y = 14; plate(ctx, x + 3, y, cell - 6, h - 28, { screws: false }); drawGauge(ctx, x + cell / 2, y + 48, NEEDLE[c.id] + Math.sin(t * 23 + i) * 0.012, TINT[c.id]); small(c.name, x + cell / 2, y + 62, C.cream, 'center'); });
  },
  /** Eliminazione: la scritta che in gara dice se adesso si uscirebbe, ingrandita. */
  rischio(g, t) {
    const { ctx, art, w, h, road, kart } = g, lap = mod(t * 0.22, 1), risk = Math.floor(t / 2.2) % 2 === 1;
    road('incendio');
    kart(who(risk ? 7 : 1), 0, w / 2, h - 8, fit(h));
    ctx.save(); ctx.translate(Math.round(w / 2) - 66, 6); ctx.scale(2, 2);
    drawCut(ctx, art, { chips: { y: 0, h: 17 } }, 0, { karts: [{ prog: lap }], track: { length: 1 } }, risk, t);
    ctx.restore();
  },
  /** La bravura degli avversari. Senza nomi, quella che ogni cilindrata dà nel Gran Premio. */
  bravura({ ctx, art, w, h, road, small }, t, [solo]) {
    road('tramonto');
    SKILLS.forEach((s, i) => {
      const cc = solo ? [] : CLASSES.filter((c) => cupSkill(c.id) === s.id), cell = Math.floor((w - 16) / SKILLS.length), x = 8 + i * cell, mid = x + cell / 2, y = solo ? 24 : 0;
      plate(ctx, x + 3, 10, cell - 6, h - 20, { screws: false });
      for (let k = 0; k <= i; k++) ctx.drawImage(art.portrait(CHARACTERS[(i * 2 + k) % CHARACTERS.length].id, 32), Math.round(mid - 16 + (k - i / 2) * 30), 16 + y + (Math.floor(t * 2 + k) % 2));
      small(s.name, mid, 56 + y, [C.green, C.yellow, C.red][i], 'center');
      cc.forEach((c, k) => small(c.name, mid, 69 + k * 11, C.cream, 'center'));
    });
  },
  specchio({ ctx, w, road }, t, [id]) {
    road('notte');
    [false, true].forEach((mirror, i) => { const x = Math.round(w / 2 + (i ? 10 : -146)); chip(ctx, x, 10, 136, 90, C.ink, 3); drawMap(ctx, id || CUPS[0].tracks[0], x + 4, 14, 128, 82, { mirror, t }); });
    for (let y = 8; y < 104; y += 8) rect(ctx, w / 2 - 1, y, 2, 4, C.cream);
  },
  medaglie({ ctx, w, road, small }, t) {
    road('alba');
    MEDALS.forEach((name, i) => { const x = Math.round(w / 2 + (i - 1.5) * 84); plate(ctx, x - 36, 22, 72, 66, { screws: false }); ctx.save(); ctx.translate(x - 20, 28); ctx.scale(4, 4); drawMedal(ctx, 0, 0, i + 1, true); ctx.restore(); small(name[0].toUpperCase() + name.slice(1), x, 90, C.cream, 'center'); });
  },
  /** La stanza: chi ospita ha la corona e decide, gli altri dicono di essere pronti. */
  stanza({ ctx, art, w, h, road, small }, t) {
    road('notte');
    const names = ['Host', 'Pronto', 'Pronto', 'Spettatore'];
    names.forEach((name, i) => {
      const x = Math.round(w / 2 + (i - 1.5) * 84), on = i === 0 || t * 1.4 % 6 > i;
      plate(ctx, x - 36, 20, 72, h - 36, { screws: false, sel: i === 0 }); ctx.drawImage(art.portrait(CHARACTERS[i * 2].id, 32), x - 16, 30);
      small(on || i === 3 ? name : '...', x, 68, i ? (i === 3 ? C.lilac : C.green) : C.ink, 'center');
    });
  },
};

/** Le due caselle come in gara, con la cornice d'oro se ci sono abbastanza monete. */
function hudSlots({ ctx, art }, x, y, t, items, coins, roulette = [0, 0]) {
  const kart = { idx: 0, items, coins, roulette }, race = { config: { mode: 'race', items: true } };
  drawSlots(ctx, art, { slots: { x, y, main: 32, icon: 24, sub: 22, subIcon: 16 } }, kart, { slotPop: [0, 0] }, race, t);
}
