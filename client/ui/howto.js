// «Come si gioca»: il manuale. Comandi, tecniche, oggetti, statistiche e modalità, una voce alla volta: a sinistra si sceglie, a destra si legge.
// Si apre dal menu, dalle opzioni e dalla pausa di gara. Contratto: docs/CONTRATTI.md, «Il manuale e i «?»».
import { C, W, board, chip, rect, plate, ease } from './kit.js';
import { drawVeil } from './scenery.js';
import { createFocus } from './focus.js';
import { keycap, capWidth } from './chrome.js';
import { drawPad, padAt, padCap, padWord, padInk, PAD_W } from './pad-art.js';
import { drawFigure } from './news-art.js';
import { drawRich, richLines } from './keys-text.js';
import { SCHOOL_NAME } from './school-text.js';
import { ITEM_PARTS, ITEM_TEXT, MODES_PARTS, MODES_TEXT, STATS_PARTS, STATS_TEXT, TECH, TECH_PARTS } from './howto-text.js';
import { ENTRIES_OWN, NAMES_OWN, PAGES_OWN } from './howto-own.js';
import { keyName, ACTIONS } from '../game/keymap.js';
import { ITEMS, ITEM_IDS } from '/shared/constants.js';
import { touchLayout } from '../game/touch.js';
import { drawControls } from './touch-overlay.js';

const PAD = { accel: 'A', brake: 'B', left: 'Stick ←', right: 'Stick →', drift: 'RB', item: 'LB', fwd: 'Stick dx ↑', back: 'Stick dx ↓', look: 'Y' };
/** Comandi del telefono, nell'ordine dei numeri sul disegno. */
const PHONE = [
  ['steer', 'Sterzo', ['Appoggia il pollice e trascina.']],
  ['drift', 'SALTO', ['Salta. Tenuto in curva, fa derapare.']],
  ['item', 'OGG', ['Tocca per usarlo, tieni per ripararti.', 'Trascina in su o in giù per lanciare.']],
  ['brake', 'FRENO', ['Frena, e da fermi va indietro.']],
  ['look', 'Guarda dietro', []],
  ['pause', 'Pausa', []],
];
const PHONE_NOTES = ['Il kart accelera da solo.', 'Turbo in partenza: tieni SALTO dal 2 al via.', 'Grandezza, lato e movimento: nelle Opzioni.', 'In LAN un pulsante per il microfono compare accanto alla pausa.'];
/** Richiami dello schema: pezzo, lato, riga, testi (in gara; nei menu). */
const CALLS = [
  ['LT', 'l', 0, 'Freno e retro'], ['LB', 'l', 1, 'Oggetto', 'tenuto: difesa'], ['LS', 'l', 2, 'Sterzo', 'su e giù: mira'], ['CROSS', 'l', 3, 'Come lo stick', 'e nei menu'],
  ['RT', 'r', 0, 'Accelera'], ['RB', 'r', 1, 'Salto e derapata'], ['Y', 'r', 2, 'Guarda dietro', 'menu: il «?»'], ['B', 'r', 3, 'Freno e retro', 'menu: indietro'], ['A', 'r', 4, 'Accelera', 'menu: conferma'],
];
/** Dal centro del pezzo al suo bordo, dove si attacca la linea. */
const REACH = { LT: 14, LB: 18, RT: 14, RB: 18, LS: 12, CROSS: 12, Y: 8, B: 8, A: 8 };

const TOP = 60, BOTTOM = 250;
/** L'elenco a sinistra: `cols` colonne di caselle `cw`×`ch`, tante righe quante ne stanno; il resto si scorre. */
const LIST = { x: 10, cols: 1, w: 126, cw: 118, ch: 16 }, GRID = { x: 10, cols: 6, w: 206, cw: 33, ch: 36 };
export const rowsIn = (L) => Math.floor((BOTTOM - TOP - 8) / L.ch);
/** Misure della scheda a destra, per chi scrive i testi: larghezza e righe, con la figura sopra o con l'icona. */
export const SHEET = Object.freeze({ text: { x: 140, w: 330, label: 70, lines: 7, pitch: 11, fig: 100 }, item: { x: 220, w: 250, lines: 9, pitch: 11 } });

const entries = (id, list) => [...list, ...(ENTRIES_OWN[id] || [])];
/** Le schede: `entries` ha le voci {id, name, figure, …testi}, `parts` i nomi dei loro testi. */
export const PAGES = [
  { id: 'keys', name: 'Comandi' },
  { id: 'tech', name: 'Tecniche', parts: TECH_PARTS, entries: entries('tech', TECH) },
  { id: 'items', name: 'Oggetti', parts: ITEM_PARTS, entries: ITEM_IDS.map((id) => ({ id, name: ITEMS[id].name, icon: id, ...ITEM_TEXT[id] })) },
  { id: 'stats', name: 'Pilota e kart', parts: STATS_PARTS, entries: entries('stats', STATS_TEXT) },
  { id: 'modes', name: 'Modalità', parts: MODES_PARTS, entries: entries('modes', MODES_TEXT) },
  ...PAGES_OWN,
].map((p) => ({ ...p, name: NAMES_OWN[p.id] ?? p.name }));
/** Il testo giusto per chi legge: col tocco o col gamepad certe cose si fanno in un altro modo. */
export const textOf = (input, e, id) => e[input.device]?.[id] || e[id];

/** `leave`: che cosa fare uscendo, se il manuale non è una schermata ma sta dentro a un'altra (la pausa). */
export function createHowto(app, { leave = null } = {}) {
  const { art, input, audio, chrome, scene } = app;
  const nav = createFocus({ input, audio });
  let t = 0, page = 0, from = 'main', at = 'tabs', view = 0, drag = null;   // `at`: dove si è; `view`: 0 tastiera, 1 gamepad, 2 telefono
  const sel = {}, top = {}, seen = {};     // per scheda: voce scelta, prima riga in vista, da quanto la si guarda
  const small = (ctx, s, x, y, color = C.cream, align = 'left') => art.text(ctx, s, x, y, { color, shadow: null, align, font: 'small' });
  const here = () => PAGES[page], layout = (p) => (p.entries[0].icon ? GRID : LIST);

  /** Porta in vista la voce scelta. */
  function reveal(p) {
    const L = layout(p), row = Math.floor(sel[p.id] / L.cols), rows = rowsIn(L), all = Math.ceil(p.entries.length / L.cols);
    top[p.id] = Math.max(0, Math.min(all - rows, Math.max(row - rows + 1, Math.min(row, top[p.id] || 0))));
  }
  function pick(i, quiet = false) {
    const p = here();
    if (i < 0 || i >= p.entries.length || i === sel[p.id]) return;
    sel[p.id] = i; seen[p.id] = 0; reveal(p);
    if (!quiet) audio.sfx('menuMove');
  }
  function turn(n) { page = (n + PAGES.length) % PAGES.length; at = 'tabs'; t = 0; drag = null; seen[here().id] = 0; audio.sfx('menuMove'); }
  function scroll(d) {
    const p = here(), L = layout(p), max = Math.max(0, Math.ceil(p.entries.length / L.cols) - rowsIn(L));
    if (!max) { pick(Math.min(p.entries.length - 1, Math.max(0, sel[p.id] + d))); return; }
    top[p.id] = Math.min(max, Math.max(0, top[p.id] + d));
  }
  function exit() { if (leave) leave(); else app.go(from, from === 'options' ? { sel: 'pad' } : undefined); }

  /** Dentro a una scheda: le frecce muovono tra le voci, e in cima si torna alla fila delle schede. */
  function inside(m) {
    if (here().id === 'keys') {
      if (m.up) { at = 'tabs'; audio.sfx('menuMove'); } else if (m.left) { view = (view + 2) % 3; audio.sfx('menuMove'); } else if (m.right || m.ok) { view = (view + 1) % 3; audio.sfx('menuMove'); }
      return;
    }
    const p = here(), { cols } = layout(p), i = sel[p.id], n = p.entries.length;
    if (m.up) { if (i < cols) { at = 'tabs'; audio.sfx('menuMove'); } else pick(i - cols); }
    else if (m.down) { if (Math.floor(i / cols) < Math.floor((n - 1) / cols)) pick(Math.min(n - 1, i + cols)); }
    else if (cols > 1 && m.left) pick(i - 1);
    else if (cols > 1 && m.right) pick(i + 1);
    else if (cols === 1 && (m.left || m.right)) turn(page + (m.right ? 1 : -1));
  }
  /** Le lezioni in pista stanno fuori dalle schede: sono da fare, non da leggere. Dalla pausa non ci sono, perché la gara andrebbe persa. */
  function learn() { audio.sfx('menuOk'); app.go('school', { from: 'howto' }); }

  // --- Comandi -------------------------------------------------------------------------------------------------------
  const VIEWS = [['kb', 'Tastiera'], ['gp', 'Gamepad'], ['tp', 'Telefono']];
  function keys(ctx) {
    const accent = [C.green, C.yellow, C.teal][view];
    board(ctx, 10, TOP, 460, 190, { accent });
    VIEWS.forEach(([id, name], i) => {
      const on = view === i, x = 118 + i * 82;
      nav.zone(`v:${id}`, x, 64, 78, 17, { chrome: true });
      plate(ctx, x, 65, 78, 14, { sel: on && at === 'in', screws: false, ...(on && at !== 'in' ? { fill: C.orange, light: C.cream, shade: C.wine } : {}) });
      small(ctx, name, x + 39, 67, on ? C.ink : C.cream, 'center');
    });
    if (view === 2) phone(ctx); else if (view === 1) gamepad(ctx); else commands(ctx);
  }
  function commands(ctx) {
    [['Azione', 22, 'left'], ['WASD', 214, 'center'], ['Frecce', 318, 'center'], ['Gamepad', 420, 'center']].forEach(([s, x, a], i) => small(ctx, s, x, 86, [C.lilac, C.orange, C.teal, C.yellow][i], a));
    ACTIONS.forEach((a, i) => {
      const y = 97 + i * 14;
      if (i % 2) rect(ctx, 14, y - 1, 452, 14, C.plum);
      small(ctx, a.name, 22, y + 2);
      for (let p = 0; p < 2; p++) {
        const names = input.keys[p][a.id].map(keyName), ws = names.map((n) => Math.max(11, Math.ceil(art.measure(n, { font: 'small' })) + 6));
        let x = Math.round(214 + p * 104 - (ws.reduce((s, v) => s + v + 3, -3)) / 2);
        names.forEach((n, k) => { keycap(ctx, art, n, x, y); x += ws[k] + 3; });
      }
      const cap = padCap(PAD[a.id], input.padKind), w = capWidth(art, cap);
      keycap(ctx, art, cap, Math.round(420 - w / 2), y, { color: C.yellow });
    });
    small(ctx, 'Da solo puoi usare tutte e due le colonne.', W / 2, 226, C.sand, 'center');
    small(ctx, 'P: pausa, F: schermo intero, H: il «?», O: impostazioni rapide, V: microfono.', W / 2, 238, C.sand, 'center');
  }
  /** Il gamepad al centro coi richiami ai lati; i pezzi si accendono mentre li si preme, così ci si può provare. */
  function gamepad(ctx) {
    const px = Math.round((W - PAD_W) / 2), py = 113, on = input.padState, line = C.lilac, kind = input.padKind, spots = padAt(kind);
    small(ctx, on ? on.name || 'Gamepad collegato' : 'Collega un gamepad e premi un pulsante', W / 2, 84, on ? C.green : C.lilac, 'center');
    // Le linee vanno sopra al guscio: devono toccare il pulsante di cui parlano.
    drawPad(ctx, art, px, py, on, kind);
    for (const [part, side, line0, a, b] of CALLS) {
      // I richiami seguono l'altezza dei pezzi: sul pad PlayStation la croce sta sopra allo stick.
      const row = kind === 'ps' && (part === 'LS' || part === 'CROSS') ? 5 - line0 : line0;
      const left = side === 'l', [ax, ay] = spots[part], x0 = px + ax + (left ? -1 : 1) * REACH[part], y0 = py + ay, ty = 90 + row * (left ? 28 : 25), edge = left ? 124 : W - 124, y1 = ty + 5;
      // Linea a gomito: dal testo in orizzontale, poi giù fino al pezzo.
      const knee = left ? Math.min(x0, edge + 10 + row * 4) : Math.max(x0, W - 134 - row * 4);
      rect(ctx, Math.min(edge, knee), y1, Math.abs(knee - edge) + 1, 1, line);
      rect(ctx, knee, Math.min(y1, y0), 1, Math.abs(y1 - y0) + 1, line);
      rect(ctx, Math.min(knee, x0), y0, Math.abs(x0 - knee) + 1, 1, line);
      const lit = on && (part === 'LS' ? Math.abs(on.x) + Math.abs(on.y) > 0.3 : part === 'CROSS' ? on.UP || on.DOWN || on.LEFT || on.RIGHT : on[part]);
      small(ctx, a, left ? edge - 5 : edge + 6, ty, lit ? C.yellow : padInk(part, kind) || C.cream, left ? 'right' : 'left');
      if (b) small(ctx, b, left ? edge - 5 : edge + 6, ty + 10, C.lilac, left ? 'right' : 'left');
    }
    [['Stick destro su e giù', 'lancia avanti o indietro'], ['Stick destro premuto', 'guarda dietro'], [padWord('X', kind), `come ${padCap('RB', kind)}; nei menu, impostazioni rapide`], [padCap('Start', kind), 'pausa'], [padCap('VIEW', kind), 'microfono']].forEach(([a, b], i) => {
      const x = i % 2 ? 268 : 24, y = 214 + (i >> 1) * 12;
      small(ctx, b, x + art.text(ctx, `${a}:`, x, y, { color: C.yellow, shadow: null, font: 'small' }) + 5, y);
    });
  }

  /** Il telefono di chi legge, coi comandi grandi e dal lato che ha scelto; i numeri rimandano all'elenco accanto. */
  function phone(ctx) {
    const w = 208, h = 96, x = 24, y = 92, area = { left: 0, top: 0, right: w, bottom: h, px: 390 / h }, spots = touchLayout(area, app.save.options.touch), ids = PHONE.map(([id]) => id);
    chip(ctx, x - 9, y - 6, w + 18, h + 12, C.ink, 5); chip(ctx, x - 8, y - 5, w + 16, h + 10, C.violet, 4);
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.translate(x, y);
    rect(ctx, 0, 0, w, 44, '#6fb7ea'); rect(ctx, 0, 44, w, h, '#4f9e4a');
    for (let r = 44; r < h; r++) { const half = 6 + (r - 44) * 1.7; rect(ctx, Math.round(w / 2 - half - 3), r, Math.round(half * 2 + 6), 1, (r >> 2) % 2 ? C.cream : C.red); rect(ctx, Math.round(w / 2 - half), r, Math.round(half * 2), 1, '#6f6a86'); }
    drawControls(ctx, art, spots, { label: (id) => String(ids.indexOf(id) + 1) });
    ctx.restore();
    PHONE_NOTES.forEach((s, i) => drawRich(ctx, art, richLines(art, input, s, 224), 16, 204 + i * 13, { pitch: 11 }));
    let ty = 88;
    PHONE.forEach(([, name, lines], i) => {
      chip(ctx, 252, ty - 1, 13, 12, C.cream, 2); small(ctx, String(i + 1), 258.5, ty + 1, C.ink, 'center');
      small(ctx, name, 272, ty + 1, C.yellow); lines.forEach((s, k) => small(ctx, s, 272, ty + 12 + k * 10, C.cream));
      ty += 16 + lines.length * 10;
    });
  }

  // --- Elenco e scheda -----------------------------------------------------------------------------------------------
  function list(ctx, p) {
    const L = layout(p), rows = rowsIn(L), first = top[p.id], cur = sel[p.id], all = Math.ceil(p.entries.length / L.cols);
    board(ctx, L.x, TOP, L.w, BOTTOM - TOP);
    p.entries.forEach((e, i) => {
      const row = Math.floor(i / L.cols) - first;
      if (row < 0 || row >= rows) return;
      const x = L.x + 4 + (i % L.cols) * L.cw, y = TOP + 4 + row * L.ch, on = i === cur;
      nav.zone(`e:${i}`, x, y, L.cw, L.ch, { chrome: true });
      if (e.icon) {
        const inn = Math.round((1 - ease.out((t - i * 0.01) / 0.2)) * 12);
        chip(ctx, x, y + 1 + inn, L.cw - 3, L.ch - 3, on ? (at === 'in' ? C.yellow : C.orange) : C.plum, 2);
        if (on) chip(ctx, x + 2, y + 3 + inn, L.cw - 7, L.ch - 7, C.night, 1);   // sul giallo una stella o un fulmine non si vedrebbero
        ctx.drawImage(art.icon(e.icon, 24), x + ((L.cw - 27) >> 1), y + ((L.ch - 25) >> 1) + inn, 24, 24);
      } else {
        if (on) chip(ctx, x, y, L.cw, L.ch, at === 'in' ? C.yellow : C.orange, 2);
        small(ctx, e.name, x + 6, y + 4, on ? C.ink : C.cream);
      }
    });
    if (all > rows) {
      const h = BOTTOM - TOP - 10, bar = Math.max(12, Math.round((h * rows) / all));
      rect(ctx, L.x + L.w - 3, TOP + 5, 2, h, C.violet); rect(ctx, L.x + L.w - 3, TOP + 5 + Math.round(((h - bar) * first) / (all - rows)), 2, bar, C.yellow);
    }
  }
  function sheet(ctx, p) {
    const e = p.entries[sel[p.id]], parts = p.parts.filter(([id]) => e[id]);
    if (e.icon) {
      const S = SHEET.item, x = S.x + 10;
      board(ctx, S.x, TOP, S.w, BOTTOM - TOP, { accent: C.yellow });
      ctx.drawImage(art.icon(e.icon, 24), x, TOP + 6, 24, 24);
      art.text(ctx, e.name, x + 32, TOP + 12, { color: C.white, shadow: C.plum, font: 'big' });
      let y = TOP + 36;
      for (const [id, label] of parts) {
        small(ctx, label, x, y, C.yellow);
        y = drawRich(ctx, art, richLines(art, input, textOf(input, e, id), S.w - 20), x, y + S.pitch, { pitch: S.pitch }) + 3;
      }
      return;
    }
    const S = SHEET.text, x = S.x + 10;
    const texts = parts.map(([id, label]) => [e[`${id}Name`] || label, richLines(art, input, textOf(input, e, id), S.w - 20 - S.label)]);
    board(ctx, S.x, TOP, S.w, BOTTOM - TOP, { accent: C.yellow });
    drawFigure(ctx, art, e.figure, S.x + 6, TOP + 5, S.w - 12, S.fig, seen[p.id]);
    let y = TOP + S.fig + 11;
    for (const [label, lines] of texts) {
      small(ctx, label, x, y, C.yellow);
      y = drawRich(ctx, art, lines, x + S.label, y, { pitch: S.pitch }) + 1;
    }
  }

  return {
    music: 'menu',
    /** Per le prove: dove si è. `deep`: le frecce muovono tra le voci e non tra le schede. */
    get deep() { return at === 'in'; }, get page() { return here().id; }, get entry() { return here().entries?.[sel[here().id]]?.id ?? null; },
    /** `page`: scheda da aprire ('pad' schema gamepad, 'touch' telefono); `entry`: voce da mostrare; `from`: schermata a cui tornare. */
    enter({ page: want = 'keys', entry = null, from: back = 'main' } = {}) {
      t = 0; from = back; at = entry ? 'in' : 'tabs'; drag = null;
      view = want === 'touch' ? 2 : want === 'pad' ? 1 : want === 'keys' && input.device === 'touch' ? 2 : want === 'keys' && input.device === 'pad' ? 1 : 0;
      page = Math.max(0, PAGES.findIndex((p) => p.id === (['pad', 'touch'].includes(want) ? 'keys' : want)));
      for (const p of PAGES) if (p.entries) { sel[p.id] = Math.max(0, p === here() ? p.entries.findIndex((e) => e.id === entry) : 0); top[p.id] = seen[p.id] = 0; reveal(p); }
      if (!leave) scene.set('giorno');
    },
    update(dt) {
      t += dt; seen[here().id] = (seen[here().id] || 0) + dt;
      const m = input.menu(), p = input.pointer(), has = !!here().entries;
      // Il dito, o il mouse tenuto, trascina l'elenco se non ci sta tutto.
      if (p.down && drag === null && has && p.y > TOP && p.x < 220) drag = p.y;
      else if (!p.down) drag = null;
      else if (drag !== null && has) { const L = layout(here()), d = Math.trunc((drag - p.y) / L.ch); if (d) { drag -= d * L.ch; if (here().entries.length > L.cols * rowsIn(L)) scroll(d); } }
      if (p.wheel && has) scroll(p.wheel);
      const ev = nav.update({ ...m, ok: false, up: false, down: false, left: false, right: false, back: m.back || (leave && m.pause) });
      if (ev?.type === 'back') { exit(); return; }
      if (ev?.type === 'ok') {
        const [kind, id] = ev.id.split(':');
        if (kind === 'p') { if (+id !== page) turn(+id); else at = 'tabs'; }
        else if (kind === 'v') { at = 'in'; view = id === 'tp' ? 2 : id === 'gp' ? 1 : 0; }
        else if (kind === 'e') { at = 'in'; pick(+id, true); }
        else if (kind === 'learn') learn();
        return;
      }
      if (at === 'in') { inside(m); return; }
      if (at === 'learn' && (m.ok || m.down)) { if (m.ok) learn(); else { at = 'tabs'; audio.sfx('menuMove'); } return; }
      if (m.up && !leave && at === 'tabs') { at = 'learn'; audio.sfx('menuMove'); return; }
      if (m.left || m.right) turn(page + (m.right ? 1 : -1));
      else if (m.down || m.ok) { at = 'in'; audio.sfx('menuMove'); }
    },
    draw(ctx) {
      scene.draw(ctx); drawVeil(ctx, 0.25);
      nav.begin();
      chrome.header(ctx, nav, 'Come si gioca', { accent: C.green, t, quick: false });
      if (!leave) {
        nav.zone('learn', W - 130, 8, 122, 19, { chrome: true });
        plate(ctx, W - 130, 9, 122, 17, { sel: at === 'learn', screws: false, ...(at === 'learn' ? {} : { fill: C.teal, light: C.cream, shade: '#167a78' }) });
        small(ctx, SCHOOL_NAME, W - 69, 13, C.ink, 'center');
      }
      const step = Math.floor(463 / PAGES.length), w = step - 3;
      PAGES.forEach(({ name }, i) => {
        const x = 10 + i * step, on = i === page;
        nav.zone(`p:${i}`, x, 34, w, 22, { chrome: true });
        plate(ctx, x, 36, w, 18, { sel: on && at === 'tabs', screws: false, ...(on && at !== 'tabs' ? { fill: C.orange, light: C.cream, shade: C.wine } : {}) });
        small(ctx, name, x + (w >> 1), 40, on ? C.ink : C.cream, 'center');
      });
      const p = here();
      if (p.entries) { list(ctx, p); sheet(ctx, p); } else keys(ctx);
      const back = ['back', leave ? 'Alla pausa' : 'Indietro'];
      chrome.footer(ctx, at === 'learn' ? [['ok', 'Inizia le lezioni'], ['move', 'Schede'], back] : at === 'tabs' ? [['side', 'Scheda'], ['move', 'Entra'], back] : p.entries ? [[layout(p) === GRID ? 'arrows' : 'move', 'Scegli'], ...(layout(p) === GRID ? [] : [['side', 'Scheda']]), back] : [['side', 'Dispositivo'], ['move', 'Schede'], back]);
      nav.end();
    },
  };
}
