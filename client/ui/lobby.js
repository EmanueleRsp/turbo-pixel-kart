// La schermata della partita in LAN: l'elenco delle lobby, il collegamento a quella scelta, il profilo, le gare e i risultati.
// La gara vera la disegna la schermata di gara: qui arriva il messaggio di partenza anche mentre l'altra è in primo piano.
import { CHARACTERS, KARTS, GIRO_OPEN } from '/shared/constants.js';
import { CLOSE, cleanName, cleanChar, cleanBody, mergeSettings } from '/shared/net/protocol.js';
import { addressText } from '/shared/net/address.js';
import { NIGHT_ID } from '/shared/night.js';
import { createConnection } from '../net/connection.js';
import { createNetSession } from '../net/net-session.js';
import { sameName } from '/shared/net/lan.js';
import { isNamed } from '../game/account.js';
import { applyOutcome } from '../game/rewards.js';
import { giroFor, kartsOf, lookFor } from '../game/own.js';
import { createProfileView } from '../net/ui-profile.js';
import { createAddressView, rememberHost } from '../net/ui-address.js';
import { createNamingView } from '../net/ui-create.js';
import { STILL, createLobbiesView, drawFace, lobbyName, secondsText } from '../net/ui-lobbies.js';
import { createRoomView } from '../net/ui-room.js';
import { createDialog } from '../net/ui-parts.js';
import { shinyWords } from './receipt.js';
import { C, W, H, board, chip, kerb, wrapText, fitText } from './kit.js';
import { createCardView } from '../net/ui-card.js';
import { cardOf } from '/shared/net/card.js';
import { createVoice } from '../voice/index.js';
import { createChrome } from './chrome.js';
import { createFocus } from './focus.js';
import { drawRoad } from './scenery.js';

const ASKED = 'nomeChiesto';
/** Chiusure che non dicono che la lobby è finita. */
const FIXED = new Set([CLOSE.KICKED, CLOSE.FULL, CLOSE.VERSION, CLOSE.GAME, CLOSE.REPLACED, CLOSE.INVITE_ONLY, CLOSE.DENIED, CLOSE.NO_ANSWER, CLOSE.UNREACHED]);

export function createLobbyScreen({ art, audio, input, save, startNetRace, exit, app = null }) {
  const chrome = app?.chrome || createChrome({ art, input });
  const pickNow = save.profile?.picks?.[0] || {};
  const nameNow = () => save.active?.name ?? '';
  const me = { name: cleanName(nameNow()), char: cleanChar(pickNow.char, CHARACTERS[0].id), body: cleanBody(pickNow.body, KARTS[0].id) };
  /** Il vestito parte insieme al pilota, coi kart già vinti: li sa l'account di chi sta giocando. */
  const dress = (char) => lookFor(save.active || null, char);
  const badge = () => ({ ...me, look: dress(me.char), karts: kartsOf(save.active || null) });
  const net = app?.net ?? { lan: { on: false, lobbies: [], people: [], invites: [], home: null }, met: false, misses: 0, linked: false, left: () => 0, refuse() {} };
  const conn = createConnection({ profile: () => ({ ...badge(), code: save.active?.code, pid: net.lan.you || undefined }) });
  const voice = createVoice({ conn, volume: save.options?.voice, device: save.options?.mic ?? '', kept: (id) => { save.options.mic = id; save.persist(); }, say: (text) => say(text) });
  const dialog = createDialog({ art, input, audio, chrome });
  const status = createFocus({ input, audio });
  const visit = createCardView({ art, input, audio, chrome, stats: () => save.active?.stats, voice, act: { kick: (m) => kick(m), host: (m) => conn.send({ t: 'host', id: m.id }), claim: () => conn.send({ t: 'claim' }), mute: (m, v) => voice.mute(m.id, v) } });
  let room = null, session = null, view = 'list', shown = false, t = 0, toast = '', toastT = 0, sendAt = 0, dirty = false, noted = '', named = null, doubled = '';
  // La lobby in cui si è, o in cui si vuole entrare: `to` {name, char, …} per disegnarla; `wait`: la risposta che si aspetta; `crew`: chi c'era, per ritrovarsi; `named`: il nome da dare alla lobby appena creata.
  let to = null, wait = null, crew = [], recall = null, blocked = false, lostAt = null, asked = '', askedAt = 0;

  const mine = () => room?.members.find((m) => m.id === conn.me) || {};
  /** Chi ha già lasciato la gara prima dell'esito viene a saperlo qui. */
  const sayShiny = (rewards) => { const line = rewards.flatMap((r) => r.items).filter((i) => i.kind === 'shiny').map(shinyWords)[0]; if (line) say(line); };
  const say = (text) => { if (app?.toast) app.toast(text); else { toast = text; toastT = 3; } };

  const profile = createProfileView({
    art, input, audio, chrome, me, dress,
    // Chi ospita può prestare i kart da vincere: allora si scelgono tutti.
    account: () => save.active || null, lent: () => !!room?.settings.lend,
    changed() { dirty = true; }, plain: () => (isNamed(save.active) ? '' : nameNow()),
    garage: app && GIRO_OPEN ? () => { flush(); app.go('garage', { from: 'lobby', char: me.char }); } : null,
    done() { view = conn.status === 'fermo' ? 'list' : 'room'; profile.leave(); flush(); },
  });
  const roomView = createRoomView({
    art, input, audio, chrome, net, voice, account: () => save.active || null,
    act: {
      // Si applica subito anche qui: due pressioni ravvicinate non devono partire dallo stesso valore vecchio.
      settings: (s) => { room.settings = mergeSettings(room.settings, s); conn.send({ t: 'settings', s }); },
      ready: (v) => { mine().ready = v; conn.send({ t: 'ready', v }); },
      team: (v) => { mine().team = v; conn.send({ t: 'team', v }); },
      spect: (v) => { Object.assign(mine(), { spect: v, ready: false }); conn.send({ t: 'spect', v }); },
      start: () => conn.send({ t: 'start' }),
      next: () => conn.send({ t: 'next' }),
      watch: () => conn.send({ t: 'watch' }),
      stop: () => dialog.ask({ title: `Chiudere ${partyName()}?`, text: room?.cup ? 'Tutti tornano alla lobby e la classifica si perde. I premi delle gare già concluse restano.' : 'Tutti tornano alla lobby e la gara non conta.', yes: 'Chiudi', danger: true, onYes: () => conn.send({ t: 'stop' }) }),
      kick: (m) => kick(m),
      card: (m) => { if (m) { visit.show(m, { mine: m.id === conn.me, host: room.host === conn.me, claim: !!mine().own && room.host !== conn.me && (m.id === conn.me || m.id === room.host) }); conn.send({ t: 'card?', id: m.id }); } },
      profile: () => openProfile(),
      access: (v) => { room.access = v; conn.send({ t: 'access', v }); },
      answer: (id, yes) => conn.send({ t: 'answer', id, yes }),
      invite: (pids) => conn.send({ t: 'invite', to: pids }),
      mic: () => app?.toggleMic(),
      say: (text) => say(text),
      leave: () => askLeave(),
    },
  });

  const partyName = () => (!room?.cup ? 'la gara' : room.cup.id === NIGHT_ID ? 'il torneo' : 'la coppa');
  function kick(m) { if (m) dialog.ask({ title: `Espellere ${m.name}?`, text: 'Per rientrare dovrà inviare una richiesta, e potrai rifiutarla.', yes: 'Espelli', danger: true, onYes: () => conn.send({ t: 'kick', id: m.id }) }); }
  /** Chi ospita e non è solo sceglie se la lobby continua senza di lui. */
  function askLeave() {
    const others = room.members.filter((m) => m.on && m.id !== conn.me);
    if (room.host !== conn.me || !others.length) { if (others.length) dialog.ask({ title: 'Abbandonare la lobby?', text: 'Potrai unirti di nuovo dall\'elenco.', yes: 'Abbandona', onYes: goList }); else goList(); return; }
    dialog.ask({ title: 'Abbandonare la lobby?', text: `Se abbandoni, il nuovo host sarà ${others[0].name}. Se la chiudi, escono tutti.`, yes: 'Abbandona lobby', onYes: goList, more: ['Chiudi lobby', () => { conn.send({ t: 'close' }); goList(); }] });
  }
  /** Il biglietto da visita di chi gioca adesso: gli altri lo vedono aprendo il suo nome. */
  function sendCard() { if (save.active) conn.send({ t: 'card', card: cardOf(save.active, giroFor(save.active)) }); }

  // Verso un altro computer si passa dal proprio: la pagina resta questa, con account e tempi.
  const address = createAddressView({
    art, input, audio, chrome, save,
    go(where, pass) { address.leave(); join(where, pass); },
    back() { address.leave(); view = 'list'; },
  });
  function openAddress(where = null) { view = 'address'; address.enter({ address: where }); }
  const lobbies = createLobbiesView({
    art, input, audio, chrome, net, visible: () => save.options?.online !== false,
    act: {
      join: (l) => join(l.mine ? null : { host: l.host, port: l.port }, '', l),
      accept: (i) => accept(i), refuse: (i) => net.refuse(i.pass),
      create: () => openNaming(), address: () => openAddress(),
      visible: (v) => { save.options.online = v; save.persist?.(); },
      exit: () => exit(),
    },
  });
  const naming = createNamingView({
    art, input, audio, chrome, lobbies: () => net.lan.lobbies,
    create(name) { naming.leave(); join(null); named = name; },
    back() { naming.leave(); view = 'list'; },
  });
  /** Se su questo computer ce n'è già una, ci si entra: il nome gliel'ha dato chi l'ha creata. */
  function openNaming() { if (net.lan.lobbies.some((l) => l.mine)) { join(null); return; } view = 'name'; naming.enter({ host: me.name }); }
  /** `where`: il computer che ospita, o null per questo. `card`: la lobby come si vedeva nell'elenco. */
  function join(where, pass = '', card = null) {
    room = null; to = card; wait = null; crew = []; noted = ''; doubled = ''; recall = null; named = null; view = 'room';
    // L'indirizzo può essere proprio quello di questa pagina, copiato dalla barra.
    if (where && where.host === location.hostname && where.port === Number(location.port || 80)) where = null;
    roomView.enter(); conn.goTo(where, pass);
  }
  function accept(i) { join(i.room.host ? { host: i.room.host, port: i.room.port } : null, i.pass, i.lobby); }
  /** Di nuovo all'elenco; la lobby, se si era dentro, si lascia. */
  function goList() { profile.leave(); address.leave(); naming.leave(); conn.close(); conn.remote = null; room = null; to = null; view = 'list'; lobbies.enter(); }
  /** La stessa compagnia, ma nella propria lobby. */
  function recreate() { const pids = crew; join(null); recall = pids; }

  function openProfile(sel) { view = 'profile'; profile.enter({ sel }); }
  /** Il kart scelto è di chi ospita: vale finché si resta qui, tra i propri non ci entra. */
  const borrowed = () => !!KARTS.find((k) => k.id === me.body)?.unlock && !kartsOf(save.active || null).includes(me.body);
  /** Il profilo cambiato parte dopo un attimo, così più scelte di fila fanno un messaggio solo. */
  function sync() { if (dirty && t >= sendAt) flush(); }
  function flush() {
    if (!dirty) return;
    dirty = false; sendAt = t + 0.25;
    conn.send({ t: 'profile', ...badge() });
    if (save.profile?.picks?.[0]) Object.assign(save.profile.picks[0], { char: me.char, ...(borrowed() ? {} : { body: me.body }) });
    save.persist?.();
    if (me.name && me.name !== nameNow()) save.rename?.(save.active.code, me.name);
  }

  conn.on('json', (msg) => {
    if (msg.t === 'room') {
      const before = room;
      room = msg;
      roomView.sync(msg);
      crew = msg.members.filter((m) => m.on && m.pid && m.id !== conn.me).map((m) => m.pid);
      if (recall) { if (recall.length) conn.send({ t: 'invite', to: recall }); recall = null; }
      if (named !== null) { if (named && msg.host === conn.me) conn.send({ t: 'name', v: named }); named = null; }
      const self = msg.members.find((m) => m.id === conn.me)?.name;
      if (!dirty && self && self !== me.name && self !== doubled && msg.members.some((m) => m.id !== conn.me && sameName(m.name, me.name))) { doubled = self; say(`Il nome ${me.name} è già usato: in questa lobby sei ${self}`); }
      const boss = msg.members.find((m) => m.id === msg.host), chief = boss?.name;
      if (boss) to = { ...boss, label: msg.label };
      if (conn.remote && chief && chief !== noted && msg.host !== conn.me) { noted = chief; rememberHost(save, conn.remote, chief); }
      if (session && !session.over && msg.raceId !== session.raceId) session.end('La gara è finita mentre eri disconnesso.');
      if (shown && before && msg.members.length > before.members.length) audio.sfx('menuOk');
    } else if (msg.t === 'waiting') wait = { ...msg, at: t };
    else if (msg.t === 'desk') { const fresh = roomView.desk(msg); if (fresh.length) { audio.sfx('menuOk'); if (!shown || !roomView.home || view !== 'room') say(`${fresh[0].name} chiede di unirsi alla lobby`); } }
    else if (msg.t === 'start') begin(msg);
    else if (msg.t === 'loading') session?.onLoading(msg);
    else if (msg.t === 'end') session?.end('', msg);
    // Si registra qui e non nella schermata di gara: arriva anche a chi l'ha già lasciata.
    else if (msg.t === 'outcome') { const rewards = applyOutcome(save, msg.o); if (session?.raceId === msg.race) session.earned = { outcome: msg.o, rewards }; else if (shown) sayShiny(rewards); sendCard(); }
    else if (msg.t === 'card') visit.fill(msg);
    else if (msg.t === 'confirm') {
      const n = msg.missing;
      dialog.ask({ title: 'Avviare la gara?', text: n === 1 ? 'Un giocatore non è ancora pronto.' : `${n} giocatori non sono ancora pronti.`, yes: 'Via!', onYes: () => conn.send({ t: 'start', force: true }) });
    } else if (msg.t === 'notice') say(msg.text);
  });
  conn.on('status', (s) => { if (s === 'dentro') sendCard(); else { dialog.close(); visit.close(); } if (s === 'rientro') lostAt ??= t; else if (s === 'dentro' || s === 'chiuso' || s === 'fermo') lostAt = null; if (s === 'chiuso') { room = null; profile.leave(); if (view === 'profile') view = 'room'; status.sel = null; } });

  function begin(msg) {
    // Stessa gara dopo una caduta di rete: la schermata di gara è ancora lì, si riattacca e basta.
    if (session && !session.over && session.raceId === msg.race) { session.resume(); return; }
    session?.destroy();
    profile.leave(); address.leave(); dialog.close(); visit.close(); view = 'room';
    try { session = createNetSession(conn, msg); session.cup = msg.cup ?? null; } catch (e) {
      console.error('Gara in rete non avviata:', e);
      session = null;
      say('Questa gara non si è potuta avviare');
      return;
    }
    shown = false;
    startNetRace(session);
  }

  // --- fuori dalla lobby: si aspetta, o si legge perché ---------------------------------------------------------
  const hostName = () => to?.name || '';
  /** Il gioco di questo computer si è spento mentre si era nella lobby di un altro: si può proseguire sulla pagina di chi ospita. */
  const stranded = () => conn.homeless && !!conn.remote && !!app?.moveTo;
  /** → {title, text, buttons: [[id, scritta]], bad} */
  function statusOf() {
    const { status: s, code, remote, error } = conn, name = to ? lobbyName(to) : remote ? addressText(remote) : 'la tua lobby', who = hostName() || 'L\'host';
    if (s === 'attesa') {
      const left = wait ? Math.max(0, wait.left - Math.floor(t - wait.at)) : 0;
      return { title: 'Richiesta inviata', text: wait?.busy ? `${wait.host || who} sta correndo: riceverà la tua richiesta a fine gara.` : `In attesa della risposta di ${wait?.host || who}. La richiesta scade tra ${secondsText(left)}.`, buttons: [['cancel', 'Annulla richiesta']] };
    }
    if (s === 'rientro') return stranded() && t - (lostAt ?? t) > 1.5
      ? { title: 'Connessione interrotta', text: `Il gioco sul tuo computer si è chiuso. Puoi continuare dal computer di ${who}: il tuo profilo viene con te.`, buttons: [['move', `Continua da ${who}`], ['list', 'Abbandona']], bad: true }
      : { title: 'Connessione persa', text: code === CLOSE.RESTART ? error : 'Riconnessione in corso…', buttons: [['list', 'Abbandona']], spin: true };
    if (s !== 'chiuso') return { title: remote || to ? `Connessione a ${name}` : 'Creazione della lobby', text: 'Connessione in corso…', buttons: [['list', 'Annulla']], spin: true };
    if (stranded()) return { title: 'Connessione interrotta', text: `Il gioco sul tuo computer si è chiuso. Puoi continuare dal computer di ${who}: il tuo profilo viene con te.`, buttons: [['move', `Continua da ${who}`], ['list', 'Altre lobby']], bad: true };
    if (code === CLOSE.SHUTDOWN || code === CLOSE.CLOSED || (!conn.unreached && !FIXED.has(code))) return { title: 'Lobby chiusa', text: `${error} I premi delle gare già concluse restano tuoi.`, buttons: [...(crew.length && net.linked ? [['recreate', 'Ricrea la lobby']] : []), ['list', 'Altre lobby']], bad: true };
    if (code === CLOSE.KICKED) return { title: 'Espulsione dalla lobby', text: error, buttons: [['list', 'Altre lobby'], ['retry', 'Chiedi di rientrare']], bad: true };
    if (code === CLOSE.DENIED) return { title: 'Richiesta rifiutata', text: error, buttons: [['list', 'Altre lobby']], bad: true };
    if (code === CLOSE.NO_ANSWER) return { title: 'Nessuna risposta', text: error, buttons: [['retry', 'Invia di nuovo'], ['list', 'Altre lobby']], bad: true };
    if (conn.unreached) return { title: 'Lobby non raggiungibile', text: remote ? `${error} Controlla che siate sulla stessa rete e che il gioco sia avviato su quel computer.` : `${error} Riavvia il gioco con «npm start», poi riprova.`, buttons: [['retry', 'Riprova'], ...(remote ? [['address', 'Cambia indirizzo']] : []), ['list', 'Altre lobby']], bad: true };
    return { title: 'Impossibile unirsi', text: error, buttons: [['list', 'Altre lobby'], ...(code === CLOSE.VERSION || code === CLOSE.GAME ? [] : [['retry', 'Riprova']])], bad: true };
  }
  function drawStatus(ctx) {
    const o = statusOf(), w = 340, h = 132, x = (W - w) / 2, y = 62, face = to?.name || wait?.host ? to : null;
    // Quando la domanda cambia, la scelta torna sulla prima risposta.
    const first = o.buttons[0][0];
    if (first !== asked || !o.buttons.some(([id]) => id === status.sel)) { status.sel = asked = first; askedAt = t; }
    status.begin();
    chrome.header(ctx, status, 'Partita in LAN', { accent: C.pink, t });
    board(ctx, x, y, w, h, { accent: o.bad ? C.red : C.pink, alpha: 0.95 });
    const tx = face?.name ? x + 76 : x + 16, tw = x + w - 14 - tx;
    if (face?.name) drawFace(ctx, art, face, 48, x + 16, y + 18);
    art.text(ctx, fitText(art, o.title, tw, { font: 'big' }), tx, y + 17, { color: C.yellow, shadow: null, font: 'big' });
    wrapText(art, o.text, tw, { font: 'small' }).forEach((l, i) => art.text(ctx, l, tx, y + 36 + i * 12, { color: C.cream, shadow: null, font: 'small' }));
    if (o.spin) for (let i = 0; i < 3; i++) chip(ctx, x + w - 34 + i * 7, y + 19, 4, 4, Math.floor(t * 4) % 3 === i ? C.yellow : C.violet, 1);
    const n = o.buttons.length, bw = Math.min(150, Math.floor((w - 24 - (n - 1) * 8) / n)), bx = x + (w - n * bw - (n - 1) * 8) / 2;
    o.buttons.forEach(([id, label], i) => chrome.button(ctx, status, id, label, bx + i * (bw + 8), y + h - 34, bw, 22, i || n === 1 ? {} : { color: C.orange }));
    chrome.footer(ctx, [['side', 'Scegli'], ['ok', 'Conferma'], ['back', 'Lobby in rete']]);
    status.end();
  }

  return {
    music: 'lobby',
    get connection() { return conn; },
    get session() { return session; },
    get room() { return room; },
    get voice() { return voice; },
    /** Le due viste coi comandi: per le prove. */
    views: { room: roomView, list: lobbies },

    /** Può comparire un avviso: non si sta scrivendo, rispondendo a una domanda o aspettando di partire. */
    get calm() { return !['address', 'profile', 'name'].includes(view) && !dialog.open && !visit.open && (conn.status === 'fermo' || (conn.status === 'dentro' && room?.stage === 'lobby')); },
    accept(i) { accept(i); },

    /** `profile`: si torna dal Garage, sulla scheda del pilota. `link`: {remote, pass}, la lobby di un link. `invite`: un invito accettato altrove. */
    enter({ profile: card = false, link = null, invite = null } = {}) {
      shown = true; if (lostAt !== null) lostAt = 0; if (wait) wait.at -= t; askedAt = 0; t = 0; sendAt = 0; view = conn.status === 'fermo' ? 'list' : 'room';
      // Tornati dalla gara: la sessione si chiude, il collegamento no. Ma se intanto è partita la gara dopo e il cambio di
      // schermata l'ha scavalcata, è quella da mostrare.
      if (session && !session.begun && !session.over) { startNetRace(session); return; }
      const fromRace = !!session;
      session?.destroy(); session = null;
      const p = save.profile?.picks?.[0];
      if (!dirty && conn.status !== 'dentro') me.name = cleanName(nameNow());   // può essere entrato un altro account
      if (p && !dirty && (p.char !== me.char || (p.body !== me.body && !(conn.status === 'dentro' && borrowed())))) { me.char = cleanChar(p.char, me.char); me.body = cleanBody(p.body, me.body); dirty = true; }
      if (card) dirty = true;   // il vestito può essere cambiato
      app?.scene?.set('notte');
      audio.music('lobby');
      roomView.enter();
      sendCard();   // può essere entrato un altro account, o cambiato il titolo
      // Chi è stato espulso mentre correva lo legge qui: rientrare è una sua scelta, non una conseguenza.
      if (conn.status === 'chiuso' && !fromRace) goList(); else if (conn.status === 'fermo') lobbies.enter();
      if (invite) accept(invite); else if (link) join(link.remote, link.pass);
      // Il nome si chiede una volta sola: chi non lo scrive tiene quello con cui è nato l'account.
      if (card) openProfile('garage'); else if (!isNamed(save.active) && !save.get?.(ASKED)) { save.set?.(ASKED, true); openProfile('name'); }
    },
    leave() { shown = false; profile.leave(); address.leave(); naming.leave(); if (view === 'name') view = 'list'; dialog.close(); visit.close(); },

    update(dt) {
      t += dt; toastT -= dt;
      sync(); voice.update();
      // In una pagina sicura alcuni telefoni non aprono nessun filo col server: si torna a quella normale.
      if (!blocked && ((!net.met && net.misses >= 2) || (conn.unreached && !conn.remote))) { blocked = true; app?.roomBlocked?.(); }
      if (view === 'profile') { profile.update(dt); return; }
      if (view === 'address') { address.update(dt); return; }
      if (view === 'name') { naming.update(dt); return; }
      if (dialog.open) { dialog.update(); return; }
      if (visit.open) { visit.update(dt); return; }
      if (view === 'list') { lobbies.update(dt); return; }
      if (conn.status === 'dentro' && room) { roomView.update(dt, room, conn.me); return; }
      const ev = status.update();
      if (!ev) return;
      if (ev.type === 'back' || (ev.type === 'ok' && ['back', 'list', 'cancel'].includes(ev.id))) goList();
      else if (ev.type !== 'ok' || t < askedAt + STILL) return;
      else if (ev.id === 'retry') { wait = null; conn.open(); }
      else if (ev.id === 'address') { const { remote } = conn; goList(); openAddress(remote); }
      else if (ev.id === 'recreate') recreate();
      else if (ev.id === 'move') app.moveTo(conn.remote);
    },

    /** Sotto al «?»: la scelta appena fatta deve arrivare lo stesso, prima che chi ospita dia il via. */
    behind(dt) { t += dt; sync(); voice.update(); },

    draw(ctx) {
      if (app?.scene) app.scene.draw(ctx); else drawRoad(ctx, 'notte', t);
      if (view === 'profile') { profile.draw(ctx); return; }
      if (view === 'address') { address.draw(ctx); return; }
      if (view === 'name') { naming.draw(ctx); return; }
      if (view === 'list') lobbies.draw(ctx, me.name);
      else if (conn.status === 'dentro' && room) roomView.draw(ctx, room, conn.me, conn.server, conn.remote); else drawStatus(ctx);
      if (visit.open || dialog.open) app?.help?.clear();     // sotto a una finestra il «?» non risponde
      if (visit.open) visit.draw(ctx, room?.members);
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
