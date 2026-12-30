// Pausa di una terra: elenco delle prove da cui si salta dritti alla partenza, cilindrata, volumi. E la scelta della prova davanti a un portale.
import { GIRO_CLASSES, LANDS } from '/shared/constants.js';
import { classText } from '/shared/giro/words.js';
import { C, W, H, rect, chip, board, checker, plate, ease, wrapText } from './kit.js';
import { drawVeil } from './scenery.js';
import { createFocus } from './focus.js';
import { turnVolume } from './quick.js';
import { createTouchPanel } from './touch-panel.js';
import { nameOf } from './track-art.js';
import { eventIcon, hopOf, prizeIcon, stateSign } from './prize-icons.js';
import { DOOR_COLORS, eventsOf } from '../game/land-guide.js';
import { PILOT } from './words-own.js';

const X = 140, BW = 200;
/** Il fondo di una casella: acceso se è nuova, appena più chiaro se resta da fare, viola se è fatta, scuro se è chiusa. */
const LOOK = { todo: { fill: '#8a2f5c', light: '#ff8f7a', shade: '#4c1840' }, left: { fill: '#5c3f8e', light: '#b9a6ea', shade: '#33235c' }, done: { fill: '#4a3a86' }, shut: { fill: '#2a2050', light: '#362a60' } };

export function createLandMenu(app) {
  const { art, input, audio, chrome, save } = app;
  const nav = createFocus({ input, audio }), small = { font: 'small', shadow: null };
  let open = false, page = 'main', guide = null, land = '', tab = '', gate = null, t = 0, shake = 0;

  const panel = createTouchPanel(app, { leave: () => go('main', 'tasti') });
  const go = (p, sel) => { page = p; t = 0; nav.sel = sel; input.flush(); };
  const hop = () => hopOf(t, save.options.calm, 1);
  const isEvent = (id) => typeof id === 'string' && id.includes(':');

  return {
    get open() { return open; }, get page() { return page; }, get gate() { return gate; }, get sel() { return nav.sel; },
    /** `gate`: si sceglie tra le prove di quel varco; senza, è la pausa. */
    show(o) { ({ guide, land } = o); gate = o.gate ?? null; tab = land; open = true; go(gate ? 'gate' : 'main', gate ? gate.gate.events.find((e) => e.open && !e.done)?.id ?? gate.gate.events.find((e) => e.open).id : 'resume'); },
    hide() { open = false; },
    refresh(g) { guide = g; },
    /** → { type: 'resume' | 'start' | 'cc' | 'rider' | 'quit', id? } o null */
    update(dt) {
      t += dt; shake = Math.max(0, shake - dt * 3);
      if (page === 'touch') { panel.update(); return null; }
      const m = input.menu();
      // Esc vale sia pausa sia indietro: qui vince indietro, così dall'elenco delle prove si torna alla pausa.
      if (m.pause && !m.back && t > 0.1) return { type: 'resume' };
      const ev = nav.update(m);
      if (!ev) return null;
      if (ev.type === 'back') { if (page === 'prove') { go('main', 'prove'); return null; } return { type: 'resume' }; }
      if (ev.type === 'ok' && isEvent(ev.id)) {
        if (guide.event(ev.id).open) return { type: 'start', id: ev.id };
        shake = 1; audio.sfx('menuBack');
        return null;
      }
      if (ev.type === 'ok' && ev.id.startsWith('land-')) { tab = ev.id.slice(5); nav.sel = firstOpen(tab); return null; }
      if (page !== 'main' || ev.type === 'move') return null;
      if (ev.id === 'cc') { const list = GIRO_CLASSES.map((c) => c.cc), n = list.length; return { type: 'cc', id: list[(list.indexOf(guide.cc) + (ev.type === 'left' ? n - 1 : 1)) % n] }; }
      if (turnVolume(app, ev, X + BW - 54)) return null;
      if (ev.id === 'tasti') { go('touch'); panel.enter(); return null; }
      if (ev.id === 'prove') { tab = land; go('prove', firstOpen(land)); return null; }
      return { type: ev.id };
    },
    draw(ctx) { drawVeil(ctx, 0.5); if (page === 'touch') { panel.draw(ctx); return; } nav.begin(); ({ main: drawMain, prove: drawProve, gate: drawGate })[page](ctx); nav.end(); },
  };

  /** La prossima cosa da fare: la prima prova aperta non ancora presa. */
  function firstOpen(id) {
    const e = eventsOf(id), all = [...e.tracks.map((x) => x[0]), ...e.others, ...e.tracks.flat(), ...e.hall].map(guide.event);
    return (all.find((x) => x.open && !x.done) ?? all.find((x) => x.open) ?? all[0]).id;
  }

  function drawMain(ctx) {
    const touch = input.device === 'touch', h = 34 + (touch ? 8 : 7) * 25, y = Math.round((H - h) / 2 - 4 - (1 - ease.out(t / 0.18)) * 20), lost = input.missing.length;
    board(ctx, X - 16, y, BW + 32, h, { accent: C.yellow, alpha: 1 });
    checker(ctx, X - 8, y + 8, 40, 12, 4, C.cream, C.ink); checker(ctx, X + BW - 32, y + 8, 40, 12, 4, C.cream, C.ink);
    art.text(ctx, 'Pausa', W / 2, y + 8, { color: C.yellow, shadow: null, align: 'center', font: 'big' });
    let ry = y + 30;
    const next = () => { const v = ry; ry += 25; return v; };
    chrome.button(ctx, nav, 'resume', 'Riprendi', X, next(), BW, 21);
    chrome.button(ctx, nav, 'prove', 'Vai a una prova', X, next(), BW, 21);
    chrome.button(ctx, nav, 'rider', `Cambia ${PILOT.toLowerCase()} e kart`, X, next(), BW, 21);
    chrome.row(ctx, nav, 'cc', 'Cilindrata', `${guide.cc}cc`, X, next(), BW);
    chrome.row(ctx, nav, 'music', 'Musica', '', X, next(), BW, { slide: save.options.music });
    chrome.row(ctx, nav, 'sfx', 'Effetti', '', X, next(), BW, { slide: save.options.sfx });
    if (touch) chrome.button(ctx, nav, 'tasti', 'Comandi del telefono', X, next(), BW, 21);
    chrome.button(ctx, nav, 'quit', 'Esci dall\'Avventura', X, next(), BW, 21);
    const note = lost ? 'Gamepad scollegato: ricollegalo, oppure continua con la tastiera' : nav.sel === 'cc' ? `${classText(guide.cc)}. I premi sono gli stessi a ogni cilindrata.` : '';
    if (note) { const w = Math.ceil(art.measure(note, small)) + 16; chip(ctx, (W - w) / 2, 4, w, 15, C.ink, 2); art.text(ctx, note, W / 2, 8, { ...small, color: lost ? C.orange : C.cream, align: 'center' }); }
    chrome.footer(ctx, [['move', 'Scegli'], ['side', 'Cambia'], ['ok', 'Conferma'], ['back', 'Riprendi']]);
  }

  /** Casella di una prova: il simbolo del premio, chiaro se è da prendere e a colori se c'è, col segno dello stato accanto; solo il lucchetto se è chiusa. */
  function cell(ctx, id, x, y, w, h, label = '') {
    const e = guide.event(id), sel = nav.zone(id, x, y, w, h), dx = sel ? Math.sin(shake * 30) * shake * 4 : 0;
    plate(ctx, x + dx, y, w, h, { sel, off: !e.open, screws: false, ...(!sel && LOOK[e.state]) });
    const cx = label ? x + 8 : Math.round(x + (w - (e.open ? 21 : 9)) / 2), cy = y + Math.round((h - 11) / 2);
    if (sel) chip(ctx, cx + dx - 3, cy - 3, e.open && !label ? 28 : 15, 15, C.night, 2);
    if (e.open) eventIcon(ctx, e, cx + dx, cy); else prizeIcon(ctx, 'lucchetto', cx + dx, cy, { color: '#8a83a8' });
    if (e.open) stateSign(ctx, e.state, (label ? x + w - 9 : cx + 16) + dx, cy + 4, { hop: hop(), small: label && w < 100 });
    if (e.kind === 'gemma') rect(ctx, x + dx + 6, y + h - 5, w - 12, 2, e.color);   // quattro lucchetti uguali: il colore dice quale coppa è
    if (label) art.text(ctx, label, x + 22 + dx, y + Math.round(h / 2) - 5, { ...small, color: sel ? C.ink : e.open ? C.cream : C.grey });
    return sel;
  }

  function drawProve(ctx) {
    const { tracks, others, hall } = eventsOf(tab), accent = DOOR_COLORS[tab];
    chrome.header(ctx, nav, 'Prove', { help: 'prove', accent, t, sub: `Avventura ${guide.percent}%` });
    LANDS.forEach((l, i) => {
      const x = 12 + i * 154, sel = nav.zone(`land-${l.id}`, x, 34, 148, 18), on = l.id === tab, d = guide.door(l.id);
      plate(ctx, x, 34, 148, 17, { sel, screws: false, ...(on && !sel ? { fill: DOOR_COLORS[l.id], light: C.cream, shade: C.ink } : {}) });
      art.text(ctx, d.title, x + 74, 38, { ...small, color: sel || on ? C.ink : d.open ? C.cream : C.grey, align: 'center' });
      if (d.state !== 'done') stateSign(ctx, d.state, x + 138, 42, { small: true, hop: hop() });   // un mondo chiuso, o dove resta qualcosa
    });
    const y0 = 60, step = 26;
    tracks.forEach((row, i) => {
      const y = y0 + i * step;
      board(ctx, 12, y, 272, 23, { alpha: 0.95 });
      art.text(ctx, nameOf(row[0].split(':')[1]), 22, y + 7, { ...small, color: C.cream });
      row.forEach((id, j) => cell(ctx, id, 150 + j * 44, y + 2, 40, 18));
    });
    others.forEach((id, i) => cell(ctx, id, 296, y0 + 2 + i * step, 172, 18, guide.event(id).title));
    if (hall.length) {
      hall.slice(0, 4).forEach((id, i) => cell(ctx, id, 296 + i * 44, y0 + 2 + 2 * step, 40, 18));
      hall.slice(4).forEach((id, i) => cell(ctx, id, 296 + i * 96, y0 + 2 + 3 * step, i ? 76 : 92, 18, guide.event(id).label));
    }
    // Che cos'è la casella scelta, e perché è chiusa.
    const y = 168, sel = isEvent(nav.sel) ? guide.event(nav.sel) : null;
    board(ctx, 12, y, 456, 82, { accent: sel ? sel.color : accent, alpha: 0.96 });
    if (sel) describe(ctx, sel, 24, y + 10, 432);
    else { const d = guide.door(nav.sel?.slice(5) ?? tab); art.text(ctx, d.title, 24, y + 10, { color: C.white, shadow: C.plum, font: 'big' }); art.text(ctx, d.open ? 'Questo mondo è aperto' : d.why, 24, y + 30, { ...small, color: d.open ? C.cream : C.orange }); }
    // Che cosa dicono i segni.
    let lx = 458;
    for (const [state, word] of [['shut', 'chiusa'], ['done', 'fatta'], ['part', 'in parte'], ['left', 'da fare'], ['todo', 'nuova']]) {
      lx -= Math.ceil(art.measure(word, small)); art.text(ctx, word, lx, y + 67, { ...small, color: C.sand });
      stateSign(ctx, state, lx - 8, y + 71, { small: true });
      lx -= 24;
    }
    chrome.footer(ctx, [['arrows', 'Scegli'], ['ok', 'Parti'], ['back', 'Indietro']]);
  }

  function describe(ctx, e, x, y, w) {
    if (e.open) eventIcon(ctx, e, x, y + 2); else prizeIcon(ctx, 'lucchetto', x, y + 2, { color: C.lilac });
    const tw = art.text(ctx, e.title, x + 15, y, { color: C.white, shadow: C.plum, font: 'big' });
    const lw = e.label && e.label !== e.title ? art.text(ctx, e.label, x + 15 + tw + 10, y + 4, { ...small, color: e.color }) + 10 : 0;
    if (e.open) stateSign(ctx, e.state, x + 15 + tw + lw + 12, y + 7, { hop: hop() });
    let ly = y + 20;
    for (const l of wrapText(art, e.goal, w, small)) { art.text(ctx, l, x, ly, { ...small, color: C.cream }); ly += 11; }
    art.text(ctx, `Premio: ${e.prize}`, x, ly, { ...small, color: C.lilac });
    art.text(ctx, e.open ? (e.done ? e.status : 'Aperta: si parte subito da qui') : e.why, x, ly + 14, { ...small, color: e.open ? (e.done ? C.yellow : C.green) : C.orange });
  }

  function drawGate(ctx) {
    const list = gate.gate.events, h = 40 + list.length * 40, w = 320, x = (W - w) / 2, y = Math.round((H - h) / 2 - 6 - (1 - ease.out(t / 0.18)) * 20);
    board(ctx, x, y, w, h, { accent: gate.color, alpha: 1 });
    art.text(ctx, gate.name, W / 2, y + 10, { color: C.white, shadow: C.plum, align: 'center', font: 'big' });
    list.forEach((e, i) => {
      const ry = y + 32 + i * 40, sel = nav.zone(e.id, x + 12, ry, w - 24, 35), dx = sel ? Math.sin(shake * 30) * shake * 4 : 0;
      plate(ctx, x + 12 + dx, ry, w - 24, 34, { sel, off: !e.open, ...(!sel && LOOK[e.state]) });
      if (sel) chip(ctx, x + 20 + dx, ry + 7, 17, 17, C.night, 2);
      if (e.open) eventIcon(ctx, e, x + 24 + dx, ry + 11); else prizeIcon(ctx, 'lucchetto', x + 24 + dx, ry + 11, { color: C.lilac });
      art.text(ctx, e.label, x + 42 + dx, ry + 6, { ...small, color: sel ? C.ink : e.open ? C.white : C.grey });
      art.text(ctx, e.open ? e.goal : e.why, x + 42 + dx, ry + 18, { ...small, color: sel ? C.wine : e.open ? C.sand : C.orange });
      if (e.done) { const s = e.mark, sw = Math.ceil(art.measure(s, small)); art.text(ctx, s, x + w - 37 - sw + dx, ry + 6, { ...small, color: sel ? C.wine : C.yellow }); }
      if (e.open) stateSign(ctx, e.state, x + w - 27 + dx, ry + 10, { hop: hop() });
    });
    chrome.footer(ctx, [['move', 'Scegli'], ['ok', 'Parti'], ['back', 'Torna a guidare']]);
  }
}
