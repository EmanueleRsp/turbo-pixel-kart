// Chi gioca: ognuno preme un pulsante sul dispositivo che vuole usare e quello resta suo.
import { C, W, plate, board, chip, rect, kerb, drawKart, shadowBlob, ease, fitText } from './kit.js';
import { createFocus } from './focus.js';
import { keycap, capWidth } from './chrome.js';
import { padGlyph, padInk, padCap, padWord } from './pad-art.js';
import { padKind } from '../game/pad.js';
import { MAX_LOCAL } from '../game/seats.js';
import { PLAYER_COLORS, liveries } from '../game/setup.js';

const OK_KEY = { k0: 'Spazio', k1: 'Invio' }, BACK_KEY = { k0: 'Q', k1: 'Backspace' };

/** Cosa manca per partire, o cosa si può fare. `free`: dispositivi non ancora presi; `touchOnly`: niente tastiera. */
export function joinMessage({ joined, free, pads, touchOnly }) {
  if (touchOnly && !pads && !joined) return 'Qui non vedo tastiere: collega un gamepad per ciascun giocatore e premi un suo pulsante';
  if (joined < 2) {
    if (!free) return 'Manca un dispositivo: collega un altro gamepad e premi un suo pulsante';
    return joined ? 'Serve ancora un giocatore: premi un pulsante su un altro dispositivo' : 'Premi un pulsante sul dispositivo che vuoi usare';
  }
  if (joined === MAX_LOCAL) return 'Siete al completo: premi di nuovo per continuare';
  return free ? 'Premi di nuovo per continuare, o fai entrare qualcun altro'
    : `Premi di nuovo per continuare. Per giocare in ${joined + 1} serve un altro gamepad`;
}

/** Nome del dispositivo di un posto, con la sua figurina. Ritorna la larghezza. */
export function deviceTag(ctx, art, dev, name, x, y, color = C.cream) {
  if (dev[0] === 'p') padGlyph(ctx, x, y + 1, color);
  else { rect(ctx, x, y + 2, 11, 7, color); for (let i = 0; i < 4; i++) rect(ctx, x + 1 + i * 2.5, y + 3, 1, 1, C.ink); for (let i = 0; i < 3; i++) rect(ctx, x + 2 + i * 3, y + 5, 1, 1, C.ink); rect(ctx, x + 3, y + 7, 5, 1, C.ink); }
  return 14 + art.text(ctx, name, x + 14, y, { color, shadow: null, font: 'small' });
}

export function createPlayersSelect(app) {
  const { art, input, audio, chrome, scene, save, flow } = app;
  const nav = createFocus({ input, audio });
  let t = 0, popped = [], names = {}, kinds = {}, devices = [];

  const seats = input.seats;
  const next = () => { if (seats.list.length >= 2) app.go('class'); };
  const info = () => ({
    joined: seats.list.length, free: devices.filter((d) => seats.at(d.dev) < 0).length, pads: input.padCount,
    touchOnly: matchMedia('(pointer: coarse)').matches && input.device !== 'keyboard',
  });

  function press(d) {
    const n = seats.at(d.dev);
    if (d.menu.ok || (n < 0 && d.menu.pause)) {
      if (n >= 0) { audio.sfx('menuOk'); next(); return true; }
      const got = seats.join(d.dev, d.padId);
      if (got >= 0) { popped[got] = t; audio.sfx('menuOk'); }
    } else if (d.menu.pause) { audio.sfx('menuOk'); next(); return true; }
    else if (d.menu.back) {
      audio.sfx('menuBack');
      if (n < 0) { flow.toModes(); return true; }
      seats.leave(n); popped.splice(n, 1);
    }
    return false;
  }

  function card(ctx, n) {
    const x = 10 + n * 116, y = 36, w = 112, h = 146, seat = seats.list[n], color = PLAYER_COLORS[n];
    if (!seat) {
      const here = n === seats.list.length, on = here && Math.floor(t * 2) % 2;
      ctx.globalAlpha = 0.72; chip(ctx, x, y, w, h, C.ink, 3); ctx.globalAlpha = 1;
      // Cornice tratteggiata: il posto c'è, manca chi lo occupa.
      const dash = here ? color : C.violet, o = here ? Math.floor(t * 10) % 8 : 0;
      for (let i = -8; i < w; i += 8) { const a = Math.max(3, i + o), b = Math.min(w - 3, i + o + 4); if (b > a) { rect(ctx, x + a, y + 2, b - a, 1, dash); rect(ctx, x + w - b, y + h - 3, b - a, 1, dash); } }
      for (let i = -8; i < h; i += 8) { const a = Math.max(3, i + o), b = Math.min(h - 3, i + o + 4); if (b > a) { rect(ctx, x + w - 3, y + a, 1, b - a, dash); rect(ctx, x + 2, y + h - b, 1, b - a, dash); } }
      art.text(ctx, `G${n + 1}`, x + w / 2, y + 48, { color: here ? color : C.violet, shadow: null, align: 'center', font: 'big', scale: 2 });
      art.text(ctx, here ? 'Premi per entrare' : n < 2 ? 'Posto libero' : 'Facoltativo', x + w / 2, y + 92, { color: on ? C.white : here ? C.sand : C.lilac, shadow: null, align: 'center', font: 'small' });
      return;
    }
    const pop = ease.back((t - (popped[n] ?? -1)) / 0.3), pick = save.profile.picks[n], up = Math.round((1 - pop) * 30);
    board(ctx, x, y + up, w, h, { accent: color, alpha: 0.96 });
    kerb(ctx, x + 6, y + up + 7, w - 12, 5, t * 16, color, C.night);
    shadowBlob(ctx, x + w / 2, y + up + 104, 54);
    drawKart(ctx, art, art.kart(pick.char, pick.body, liveries(save.profile.picks.slice(0, n + 1))[n]), t * 5 + n * 6, x + w / 2, y + up + 104, 1);
    chip(ctx, x + 5, y + up + 116, w - 10, 24, C.ink, 2);
    // Le scritte dopo il kart: un pilota alto non deve coprirle.
    art.text(ctx, `G${n + 1}`, x + 8, y + up + 15, { color, shadow: C.ink, font: 'big' });
    const label = fitText(art, names[seat.dev] || 'Gamepad', w - 30, { font: 'small' }), tw = 14 + Math.ceil(art.measure(label, { font: 'small' }));
    deviceTag(ctx, art, seat.dev, label, Math.round(x + (w - tw) / 2), y + up + 118);
    art.text(ctx, `${seat.dev[0] === 'p' ? padWord('B', kinds[seat.dev]) : BACK_KEY[seat.dev]}: esci`, x + w / 2, y + up + 129, { color: C.lilac, shadow: null, align: 'center', font: 'small' });
  }

  /** Riga dei dispositivi: quali ci sono, con che pulsante si entra, chi li ha già presi. */
  function deviceRow(ctx) {
    const y = 190, about = info(), free = devices.filter((d) => seats.at(d.dev) < 0 && (d.dev[0] === 'p' || !about.touchOnly));
    board(ctx, 10, y, 460, 38, { accent: C.teal });
    art.text(ctx, joinMessage(about), W / 2, y + 7, { color: C.cream, shadow: null, align: 'center', font: 'small' });
    const parts = free.slice(0, 4).map((d) => {
      const cap = d.dev[0] === 'p' ? padCap('A', kinds[d.dev]) : OK_KEY[d.dev];
      return { d, cap, w: 14 + Math.ceil(art.measure(d.name, { font: 'small' })) + 6 + capWidth(art, cap) };
    });
    let x = Math.round((W - parts.reduce((s, p) => s + p.w + 18, -18)) / 2);
    if (seats.list.length < MAX_LOCAL) for (const p of parts) {
      const tw = deviceTag(ctx, art, p.d.dev, p.d.name, x, y + 21, C.sand);
      keycap(ctx, art, p.cap, x + tw + 5, y + 20, p.d.dev[0] === 'p' ? { color: padInk('A', kinds[p.d.dev]) } : {});
      x += p.w + 18;
    }
    if (!input.padCount && seats.list.length >= 2) art.text(ctx, 'Nessun gamepad collegato', W / 2, y + 22, { color: C.lilac, shadow: null, align: 'center', font: 'small' });
  }

  return {
    music: 'menu',
    enter() { t = 0; popped = []; seats.dropMissing(); devices = input.devices(); scene.set(flow.sky); nav.sel = 'go'; },
    update(dt) {
      t += dt;
      devices = input.devices();
      for (const d of devices) { names[d.dev] = d.name; kinds[d.dev] = padKind(d.padId); }
      if (seats.dropMissing()) { audio.sfx('menuBack'); app.toast('Gamepad scollegato: il suo giocatore è uscito'); }
      // Il puntatore passa dal fuoco; tasti e pulsanti no, perché qui contano per chi li preme.
      const ev = nav.update({}), all = input.menu();
      if (ev?.type === 'back') return flow.toModes();
      if (ev?.type === 'ok' && ev.id === 'go') return next();
      for (const d of devices) if (press(d)) return;
      if (all.back && !devices.some((d) => d.menu.back)) { audio.sfx('menuBack'); flow.toModes(); }
    },
    draw(ctx) {
      scene.draw(ctx);
      nav.begin();
      chrome.header(ctx, nav, 'Chi gioca?', { accent: C.teal, t, sub: `${flow.title}  Multigiocatore locale` });
      for (let n = 0; n < MAX_LOCAL; n++) card(ctx, n);
      deviceRow(ctx);
      const n = seats.list.length, off = n < 2;
      nav.zone('go', 165, 232, 150, 20, { off });
      plate(ctx, 165, 231, 150, 19, { off, screws: false, ...(off ? {} : { fill: C.orange, light: C.cream, shade: C.wine }) });
      art.text(ctx, off ? 'Servono 2 giocatori' : `Avanti in ${n}`, W / 2, 235, { color: off ? C.lilac : C.ink, shadow: null, align: 'center', font: 'small' });
      chrome.footer(ctx, [['ok', n >= 2 ? 'Entra o prosegui' : 'Entra'], ['back', 'Esci']]);
      nav.end();
    },
  };
}
