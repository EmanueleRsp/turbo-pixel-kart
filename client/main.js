// Punto d'ingresso: crea i moduli, tiene il ciclo principale e passa da una schermata all'altra.
import { createArt } from './art/index.js';
import { turnHue } from './art/cangiante.js';
import { createAudio } from './audio/index.js';
import { createRenderer } from './render/renderer.js';
import { createHud } from './ui/hud.js';
import { createLobbyScreen } from './ui/lobby.js';
import { createInput } from './game/input.js';
import { createSave } from './game/save.js';
import { arrival, cross, lobbyLink, lobbyMark, remember, wantsSecure } from './game/crossing.js';
import { createPresence } from './net/presence.js';
import { createNotices } from './net/ui-notice.js';
import { cleanLook } from '/shared/look.js';
import { parseAddress } from '/shared/net/address.js';
import { lookFor } from './game/own.js';
import { createAudioHint } from './game/audio-hint.js';
import { SEASONS, seasonOf } from './game/season.js';
import { createStage } from './ui/stage.js';
import { createTouchView } from './ui/touch-overlay.js';
import { createScreens } from './game/screens.js';
import { mountScreen, drawHint, drawCovered } from './ui/other-screens.js';
import { createChrome } from './ui/chrome.js';
import { createFlow } from './ui/flow.js';
import { createBoot } from './ui/boot.js';
import { createTitleScreen } from './ui/title.js';
import { createMainMenu } from './ui/main-menu.js';
import { createPlayersSelect } from './ui/players.js';
import { createAccounts } from './ui/accounts.js';
import { createClassSelect } from './ui/class-select.js';
import { createDriverSelect } from './ui/driver-select.js';
import { createTrackSelect, createCupSelect } from './ui/track-select.js';
import { createRulesSelect } from './ui/rules-select.js';
import { createRaceScreen } from './ui/race-screen.js';
import { createLandScreen } from './ui/land.js';
import { createGiroScreen, createGiroIntro } from './ui/giro.js';
import { createPrizeScreen } from './ui/prize.js';
import { createFinale } from './ui/finale.js';
import { createSchool } from './ui/school.js';
import { createStandings } from './ui/standings.js';
import { createPodium } from './ui/podium.js';
import { createOptions } from './ui/options.js';
import { createHowto } from './ui/howto.js';
import { createRecords } from './ui/records.js';
import { createGarage } from './ui/garage.js';
import { createPassport } from './ui/passport.js';
import { createExtra } from './ui/extra.js';
import { createNews } from './ui/news.js';
import { createVersion } from './ui/version.js';
import { createCredits } from './ui/credits.js';
import { createSecure } from './ui/secure.js';
import { createHelp } from './ui/help.js';
import { createQuick } from './ui/quick.js';
import { createUpdates } from './game/updates.js';
import { createNewsSeen } from './game/news-seen.js';
import { followUpdate } from './net/restart.js';
import { createBackdrop } from './ui/scenery.js';
import { createTransition, createToasts } from './ui/overlays.js';

const $ = (id) => document.getElementById(id);

function fatal(err) {
  console.error(err);
  const p = $('errore');
  p.hidden = false;
  p.textContent = `Il gioco si è fermato per un errore (${err?.message || err}). Ricarica la pagina per ripartire.`;
}

function start() {
  const canvas = $('gioco'), ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: false });
  ctx.imageSmoothingEnabled = false;
  let link = lobbyLink();       // il link di una lobby: ci si entra appena si arriva al menu
  const arrived = arrival(), save = createSave(undefined, arrived.text, arrived.own), input = createInput(canvas), audio = createAudio(), art = createArt();
  const renderer = createRenderer(ctx), hud = createHud(art);
  let stage = null, fullscreenOffered = false;
  stage = createStage({
    stage: $('palco'), canvas, bands: $('bande'),
    onLayout: () => { input.layoutChanged(); placeTouch(); },
    onPortrait: () => current?.onBlur?.(),
  });
  function placeTouch() { if (stage) input.touch.place(stage.area, { ...save.options.touch, voice: !!app.voice?.on }); }

  // Sul telefono il gesto Indietro chiuderebbe la pagina: una voce in più nella cronologia lo raccoglie, e vale come Esc. Al computer non si tocca niente.
  let trap = false;
  const setTrap = () => { if (trap || !matchMedia('(pointer: coarse)').matches) return; trap = true; history.pushState({ gioco: true }, ''); };
  addEventListener('popstate', () => {
    if (!trap) return;
    trap = false;
    if (name === 'title' || name === 'boot') { history.back(); return; }     // da qui si esce davvero
    setTrap(); input.back();
  });

  const waiters = [];
  const app = {
    ctx, canvas, art, audio, input, save, renderer, hud,
    /** I comandi a tocco: li disegna la schermata in cui si guida. */
    touch: createTouchView({ art, input, stage }),
    /** Si risolve dopo il prossimo disegno: serve a far vedere una scheda prima di un lavoro pesante. */
    nextFrame: () => new Promise((r) => waiters.push(r)),
    applyOptions() {
      const o = save.options;
      audio.setVolumes({ music: o.music, sfx: o.sfx });
      remember(o.touch.tilt || o.touch.shake || o.talk);
      if (app.voice) { app.voice.setVolume(o.voice); app.voice.setDevice(o.mic); }
      input.configure(o);
      stage.configure(o);
      for (const k of app.screens.list) k.view.stage.configure(o);
      renderer.setCalm(o.calm);
      hud.setCalm(o.calm);
      app.checkSeason();
      placeTouch();
    },
    /** La festa di oggi, o null: si riguarda la data a ogni cambio di schermata, perché il gioco può restare aperto per giorni. */
    season: null,
    checkSeason() {
      const id = save.options.parties ? seasonOf(new Date()) : '';
      if (id === (app.season?.id || '')) return;
      app.season = SEASONS.find((s) => s.id === id) || null;
      art.setSeason(id); app.scene.setSeason(id, art);
    },
    async toggleFullscreen() {
      if (await stage.toggleFullscreen()) return;
      // Il browser lo concede solo a un tasto o a un clic, non al pulsante di un gamepad.
      app.toast(input.device === 'pad' ? 'Per lo schermo intero premi F sulla tastiera' : 'Lo schermo intero qui non è disponibile');
    },
    /** Al primo tocco dal titolo su un telefono si prova lo schermo intero; chi lo toglie dalle opzioni non se lo ritrova. */
    autoFullscreen() {
      if (fullscreenOffered || document.fullscreenElement) return;
      fullscreenOffered = true;
      if (input.device === 'touch') stage.toggleFullscreen();
    },
  };
  /** La lobby in cui si è, come un link: `back` è il permesso di rientrarci, anche se non è aperta a tutti. */
  const roomLink = () => { const { status, remote, back, pass } = screens.lobby.connection; return status === 'fermo' ? null : { remote, pass: back || pass }; };
  /** Col movimento del telefono (`tilt`) o col microfono (`talk`): la stessa pagina in `https`, con tutto ciò che c'è qui. `link`: la lobby in cui entrare, se non si è già in una. */
  app.goSecure = ({ talk = false, tilt = false, link: to = roomLink() } = {}) => {
    if (talk) { save.options.talk = true; save.persist(); }
    cross(save.carry({ touch: tilt ? { ...save.options.touch, tilt: true, shake: true } : save.options.touch }), true, { link: to });
  };
  /** Il gioco di questo computer si è spento: si continua sulla pagina di chi ospita, col proprio account. */
  app.moveTo = (to) => cross(save.carry({ touch: { ...save.options.touch, tilt: false, shake: false } }), false, { to, link: { remote: null, pass: '' } });
  /** Alcuni telefoni aprono la pagina sicura ma non la stanza: se il server c'è, si torna alla pagina normale e alla levetta. */
  app.roomBlocked = async () => {
    const { touch, talk } = save.options;
    if (location.protocol !== 'https:' || !(touch.tilt || touch.shake || talk) || !(await fetch('/api/version', { cache: 'no-store' }).then((r) => r.ok, () => false))) return;
    remember(false);
    cross(save.carry({ touch: { ...touch, tilt: false, shake: false }, note: 'stanza' }), false, { link: roomLink() });
  };
  /** Accende o spegne il microfono: dalla lobby o in gara, solo se la voce è attiva. */
  app.toggleMic = () => {
    const why = app.voice.toggle();
    if (why === 'no') app.toast('Questo browser non dà accesso al microfono');
    else if (why && driving()) app.toast('Il microfono si attiva dalla lobby');     // cambiare pagina in gara vorrebbe dire lasciarla
    else if (why) app.secure.ask('voce', { yes: () => app.goSecure({ talk: true }) });
  };
  /** Gli altri schermi collegati, quando si gioca in locale su tutti. */
  app.screens = createScreens({
    mount: (win) => mountScreen(win, { input, options: save.options }), say: (text) => app.toast(text),
    main: { get full() { return !!document.fullscreenElement; }, fill: () => stage.toggleFullscreen() },
  });
  app.useScreens = (on) => {
    input.flush();       // tenendo premuta la direzione si accenderebbe e spegnerebbe di continuo
    // Le finestre le apre solo un tasto o un clic: a chi comanda col gamepad si dice.
    if (!app.screens.set(on)) app.toast('Per aprire l\'altro schermo premi un tasto della tastiera o clicca');
  };
  app.scene = createBackdrop();
  app.chrome = createChrome(app);
  app.help = createHelp(app);
  app.quick = createQuick(app);
  app.secure = createSecure(app);
  const toasts = createToasts(app), transition = createTransition();
  app.toast = toasts.show;
  app.flow = createFlow(app);
  app.updates = createUpdates({ follow: followUpdate });
  app.newsSeen = createNewsSeen(save);
  // Chi è in rete vede chi gioca qui, e che cosa sta facendo.
  app.net = createPresence({
    me: () => {
      const a = save.active, char = a.profile.picks[0].char, { connection: conn } = screens.lobby, inside = conn.status === 'dentro';
      return { name: a.name, char, ...cleanLook(lookFor(a, char)), doing: driving() ? 'gara' : inside ? 'lobby' : 'menu', at: inside ? conn.server.id : '', visible: save.options.online };
    },
  });
  Object.defineProperty(app, 'linked', { get: () => !!link });
  /** La voce nella lobby: c'è solo quando la lobby è aperta. */
  Object.defineProperty(app, 'voice', { get: () => screens.lobby.voice });
  /** Schermate in cui un avviso non interrompe niente. */
  const CALM = new Set(['main', 'accounts', 'players', 'class', 'driver', 'cup', 'track', 'rules', 'giro', 'options', 'howto', 'records', 'garage', 'passport', 'extra', 'news', 'version', 'credits', 'lobby']);
  const notices = createNotices({
    art, input, audio, chrome: app.chrome, net: app.net,
    where: () => { const free = CALM.has(name) && !transition.busy && !app.help.open && !app.quick.open && !app.secure.open && !input.capturing && document.activeElement?.tagName !== 'INPUT' && !(name === 'main' && screens.main.invite.open) && (name !== 'lobby' || screens.lobby.calm); return { invites: free, home: free && !save.get('profiloQui') && (name === 'main' || name === 'lobby'), lobby: !!link || screens.lobby.connection.status === 'dentro' }; },
    act: {
      accept: (invite) => { if (name === 'lobby') screens.lobby.accept(invite); else app.go('lobby', { invite }); },
      home: ({ door }) => location.assign(`${door}/${link || screens.lobby.connection.status === 'dentro' ? `#${lobbyMark({ remote: screens.lobby.connection.remote ?? parseAddress(location.host), pass: link?.pass ?? '' })}` : ''}`),
      stay: () => save.set('profiloQui', true),      // la scelta vale per questo browser: non si richiede ogni volta
    },
  });

  const screens = {
    boot: createBoot(app), title: createTitleScreen(app), main: createMainMenu(app), accounts: createAccounts(app), players: createPlayersSelect(app), class: createClassSelect(app), driver: createDriverSelect(app),
    cup: createCupSelect(app), track: createTrackSelect(app), rules: createRulesSelect(app), race: createRaceScreen(app), land: createLandScreen(app), school: createSchool(app),
    giro: createGiroScreen(app), 'giro-intro': createGiroIntro(app), prize: createPrizeScreen(app), finale: createFinale(app),
    standings: createStandings(app), podium: createPodium(app), options: createOptions(app), howto: createHowto(app), records: createRecords(app), garage: createGarage(app), passport: createPassport(app),
    extra: createExtra(app), news: createNews(app), version: createVersion(app), credits: createCredits(app),
    lobby: createLobbyScreen({ art, audio, input, save, startNetRace: (s) => app.flow.startNetRace(s), exit: () => app.go('main'), app }),
  };
  let current = null, name = '';
  const driving = () => name === 'race' || name === 'school';

  function swap(to, params) {
    current?.leave?.();
    app.help.hide(); app.quick.hide(); app.secure.close();
    app.checkSeason();
    if (to === 'lobby') app.screens.close();       // in rete ognuno ha il suo computer
    current = screens[to]; name = to;
    if (to !== 'boot' && to !== 'title') setTrap();
    input.flush();
    ctx.globalAlpha = 1;
    if (current.music) audio.music(current.music);
    if (to === 'main') greet();
    current.enter(params);
  }
  /** Chi ha aperto il link di una lobby ci entra appena c'è il menu; prima però sceglie se farlo col profilo che ha già su questo computer. */
  function follow() { if (name === 'main' && link && !notices.open && !notices.due() && (app.net.met || app.net.misses)) {
    const to = link, go = () => app.go('lobby', { link: to });
    link = null;
    if (to.secure && location.protocol === 'http:' && !globalThis.isSecureContext) app.secure.ask('link', { no: go, yes: () => app.goSecure({ talk: true, tilt: matchMedia('(pointer: coarse)').matches, link: to }) }); else go();
  } }
  /** Una volta sola, dopo un passaggio tra le due pagine: ciò che va saputo. */
  function greet() {
    const { note, doubled, full } = save.met;
    Object.assign(save.met, { note: '', doubled: [], full: [] });
    if (full.length) app.toast(`Non c'è posto per ${full.join(', ')}: gli account qui sono già ${save.accounts.length}`);
    else if (doubled.length) app.toast(`Due versioni di ${doubled.join(', ')}: le trovi tutte e due tra gli account`);
    else if (note === 'stanza') app.toast('In LAN su questo telefono si usa la levetta');
  }
  /** Cambia schermata con la tendina a scacchi. */
  app.go = (to, params) => transition.start(() => swap(to, params), !current || name === 'boot');
  app.applyOptions();

  const hint = createAudioHint({
    audio, show: app.toast, device: () => input.device,
    wanted: () => !!(globalThis.AudioContext || globalThis.webkitAudioContext) && save.options.music + save.options.sfx > 0,
  });
  input.on({
    gesture: (win, e) => {
      audio.unlock();
      if (app.voice) app.voice.unlock();
      // In piena gara non si aprono né si spostano finestre: ruberebbero i tasti a chi guida.
      return (e.type === 'keydown' ? !e.repeat : e.type === 'pointerdown') && !(driving() && current.busy) && app.screens.gesture(win, e.code);
    },
    pad: () => hint.pad(performance.now()),
    blur: () => current?.onBlur?.(),
    hotkey: (code, win) => {
      if (code !== 'KeyF' || input.capturing) return;
      const other = app.screens.kid(win);
      if (other) app.screens.flip(other); else app.toggleFullscreen();
    },
    mic: () => app.toggleMic(),
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) { audio.resume(); return; }
    audio.suspend();
    for (const k of app.screens.list) drawCovered(k.view.ctx, art);     // da qui in poi il ciclo è fermo
  });

  // Dall'avviso del browser si torna indietro alla pagina com'era: riaperta da capo, rientra nella lobby scritta nell'indirizzo.
  addEventListener('pageshow', (e) => { if (e.persisted && location.hash) location.reload(); });
  if (wantsSecure()) cross(save.carry(), true, { link });     // il gioco si apre lo stesso: chi torna indietro dall'avviso lo trova pronto

  let last = performance.now(), failures = 0, lastVoiceOn = false, spokeAt = -Infinity, heardAt = -Infinity;
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    try {
      turnHue(dt, save.options.calm);
      app.screens.update();
      // la voce cambia stato (ingresso in lobby, cambio regola, uscita): aggiorna il pulsante a tocco
      const von = !!app.voice?.on;
      if (von !== lastVoiceOn) { lastVoiceOn = von; placeTouch(); }
      if (von && save.options.duck) { if (app.voice.speaking) spokeAt = now; if (app.voice.hearing) heardAt = now; }
      audio.duck(now - spokeAt < 700, now - heardAt < 700);       // le pause tra una parola e l'altra non fanno risalire il volume
      input.poll(performance.now());
      hint.update(performance.now());
      if (transition.blocking) input.flush();
      app.scene.update(dt);
      app.net.update(dt);
      if (notices.update(dt) || app.secure.update()) current.behind?.(dt); else if (!(!app.help.open && app.quick.update()) && !app.help.update(dt)) { if (link && name === 'main' && !transition.busy) follow(); current.update(dt); } else current.behind?.(dt);   // sotto alle schede va avanti solo ciò che non può aspettare
      transition.update(dt);
      ctx.globalAlpha = 1;
      app.help.clear(); app.quick.clear();
      current.draw(ctx, dt);
      app.help.draw(ctx);
      app.quick.draw(ctx);
      app.secure.draw(ctx);
      if (notices.open) notices.draw(ctx);
      ctx.globalAlpha = 1;
      const others = app.screens.list, hot = !(driving() && !current.pointing) && !(name === 'land' && !current.menu.open) && input.device === 'mouse';
      // Chi non ha una sua immagine (menu, risultati, podio) mostra la stessa della principale.
      for (const k of others) { k.view.ctx.globalAlpha = 1; if (!k.drawn) k.view.ctx.drawImage(canvas, 0, 0); }
      toasts.draw(ctx, dt);
      transition.draw(ctx);
      app.touch.settle(transition.blocking || app.help.open || app.quick.open || app.secure.open);
      stage.cursor(dt, input, hot);
      for (const k of others) {
        toasts.draw(k.view.ctx, 0);
        transition.draw(k.view.ctx);
        if (!(driving() && current.busy)) drawHint(k.view.ctx, art, app.screens.hint(k));
        k.view.stage.cursor(dt, input, hot);
      }
      failures = 0;
      for (const r of waiters.splice(0)) r();
    } catch (e) {
      // Un fotogramma storto non deve fermare il gioco; se però si ripete, meglio dirlo che restare su uno schermo fermo.
      console.error(e);
      if (++failures === 30) fatal(e);
    }
  }

  // Appiglio per le prove automatiche e per la diagnosi dalla console.
  globalThis.tpk = { app, screens, get screen() { return name; }, get current() { return current; } };
  app.net.start();
  swap('boot');
  requestAnimationFrame(loop);
}

try { start(); } catch (e) { fatal(e); }
