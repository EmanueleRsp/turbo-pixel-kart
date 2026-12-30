// «Unisciti con il link»: il link di una lobby o l'indirizzo del computer che ospita, incollato, scritto a mano, composto coi pulsanti o scelto tra gli ultimi usati.
import { parseAddress, addressText } from '/shared/net/address.js';
import { cleanName } from '/shared/net/protocol.js';
import { C, chip, board, wrapText, fitText } from '../ui/kit.js';
import { createFocus } from '../ui/focus.js';
import { createTextField, drawField } from './ui-parts.js';

const KEY = 'colleghi', MAX = 5, LEN = 110;
const PAD = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', ':'];
const FIELD = { x: 8, y: 38, w: 222, h: 25 };

/** Gli ultimi indirizzi buoni, dal più recente: {host, port, name}, col nome di chi ospitava. */
export function recentHosts(save) {
  const list = save.get(KEY, []);
  return (Array.isArray(list) ? list : []).flatMap((e) => {
    const a = parseAddress(`${e?.host}:${e?.port}`);
    return a ? [{ ...a, name: cleanName(e.name) }] : [];
  }).slice(0, MAX);
}
export function rememberHost(save, { host, port }, name) {
  save.set(KEY, [{ host, port, name: cleanName(name) }, ...recentHosts(save).filter((e) => e.host !== host || e.port !== port)].slice(0, MAX));
}

/** Un link d'invito incollato intero: dopo l'indirizzo c'è il segreto. */
const readLink = (text) => { const m = /^(.*?)\/?#lobby(?:=([0-9a-f]{16}))?$/i.exec(text.trim()); return { address: parseAddress(m ? m[1] : text), pass: m?.[2]?.toLowerCase() ?? '' }; };

/** `go({host, port}, segreto)`: si prova a entrare; `back()`: si torna dove si era. */
export function createAddressView({ art, input, audio, chrome, save, go, back }) {
  const nav = createFocus({ input, audio });
  let t = 0, text = '', wrong = false, list = [], focusSoon = false;
  const small = (ctx, s, x, y, color = C.cream, align = 'left') => art.text(ctx, s, x, y, { color, shadow: null, align, font: 'small' });
  const field = createTextField({
    max: LEN, label: 'Link o indirizzo della lobby', mode: 'url', clean: (v) => v.trim(),
    onChange: (v) => { text = v; wrong = false; },
    onDone: (key) => { input.flush(); if (key === 'Enter') submit(); else nav.sel = key === 'Escape' ? 'name' : 'p:1'; },
  });
  function submit() {
    const { address, pass } = readLink(text);
    if (address) { go(address, pass); return; }
    wrong = true; nav.sel = 'name'; audio.sfx('menuBack');
    if (['keyboard', 'mouse'].includes(input.device)) field.focus();
  }
  const set = (v) => { text = field.value = v.slice(0, LEN); wrong = false; };

  return {
    /** `address`: quello che non ha risposto, da correggere. */
    enter({ address = null } = {}) {
      t = 0; list = recentHosts(save); set(address ? addressText(address) : ''); nav.sel = list.length && !address ? 'r:0' : 'name';
      focusSoon = nav.sel === 'name' && ['keyboard', 'mouse'].includes(input.device);
    },
    leave() { field.hide(); },
    update(dt) {
      t += dt;
      if (focusSoon && t > 0.1) { focusSoon = false; field.focus(); }
      if (field.typing(input.pointer())) { nav.sel = 'name'; return; }
      const ev = nav.update();
      if (!ev) return;
      if (ev.type === 'back') { back(); return; }
      if (ev.type !== 'ok') return;
      const [kind, id] = [ev.id.slice(0, 1), ev.id.slice(2)];
      if (ev.id === 'name') { if (input.device === 'pad') nav.sel = 'p:1'; else field.focus(); }
      else if (ev.id === 'go') submit();
      else if (ev.id === 'del') set(text.slice(0, -1));
      else if (kind === 'p') set(text + id);
      else if (kind === 'r') go(list[+id]);
    },
    draw(ctx) {
      nav.begin();
      chrome.header(ctx, nav, 'Unisciti con il link', { accent: C.pink, t });
      const sel = nav.zone('name', FIELD.x, FIELD.y, FIELD.w, FIELD.h);
      field.place(ctx.canvas, FIELD.x, FIELD.y, FIELD.w, FIELD.h);
      // Di un indirizzo lungo si vede la fine, che è ciò che si sta scrivendo.
      let from = 0;
      while (from < text.length && art.measure(text.slice(from), { font: 'big' }) > FIELD.w - 24) from++;
      drawField(ctx, art, { ...FIELD, value: text.slice(from), sel, focused: field.focused, caret: Math.max(0, field.caret - from), t, hint: input.device === 'pad' ? 'Componi l\'indirizzo qui sotto' : 'Incolla il link o scrivi l\'indirizzo' });
      if (wrong) small(ctx, 'Non è un indirizzo. Esempio: 192.168.1.20', FIELD.x + 2, 67, C.pink);
      PAD.forEach((k, i) => chrome.button(ctx, nav, `p:${k}`, k, FIELD.x + (i % 3) * 75, 80 + Math.floor(i / 3) * 27, 72, 24, { font: 'big' }));
      chrome.button(ctx, nav, 'del', 'Cancella', FIELD.x, 190, 72, 24, { off: !text });
      chrome.button(ctx, nav, 'go', 'Unisciti', FIELD.x + 75, 190, 147, 24, { font: 'big', color: C.orange });

      const x = 240, w = 232;
      board(ctx, x, 38, w, 176, { accent: C.yellow });
      small(ctx, 'Lobby recenti', x + 9, 45, C.yellow);
      if (!list.length) {
        const lines = ['L\'host trova il link nella sua lobby, alla voce «Invita».', 'Dovete essere sulla stessa rete e avere la stessa versione del gioco.'];
        lines.flatMap((l) => [...wrapText(art, l, w - 26, { font: 'small' }), '']).forEach((l, i) => small(ctx, l, x + 12, 66 + i * 12));
      }
      list.forEach((e, i) => {
        const y = 60 + i * 30, on = nav.zone(`r:${i}`, x + 5, y, w - 10, 28);
        chip(ctx, x + 5, y, w - 10, 28, on ? C.yellow : i % 2 ? '#2a1f52' : C.plum, 2);
        small(ctx, e.name ? `Lobby di ${e.name}` : 'Lobby', x + 14, y + 5, on ? C.ink : C.cream);
        small(ctx, fitText(art, addressText(e), w - 34, { font: 'small' }), x + 14, y + 16, on ? C.wine : C.lilac);
      });
      if (field.focused) chrome.footer(ctx, [['Invio', 'Unisciti'], ['Esc', 'Smetti di scrivere']]);
      else chrome.footer(ctx, [['arrows', 'Scegli'], ['ok', 'Conferma'], ['back', 'Indietro']]);
      nav.end();
    },
  };
}
