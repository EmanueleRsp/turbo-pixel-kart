// Opzioni e rimappatura dei tasti. Col tocco le righe sono più alte e al posto dei tasti ci sono i comandi del telefono (touch-panel.js).
import { C, W, plate, board, ease } from './kit.js';
import { drawVeil } from './scenery.js';
import { createFocus } from './focus.js';
import { keycap } from './chrome.js';
import { VOLUMES, turnVolume } from './quick.js';
import { padWord } from './pad-art.js';
import { ACTIONS, RESERVED, assignKey, keyName } from '../game/keymap.js';
import { createTouchPanel } from './touch-panel.js';

const SCALES = [['auto', 'Automatica'], ['intera', 'Pixel perfetti'], ['piena', 'Tutto schermo']];
const cycle = (list, v, d) => list[(list.findIndex((e) => e[0] === v) + d + list.length) % list.length][0];
const label = (list, v) => list.find((e) => e[0] === v)?.[1] || '';

export function createOptions(app) {
  const { art, input, audio, chrome, scene, save } = app;
  const nav = createFocus({ input, audio });
  const isTouch = () => input.device === 'touch', panel = createTouchPanel(app, { leave: () => { page = 'main'; nav.sel = 'tasti'; }, manual: () => app.go('howto', { page: 'touch', from: 'options' }) });
  // I tempi sono del computer, i trofei di chi gioca: in più d'uno si dice di chi.
  const wipeLabel = () => (save.accounts.length > 1 ? `Cancella i tempi di tutti e i trofei di ${save.active.name}` : 'Cancella record e trofei');
  const X = [10, 244], BW = 226;
  let t = 0, page = 'main', confirmWipe = 0, waiting = null, note = '';

  function change(id, d, ev) {
    const o = save.options;
    if (turnVolume(app, ev, X[id === 'voice' ? 1 : 0] + BW - 54)) return;
    if (id === 'scale') o.scale = cycle(SCALES, o.scale, d);
    else if (id === 'full') return app.toggleFullscreen();
    else o[id] = !o[id];
    app.applyOptions(); save.persist();
    // Chi la accende la sente subito: così sa se il suo gamepad o il telefono la fa.
    if (id === 'rumble' && o.rumble) input.rumble(0, { strong: 0.5, weak: 0.7, ms: 260 });
  }

  function startCapture(player, action) {
    waiting = { player, action, since: t };
    note = '';
    input.captureKey((code) => {
      const w = waiting; waiting = null;
      input.flush();
      if (code === 'Escape') return;
      if (RESERVED.includes(code)) { note = `${keyName(code)} serve al gioco: scegline un altro`; audio.sfx('menuBack'); return; }
      save.options.keys = assignKey(save.options.keys, w.player, w.action, code);
      app.applyOptions(); save.persist(); audio.sfx('menuOk');
    });
  }

  function drawMain(ctx) {
    chrome.header(ctx, nav, 'Opzioni', { accent: C.lilac, t, quick: false });
    const o = save.options, yes = (b) => (b ? 'Sì' : 'No'), slideIn = Math.round((1 - ease.out(t / 0.25)) * 240), touch = isTouch();
    // Col tocco le righe si allargano fin dove si può, e la scritta sui gamepad lascia il posto.
    const h = touch ? 23 : 19, step = touch ? 26 : 21, rowY = (k) => 55 + k * step, small = { valueW: 60 };
    const col = (i, rows) => rows.forEach((r, k) => chrome.row(ctx, nav, r[0], r[1], r[2], X[i] + (i ? slideIn : -slideIn), rowY(k), BW, { h, ...(r[3] || {}) }));
    art.text(ctx, 'Audio e video', X[0] + 4 - slideIn, 42, { color: C.yellow, shadow: C.ink, font: 'small' });
    art.text(ctx, 'Comandi e gioco', X[1] + 4 + slideIn, 42, { color: C.yellow, shadow: C.ink, font: 'small' });
    // Sinistra e destra cambiano i valori: alla seconda colonna si arriva scendendo.
    col(0, [
      ['music', VOLUMES.music, '', { slide: o.music }], ['sfx', VOLUMES.sfx, '', { slide: o.sfx }],
      ['full', 'Schermo intero', yes(!!document.fullscreenElement)], ['scale', 'Dimensione', label(SCALES, o.scale)],
      ['crt', 'Linee di scansione', yes(o.crt), small], ['calm', 'Riduci scosse e lampi', yes(o.calm), { ...small, to: { down: 'voice' } }],
    ]);
    col(1, [
      ['voice', VOLUMES.voice, '', { slide: o.voice, to: { up: 'calm' } }],
      ['replay', 'Replay finale', yes(o.replay), small], ['rumble', touch ? 'Vibrazione' : 'Vibrazione del gamepad', yes(o.rumble), small],
      ['ghost', 'Fantasma in prova a tempo', yes(o.ghost), small], ['power', 'Oggetti potenziati', yes(o.power), small], ['parties', 'Decorazioni stagionali', yes(o.parties), small],
    ]);
    if (touch) chrome.button(ctx, nav, 'tasti', 'Comandi del telefono', X[1] + slideIn, rowY(6), BW, h, { to: { down: 'wipe' } });
    else {
      chrome.button(ctx, nav, 'keys', 'Comandi della tastiera', X[1] + slideIn, rowY(6), BW, h);
      chrome.button(ctx, nav, 'pad', 'Comandi del gamepad', X[1] + slideIn, rowY(7), BW, h, { to: { down: 'wipe' } });
    }
    chrome.button(ctx, nav, 'wipe', confirmWipe > 0 ? 'Premi di nuovo per confermare' : wipeLabel(), 90, touch ? 237 : 224, 300, touch ? 24 : 20, { to: { up: touch ? 'tasti' : 'pad' }, ...(confirmWipe > 0 ? { color: C.red } : {}) });
    if (!touch) {
      const pads = [0, 1, 2, 3].map((i) => input.padName(i)).filter(Boolean);
      art.text(ctx, pads.length ? `Collegati: ${pads.join(', ')}` : 'Nessun gamepad: collegane uno e premi un suo tasto', W / 2, 247, { color: C.cream, shadow: C.ink, align: 'center', font: 'small' });
    }
    chrome.footer(ctx, [['arrows', 'Scegli e cambia'], ['ok', 'Conferma'], ['back', 'Indietro']]);
  }

  function drawKeys(ctx) {
    chrome.header(ctx, nav, 'Tasti', { accent: C.lilac, t });
    board(ctx, 8, 32, W - 16, 188, { accent: C.lilac });
    for (let p = 0; p < 2; p++) art.text(ctx, p ? 'Tastiera, frecce' : 'Tastiera, WASD', 250 + p * 124, 38, { color: p ? C.teal : C.orange, shadow: null, align: 'center', font: 'small' });
    ACTIONS.forEach((a, i) => {
      const y = 50 + i * 18;
      art.text(ctx, a.name, 20, y + 4, { color: C.cream, shadow: null, font: 'small' });
      for (let p = 0; p < 2; p++) {
        const id = `k:${p}:${a.id}`, x = 194 + p * 124, on = nav.zone(id, x, y, 112, 17), wait = waiting?.player === p && waiting.action === a.id;
        plate(ctx, x, y, 112, 15, { sel: on, screws: false });
        if (wait) art.text(ctx, Math.floor(t * 3) % 2 ? 'premi…' : '', x + 56, y + 3, { color: C.wine, shadow: null, align: 'center', font: 'small' });
        else {
          const names = input.keys[p][a.id].map(keyName), ws = names.map((n) => Math.max(11, Math.ceil(art.measure(n, { font: 'small' })) + 6)), total = ws.reduce((s, v) => s + v + 3, -3);
          let kx = Math.round(x + 56 - total / 2);
          if (!names.length) art.text(ctx, 'nessuno', x + 56, y + 3, { color: on ? C.wine : C.pink, shadow: null, align: 'center', font: 'small' });
          names.forEach((n, k) => { keycap(ctx, art, n, kx, y + 1); kx += ws[k] + 3; });
        }
      }
    });
    chrome.button(ctx, nav, 'reset', 'Ripristina i tasti', 130, 225, 220, 19);
    if (note) art.text(ctx, note, W / 2, 213, { color: C.yellow, shadow: C.ink, align: 'center', font: 'small' });
    chrome.footer(ctx, [['arrows', 'Scegli'], ['ok', 'Cambia tasto'], ['back', 'Indietro']]);
    if (waiting) {
      drawVeil(ctx, 0.3);
      board(ctx, 110, 104, 260, 54, { accent: C.yellow, alpha: 1 });
      const a = ACTIONS.find((e) => e.id === waiting.action);
      art.text(ctx, `${a.name}, tastiera ${waiting.player ? 'frecce' : 'WASD'}`, W / 2, 116, { color: C.yellow, shadow: null, align: 'center', font: 'small' });
      art.text(ctx, input.device === 'pad' ? `Premi un tasto della tastiera (${padWord('B', input.padKind)} annulla)` : 'Premi il nuovo tasto (Esc annulla)', W / 2, 134, { color: C.cream, shadow: null, align: 'center', font: 'small' });
    }
  }

  return {
    music: 'menu',
    enter({ sel = 'music' } = {}) { t = 0; page = 'main'; confirmWipe = 0; note = ''; waiting = null; nav.sel = sel; scene.set('giorno'); },
    leave() { input.cancelCapture(); waiting = null; },
    onBlur() { input.cancelCapture(); waiting = null; },
    update(dt) {
      t += dt; confirmWipe = Math.max(0, confirmWipe - dt);
      if (waiting) { const p = input.pointer(); if (p.pressed || p.right || input.menu().back) { input.cancelCapture(); waiting = null; } return; }
      if (page === 'touch') return panel.update();
      const ev = nav.update();
      if (!ev) return;
      if (ev.type === 'back') { if (page === 'keys') { page = 'main'; note = ''; nav.sel = 'keys'; } else app.go('main'); return; }
      if (ev.type === 'left' || ev.type === 'right') return change(ev.id, ev.type === 'left' ? -1 : 1, ev);
      if (ev.type !== 'ok') return;
      if (ev.id === 'pad') app.go('howto', { page: 'pad', from: 'options' });
      else if (ev.id === 'tasti') { page = 'touch'; panel.enter(); }
      else if (ev.id === 'keys') { page = 'keys'; nav.sel = 'k:0:accel'; }
      else if (ev.id === 'wipe') { if (confirmWipe > 0) { save.clearProgress(); confirmWipe = 0; app.toast('Record e trofei cancellati'); } else confirmWipe = 3; }
      else if (ev.id === 'reset') { save.options.keys = [null, null]; app.applyOptions(); save.persist(); app.toast('Tasti ripristinati'); }
      else if (ev.id.startsWith('k:')) { const [, p, a] = ev.id.split(':'); startCapture(+p, a); }
    },
    draw(ctx) {
      scene.draw(ctx); drawVeil(ctx, 0.25);
      if (page === 'touch') return panel.draw(ctx);
      nav.begin();
      if (page === 'keys') drawKeys(ctx); else drawMain(ctx);
      nav.end();
    },
  };
}
