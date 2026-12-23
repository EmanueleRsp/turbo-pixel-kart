// Schermata di gara: caricamento, sorvolo, gara, pausa, arrivo e risultati. Vale per sessioni locali e in rete.
import { PHASE, MODE } from '/shared/constants.js';
import { C, W, H, rect, chip, board, kerb, ease, wrapText } from './kit.js';
import { drawMap, themeOf, nameOf } from './track-art.js';
import { createPauseMenu } from './pause.js';
import { createResults, collectResults } from './results.js';
import { PLAYER_COLORS } from '../game/setup.js';
import { drawTouch } from './touch-overlay.js';
import { padWord } from './pad-art.js';
import { areasFor, drawDividers, SPARE } from './split.js';

const FLYOVER_S = 6.5;
const FINISH_S = 3.2;
const TIPS = [
  'Tieni premuto il salto in curva: più a lungo derapi, più forte è il turbo.',
  'Accelera quando il conto passa dal due all\'uno per la partenza razzo.',
  'Sta\' in scia a un kart per un secondo: arriva il turbo.',
  'Salta sulle rampe: l\'acrobazia regala un turbo all\'atterraggio.',
  'Ogni moneta ti rende un po\' più veloce, fino a dieci.',
  'Tieni un oggetto premuto per portartelo dietro come scudo.',
  'Il megafono è l\'unica difesa dalla corona.',
  'Nelle zone antigravità urtare gli altri dà velocità.',
  'Il fantasmino ruba un oggetto e ti rende intoccabile.',
];

export function createRaceScreen(app) {
  const { art, input, audio, renderer, hud, chrome } = app;
  const pause = createPauseMenu(app), results = createResults(app);
  let job = null, session = null, state = 'load', t = 0, token = 0, finishT = 0, tip = '', watch = null, musicOn = false, outcome = null, focused = false;

  const split = () => session.localIdxs.length > 1;
  let gone = [];             // giocatori già segnalati senza gamepad
  const mine = () => (spectating() ? [] : session.localIdxs).map((i) => session.race.karts[i]).filter(Boolean);
  const myRaceDone = () => mine().length > 0 && mine().every((k) => k.finished || k.out);

  function views() {
    const intro = state === 'intro', after = state === 'finish' || state === 'results';
    const one = (idx, area, n) => {
      const k = session.race.karts[idx], out = k?.out && !after, done = !!k && (k.finished || k.out);
      // Chi è eliminato dalla battaglia segue il primo ancora in campo: del suo kart non resta nulla da guardare.
      const kartIdx = out ? session.race.standings().find((i) => !session.race.karts[i].out) ?? idx : idx;
      const mode = intro ? 'flyover' : after || (done && !out) ? 'orbit' : 'chase';
      return { kartIdx, ...area, ...(split() ? { player: n } : {}), lookBack: !done && state === 'run' && looks[n], mode, ...(intro ? { t: Math.min(1, t / FLYOVER_S) } : {}) };
    };
    const [full] = areasFor(1);
    if (intro) return [one(session.localIdxs[0], full, 0)];
    if (spectating()) return [{ ...one(session.spectator ? session.localIdxs[0] : watched(), full, 0), mode: 'chase' }];
    return areasFor(session.localIdxs.length).map((area, n) => one(session.localIdxs[n], area, n));
  }
  const looks = [], doneAt = [];     // per giocatore: guarda dietro, istante dell'arrivo

  /** In rete chi arriva a gara iniziata guarda: la sessione gli presta un kart da seguire e lo cambia lei coi comandi. */
  const spectating = () => !!session.spectator || !session.localIdxs.length;
  function watched() {
    const order = session.race.standings();
    if (watch === null || !order.includes(watch)) watch = order[0] ?? 0;
    return watch;
  }

  async function load() {
    const my = ++token;
    await app.nextFrame(); await app.nextFrame();
    if (my !== token) return;
    const t0 = performance.now();
    try {
      session = job.session || job.make();
      await renderer.loadTrack(session.track, art);
      // Un kart per volta: la scheda continua a muoversi e il primo sorpasso in gara non fa scatti.
      for (const player of session.race.config.players) {
        if (my !== token) return;
        renderer.warm?.([player]);
        await new Promise((r) => setTimeout(r, 0));
      }
    } catch (e) {
      console.error('Gara non avviata:', e);
      if (my === token) { app.toast('Questa gara non si è potuta avviare'); job.quit(); }
      return;
    }
    // In locale la scheda resta il tempo di leggere il consiglio; in rete gli altri stanno già partendo.
    const wait = session.kind === 'net' ? 0 : 900 - (performance.now() - t0);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    if (my !== token) return;
    hud.reset(session.track, session);
    input.flush();
    t = 0; doneAt.length = 0;
    if (session.kind === 'net' || job.skipIntro || session.track.arena) startRun();
    else { state = 'intro'; audio.jingle('intro'); }
  }

  function startRun() {
    state = 'run'; t = 0;
    input.flush();
    input.setTouchGame(true);
    session.update(performance.now());
    // Solo se la pagina ha perso il fuoco durante il caricamento: col gamepad si gioca anche senza averla mai cliccata.
    if (session.kind === 'local' && (document.hidden || (focused && !document.hasFocus()))) openPause();
  }

  function raceMusic(events) {
    if (events.some((e) => e.type === 'go') || (!musicOn && session.race.phase === PHASE.RACING)) {
      musicOn = true; audio.music(session.track.arena ? 'battaglia' : session.track.id);
    }
  }

  function openPause({ by = '', lost = [] } = {}) {
    if (state !== 'run' || pause.open) return;
    pause.show({ net: session.kind === 'net', canRestart: !!job.restart, players: session.localIdxs.length, by, lost });
    session.setPaused?.(true);
    input.setTouchGame(false);
    if (session.kind === 'local') audio.stopEngines();
    audio.sfx('pausa');
  }
  function closePause() {
    // Chi è rimasto senza pad durante la pausa l'ha già letto lì: la si può chiudere una volta sola.
    gone = input.missing;
    pause.hide(); session.setPaused?.(false); input.flush(); input.setTouchGame(true);
  }

  /** Chi ha premuto pausa, se in più giocatori si può dire. */
  const pausedBy = () => { const n = split() ? session.localIdxs.findIndex((_, i) => input.menu(i).pause) : -1; return n < 0 ? '' : `G${n + 1}`; };

  /** Un gamepad che sparisce mentre si guida ferma la gara locale; in rete si può solo avvisare. */
  function watchPads() {
    const now = input.missing, fresh = now.filter((n) => !gone.includes(n));
    gone = now;
    if (!fresh.length || state !== 'run' || spectating()) return false;
    if (session.kind === 'net') { app.toast('Gamepad scollegato: puoi continuare con la tastiera'); return false; }
    openPause({ lost: now });
    return true;
  }

  function finish() {
    state = 'finish'; finishT = 0;
    input.setTouchGame(false);
  }

  function showResults() {
    state = 'results'; audio.stopEngines();
    outcome = collectResults(session, job);
    results.show(outcome, job.actions(outcome));
    audio.music('podio');
  }

  function runInputs() {
    const waiting = session.race.phase === PHASE.COUNTDOWN;
    session.localIdxs.forEach((_, n) => {
      const i = input.read(n, { waiting });
      looks[n] = i.look;
      session.setInput(n, i);
    });
  }

  return {
    get session() { return session; },
    get state() { return state; },
    enter(params) {
      job = params; session = null; state = 'load'; t = 0; watch = null; musicOn = false; outcome = null;
      looks.length = 0; focused = document.hasFocus();
      // Un gamepad già spento nei menu non è una novità: chi è arrivato fin qui sta usando altro.
      gone = input.seated ? [] : input.missing;
      pause.hide(); results.hide();
      tip = TIPS[Math.floor(Math.random() * TIPS.length)];
      audio.music(null);
      load();
    },
    leave() {
      token++;
      input.setTouchGame(false);
      audio.stopEngines();
      // In rete chiude solo la gara: la connessione è della lobby e resta aperta.
      session?.destroy();
      session = null;
    },
    onBlur() { if (session?.kind === 'local') openPause(); },

    update(dt) {
      t += dt;
      if (state === 'load') return;
      const m = input.menu(), p = input.pointer();
      if (pause.open) {
        const act = pause.update(dt);
        if (act === 'resume') closePause();
        else if (act === 'restart') job.restart();
        else if (act === 'quit') job.quit();
        if (session?.kind !== 'net') return;
      } else if (state === 'intro') {
        if (t > FLYOVER_S || (t > 0.4 && (m.ok || m.pause || p.pressed))) startRun();
        return;
      } else if (state === 'run' && watchPads()) return;
      else if (state === 'run' && m.pause) { openPause({ by: pausedBy() }); return; }

      if (!pause.open) {
        if (state === 'run') runInputs();
        if (!session.spectator && spectating() && (m.left || m.right)) {
          const order = session.race.standings(), i = order.indexOf(watched());
          watch = order[(i + (m.right ? 1 : -1) + order.length) % order.length];
        }
      }
      session.update(performance.now());
      const events = session.drainEvents();
      const frame = session.frame();
      renderer.handleEvents(events);
      hud.handleEvents(events, session);
      audio.handleEvents(events, session, frame);
      if (state !== 'results') { raceMusic(events); audio.updateEngines(frame, session.localIdxs); }

      // Il server ha chiuso la gara prima dell'arrivo (ospite uscito, collegamento perso): si torna alla lobby col motivo.
      if (session.over && state === 'run') { if (session.reason) app.toast(session.reason); job.quit(); return; }
      const over = session.race.phase === PHASE.FINISHED || session.race.isOver?.();
      if (state === 'run' && over) { if (pause.open) pause.hide(); finish(); }
      else if (state === 'finish') { finishT += dt; if (finishT > FINISH_S || (finishT > 1 && (m.ok || p.pressed))) showResults(); }
      else if (state === 'results' && !pause.open) {
        const next = results.update(dt);
        if (next) next();
      }
    },

    draw(ctx, dt) {
      if (state === 'load') return drawLoading(ctx);
      const frame = session.frame(), v = views();
      renderer.render(frame, v, session.paused ? 0 : dt);
      hud.setTouch(input.device === 'touch' && !split());
      if (v.length === 3) hud.drawOverview(ctx, frame, session, SPARE);
      if (state === 'run' || state === 'finish') hud.draw(ctx, frame, session, v, session.paused ? 0 : dt);
      else drawDividers(ctx, v.length);
      if (split() && state === 'run') v.forEach((view) => waitingNote(ctx, frame, view));
      if (state === 'intro') drawIntro(ctx);
      else if (state === 'run' && spectating()) drawWatching(ctx, frame, v[0].kartIdx);
      else if (state === 'run' && myRaceDone() && !split()) banner(ctx, session.race.config.mode === MODE.BATTLE ? `Sei fuori: guardi ${frame.karts[v[0].kartIdx]?.name ?? 'gli altri'}` : 'Arrivato! Aspettiamo gli altri…');
      if (state === 'run' && session.notice) notice(ctx, session.notice);
      if (state === 'run' && !pause.open && input.device === 'touch') drawTouch(ctx, art, input.touch);
      if (state === 'results') results.draw(ctx);
      if (pause.open) pause.draw(ctx);
    },
  };

  /** Chi ha già finito, mentre gli altri corrono: lo si dice nel suo riquadro, dopo il cartello d'arrivo. */
  function waitingNote(ctx, frame, view) {
    const k = session.race.karts[session.localIdxs[view.player]];
    if (!k?.finished && !k?.out) { doneAt[view.player] = null; return; }
    doneAt[view.player] ??= t;
    if (t - doneAt[view.player] < (k.out ? 3 : 4.6)) return;
    const text = k.out ? `Sei fuori: guardi ${frame.karts[view.kartIdx]?.name ?? ''}` : `Arrivato ${k.rank}°. Aspettiamo gli altri`;
    const w = Math.ceil(art.measure(text, { font: 'small' })) + 14, x = view.x + Math.round((view.w - w) / 2), y = view.y + 42;
    chip(ctx, x - 1, y - 1, w + 2, 16, C.ink, 3); chip(ctx, x, y, w, 14, PLAYER_COLORS[view.player], 2);
    art.text(ctx, text, x + w / 2, y + 3, { color: C.ink, shadow: null, align: 'center', font: 'small' });
  }
  function banner(ctx, text) {
    const w = Math.ceil(art.measure(text, { font: 'small' })) + 20;
    // In alto, perché sotto ci sono monete, giri e punti; col tocco scende sotto al pulsante di pausa.
    const y = input.device === 'touch' ? 26 : 8;
    chip(ctx, (W - w) / 2, y, w, 16, C.ink, 2);
    art.text(ctx, text, W / 2, y + 4, { color: C.cream, shadow: null, align: 'center', font: 'small' });
  }

  function notice(ctx, text) {
    const w = Math.ceil(art.measure(text, { font: 'small' })) + 24;
    chip(ctx, (W - w) / 2, 112, w, 22, C.ink, 3); rect(ctx, (W - w) / 2 + 4, 113, w - 8, 2, C.yellow);
    art.text(ctx, text, W / 2, 120, { color: C.cream, shadow: null, align: 'center', font: 'small' });
  }

  function drawWatching(ctx, frame, idx) {
    banner(ctx, `Stai guardando ${frame.karts[idx]?.name ?? ''}  ← →  Giochi dalla prossima`);
  }

  function drawLoading(ctx) {
    const id = job.trackId || job.session?.track.id, th = themeOf(id), inn = ease.out(t / 0.3);
    rect(ctx, 0, 0, W, H, C.ink);
    drawMap(ctx, id, 0, 0, W, H, { mirror: job.mirror });
    ctx.globalAlpha = 0.72; rect(ctx, 0, 0, W, H, C.ink); ctx.globalAlpha = 1;
    const y = 84;
    board(ctx, 0, y, Math.round(W * inn), 92, { alpha: 1 });
    kerb(ctx, 0, y - 6, W, 6, t * 50, th.accent, C.ink); kerb(ctx, 0, y + 92, W, 6, -t * 50, th.accent, C.ink);
    art.text(ctx, job.title || '', W / 2, y + 12, { color: th.accent, shadow: null, align: 'center', font: 'small' });
    art.text(ctx, nameOf(id), W / 2, y + 28, { color: C.white, shadow: C.plum, align: 'center', font: 'big', scale: 2 });
    wrapText(art, tip, 400, { font: 'small' }).forEach((l, i) => art.text(ctx, l, W / 2, y + 64 + i * 11, { color: C.sand, shadow: null, align: 'center', font: 'small' }));
    const n = Math.floor(t * 6) % 4;
    for (let i = 0; i < 3; i++) chip(ctx, W / 2 - 17 + i * 13, 210 - (n === i ? 3 : 0), 8, 8, n === i ? th.accent : C.violet, 2);
  }

  function drawIntro(ctx) {
    const inn = ease.out(t / 0.4) * (1 - ease.out((t - FLYOVER_S + 0.35) / 0.35)), th = themeOf(session.track.id), bar = Math.round(22 * inn);
    rect(ctx, 0, 0, W, bar, C.ink); rect(ctx, 0, H - bar, W, bar, C.ink);
    const name = nameOf(session.track.id), w = Math.ceil(art.measure(name, { font: 'big', scale: 2 })) + 34, x = Math.round(-w + w * inn);
    chip(ctx, x - 4, H - 78, w, 40, C.ink, 3); rect(ctx, x, H - 76, w - 8, 3, th.accent);
    art.text(ctx, name, x + 14, H - 69, { color: C.white, shadow: C.plum, font: 'big', scale: 2 });
    if (job.title) art.text(ctx, job.title, x + 14, H - 90, { color: C.cream, shadow: C.ink, font: 'small' });
    if (inn > 0.9) art.text(ctx, input.device === 'touch' ? 'Tocca per saltare' : input.device === 'pad' ? `${padWord('A', input.padKind)} per saltare` : 'Invio per saltare', W - 10, H - 15, { color: C.lilac, shadow: null, align: 'right', font: 'small' });
  }
}
