// Punto d'ingresso: crea i moduli, tiene il ciclo principale e passa da una schermata all'altra.
import { createArt } from './art/index.js';
import { createAudio } from './audio/index.js';
import { createRenderer } from './render/renderer.js';
import { createHud } from './ui/hud.js';
import { createLobbyScreen } from './ui/lobby.js';
import { createInput } from './game/input.js';
import { createSave } from './game/save.js';
import { createAudioHint } from './game/audio-hint.js';
import { createStage } from './ui/stage.js';
import { createChrome } from './ui/chrome.js';
import { createFlow } from './ui/flow.js';
import { createBoot } from './ui/boot.js';
import { createTitleScreen } from './ui/title.js';
import { createMainMenu } from './ui/main-menu.js';
import { createPlayersSelect } from './ui/players.js';
import { createClassSelect } from './ui/class-select.js';
import { createDriverSelect } from './ui/driver-select.js';
import { createTrackSelect, createCupSelect } from './ui/track-select.js';
import { createRulesSelect } from './ui/rules-select.js';
import { createRaceScreen } from './ui/race-screen.js';
import { createStandings } from './ui/standings.js';
import { createPodium } from './ui/podium.js';
import { createOptions } from './ui/options.js';
import { createHowto } from './ui/howto.js';
import { createRecords } from './ui/records.js';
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
  const save = createSave(), input = createInput(canvas), audio = createAudio(), art = createArt();
  const renderer = createRenderer(ctx), hud = createHud(art);
  const stage = createStage({ stage: $('palco'), canvas, bands: $('bande'), onLayout: () => input.layoutChanged() });

  const waiters = [];
  const app = {
    ctx, canvas, art, audio, input, save, renderer, hud,
    /** Si risolve dopo il prossimo disegno: serve a far vedere una scheda prima di un lavoro pesante. */
    nextFrame: () => new Promise((r) => waiters.push(r)),
    applyOptions() {
      const o = save.options;
      audio.setVolumes({ music: o.music, sfx: o.sfx });
      input.configure(o);
      stage.configure(o);
      renderer.setCalm(o.calm);
      hud.setCalm(o.calm);
    },
    async toggleFullscreen() {
      if (await stage.toggleFullscreen()) return;
      // Il browser lo concede solo a un tasto o a un clic, non al pulsante di un gamepad.
      app.toast(input.device === 'pad' ? 'Per lo schermo intero premi F sulla tastiera' : 'Lo schermo intero qui non è disponibile');
    },
  };
  app.scene = createBackdrop();
  app.chrome = createChrome(app);
  const toasts = createToasts(app), transition = createTransition();
  app.toast = toasts.show;
  app.flow = createFlow(app);

  const screens = {
    boot: createBoot(app), title: createTitleScreen(app), main: createMainMenu(app), players: createPlayersSelect(app), class: createClassSelect(app), driver: createDriverSelect(app),
    cup: createCupSelect(app), track: createTrackSelect(app), rules: createRulesSelect(app), race: createRaceScreen(app),
    standings: createStandings(app), podium: createPodium(app), options: createOptions(app), howto: createHowto(app), records: createRecords(app),
    lobby: createLobbyScreen({ art, audio, input, save, startNetRace: (s) => app.flow.startNetRace(s), exit: () => app.go('main'), app }),
  };
  let current = null, name = '';

  function swap(to, params) {
    current?.leave?.();
    current = screens[to]; name = to;
    input.flush();
    ctx.globalAlpha = 1;
    if (current.music) audio.music(current.music);
    current.enter(params);
  }
  /** Cambia schermata con la tendina a scacchi. */
  app.go = (to, params) => transition.start(() => swap(to, params), !current || name === 'boot');
  app.applyOptions();

  const hint = createAudioHint({
    audio, show: app.toast,
    wanted: () => !!(globalThis.AudioContext || globalThis.webkitAudioContext) && save.options.music + save.options.sfx > 0,
  });
  input.on({
    gesture: () => audio.unlock(),
    pad: () => hint.pad(performance.now()),
    blur: () => current?.onBlur?.(),
    hotkey: (code) => { if (code === 'KeyF' && !input.capturing) app.toggleFullscreen(); },
  });

  document.addEventListener('visibilitychange', () => { if (document.hidden) audio.suspend(); else audio.resume(); });

  let last = performance.now(), failures = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    try {
      input.poll(performance.now());
      hint.update(performance.now());
      if (transition.blocking) input.flush();
      app.scene.update(dt);
      current.update(dt);
      transition.update(dt);
      ctx.globalAlpha = 1;
      current.draw(ctx, dt);
      ctx.globalAlpha = 1;
      toasts.draw(ctx, dt);
      transition.draw(ctx);
      stage.cursor(dt, input, name !== 'race' && input.device === 'mouse');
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
  swap('boot');
  requestAnimationFrame(loop);
}

try { start(); } catch (e) { fatal(e); }
