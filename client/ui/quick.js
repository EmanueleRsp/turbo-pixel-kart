// L'ingranaggio delle schermate: volumi e poco altro in una finestra, senza lasciare dove si è (in una lobby vorrebbe dire uscirne).
// Funziona come il «?» di help.js: un pulsante nella testata, un tasto (O) e un pulsante del gamepad (X). In gara gli stessi volumi stanno nella pausa.
import { C, W, H, board, fitText } from './kit.js';
import { createFocus } from './focus.js';
import { drawVeil } from './scenery.js';
import { sliderFromPointer } from './chrome.js';

export const VOLUMES = Object.freeze({ music: 'Musica', sfx: 'Effetti', voice: 'Chat vocale' });
/** Muove un volume di un decimo, o lo porta dov'è il puntatore. `mid`: il centro della barra. → false se `ev` non riguarda un volume. */
export function turnVolume(app, ev, mid) {
  if (!Object.hasOwn(VOLUMES, ev.id) || ev.type === 'move') return false;      // passarci sopra non lo cambia
  const o = app.save.options;
  o[ev.id] = ev.px !== undefined ? sliderFromPointer(ev, mid) : Math.min(1, Math.max(0, Math.round((o[ev.id] + (ev.type === 'left' ? -0.1 : 0.1)) * 10) / 10));
  app.applyOptions(); app.save.persist();
  if (ev.id === 'sfx') app.audio.sfx('menuOk');
  return true;
}

export function createQuick(app) {
  const { art, input, audio, chrome, save } = app, nav = createFocus({ input, audio });
  const BW = 236, X = (W - BW) / 2;
  let open = false, box = null, heard = '', mics = [];     // mics: [{id, name}], solo se c'è da scegliere
  /** I nomi dei microfoni il browser li dà a chi ha già avuto il permesso. */
  function listMics() {
    globalThis.navigator?.mediaDevices?.enumerateDevices?.().then((all) => {
      const list = all.filter((d) => d.kind === 'audioinput' && d.label && !['default', 'communications'].includes(d.deviceId)).map((d) => ({ id: d.deviceId, name: d.label }));
      mics = list.length > 1 ? [{ id: '', name: 'Predefinito' }, ...list] : [];
    }, () => {});
  }
  const inside = (p, b) => p.x >= b.x && p.x < b.x + b.w && p.y >= b.y && p.y < b.y + b.h;
  /** [id, etichetta, valore, com'è la riga]. Il microfono c'è solo dove si può parlare. */
  function rows() {
    const o = save.options, small = { valueW: 60 };
    return [
      ...Object.entries(VOLUMES).map(([id, name]) => [id, name, '', { slide: o[id] }]),
      ['duck', 'Attenuazione audio di gioco', o.duck ? 'Sì' : 'No', small],
      ...(app.voice?.on ? [['mic', 'Microfono', app.voice.mic === 'acceso' ? 'Acceso' : 'Spento', small]] : []),
      ...(app.voice?.on && mics.length ? [['which', 'Ingresso', fitText(art, (mics.find((m) => m.id === o.mic) ?? mics[0]).name, 116, { font: 'small' }), { valueW: 140 }]] : []),
      ['full', 'Schermo intero', document.fullscreenElement ? 'Sì' : 'No', small],
      ['rumble', 'Vibrazione', o.rumble ? 'Sì' : 'No', small],
    ];
  }
  function frame() {
    const touch = input.device === 'touch', n = rows().length, step = Math.min(touch ? 27 : 23, Math.floor((H - (touch ? 6 : 22) - 66) / n)), h = 34 + n * step + 32;
    return { x: X - 16, y: Math.round((H - h) / 2) - (touch ? 0 : 4), w: BW + 32, h, step, rh: step - 3 };
  }
  const close = () => { open = false; input.flush(); };

  return {
    get open() { return open; },
    /** La testata in disegno ha il pulsante, e sta in `b`. */
    offer(b) { box = b; },
    clear() { box = null; },
    hide() { open = false; box = null; },
    /** Prima della schermata: true se il fotogramma è suo, e la schermata resta ferma. */
    update() {
      const m = input.menu(), p = input.pointer(), now = app.voice?.mic ?? '';
      if (now !== heard) { heard = now; if (now === 'acceso') listMics(); }
      if (!open) {
        if (!box || !(m.quick || (p.pressed && inside(p, box)))) return false;
        open = true; listMics(); nav.sel = 'music'; input.flush(); audio.sfx('menuOk');
        return true;
      }
      if (m.quick || (p.pressed && !inside(p, frame()))) { audio.sfx('menuBack'); close(); return true; }
      const ev = nav.update(m), o = save.options;
      if (!ev || turnVolume(app, ev, X + BW - 54) || ev.type === 'move') return true;
      if (ev.type === 'back' || ev.id === 'quick:ok') close();
      else if (ev.id === 'duck') { o.duck = !o.duck; app.applyOptions(); save.persist(); }
      else if (ev.id === 'which') { const i = Math.max(0, mics.findIndex((m) => m.id === o.mic)); o.mic = mics[(i + (ev.type === 'left' ? mics.length - 1 : 1)) % mics.length].id; app.applyOptions(); save.persist(); }
      else if (ev.id === 'mic') { app.toggleMic(); if (app.secure.open) open = false; }      // la domanda sulla pagina protetta prende il suo posto
      else if (ev.id === 'full') app.toggleFullscreen();
      else if (ev.id === 'rumble') { o.rumble = !o.rumble; app.applyOptions(); save.persist(); if (o.rumble) input.rumble(0, { strong: 0.5, weak: 0.7, ms: 260 }); }
      return true;
    },
    draw(ctx) {
      if (!open) return;
      const f = frame();
      drawVeil(ctx, 0.55);
      nav.begin();
      board(ctx, f.x, f.y, f.w, f.h, { accent: C.lilac, alpha: 1 });
      art.text(ctx, 'Impostazioni rapide', W / 2, f.y + 9, { color: C.yellow, shadow: null, align: 'center', font: 'big' });
      rows().forEach(([id, name, value, o], i) => chrome.row(ctx, nav, id, name, value, X, f.y + 32 + i * f.step, BW, { h: f.rh, ...o }));
      chrome.button(ctx, nav, 'quick:ok', 'Fatto', W / 2 - 60, f.y + f.h - 30, 120, 22, { color: C.orange });
      nav.end();
      chrome.footer(ctx, [['move', 'Scegli'], ['side', 'Cambia'], ['back', 'Chiudi']]);
    },
  };
}
