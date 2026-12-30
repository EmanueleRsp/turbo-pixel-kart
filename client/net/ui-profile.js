// La scheda del pilota: nome, pilota e kart. Le scelte arrivano agli altri subito, senza conferma.
import { PILOT } from '../ui/words-own.js';
import { KARTS } from '/shared/constants.js';
import { cleanName } from '/shared/net/protocol.js';
import { isPlainName } from '/shared/net/lan.js';
import { C, plate, board, rect, chip, drawKart, ride, shadowBlob, wrapText } from '../ui/kit.js';
import { pilotOf, pilotGrid, pilotVoice, bubble, statRow, STATS, createKartGrid, usableKarts, drawKartLine } from '../ui/pilots.js';
import { createFocus } from '../ui/focus.js';
import { createNameField, drawField } from './ui-parts.js';

// Con il solo gamepad non si può scrivere: il pulsante propone un nome.
const NICKS = ['Saetta', 'Turbina', 'Pistone', 'Sgommata', 'Cometa', 'Bullo', 'Peperino', 'Razzo', 'Ciclone', 'Fulmina', 'Marmitta', 'Zampa', 'Vortice', 'Tornante'];
const FIELD = { x: 12, y: 38, w: 206, h: 25 };

/**
 * `me`: {name, char, body}, modificato sul posto; `changed()` a ogni modifica. `dress(char)`: che cosa indossa quel pilota. `back`: che cosa fa
 * Esc, se non è come «Fatto». `account()`: di chi sono i kart vinti; `lent()`: se quelli da vincere si prestano. `garage`: apre il Garage; senza, il pulsante non c'è.
 * `plain()`: il nome che resta a chi non ne scrive uno; nel campo non compare, così si scrive subito il proprio.
 */
export function createProfileView({ art, input, audio, chrome, me, changed, done, back = done, dress = () => ({}), account = () => null, lent = () => false, garage = null, plain = null, title = `${PILOT} e kart`, go = 'Fatto', backLabel = 'Indietro' }) {
  const nav = createFocus({ input, audio });
  const shown = {};
  let t = 0, focusSoon = false, spin = 0, set = null, setKey = '', since = 0, nick = Math.floor(performance.now()) % NICKS.length;
  const field = createNameField({
    onChange: (v) => { me.name = cleanName(v) || (plain?.() ?? ''); changed(); },
    onDone: (key) => { nav.sel = key === 'Escape' ? 'name' : `c:${me.char}`; input.flush(); },
  });
  const kartGrid = createKartGrid({ art }), usable = () => (lent() ? KARTS : usableKarts(account()));
  nav.sel = 'name';

  const rider = () => ({ ...me, ...dress(me.char) });
  const statsOf = () => {
    const c = pilotOf(me.char).stats, k = KARTS.find((e) => e.id === me.body).stats;
    return Object.fromEntries(STATS.map(([id]) => [id, c[id] + k[id]]));
  };
  function kartSet() {
    const who = rider(), key = `${me.char}/${me.body}/${JSON.stringify(dress(me.char))}`;
    if (setKey !== key && (!set || t - since > 0.09)) {
      if (set && !setKey.startsWith(`${me.char}/`)) pilotVoice(audio, me.char);
      set = ride(art, who); setKey = key;
    }
    return set;
  }
  function pick(kind, id) {
    const key = kind === 'c' ? 'char' : 'body';
    if (me[key] === id) return;
    me[key] = id; since = t;
    changed();
  }

  return {
    /** `sel`: su che pulsante si torna. */
    enter({ sel } = {}) { t = 0; const blank = !me.name || isPlainName(me.name); field.value = blank ? '' : me.name; nav.sel = sel || (blank ? 'name' : 'go'); focusSoon = nav.sel === 'name' && blank && (input.device === 'keyboard' || input.device === 'mouse'); },
    leave() { field.hide(); },
    update(dt) {
      t += dt; spin = (spin + dt * 7) % 24;
      // Senza ancora un nome si può scrivere subito (il campo esiste solo dopo il primo disegno).
      if (focusSoon && t > 0.1) { focusSoon = false; field.focus(); }
      if (field.typing(input.pointer())) { nav.sel = 'name'; return; }
      const ev = nav.update();
      if (!ev) return;
      if (ev.type === 'back') { back(); return; }
      const [kind, id] = (ev.id || '').split(':');
      if (kind === 'c' || kind === 'k') {
        const can = kind === 'c' || usable().some((k) => k.id === id);
        if (can) pick(kind, id);
        if (ev.type === 'ok') { if (can) nav.sel = kind === 'c' ? `k:${me.body}` : 'go'; else audio.sfx('menuBack'); }
      } else if (ev.type === 'ok' && kind === 'name') {
        if (input.device === 'pad') { me.name = field.value = NICKS[nick++ % NICKS.length]; changed(); } else field.focus();
      } else if (ev.type === 'ok' && kind === 'garage') garage();
      else if (ev.type === 'ok' && kind === 'go') done();
    },
    draw(ctx) {
      nav.begin();
      chrome.header(ctx, nav, title, { accent: C.pink, t, help: 'profile' });
      const canvas = ctx.canvas, sel = nav.zone('name', FIELD.x, FIELD.y, FIELD.w, FIELD.h);
      if (chrome.covered) field.hide(); else field.place(canvas, FIELD.x, FIELD.y, FIELD.w, FIELD.h);
      drawField(ctx, art, { ...FIELD, value: field.focused ? field.value : me.name, sel, focused: field.focused, caret: field.caret, t, hint: input.device === 'pad' ? 'A: un nome a caso' : 'Scrivi il tuo nome' });

      pilotGrid(ctx, art, nav, rider(), 12, 68, C.pink, 34);
      kartGrid(ctx, nav, { who: me, usable: usable(), x0: 12, y0: 173, pitch: 27, color: C.pink, spin, side: [garage ? 'garage' : 'go', 'go', 'go'] });

      const c = pilotOf(me.char), px = 230;
      board(ctx, px, 34, 240, 152, { accent: C.pink });
      // Nome e descrizione stanno accanto al kart, non sopra: Rullo e cappelli alti arrivano in cima al riquadro.
      art.text(ctx, c.name, px + 122, 41, { color: C.yellow, shadow: C.ink, font: 'big' });
      wrapText(art, c.desc, 112, { font: 'small' }).forEach((l, i) => art.text(ctx, l, px + 122, 56 + i * 11, { color: C.sand, shadow: C.ink, font: 'small' }));
      bubble(ctx, art, c.quip, px + 122, 82, 108, { tail: 92, minH: 38 });
      for (let r = 0; r < 10; r++) { const hw = Math.round(46 * Math.sqrt(1 - ((r - 4.5) / 5.5) ** 2)); rect(ctx, px + 60 - hw, 143 + r, hw * 2, 1, r % 2 ? C.violet : C.plum); }
      shadowBlob(ctx, px + 60, 147, 38);
      drawKart(ctx, art, kartSet(), spin, px + 60, 148, 1);
      const s = statsOf();
      for (const [id] of STATS) shown[id] = (shown[id] ?? s[id]) + (s[id] - (shown[id] ?? s[id])) * 0.25;
      statRow(ctx, art, shown, px + 8, 166, 45, C.pink);
      const said = nav.sel?.startsWith('k:') ? nav.sel.slice(2) : me.body;
      drawKartLine(ctx, art, px + 120, 189, said, account(), usable(), lent());
      if (garage) chrome.button(ctx, nav, 'garage', 'Personalizza', px, 211, 117, 28);
      chrome.button(ctx, nav, 'go', go, px + (garage ? 123 : 60), 211, 117, 28, { font: 'big', color: C.orange });
      if (field.focused) chrome.footer(ctx, [['Invio', 'Conferma il nome']]);
      else chrome.footer(ctx, [['arrows', 'Scegli'], ['ok', 'Conferma'], ['back', backLabel]]);
      nav.end();
    },
  };
}
