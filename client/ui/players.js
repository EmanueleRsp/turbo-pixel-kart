// Chi gioca: ognuno preme un pulsante sul dispositivo che vuole usare e quello resta suo.
import { C, W, ride, plate, board, chip, rect, kerb, drawKart, shadowBlob, ease, fitText } from './kit.js';
import { createFocus } from './focus.js';
import { keycap, capWidth } from './chrome.js';
import { padGlyph, padInk, padCap, padWord } from './pad-art.js';
import { padKind } from '../game/pad.js';
import { MAX_LOCAL } from '../game/seats.js';
import { PLAYER_COLORS, liveries } from '../game/setup.js';

const OK_KEY = { k0: 'Spazio', k1: 'Invio' }, BACK_KEY = { k0: 'Q', k1: 'Backspace' };

/** Cosa manca per partire, o cosa si può fare. `free`: dispositivi non ancora presi; `touchOnly`: niente tastiera. */
export function joinMessage({ joined, free, pads, touchOnly }) {
  if (touchOnly && !pads && !joined) return 'Non c\'è una tastiera: collega un gamepad per giocatore e premi un suo pulsante';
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
  const screens = app.screens;
  function turnScreens() {
    save.options.screens = !screens.on; save.persist();
    audio.sfx('menuMove'); app.useScreens(save.options.screens);
  }
  const next = () => { if (seats.list.length >= 2) app.go('class'); };
  // Chi siede a ciascun posto sta sul posto stesso, così segue il giocatore se chi gli è davanti esce; poi si salva.
  const whoAt = (n) => { const code = seats.list[n]?.who; return code && save.account(code) ? code : null; };
  const seatAll = () => { for (let n = 0; n < MAX_LOCAL; n++) { const code = whoAt(n); if (save.placeAt(n) !== code && n < seats.list.length) save.setPlace(n, code); } };
  /** Account prossimo o precedente per il posto `n`, saltando quelli già presi; dopo l'ultimo c'è l'ospite. */
  function turnWho(n, d) {
    const free = [...save.accounts.map((a) => a.code).filter((c) => c === whoAt(n) || !seats.list.some((_, i) => whoAt(i) === c)), null];
    seats.list[n].who = free[(free.indexOf(whoAt(n)) + d + free.length) % free.length];
    seatAll();
    audio.sfx('menuMove');
  }
  function sit(n) {
    const usual = save.placeAt(n);
    seats.list[n].who = usual && !seats.list.some((_, i) => i !== n && whoAt(i) === usual) ? usual : null;
    seatAll();
  }
  const info = () => ({
    joined: seats.list.length, free: devices.filter((d) => seats.at(d.dev) < 0).length, pads: input.padCount,
    touchOnly: matchMedia('(pointer: coarse)').matches && input.device !== 'keyboard',
  });

  function press(d) {
    const n = seats.at(d.dev);
    if (d.menu.ok || (n < 0 && d.menu.pause)) {
      if (n >= 0) { audio.sfx('menuOk'); next(); return true; }
      const got = seats.join(d.dev, d.padId);
      if (got >= 0) { sit(got); popped[got] = t; audio.sfx('menuOk'); }
    } else if (d.menu.pause) { audio.sfx('menuOk'); next(); return true; }
    else if (d.menu.back) {
      audio.sfx('menuBack');
      if (n < 0) { flow.toModes(); return true; }
      seats.leave(n); popped.splice(n, 1); seatAll();
    } else if (n >= 0 && (d.menu.left || d.menu.right)) turnWho(n, d.menu.left ? -1 : 1);
    else if ((d.menu.up || d.menu.down) && screens?.possible) turnScreens();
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
      art.text(ctx, here ? 'Premi per unirti' : n < 2 ? 'Posto libero' : 'Facoltativo', x + w / 2, y + 92, { color: on ? C.white : here ? C.sand : C.lilac, shadow: null, align: 'center', font: 'small' });
      return;
    }
    const pop = ease.back((t - (popped[n] ?? -1)) / 0.3), pick = flow.rider(n), up = Math.round((1 - pop) * 30);
    board(ctx, x, y + up, w, h, { accent: color, alpha: 0.96 });
    kerb(ctx, x + 6, y + up + 7, w - 12, 5, t * 16, color, C.night);
    shadowBlob(ctx, x + w / 2, y + up + 104, 54);
    drawKart(ctx, art, ride(art, pick, liveries(seats.list.slice(0, n + 1).map((_, i) => flow.pick(i)))[n]), t * 5 + n * 6, x + w / 2, y + up + 104, 1);
    chip(ctx, x + 5, y + up + 116, w - 10, 24, C.ink, 2);
    // Le scritte dopo il kart: un pilota alto non deve coprirle.
    art.text(ctx, `G${n + 1}`, x + 8, y + up + 15, { color, shadow: C.ink, font: 'big' });
    const bx = x + 27, by = y + up + 14, arrow = { color: C.lilac, shadow: null, font: 'small' };
    // Col mouse si clicca; coi tasti ognuno cambia il suo, quindi non prende il fuoco.
    nav.zone(`w:${n}`, bx, by, w - 32, 16, { chrome: true });
    plate(ctx, bx, by, w - 32, 15, { screws: false });
    art.text(ctx, '←', bx + 3, by + 3, arrow); art.text(ctx, '→', bx + w - 35, by + 3, { ...arrow, align: 'right' });
    art.text(ctx, fitText(art, save.account(whoAt(n))?.name || 'Ospite', w - 52, { font: 'small' }), bx + (w - 32) / 2, by + 3, { color: whoAt(n) ? C.cream : C.lilac, shadow: null, align: 'center', font: 'small' });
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
    enter() {
      t = 0; popped = []; devices = input.devices();
      // Tornando qui valgono i posti salvati: intanto può essere cambiato chi gioca.
      seats.list.forEach((s, n) => { s.who = save.placeAt(n); });
      seats.dropMissing(); seatAll();
      scene.set(flow.sky); nav.sel = 'go';
      if (save.options.screens && screens?.possible && !screens.on) app.useScreens(true);
    },
    update(dt) {
      t += dt;
      devices = input.devices(); screens?.need(seats.list.length);
      for (const d of devices) { names[d.dev] = d.name; kinds[d.dev] = padKind(d.padId); }
      if (seats.dropMissing()) { seatAll(); audio.sfx('menuBack'); app.toast('Gamepad scollegato: il suo giocatore è uscito'); }
      // Il puntatore passa dal fuoco; tasti e pulsanti no, perché qui contano per chi li preme.
      const ev = nav.update({}), all = input.menu();
      if (ev?.type === 'back') return flow.toModes();
      if (ev?.type === 'ok' && ev.id === 'go') return next();
      if (ev?.type === 'ok' && ev.id.startsWith('w:')) return turnWho(+ev.id.slice(2), 1);
      if (ev?.type === 'ok' && ev.id === 'screens') return turnScreens();
      for (const d of devices) if (press(d)) return;
      if (all.back && !devices.some((d) => d.menu.back)) { audio.sfx('menuBack'); flow.toModes(); }
    },
    draw(ctx) {
      scene.draw(ctx);
      nav.begin();
      for (let n = 0; n < MAX_LOCAL; n++) card(ctx, n);
      // Dopo i riquadri: chi è alto sporge, ma non copre il titolo.
      chrome.header(ctx, nav, 'Giocatori', { accent: C.teal, t, sub: `${flow.title}  Multigiocatore locale` });
      deviceRow(ctx);
      const n = seats.list.length, off = n < 2;
      nav.zone('go', 165, 232, 150, 20, { off });
      plate(ctx, 165, 231, 150, 19, { off, screws: false, ...(off ? {} : { fill: C.orange, light: C.cream, shade: C.wine }) });
      art.text(ctx, off ? 'Servono 2 giocatori' : `Avanti in ${n}`, W / 2, 235, { color: off ? C.lilac : C.ink, shadow: null, align: 'center', font: 'small' });
      // Come i riquadri: col mouse si clicca, coi tasti basta su o giù e quindi non prende il fuoco.
      if (screens?.possible) {
        nav.zone('screens', 326, 232, 144, 20, { chrome: true });
        plate(ctx, 326, 231, 144, 19, { screws: false });
        art.text(ctx, 'Tutti gli schermi', 334, 235, { color: C.cream, shadow: null, font: 'small' });
        art.text(ctx, screens.on ? 'Sì' : 'No', 462, 235, { color: screens.on ? C.yellow : C.lilac, shadow: null, align: 'right', font: 'small' });
      }
      chrome.footer(ctx, [['ok', n >= 2 ? 'Entra o prosegui' : 'Entra'], ...(n ? [['side', 'Cambia account']] : []), ...(screens?.possible ? [['move', 'Schermi']] : []), ['back', 'Esci']]);
      nav.end();
    },
  };
}
