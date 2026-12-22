// La schermata della partita in LAN: tiene il collegamento, apre le gare e mostra stanza, profilo e risultati.
// La gara vera la disegna la schermata di gara: qui arriva il messaggio di partenza anche mentre l'altra è in primo piano.
import { CHARACTERS, KARTS } from '/shared/constants.js';
import { cleanName, cleanChar, cleanBody, mergeSettings } from '/shared/net/protocol.js';
import { createConnection } from '../net/connection.js';
import { createNetSession } from '../net/net-session.js';
import { createProfileView } from '../net/ui-profile.js';
import { createRoomView } from '../net/ui-room.js';
import { createDialog } from '../net/ui-parts.js';
import { C, W, H, board, kerb, wrapText, drawKart, shadowBlob } from './kit.js';
import { createChrome } from './chrome.js';
import { createFocus } from './focus.js';
import { drawRoad } from './scenery.js';

const NAME_KEY = 'nomeLan';

export function createLobbyScreen({ art, audio, input, save, startNetRace, exit, app = null }) {
  const chrome = app?.chrome || createChrome({ art, input });
  const pickNow = save.profile?.picks?.[0] || {};
  const me = { name: cleanName(save.get?.(NAME_KEY) || ''), char: cleanChar(pickNow.char, CHARACTERS[0].id), body: cleanBody(pickNow.body, KARTS[0].id) };
  const conn = createConnection({ profile: () => ({ ...me }) });
  const dialog = createDialog({ art, input, audio, chrome });
  const status = createFocus({ input, audio });
  let room = null, session = null, view = 'room', shown = false, t = 0, toast = '', toastT = 0, sendAt = 0, dirty = false;

  const mine = () => room?.members.find((m) => m.id === conn.me) || {};
  const say = (text) => { if (app?.toast) app.toast(text); else { toast = text; toastT = 3; } };

  const profile = createProfileView({
    art, input, audio, chrome, me,
    changed() { dirty = true; },
    done() { view = 'room'; profile.leave(); flush(); },
  });
  const roomView = createRoomView({
    art, input, audio, chrome,
    act: {
      // Si applica subito anche qui: due pressioni ravvicinate non devono partire dallo stesso valore vecchio.
      settings: (s) => { room.settings = mergeSettings(room.settings, s); conn.send({ t: 'settings', s }); },
      ready: (v) => { mine().ready = v; conn.send({ t: 'ready', v }); },
      spect: (v) => { Object.assign(mine(), { spect: v, ready: false }); conn.send({ t: 'spect', v }); },
      start: () => conn.send({ t: 'start' }),
      next: () => conn.send({ t: 'next' }),
      watch: () => conn.send({ t: 'watch' }),
      stop: () => dialog.ask({ title: 'Chiudere la gara?', text: 'Tutti tornano in stanza e i punti di questa partita si perdono.', yes: 'Chiudi', danger: true, onYes: () => conn.send({ t: 'stop' }) }),
      kick: (m) => { if (m) dialog.ask({ title: `Togliere ${m.name}?`, text: 'Esce dalla stanza. Potrà rientrare solo aprendo di nuovo l\'indirizzo.', yes: 'Togli', danger: true, onYes: () => conn.send({ t: 'kick', id: m.id }) }); },
      profile: () => openProfile(),
      leave: () => dialog.ask({ title: 'Uscire dalla stanza?', text: room?.host === conn.me && room.members.length > 1 ? 'Le regole passeranno a un altro giocatore.' : 'Puoi rientrare quando vuoi.', yes: 'Esci', onYes: quit }),
    },
  });

  function openProfile() { view = 'profile'; profile.enter(); }
  function quit() { profile.leave(); conn.close(); room = null; exit(); }
  /** Il profilo parte al massimo qualche volta al secondo, mentre lo si cambia. */
  function flush() {
    if (!dirty) return;
    dirty = false; sendAt = t + 0.25;
    conn.send({ t: 'profile', ...me });
    if (save.profile?.picks?.[0]) Object.assign(save.profile.picks[0], { char: me.char, body: me.body });
    if (save.set) save.set(NAME_KEY, me.name); else save.persist?.();
  }

  conn.on('json', (msg) => {
    if (msg.t === 'room') {
      const before = room;
      room = msg;
      roomView.sync(msg);
      if (session && !session.over && msg.raceId !== session.raceId) session.end('La gara è finita mentre eri scollegato.');
      if (shown && before && msg.members.length > before.members.length) audio.sfx('menuOk');
    } else if (msg.t === 'start') begin(msg);
    else if (msg.t === 'loading') session?.onLoading(msg);
    else if (msg.t === 'end') session?.end();
    else if (msg.t === 'confirm') {
      const n = msg.missing;
      dialog.ask({ title: 'Partire lo stesso?', text: n === 1 ? 'Un giocatore non ha ancora detto di essere pronto.' : `${n} giocatori non hanno ancora detto di essere pronti.`, yes: 'Via!', onYes: () => conn.send({ t: 'start', force: true }) });
    } else if (msg.t === 'notice') say(msg.text);
  });
  conn.on('status', (s) => { if (s !== 'dentro') dialog.close(); if (s === 'chiuso') { room = null; profile.leave(); view = 'room'; status.sel = 'retry'; } });

  function begin(msg) {
    // Stessa gara dopo una caduta di rete: la schermata di gara è ancora lì, si riattacca e basta.
    if (session && !session.over && session.raceId === msg.race) { session.resume(); return; }
    session?.destroy();
    profile.leave(); dialog.close(); view = 'room';
    try { session = createNetSession(conn, msg); } catch (e) {
      console.error('Gara in rete non avviata:', e);
      session = null;
      say('Questa gara non si è potuta avviare');
      return;
    }
    shown = false;
    startNetRace(session);
  }

  function drawStatus(ctx) {
    const bad = conn.status === 'chiuso', w = 320, x = (W - w) / 2, y = 74;
    status.begin();
    chrome.header(ctx, status, 'Partita in LAN', { accent: C.pink, t });
    const text = bad ? conn.error : conn.status === 'rientro' ? conn.error || 'Collegamento perso: provo a rientrare…' : 'Cerco la stanza…';
    const lines = [...wrapText(art, text, w - 40, { font: 'small' })];
    if (bad && /Nessuna stanza/.test(text)) lines.push('', ...wrapText(art, 'Sul computer che ospita si avvia con «npm start», poi si apre l\'indirizzo che compare.', w - 40, { font: 'small' }));
    board(ctx, x, y, w, 126, { accent: bad ? C.red : C.pink, alpha: 0.95 });
    lines.forEach((l, i) => art.text(ctx, l, W / 2, y + 14 + i * 12, { color: i ? C.sand : C.white, shadow: null, align: 'center', font: 'small' }));
    if (bad) {
      chrome.button(ctx, status, 'retry', 'Riprova', x + 24, y + 96, 128, 20, { color: C.orange });
      chrome.button(ctx, status, 'menu', 'Torna al menu', x + 168, y + 96, 128, 20);
    } else {
      // Il kart gira in tondo finché qualcuno risponde.
      const a = t * 2.2, set = art.kart(me.char, me.body), kx = W / 2 + Math.cos(a) * 84, ky = y + 106 + Math.sin(a) * 9;
      shadowBlob(ctx, kx, ky, 30);
      drawKart(ctx, art, set, (a / (Math.PI * 2)) * 24 + 12, kx, ky, 1);
      status.zone('menu', 0, 0, 0, 0);
    }
    chrome.footer(ctx, bad ? [['side', 'Scegli'], ['ok', 'Conferma'], ['back', 'Menu']] : [['back', 'Menu']]);
    status.end();
  }

  return {
    music: 'lobby',
    get connection() { return conn; },
    get session() { return session; },
    get room() { return room; },

    enter() {
      shown = true; t = 0; sendAt = 0; view = 'room';
      // Tornati dalla gara: la sessione si chiude, il collegamento no. Ma se intanto è partita la gara dopo e il cambio di
      // schermata l'ha scavalcata, è quella da mostrare.
      if (session && !session.begun && !session.over) { startNetRace(session); return; }
      session?.destroy(); session = null;
      const p = save.profile?.picks?.[0];
      if (p && !dirty && (p.char !== me.char || p.body !== me.body)) { me.char = cleanChar(p.char, me.char); me.body = cleanBody(p.body, me.body); dirty = true; }
      app?.scene?.set('notte');
      audio.music('lobby');
      roomView.enter();
      if (conn.status === 'fermo' || conn.status === 'chiuso') conn.open();
      if (!me.name) openProfile();
    },
    leave() { shown = false; profile.leave(); dialog.close(); },

    update(dt) {
      t += dt; toastT -= dt;
      if (dirty && t >= sendAt) flush();
      if (view === 'profile') { profile.update(dt); return; }
      if (dialog.open) { dialog.update(); return; }
      if (conn.status === 'dentro' && room) { roomView.update(dt, room, conn.me); return; }
      const ev = status.update();
      if (!ev) return;
      if (ev.type === 'back' || (ev.type === 'ok' && ev.id === 'menu')) quit();
      else if (ev.type === 'ok' && ev.id === 'retry') conn.open();
    },

    draw(ctx) {
      if (app?.scene) app.scene.draw(ctx); else drawRoad(ctx, 'notte', t);
      if (view === 'profile') { profile.draw(ctx); return; }
      if (conn.status === 'dentro' && room) roomView.draw(ctx, room, conn.me, conn.server); else drawStatus(ctx);
      if (dialog.open) dialog.draw(ctx, t);
      if (toastT > 0) {
        const w = Math.ceil(art.measure(toast, { font: 'small' })) + 24;
        board(ctx, (W - w) / 2, H - 46, w, 20, { alpha: 1 });
        kerb(ctx, (W - w) / 2 + 3, H - 45, w - 6, 3, t * 14, C.pink, C.cream);
        art.text(ctx, toast, W / 2, H - 38, { color: C.cream, shadow: null, align: 'center', font: 'small' });
      }
    },
  };
}
