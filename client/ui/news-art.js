// I disegni delle schede delle novità, fatti con la grafica del gioco. `figure` è «nome» o «nome:id,id»; un nome che questa
// versione non conosce (una scheda letta dalla rete ne può avere) mostra il logo. Quelli del manuale stanno in howto-art.js, quelli di un gioco solo in news-own.js.
import { CHARACTERS, FREE_KARTS, TRACKS, ITEMS, GEMS, HATS, KART_ANGLES, RARITIES, RIVALS } from '/shared/constants.js';
import { rivalPlayer } from '/shared/sim/duel/setup.js';
import { C, W, rect, chip, board, plate, kerb, checker, drawKart, shadowBlob, ride, stamp } from './kit.js';
import { drawRoad } from './scenery.js';
import { keycap } from './chrome.js';
import { drawLettering } from './hud/lettering.js';
import { drawMap, nameOf, themeOf } from './track-art.js';
import { teamMark } from './hud/teams.js';
import { NIGHT } from '/shared/night.js';
import { FIGURES_HOWTO } from './howto-art.js';
import { drawMedal } from './medal-art.js';
import { SHINY_INK } from './shiny.js';
import { prizeIcon, GRADE_COLORS } from './prize-icons.js';
import { arrow, bossSign } from './story.js';
import { FIGURES_OWN } from './news-own.js';

const HORIZON = 45;   // riga dell'orizzonte dentro la scheda
const mod = (n, m) => ((n % m) + m) % m;
let phone = null;     // il telefono dritto, da inclinare a ogni fotogramma
const rider = (i) => CHARACTERS[mod(i, CHARACTERS.length)];

/** Vestiti da mostrare uno dopo l'altro sullo stesso pilota, col loro nome. I cappelli ci sono solo dove il gioco ne ha. */
const hat = (id) => (HATS.length ? { hat: id } : {});
const LOOKS = [['Di serie', {}], ...(HATS.length ? [['Cappello', hat('propeller')]] : []), ['Tinta', { ...hat('propeller'), paint: 'ciliegia' }],
  ['Livrea', { ...hat('pirata'), paint: 'ciliegia', livery: 'fiamme' }], ['Tutto', { ...hat('pirata'), paint: 'oro', livery: 'scacchi', charm: 'dado' }]];

/** Che cosa si raccoglie in ogni prova facoltativa e che cosa si vince: [cose in pista, premi]. */
const GOALS = {
  reliquia: [['cassa_1', 'cassa_2', 'cassa_3'], GRADE_COLORS.slice(1).map((color) => ['reliquia', color])],
  gettone: [['lettera_T', 'lettera_P', 'lettera_K'], GEMS.filter((g) => g.id !== 'viola').map((g) => ['gettone', g.color])],
  cristalli: [['cristallo', 'cristallo', 'cristallo'], [['gettone', GEMS.find((g) => g.id === 'viola').color]]],
  gemma: [[], GEMS.map((g) => ['gemma', g.color])],
};

/** Ognuno: (g, t, ids) con g = {ctx, art, w, h, small(testo, x, y, colore, lato), road(ora, tempo), kart(chi, angolo, x, y, scala)}; l'origine è l'angolo della scheda. */
const FIGURES = {
  piste({ ctx, w, road, small }, t, ids) {
    road('alba');
    const list = ids.filter(isTrack).slice(0, 4), cell = Math.floor((w - 12) / Math.max(1, list.length));
    list.forEach((id, i) => {
      const x = 6 + i * cell + 3, y = 18 + Math.round(Math.sin(t * 1.6 + i * 1.3) * 2), pw = cell - 6;
      plate(ctx, x, y, pw, 86, { screws: false });
      drawMap(ctx, id, x + 5, y + 5, pw - 10, 60, { t: t + i * 2 });
      small(nameOf(id).split(' ')[0], x + pw / 2, y + 71, themeOf(id).accent, 'center');
    });
  },
  /** La stessa pista nei suoi tre giri, che si accendono uno dopo l'altro. */
  giri({ ctx, w, h, road, small }, t, ids) {
    const track = ids.find(isTrack), on = Math.floor(t / 1.3) % 3, cell = Math.floor((w - 12) / 3), low = h < 90, top = low ? 3 : 14, ph = low ? 69 : 86;
    road(themeOf(track).sky);
    for (let i = 0; i < 3; i++) {
      const x = 6 + i * cell + 5, sel = i === on, y = top + (sel ? 0 : 4), pw = cell - 10;
      plate(ctx, x, y, pw, ph, { sel, screws: false });
      drawMap(ctx, track, x + 5, y + 5, pw - 10, ph - 26, { lap: i + 1, t: sel ? t : null });
      small(`Giro ${i + 1}`, x + pw / 2, y + ph - 15, sel ? C.ink : C.cream, 'center');
    }
  },
  oggetti({ ctx, art, w, road, small }, t, ids) {
    road('giorno');
    const list = ids.filter(KNOWN.oggetti).slice(0, 5), cell = Math.floor((w - 40) / Math.max(1, list.length));
    list.forEach((id, i) => {
      const cx = 20 + i * cell + cell / 2, y = 20 + Math.round(Math.sin(t * 2.2 + i * 1.7) * 4);
      shadowBlob(ctx, cx, 96, 50);
      chip(ctx, cx - 33, y - 1, 66, 66, C.ink, 4); chip(ctx, cx - 32, y, 64, 64, i % 2 ? C.plum : C.violet, 4);
      stamp(ctx, art.icon(id, 48), cx, y + 56);
      const name = ITEMS[id].name, tw = Math.ceil(art.measure(name, { font: 'small' })) + 12;
      chip(ctx, cx - tw / 2, 102, tw, 14, C.ink, 2);
      small(name, cx, 105, C.yellow, 'center');
    });
  },
  /** Otto in fila; sotto la riga rossa si esce, due per volta. */
  eliminazione({ ctx, art, w, h, road, small }, t) {
    road('incendio');
    const n = 8, cell = Math.min(44, Math.floor((w - 6) / 8)), x0 = Math.round((w - n * cell) / 2), step = Math.floor(t / 1.6) % 4, left = n - step * 2, k = (t / 1.6) % 1;
    for (let i = 0; i < n; i++) {
      const out = i >= left, risk = i >= left - 2 && step < 3, x = x0 + i * cell + Math.round((cell - 36) / 2), drop = out ? (i >= left + 2 ? 60 : Math.round(Math.min(1, k * 2.5) ** 2 * 60)) : 0;
      if (drop < 60) {
        ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w, 88); ctx.clip();
        plate(ctx, x, 40 + drop, 36, 40, { screws: false, ...(risk && !out && Math.floor(t * 6) % 2 ? { fill: C.red, shade: C.wine, light: C.pink } : {}) });
        ctx.drawImage(art.portrait(rider(i).id, 32), x + 2, 43 + drop);
        ctx.restore();
      }
      if (!out) small(`${i + 1}º`, x + 18, Math.min(94, h - 12), C.cream, 'center');
    }
    if (step < 3) { const lx = x0 + (left - 2) * cell; rect(ctx, lx - 1, 30, 4, 62, C.ink); rect(ctx, lx, 31, 2, 60, C.red); }
    const text = step < 3 ? `Restano in ${left}` : 'Vince chi resta';
    chip(ctx, w / 2 - 50, 8, 100, 16, C.ink, 2); small(text, w / 2, 12, C.yellow, 'center');
  },
  /** Le quattro prove della serata, che si accendono una dopo l'altra. */
  serata({ ctx, art, w, road, small }, t) {
    road('notte');
    const on = Math.floor(t / 1.2) % NIGHT.length, cell = Math.floor((w - 12) / NIGHT.length), face = (i, x, y) => ctx.drawImage(art.portrait(rider(i).id, 32), x, y);
    const draw = [
      (cx, y) => { checker(ctx, cx - 24, y + 8, 48, 32, 8, C.cream, C.ink); rect(ctx, cx - 27, y + 4, 3, 48, C.sand); },
      (cx, y) => { const s = Math.min(34, (cell >> 1) - 7); face(0, cx - s, y + 4); face(1, cx + s - 32, y + 16); rect(ctx, cx - 1, y + 2, 2, 50, C.red); },
      (cx, y) => { stamp(ctx, art.icon('razzo', 48), cx, y + 52); for (let i = 0; i < 40; i++) rect(ctx, cx - 21 + i, y + 7 + i, 4, 4, C.red); },
      (cx, y) => { const r = Math.min(31, Math.floor(cell / 2) - 13); teamMark(ctx, 0, cx - r - 3, y + 12, r); teamMark(ctx, 1, cx + 3, y + 12, r); },
    ];
    NIGHT.forEach((e, i) => {
      const x = 6 + i * cell + 3, sel = i === on, y = sel ? 14 : 18, pw = cell - 6;
      plate(ctx, x, y, pw, 86, { sel, screws: false });
      chip(ctx, x + 5, y + 5, pw - 10, 60, sel ? C.violet : C.night, 2);
      draw[i](Math.round(x + pw / 2), y + 7);
      small(e.name, x + pw / 2, y + 71, sel ? C.ink : C.cream, 'center');
    });
  },
  /** Una lezione di «Impara a guidare»: il riquadro coi tasti, che si premono, poi la derapata riuscita. */
  lezioni({ ctx, art, w, h, road, kart }, t) {
    road('giorno');
    const p = (t * 0.3) % 1, held = p > 0.3, done = p > 0.62, x = Math.round(w / 2), bend = held ? Math.min(1, (p - 0.3) * 6) : 0;
    kart({ char: rider(0).id, body: FREE_KARTS[0].id }, bend * -2.5, x + 78 - bend * 6, Math.min(112, h - 4), 1);
    board(ctx, x - 132, 18, 142, 62, { accent: C.yellow, alpha: 0.96 });
    art.text(ctx, 'Salta e derapa', x - 61, 27, { color: C.yellow, shadow: C.ink, align: 'center', font: 'big' });
    ['A', 'Spazio'].forEach((name, i) => { ctx.save(); ctx.translate(x - 113 + i * 34, 48 + (held ? 2 : 0)); ctx.scale(2, 2); keycap(ctx, art, name, 0, 0, held ? { color: C.yellow } : {}); ctx.restore(); });
    if (done) drawLettering(ctx, 'FATTO!', x + 80, 24, { align: 'center', h: 26, paint: 'green', border: 2, depth: 3 });
  },
  /** Due kart al fotofinish, visti di lato, coi bordi della pellicola. */
  moviola({ ctx, w, h, kart, small }, t) {
    const p = (t * 0.16) % 1, run = Math.round((p < 0.35 ? p * 1.6 : 0.56 + (p - 0.35) * 0.35) * (w + 40)) - 60, side = KART_ANGLES / 4, line = Math.round(w * 0.6);
    rect(ctx, 0, 0, w, h, '#58a8f0'); rect(ctx, 0, 34, w, 20, '#5cb848'); rect(ctx, 0, 54, w, h, '#6a6a7e');
    kerb(ctx, 0, 52, w, 5, 0); kerb(ctx, 0, h - 16, w, 6, 0);
    checker(ctx, line, 57, 20, h - 73, 5, C.ink, C.cream);
    kart({ char: rider(3).id, body: FREE_KARTS[1].id }, side, run + 22, 84, 1);
    kart({ char: rider(0).id, body: FREE_KARTS[0].id }, side, run - 14, 104, 1);
    for (const y of [0, h - 10]) { rect(ctx, 0, y, w, 10, C.ink); for (let x = -mod(t * 20, 14); x < w; x += 14) rect(ctx, Math.round(x), y + 3, 7, 4, C.cream); }
    chip(ctx, w - 82, 16, 74, 15, C.ink, 2); small('Fotofinish', w - 45, 20, C.yellow, 'center');
  },
  account({ ctx, art, w, road, small }, t) {
    road('giorno');
    const names = ['Giocatore 1', 'Giocatore 2', 'Giocatore 3'], sel = Math.floor(t / 1.2) % 3;
    names.forEach((name, i) => {
      const x = w / 2 - 183 + i * 124, on = i === sel, y = on ? 24 : 28;
      plate(ctx, x, y, 118, 70, { sel: on });
      ctx.drawImage(art.portrait(rider(i * 5 + 1).id, 32), x + 43, y + 8);
      small(name, x + 59, y + 46, on ? C.ink : C.cream, 'center');
      small(`${[7, 3, 9][i]} trofei`, x + 59, y + 57, on ? C.wine : C.lilac, 'center');
    });
  },
  /** Due schermi e il kart che passa dall'uno all'altro. */
  rete({ ctx, w, road, kart }, t) {
    road('notte');
    const a = Math.round(w / 2 - Math.min(160, w / 2 - 6)), b = w - a - 120, p = (t * 0.35) % 1;
    for (let x = a + 126; x < b - 2; x += 8) rect(ctx, x, 60, 4, 2, mod(Math.floor(t * 8) - Math.floor(x / 8), 6) === 0 ? C.yellow : C.lilac);
    [[a, 'giorno'], [b, 'tramonto']].forEach(([x, sky], i) => {
      chip(ctx, x - 1, 4, 122, 100, C.ink, 4); chip(ctx, x, 5, 120, 98, C.lilac, 4); rect(ctx, x + 50, 103, 20, 7, C.violet); rect(ctx, x + 34, 110, 52, 4, C.lilac);
      ctx.save(); ctx.beginPath(); ctx.rect(x + 6, 11, 108, 84); ctx.clip();
      ctx.translate(x + 60 - W / 2, 11 - 80); drawRoad(ctx, sky, t); ctx.translate(-(x + 60 - W / 2), 80 - 11);
      if (i) kart({ char: rider(4).id, body: FREE_KARTS[4].id }, 2, x + 84, 86, 1);
      const inX = i ? x - 40 + (p - 0.5) * 2 * 74 : x + 60 + p * 2 * 100;
      if (i ? p > 0.5 : p < 0.5) kart({ char: rider(0).id, body: FREE_KARTS[0].id }, 5, inX, 90, 1);
      ctx.restore();
    });
  },
  /** Un telefono che si inclina: il kart sterza dalla stessa parte, e allo scossone salta. */
  telefono({ ctx, w, road, kart }, t) {
    road('giorno');
    const PW = 132, PH = 74, lean = Math.sin(t * 1.6), hop = Math.max(0, Math.sin(((t % 4) - 3.2) * Math.PI / 0.7)) * ((t % 4) > 3.2 ? 1 : 0);
    phone ??= Object.assign(document.createElement('canvas'), { width: PW, height: PH });
    const g = phone.getContext('2d'); g.imageSmoothingEnabled = false; g.clearRect(0, 0, PW, PH);
    chip(g, 0, 0, PW, PH, C.ink, 6); chip(g, 1, 1, PW - 2, PH - 2, C.lilac, 6); rect(g, 10, 6, PW - 20, PH - 12, C.ink); rect(g, 4, PH / 2 - 5, 3, 10, C.violet);
    g.save(); g.beginPath(); g.rect(11, 7, PW - 22, PH - 14); g.clip(); g.translate(PW / 2 - W / 2, 7 - 92); drawRoad(g, 'tramonto', t); g.restore();
    // Inclinato a colonne intere: i pixel restano quadrati.
    const x = Math.round(w / 2 - PW / 2), y = Math.round(24 - hop * 8), col = 4;
    for (let i = 0; i < PW; i += col) ctx.drawImage(phone, i, 0, col, PH, x + i, y + Math.round(((i + col / 2) / PW - 0.5) * lean * 34), col, PH);
    kart({ char: rider(0).id, body: FREE_KARTS[0].id }, lean * 3, w / 2 + lean * 22, y + 62 + Math.round(lean * lean * 6 - hop * 10), 1);
  },
  kart({ w, road, kart }, t) {
    road('tramonto');
    const n = FREE_KARTS.length, cell = (w - 24) / n;
    FREE_KARTS.forEach((k, i) => kart({ char: rider(i).id, body: k.id }, t * 5 + i * 4, 12 + cell * (i + 0.5), i % 2 ? 108 : 90, 1));
  },
  piloti({ w, road, kart }, t) {
    road('giorno');
    const n = 6, cell = (w - 24) / n, turn = Math.floor(t / 4);
    for (let i = 0; i < n; i++) kart({ char: rider(i + turn * n).id, body: FREE_KARTS[i % FREE_KARTS.length].id }, 12 + Math.sin(t + i) * 4, 12 + cell * (i + 0.5), i % 2 ? 108 : 90, 1);
  },
  logo({ ctx, art, w, road }, t) {
    road('tramonto');
    const img = art.logo();
    ctx.drawImage(img, Math.round((w - img.width) / 2), Math.round(14 + Math.sin(t * 2) * 2));
  },
  /** La storia in quattro segni, che si accendono uno dopo l'altro: trofei, boss, chiave, finale. Sotto, chi la gioca. */
  storia({ ctx, art, w, h, road, kart }, t) {
    road('alba');
    const shown = Math.min(4, 1 + Math.floor((t % 6) / 0.7)), step = 66, y = 14, x0 = Math.round(w / 2 - step * 1.5);
    [['trofeo', C.yellow], ['boss'], ['chiave', C.orange], ['finale', '#ff9a4a']].forEach(([kind, color], i) => {
      const x = x0 + i * step, on = i < shown;
      if (i) arrow(ctx, x - 43, y + 15, 20, on ? C.yellow : C.plum);
      chip(ctx, x - 17, y - 1, 34, 34, C.ink, 4); chip(ctx, x - 16, y, 32, 32, on ? C.violet : C.night, 4);
      if (kind === 'boss') bossSign(ctx, art, x - 9, y + 7, on); else { ctx.save(); ctx.translate(x - 11, y + 5); ctx.scale(2, 2); prizeIcon(ctx, kind, 0, 0, { color, on }); ctx.restore(); }
    });
    kart({ char: rider(7).id, body: 'classico' }, 14 + Math.sin(t * 1.4) * 2, w / 2, h - 5, 0.8);
  },
  /** `premio:reliquia`: a sinistra ciò che si raccoglie, a destra che cosa si vince. Con più prove, una riga per ciascuna. */
  premio({ ctx, art, w, h, road }, t, ids) {
    road('tramonto');
    const list = ids.filter((id) => Object.hasOwn(GOALS, id)), step = (h - 8) / list.length, k = list.length > 1 ? 1 : 1.6, tall = Math.min(60, step - 4);
    list.forEach((id, n) => {
      const [things, prizes] = GOALS[id], cy = 4 + step * (n + 0.5), left = things.length ? w * 0.3 : 0;
      things.forEach((name, i) => {
        const img = art.toCanvas(art.entity(name, i * 0.7 + t)), s = tall / img.height, iw = Math.round(img.width * s), ih = Math.round(tall), hop = Math.round(Math.sin(t * 2.4 + i) * 2);
        ctx.drawImage(img, Math.round(left + (i - 1) * tall * 0.95 - iw / 2), Math.round(cy - ih / 2) + hop, iw, ih);
      });
      const x0 = things.length ? w * 0.8 : w / 2, gap = 17 * k * 1.4;
      if (things.length) arrow(ctx, Math.round(w * 0.58) - 11, Math.round(cy), 22, C.yellow);
      prizes.forEach(([kind, color], i) => {
        const s = 2 * k, size = Math.round(11 * s), x = Math.round(x0 + (i - (prizes.length - 1) / 2) * gap - size / 2), y = Math.round(cy - size / 2);
        ctx.save(); ctx.translate(x, y); ctx.scale(s, s); prizeIcon(ctx, kind, 0, 0, { color }); ctx.restore();
      });
    });
  },
  /** I quattro boss in fila sotto ai premi che si vincono. */
  giro({ ctx, w, road, kart }, t) {
    road('alba');
    const cell = (w - 16) / RIVALS.length;
    [['trofeo', C.yellow], ['reliquia', '#6ac8ff'], ['gettone', C.green], ['chiave', C.orange], ['gemma', '#a85cf0']].forEach(([kind, color], i) => {
      const x = Math.round(w / 2 + (i - 2) * 34), y = 8 + Math.round(Math.sin(t * 2.2 + i) * 2);
      chip(ctx, x - 10, y, 19, 19, C.ink, 3); prizeIcon(ctx, kind, x - 5, y + 5, { color });
    });
    RIVALS.forEach((r, i) => kart(rivalPlayer(r.id), 14 + Math.sin(t * 1.4 + i) * 2, 8 + cell * (i + 0.5), 112 - Math.abs(Math.sin(t * 3 + i)) * 3, 1));
  },
  /** Un kart si ferma davanti a un portale, l'anello si riempie e lui sparisce dentro girando. */
  portale({ ctx, art, w, road, kart }, t) {
    road('alba');
    const at = t % 3.6, cx = w / 2, my = 60, ring = Math.min(1, Math.max(0, (at - 1.1) / 1)), gone = Math.min(1, Math.max(0, (at - 2.1) / 0.9)), in_ = 1 - (1 - Math.min(1, at / 1)) ** 3;
    const gate = art.toCanvas(art.gate({ kind: 'pista', id: 'prato', theme: 'prato', color: '#8be05a', open: true }, t * (1 + ring * 2))), k = 100 / gate.height;
    ctx.drawImage(gate, Math.round(cx - (gate.width * k) / 2), 6, Math.round(gate.width * k), 100);
    for (let i = 0, n = 40; i < n * ring && gone < 0.8; i++) { const a = (i / n) * Math.PI * 2 - Math.PI / 2, r = 40 * (1 - gone * 0.8); rect(ctx, Math.round(cx + Math.cos(a) * r) - 1, Math.round(my + Math.sin(a) * r) - 1, 3, 3, C.white); }
    if (gone < 1) kart({ char: rider(7).id, body: 'classico' }, gone * KART_ANGLES * 1.5, cx, 142 - in_ * 28 - gone * 48, 1 - gone * 0.85);
  },
  garage({ ctx, art, w, h, road, kart, small }, t) {
    road('giorno');
    // Le pareti del box e la luce sopra al kart.
    rect(ctx, 0, 0, w, 10, C.ink); rect(ctx, 0, 0, 74, h, C.night); rect(ctx, w - 74, 0, 74, h, C.night); rect(ctx, 74, 0, 3, h, C.ink); rect(ctx, w - 77, 0, 3, h, C.ink);
    const n = Math.floor(t / 1.2) % LOOKS.length;
    kart({ char: rider(3).id, body: 'classico', ...LOOKS[n][1] }, 15 + Math.sin(t * 1.1) * 3, w / 2, 106, 1);
    LOOKS.forEach(([word], i) => { chip(ctx, 9, 18 + i * 20, 58, 16, C.ink, 2); chip(ctx, 10, 19 + i * 20, 56, 14, i === n ? C.yellow : C.plum, 2); small(word, 38, 22 + i * 20, i === n ? C.ink : C.lilac, 'center'); });
    for (let i = 0; i < 4; i++) stamp(ctx, art.icon('moneta', 24), w - 38 + (i % 2 ? 9 : -9), 100 - i * 17 + Math.round(Math.sin(t * 3 + i) * 1.5));
  },
  /** Le rarità viste da dietro, e uno shiny che si accende. */
  rarita({ ctx, w, road, kart, small }, t) {
    road('tramonto');
    const list = RARITIES.slice(1), n = list.length + 1, cell = (w - 16) / n;
    for (let i = 0; i < n; i++) {
      const x = 8 + cell * (i + 0.5), shiny = i === n - 1, r = list[i], name = shiny ? 'Shiny' : r.name;
      kart({ char: rider(shiny ? 5 : 0).id, body: 'classico', ...(shiny ? { shiny: Math.floor(t / 1.5) % 2 === 0 } : { rarity: i + 1 }) }, Math.sin(t * 0.9) * 2, x, 92, 1);
      const tw = Math.min(cell - 2, 68);
      chip(ctx, x - tw / 2, 104, tw, 14, C.ink, 2); small(name, x, 107, shiny ? SHINY_INK : r.color, 'center');
    }
  },
  /** Un passaporto aperto: a sinistra chi sei, a destra i timbri che arrivano. */
  passaporto({ ctx, art, w, road, small }, t) {
    road('alba');
    const x = w / 2 - 150, y = 8, page = 148;
    chip(ctx, x - 4, y - 3, page * 2 + 12, 110, C.ink, 4); chip(ctx, x - 3, y - 2, page * 2 + 10, 108, C.wine, 4);
    for (const px of [x, x + page + 4]) { chip(ctx, px, y, page, 104, C.sand, 3); chip(ctx, px, y, page, 102, C.cream, 3); }
    plate(ctx, x + 10, y + 10, 42, 42, { screws: false }); ctx.drawImage(art.portrait(rider(6).id, 32), x + 15, y + 14);
    art.text(ctx, rider(6).name, x + 62, y + 12, { color: C.ink, shadow: null, font: 'big' });
    small('Mai domo', x + 62, y + 30, C.wine); small('24 vittorie', x + 62, y + 42, C.violet);
    for (let i = 0; i < 4; i++) drawMedal(ctx, x + 14 + i * 32, y + 66, i + 1, true);
    small('Medaglie a tempo', x + page / 2, y + 86, C.violet, 'center');
    const feats = [['Equilibrista', C.blue], ['Fulmine', C.orange], ['En plein', C.red], ['Capofila', C.teal]], on = Math.min(4, Math.floor((t % 6) / 0.8));
    feats.forEach(([name, color], i) => {
      const cx = x + page + 41 + (i % 2) * 72, cy = y + 28 + (i >> 1) * 48, k = i < on ? 1 : i === on ? 1 + (1 - Math.min(1, ((t % 6) - i * 0.8) / 0.18)) * 0.4 : 0;
      const bw = Math.round(66 * (k || 1)), bh = Math.round(36 * (k || 1));
      if (!k) { board(ctx, cx - 33, cy - 18, 66, 36, { alpha: 0.12 }); return; }
      chip(ctx, cx - bw / 2, cy - bh / 2, bw, bh, color, 4); chip(ctx, cx - bw / 2 + 2, cy - bh / 2 + 2, bw - 4, bh - 4, C.cream, 3);
      small(name, cx, cy - 4, C.ink, 'center');
    });
  },
  /** Due kart che si parlano: il microfono di uno pulsa e le onde arrivano all'altro, che si allontana e il suono cala. */
  voce({ ctx, art, w, h, road, kart, small }, t) {
    road('giorno');
    const gap = Math.round(80 + Math.sin(t * 0.9) * 40), cx = Math.round(w / 2);
    kart({ char: rider(0).id, body: FREE_KARTS[0].id }, -4, cx - gap, 100, 1);
    kart({ char: rider(3).id, body: FREE_KARTS[1].id }, 4, cx + gap, 100, 1);
    // Onde sonore tra i due kart.
    const waves = 3, on = Math.floor(t * 4) % (waves + 1);
    for (let i = 0; i < waves; i++) {
      const r = 10 + i * 14, a = i < on ? 1 : 0.2;
      ctx.save(); ctx.globalAlpha = a;
      for (let d = -1; d <= 1; d += 2) {
        const ax = cx + d * r * 0.6, ay = 56;
        for (let dy = -r; dy <= r; dy += 2) { const dx = Math.round(Math.sqrt(Math.max(0, r * r - dy * dy)) * 0.4); rect(ctx, ax + d * dx, ay + dy, 2, 2, C.yellow); }
      }
      ctx.restore();
    }
    // Icona del microfono sopra al kart che parla.
    const mx = cx - gap - 3, my = 42, pulse = Math.sin(t * 6) > 0;
    rect(ctx, mx + 2, my, 3, 5, pulse ? C.green : C.cream); rect(ctx, mx + 1, my + 5, 5, 1, pulse ? C.green : C.cream); rect(ctx, mx + 3, my + 6, 1, 2, pulse ? C.green : C.cream);
  },
  ...FIGURES_HOWTO,
  ...FIGURES_OWN,
};

/** Disegni fatti di piste o di oggetti: se una versione futura ne nomina solo di nuovi, qui non c'è niente da disegnare. */
const isTrack = (id) => TRACKS.some((x) => x.id === id), KNOWN = { piste: isTrack, giri: isTrack, oggetti: (id) => Object.hasOwn(ITEMS, id) };
const drawable = (name, ids) => Object.hasOwn(FIGURES, name) && (!Object.hasOwn(KNOWN, name) || ids.some(KNOWN[name]));

/** Nomi che si possono scrivere in `figure`. */
export const FIGURE_NAMES = Object.freeze(Object.keys(FIGURES));

/** Disegna `figure` nel riquadro (x, y, w, h); `t` in secondi. */
export function drawFigure(ctx, art, figure, x, y, w, h, t) {
  const [name, list = ''] = String(figure).split(':'), ids = list.split(',').map((s) => s.trim());
  const g = {
    ctx, art, w, h,
    small: (s, tx, ty, color = C.cream, align = 'left') => art.text(ctx, s, tx, ty, { color, shadow: null, align, font: 'small' }),
    road(sky, at = t) { ctx.save(); ctx.translate(Math.round((w - W) / 2), HORIZON - 122); drawRoad(ctx, sky, at); ctx.restore(); },
    kart(who, angle, cx, by, scale = 1) { shadowBlob(ctx, cx, by, 40 * scale); drawKart(ctx, art, ride(art, who), angle, cx, by, scale); },
  };
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.translate(x, y);
  (drawable(name, ids) ? FIGURES[name] : FIGURES.logo)(g, t, ids);
  ctx.restore();
}
