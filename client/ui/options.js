// Opzioni e rimappatura dei tasti.
import { C, W, plate, board, ease } from './kit.js';
import { drawVeil } from './scenery.js';
import { createFocus } from './focus.js';
import { sliderFromPointer, keycap } from './chrome.js';
import { padWord } from './pad-art.js';
import { ACTIONS, RESERVED, assignKey, keyName } from '../game/keymap.js';

const SCALES = [['auto', 'Automatica'], ['intera', 'Pixel perfetti'], ['piena', 'Tutto schermo']];
const cycle = (list, v, d) => list[(list.findIndex((e) => e[0] === v) + d + list.length) % list.length][0];
const label = (list, v) => list.find((e) => e[0] === v)?.[1] || '';

export function createOptions(app) {
  const { art, input, audio, chrome, scene, save } = app;
  const nav = createFocus({ input, audio });
  const X = [10, 244], BW = 226;
  let t = 0, page = 'main', confirmWipe = 0, waiting = null, note = '';

  function change(id, d, ev) {
    const o = save.options;
    if (id === 'music' || id === 'sfx') {
      o[id] = ev.px !== undefined ? sliderFromPointer(ev, X[0] + BW - 54) : Math.min(1, Math.max(0, Math.round((o[id] + d * 0.1) * 10) / 10));
      if (id === 'sfx') audio.sfx('menuOk');
    } else if (id === 'scale') o.scale = cycle(SCALES, o.scale, d);
    else if (id === 'full') return app.toggleFullscreen();
    else o[id] = !o[id];
    app.applyOptions(); save.persist();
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
    chrome.header(ctx, nav, 'Opzioni', { accent: C.lilac, t });
    const o = save.options, yes = (b) => (b ? 'Sì' : 'No'), slideIn = Math.round((1 - ease.out(t / 0.25)) * 240);
    const col = (i, rows) => rows.forEach((r, k) => chrome.row(ctx, nav, r[0], r[1], r[2], X[i] + (i ? slideIn : -slideIn), 58 + k * 27, BW, { h: 22, ...(r[3] || {}) }));
    art.text(ctx, 'Suono e schermo', X[0] + 4 - slideIn, 42, { color: C.yellow, shadow: C.ink, font: 'small' });
    art.text(ctx, 'Comandi e gioco', X[1] + 4 + slideIn, 42, { color: C.yellow, shadow: C.ink, font: 'small' });
    // Sinistra e destra cambiano i valori: alla seconda colonna si arriva scendendo.
    col(0, [
      ['music', 'Musica', '', { slide: o.music }], ['sfx', 'Effetti', '', { slide: o.sfx }],
      ['full', 'Schermo intero', yes(!!document.fullscreenElement)], ['scale', 'Dimensione', label(SCALES, o.scale)],
      ['crt', 'Linee da sala giochi', yes(o.crt), { valueW: 60, to: { down: 'calm' } }],
    ]);
    col(1, [
      ['calm', 'Meno scosse e lampi', yes(o.calm), { valueW: 60, to: { up: 'crt' } }], ['ghost', 'Fantasma nelle prove', yes(o.ghost), { valueW: 60 }],
    ]);
    chrome.button(ctx, nav, 'keys', 'Cambia i tasti della tastiera', X[1] + slideIn, 58 + 2 * 27, BW, 22);
    chrome.button(ctx, nav, 'pad', 'Comandi del gamepad', X[1] + slideIn, 58 + 3 * 27, BW, 22, { to: { down: 'wipe' } });
    chrome.button(ctx, nav, 'wipe', confirmWipe > 0 ? 'Sicuro? Premi di nuovo' : 'Cancella record e trofei', 130, 200, 220, 20, { to: { up: 'pad' }, ...(confirmWipe > 0 ? { color: C.red } : {}) });
    const pads = [0, 1, 2, 3].map((i) => input.padName(i)).filter(Boolean);
    art.text(ctx, pads.length ? `Collegati: ${pads.join(', ')}` : 'Nessun gamepad: premi un suo tasto per attivarlo', W / 2, 232, { color: C.cream, shadow: C.ink, align: 'center', font: 'small' });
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
      const ev = nav.update();
      if (!ev) return;
      if (ev.type === 'back') { if (page === 'keys') { page = 'main'; note = ''; nav.sel = 'keys'; } else app.go('main'); return; }
      if (ev.type === 'left' || ev.type === 'right') return change(ev.id, ev.type === 'left' ? -1 : 1, ev);
      if (ev.type !== 'ok') return;
      if (ev.id === 'pad') app.go('howto', { page: 'pad', from: 'options' });
      else if (ev.id === 'keys') { page = 'keys'; nav.sel = 'k:0:accel'; }
      else if (ev.id === 'wipe') { if (confirmWipe > 0) { save.clearProgress(); confirmWipe = 0; app.toast('Record e trofei cancellati'); } else confirmWipe = 3; }
      else if (ev.id === 'reset') { save.options.keys = [null, null]; app.applyOptions(); save.persist(); app.toast('Tasti ripristinati'); }
      else if (ev.id.startsWith('k:')) { const [, p, a] = ev.id.split(':'); startCapture(+p, a); }
    },
    draw(ctx) {
      scene.draw(ctx); drawVeil(ctx, 0.25);
      nav.begin();
      if (page === 'keys') drawKeys(ctx); else drawMain(ctx);
      nav.end();
    },
  };
}
