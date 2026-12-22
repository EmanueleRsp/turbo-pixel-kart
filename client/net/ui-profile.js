// «Chi sei»: nome, pilota e kart. Le scelte arrivano agli altri subito, senza conferma.
import { CHARACTERS, KARTS } from '/shared/constants.js';
import { cleanName } from '/shared/net/protocol.js';
import { C, plate, board, rect, chip, statBar, drawKart, shadowBlob } from '../ui/kit.js';
import { createFocus } from '../ui/focus.js';
import { createNameField, drawField } from './ui-parts.js';

const STATS = [['speed', 'Velocità'], ['accel', 'Scatto'], ['weight', 'Peso'], ['handling', 'Sterzo'], ['traction', 'Tenuta']];
// Con il solo gamepad non si può scrivere: il pulsante propone un nome.
const NICKS = ['Saetta', 'Turbina', 'Pistone', 'Sgommata', 'Cometa', 'Bullo', 'Peperino', 'Razzo', 'Ciclone', 'Fulmina', 'Marmitta', 'Zampa', 'Vortice', 'Tornante'];
const FIELD = { x: 12, y: 38, w: 206, h: 25 };

/** `me`: {name, char, body}, modificato sul posto; `changed()` a ogni modifica. */
export function createProfileView({ art, input, audio, chrome, me, changed, done }) {
  const nav = createFocus({ input, audio });
  const shown = {}, icons = new Map();
  let t = 0, focusSoon = false, spin = 0, set = null, setKey = '', since = 0, nick = Math.floor(performance.now()) % NICKS.length;
  const field = createNameField({
    onChange: (v) => { me.name = cleanName(v); changed(); },
    onDone: (key) => { nav.sel = key === 'Escape' ? 'name' : `c:${me.char}`; input.flush(); },
  });
  nav.sel = 'name';

  const statsOf = () => {
    const c = CHARACTERS.find((e) => e.id === me.char).stats, k = KARTS.find((e) => e.id === me.body).stats;
    return Object.fromEntries(STATS.map(([id]) => [id, c[id] + k[id]]));
  };
  function kartSet() {
    const key = `${me.char}/${me.body}`;
    if (setKey !== key && (!set || t - since > 0.09)) { set = art.kart(me.char, me.body); setKey = key; }
    return set;
  }
  function pick(kind, id) {
    const key = kind === 'c' ? 'char' : 'body';
    if (me[key] === id) return;
    me[key] = id; since = t;
    changed();
  }

  return {
    enter() { t = 0; field.value = me.name; nav.sel = me.name ? 'go' : 'name'; icons.clear(); focusSoon = !me.name && (input.device === 'keyboard' || input.device === 'mouse'); },
    leave() { field.hide(); },
    update(dt) {
      t += dt; spin = (spin + dt * 7) % 24;
      // Senza ancora un nome si può scrivere subito (il campo esiste solo dopo il primo disegno).
      if (focusSoon && t > 0.1) { focusSoon = false; field.focus(); }
      if (field.focused) { nav.sel = 'name'; return; }
      const ev = nav.update();
      if (!ev) return;
      if (ev.type === 'back') { done(); return; }
      const [kind, id] = (ev.id || '').split(':');
      if (kind === 'c' || kind === 'k') {
        pick(kind, id);
        if (ev.type === 'ok') nav.sel = kind === 'c' ? `k:${me.body}` : 'go';
      } else if (ev.type === 'ok' && kind === 'name') {
        if (input.device === 'pad') { me.name = field.value = NICKS[nick++ % NICKS.length]; changed(); } else field.focus();
      } else if (ev.type === 'ok' && kind === 'go') done();
    },
    draw(ctx) {
      nav.begin();
      chrome.header(ctx, nav, 'Chi sei', { accent: C.pink, t });
      const canvas = ctx.canvas, sel = nav.zone('name', FIELD.x, FIELD.y, FIELD.w, FIELD.h);
      field.place(canvas, FIELD.x, FIELD.y, FIELD.w, FIELD.h);
      drawField(ctx, art, { ...FIELD, value: field.focused ? field.value : me.name, sel, focused: field.focused, caret: field.caret, t, hint: input.device === 'pad' ? 'A: un nome a caso' : 'Scrivi il tuo nome' });

      CHARACTERS.forEach((c, i) => {
        const x = 12 + (i % 4) * 52, y = 69 + Math.floor(i / 4) * 42, on = me.char === c.id, foc = nav.zone(`c:${c.id}`, x, y, 49, 40), up = foc ? 1 : 0;
        plate(ctx, x, y - up, 48, 38, { sel: foc, screws: false, ...(on && !foc ? { fill: C.pink, light: C.cream, shade: C.wine } : {}) });
        chip(ctx, x + 7, y + 2 - up, 34, 32, on || foc ? C.night : C.ink, 2);
        ctx.drawImage(art.portrait(c.id, 32), x + 8, y + 2 - up);
      });
      KARTS.forEach((k, i) => {
        const x = 12 + (i % 3) * 69, y = 155 + Math.floor(i / 3) * 49, on = me.body === k.id, foc = nav.zone(`k:${k.id}`, x, y, 66, 46), up = foc ? 1 : 0;
        plate(ctx, x, y - up, 66, 45, { sel: foc, screws: false, ...(on && !foc ? { fill: C.pink, light: C.cream, shade: C.wine } : {}) });
        chip(ctx, x + 4, y + 3 - up, 58, 28, on || foc ? C.night : C.ink, 2);
        if (!icons.has(k.id)) icons.set(k.id, art.kart(me.char, k.id));
        ctx.save(); ctx.beginPath(); ctx.rect(x + 4, y + 3 - up, 58, 28); ctx.clip();
        drawKart(ctx, art, icons.get(k.id), foc ? spin : 14, x + 33, y + 27 - up, 1);
        ctx.restore();
        art.text(ctx, k.name, x + 33, y + 33 - up, { color: on || foc ? C.ink : C.cream, shadow: null, align: 'center', font: 'small' });
      });

      const c = CHARACTERS.find((e) => e.id === me.char), k = KARTS.find((e) => e.id === me.body), px = 230;
      board(ctx, px, 38, 240, 178, { accent: C.pink });
      art.text(ctx, c.name, px + 120, 46, { color: C.yellow, shadow: C.ink, align: 'center', font: 'big' });
      art.text(ctx, c.desc, px + 120, 62, { color: C.sand, shadow: null, align: 'center', font: 'small' });
      for (let r = 0; r < 10; r++) { const hw = Math.round(46 * Math.sqrt(1 - ((r - 4.5) / 5.5) ** 2)); rect(ctx, px + 62 - hw, 164 + r, hw * 2, 1, r % 2 ? C.violet : C.plum); }
      shadowBlob(ctx, px + 62, 168, 38);
      drawKart(ctx, art, kartSet(), spin, px + 62, 169, 1);
      art.text(ctx, k.name, px + 62, 186, { color: C.cream, shadow: null, align: 'center', font: 'small' });
      const s = statsOf();
      STATS.forEach(([id, label], i) => {
        shown[id] = (shown[id] ?? s[id]) + (s[id] - (shown[id] ?? s[id])) * 0.25;
        art.text(ctx, label, px + 118, 96 + i * 17, { color: C.sand, shadow: null, font: 'small' });
        statBar(ctx, px + 166, 97 + i * 17, shown[id], { color: C.pink });
      });
      chrome.button(ctx, nav, 'go', 'Fatto', px + 55, 224, 130, 24, { font: 'big', color: C.orange });
      if (field.focused) chrome.footer(ctx, [['Invio', 'Conferma il nome']]);
      else chrome.footer(ctx, [['arrows', 'Scegli'], ['ok', 'Conferma'], ['back', 'Alla stanza']]);
      nav.end();
    },
  };
}
