// «Comandi del telefono»: grandezza, lato e movimento, coi comandi veri disegnati attorno al riquadro mentre si cambia. Si apre dalle opzioni e dalla pausa.
import { C, W, board } from './kit.js';
import { createFocus } from './focus.js';
import { TOUCH_SIZES } from '../game/touch.js';

const SIZES = Object.keys(TOUCH_SIZES), NAMES = { piccoli: 'Piccoli', medi: 'Medi', grandi: 'Grandi' };
const BOX = { x: 150, w: 180, row: 30 };
const STATE = { va: 'Sì', attesa: 'Sì', negato: 'Negato', muto: 'Non va' };

/** `manual`: apre «Come si gioca» sul telefono; `leave`: torna indietro. Senza `manual` si è in pausa, e da lì la pagina non si cambia. */
export function createTouchPanel(app, { leave, manual = null }) {
  const { art, input, audio, chrome, save } = app, nav = createFocus({ input, audio });
  return {
    enter() { nav.sel = 'tsize'; },
    update() {
      const ev = nav.update();
      if (!ev || ev.type === 'move') return;
      const { touch } = save.options;
      if (ev.type === 'back' || ev.id === 'done') return leave();
      if (ev.id === 'manual') return manual();
      if (ev.id === 'tmove') { app.secure.ask('moto', { yes: () => app.goSecure({ tilt: true }) }); return; }
      const d = ev.type === 'left' ? -1 : 1;
      if (ev.id === 'tsize') save.options.touch = { ...touch, size: SIZES[(SIZES.indexOf(touch.size) + d + SIZES.length) % SIZES.length] };
      else if (ev.id === 'tside') save.options.touch = { ...touch, lefty: !touch.lefty };
      else if (ev.id === 'ttilt') save.options.touch = { ...touch, tilt: !touch.tilt };
      else if (ev.id === 'tshake') save.options.touch = { ...touch, shake: !touch.shake };
      app.applyOptions(); save.persist();
    },
    draw(ctx) {
      app.touch.draw();
      const { x, w, row } = BOX, { size, lefty, tilt, shake } = save.options.touch, { motion } = input.touch, rx = x + 10, rw = w - 20, box = { h: 26, valueW: 84 };
      const rows = [['tsize', 'Grandezza', NAMES[size]], ['tside', 'Sterzo', lefty ? 'A destra' : 'A sinistra']];
      if (motion.can) rows.push(['ttilt', 'Inclinando', tilt ? STATE[motion.state] : 'No'], ['tshake', 'Scossone', shake ? STATE[motion.state] : 'No']);
      const extra = [...(!motion.can && manual ? [['tmove', 'Sterza col telefono']] : []), ...(manual ? [['manual', 'Come si usano']] : [])];
      const h = 34 + (rows.length + extra.length + 1) * row, y = Math.round((248 - h) / 2);
      let ry = y + 32;
      nav.begin();
      board(ctx, x, y, w, h, { accent: C.teal, alpha: 1 });
      art.text(ctx, 'Comandi del telefono', W / 2, y + 9, { color: C.yellow, shadow: null, align: 'center', font: 'big' });
      for (const [id, label, value] of rows) { chrome.row(ctx, nav, id, label, value, rx, ry, rw, box); ry += row; }
      for (const [id, label] of extra) { chrome.button(ctx, nav, id, label, rx, ry, rw, 26); ry += row; }
      chrome.button(ctx, nav, 'done', 'Fatto', rx, ry, rw, 26, { color: C.teal });
      nav.end();
    },
  };
}
