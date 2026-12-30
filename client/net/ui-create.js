// «Crea lobby»: il nome con cui la si vedrà in rete. Quello proposto va già bene, e un nome usato da un'altra lobby non si può scegliere.
import { LOBBY_NAME, cleanLobbyName, sameName } from '/shared/net/lan.js';
import { C, W, board, wrapText } from '../ui/kit.js';
import { createFocus } from '../ui/focus.js';
import { createTextField, drawField } from './ui-parts.js';
import { lobbyName } from './ui-lobbies.js';

// Con il solo gamepad non si può scrivere: il campo propone un nome.
const NICKS = ['Sala Turbo', 'Box Rombo', 'Curva Nord', 'Giro Veloce', 'Pit Stop', 'Gomma Calda', 'Pole Position', 'Ultimo Giro'];
const B = { x: 100, y: 58, w: 280, h: 126 }, FIELD = { x: B.x + 14, y: B.y + 30, w: B.w - 28, h: 25 };

/** `lobbies()`: quelle che si vedono in rete. `create(nome)`: '' se resta quello proposto. `back()`: di nuovo all'elenco. */
export function createNamingView({ art, input, audio, chrome, lobbies, create, back }) {
  const nav = createFocus({ input, audio });
  let t = 0, text = '', auto = '', nick = 0;
  const field = createTextField({
    max: LOBBY_NAME, label: 'Nome della lobby', clean: cleanLobbyName, caps: 'words',
    onChange: (v) => { text = v; },
    onDone: (key) => { input.flush(); if (key === 'Enter') submit(); else nav.sel = key === 'Escape' ? 'name' : 'go'; },
  });
  const taken = () => !!cleanLobbyName(text) && lobbies().some((l) => !l.mine && sameName(lobbyName(l), cleanLobbyName(text)));
  function submit() {
    if (taken()) { nav.sel = 'name'; audio.sfx('menuBack'); return; }
    create(cleanLobbyName(text));
  }

  return {
    nav,
    /** `host`: come si chiama chi la crea. */
    enter({ host }) { t = 0; auto = `Lobby di ${host}`; text = field.value = ''; nav.sel = 'go'; },
    leave() { field.hide(); },
    update(dt) {
      t += dt;
      if (field.typing(input.pointer())) { nav.sel = 'name'; return; }
      const ev = nav.update();
      if (!ev) return;
      if (ev.type === 'back') back();
      else if (ev.type !== 'ok') return;
      else if (ev.id === 'go') submit();
      else if (ev.id === 'no') back();
      else if (input.device === 'pad') { do text = field.value = NICKS[nick++ % NICKS.length]; while (taken() && nick % NICKS.length); } else field.focus();
    },
    draw(ctx) {
      nav.begin();
      chrome.header(ctx, nav, 'Crea lobby', { accent: C.pink, t });
      board(ctx, B.x, B.y, B.w, B.h, { accent: C.pink });
      const small = (s, y, color) => art.text(ctx, s, B.x + 14, y, { color, shadow: null, font: 'small' }), used = taken();
      small('Nome della lobby', B.y + 12, C.pink);
      const sel = nav.zone('name', FIELD.x, FIELD.y, FIELD.w, FIELD.h);
      field.place(ctx.canvas, FIELD.x, FIELD.y, FIELD.w, FIELD.h);
      drawField(ctx, art, { ...FIELD, value: text || (field.focused ? '' : auto), sel, focused: field.focused, caret: field.caret, t, hint: auto });
      wrapText(art, used ? 'C\'è già una lobby con questo nome: scegline un altro.' : 'È il nome che gli altri vedono in rete. Se non lo cambi, segue quello dell\'host.', B.w - 28, { font: 'small' }).forEach((l, i) => small(l, FIELD.y + 31 + i * 11, used ? C.yellow : C.sand));
      chrome.button(ctx, nav, 'go', 'Crea', W / 2 - 122, B.y + B.h - 32, 118, 24, { font: 'big', color: C.orange, off: used });
      chrome.button(ctx, nav, 'no', 'Annulla', W / 2 + 4, B.y + B.h - 32, 118, 24);
      if (field.focused) chrome.footer(ctx, [['Invio', 'Crea'], ['Esc', 'Smetti di scrivere']]);
      else chrome.footer(ctx, [['arrows', 'Scegli'], ['ok', sel && input.device === 'pad' ? 'Un nome a caso' : 'Conferma'], ['back', 'Lobby in rete']]);
      nav.end();
    },
  };
}
