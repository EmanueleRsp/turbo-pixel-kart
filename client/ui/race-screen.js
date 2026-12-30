// Schermata di gara: caricamento, sorvolo, gara, pausa, arrivo e risultati. Vale per sessioni locali e in rete.
import { GIRO_OPEN, PHASE, MODE } from '/shared/constants.js';
import { mates } from '/shared/sim/teams.js';
import { C, W, H, rect, chip, board, kerb, ease, wrapText } from './kit.js';
import { drawMap, themeOf, nameOf } from './track-art.js';
import { createPauseMenu } from './pause.js';
import { createDuelTalk } from './duel-talk.js';
import { createVoices } from '../audio/voices.js';
import { drawGoals } from './relic-goals.js';
import { createResults, collectResults } from './results.js';
import { createReplay } from './replay-screen.js';
import { createReel } from '../game/replay.js';
import { createRumble } from '../game/rumble.js';
import { PLAYER_COLORS } from '../game/setup.js';
import { applyOutcome } from '../game/rewards.js';
import { createDirector, shotText } from '../game/director.js';
import { padWord } from './pad-art.js';
import { areasFor, areasOn, drawDividers, SPARE } from './split.js';
import { inPlay, seenByAll } from '../game/veil.js';
import { createTips } from './tips.js';

const FLYOVER_S = 6.5;
const FINISH_S = 3.2;
const OUT_S = 2.4;                 // eliminati: tanto si resta a guardare dove si è usciti, poi tocca alla regia

export function createRaceScreen(app) {
  const { art, input, audio, renderer, hud, chrome } = app;
  const tips = createTips(app), pause = createPauseMenu(app), results = createResults(app), talk = createDuelTalk(app), replay = createReplay(app), rumble = createRumble(input);
  let reel = null;           // la pellicola di questa gara, se poi si rivede
  let job = null, session = null, state = 'load', t = 0, token = 0, finishT = 0, tip = null, watch = null, musicOn = false, outcome = null, focused = false, voices = null;

  const director = createDirector(), outAt = [];
  /** Nell'eliminazione chi è fuori, o chi guarda soltanto, segue i duelli scelti dalla regia. */
  const directed = () => !!session.race.config.rules?.knockout;
  const split = () => session.localIdxs.length > 1;
  /** Su quanti schermi si dividono i giocatori: solo finché si corre, il resto si vede uguale su tutti. */
  const spread = () => (split() && (state === 'run' || state === 'finish') ? Math.min(session.localIdxs.length, app.screens?.count ?? 1) : 1);
  let screens = 1;
  let gone = [];             // giocatori già segnalati senza gamepad
  const seats = () => (spectating() ? [] : session.localIdxs), mine = () => seats().map((i) => session.race.karts[i]).filter(Boolean);
  const myRaceDone = () => mine().length > 0 && mine().every((k) => k.finished || k.out);

  function views() {
    const intro = state === 'intro', after = state === 'finish' || state === 'replay' || state === 'results';
    const one = (idx, area, n) => {
      const k = session.race.karts[idx], out = k?.out && !after, done = !!k && (k.finished || k.out);
      // Chi è eliminato dalla battaglia segue il primo ancora in campo, dall'eliminazione il duello del momento: del suo kart non resta nulla da guardare.
      if (!out) outAt[n] = null; else outAt[n] ??= t;
      const kartIdx = after && k?.out ? session.race.standings()[0] : !out || t - outAt[n] < OUT_S ? idx : directed() ? director.idx : stillIn(k) ?? idx;
      const mode = intro ? 'flyover' : after || (done && !out) ? 'orbit' : 'chase';
      // `guest`: si guarda la gara di un altro, e il suo cartello d'arrivo non è per questa vista. `own`: il kart di chi gioca qui.
      // `eyes`: finché gioca, vede coi suoi occhi e chi è invisibile gli sfugge. Il riquadro di chi è fuori lo guardano anche gli altri: vale per chi, su questo schermo, è ancora in campo.
      return { kartIdx, own: idx, ...(state === 'run' && k && !spectating() ? { eyes: done ? inPlay(session.race.karts, session.localIdxs) : [idx] } : {}), guest: kartIdx !== idx, ...area, ...(split() ? { player: n } : {}), lookBack: !done && state === 'run' && looks[n], mode, ...(intro ? { t: Math.min(1, t / FLYOVER_S) } : {}) };
    };
    const [full] = areasFor(1);
    if (intro) return [one(session.localIdxs[0], full, 0)];
    if (spectating()) return [{ ...one(session.spectator ? session.localIdxs[0] : watched(), full, 0), mode: 'chase' }];
    return areasOn(session.localIdxs.length, spread()).map((area, n) => one(session.localIdxs[n], area, n));
  }
  /** Chi seguire da eliminati: prima un compagno ancora in campo, poi il primo della classifica. Mai chi è invisibile a chi gioca ancora qui: il riquadro direbbe dov'è. */
  function stillIn(me) {
    const alive = session.race.standings().filter((i) => !session.race.karts[i].out && seenByAll(session.race.karts, session.localIdxs, session.race.karts[i]));
    return alive.find((i) => mates(session.race.karts[i], me)) ?? alive[0];
  }
  const looks = [], doneAt = [];     // per giocatore: guarda dietro, istante dell'arrivo

  /** In rete chi arriva a gara iniziata guarda: la sessione gli presta un kart da seguire e lo cambia lei coi comandi. */
  const spectating = () => !!session.spectator || !session.localIdxs.length;
  function watched() {
    if (directed()) return Math.max(0, director.idx);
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
      const made = job.session || await job.make();
      if (my !== token) { made.destroy(); return; }   // intanto si è andati altrove
      session = made;
      await renderer.loadTrack(session.track, art, { states: session.states, rules: session.race.config.rules });
      // Un kart per volta: la scheda continua a muoversi e il primo sorpasso in gara non fa scatti.
      for (const player of session.race.config.players) {
        if (my !== token) return;
        renderer.warm?.([player]);
        await new Promise((r) => setTimeout(r, 0));
      }
    } catch (e) {
      console.error('Gara non avviata:', e);
      if (my === token) { app.toast('Impossibile avviare la gara'); job.quit(); }
      return;
    }
    // In locale la scheda resta il tempo di leggere il consiglio; in rete gli altri stanno già partendo.
    const wait = session.kind === 'net' ? 0 : 900 - (performance.now() - t0);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    if (my !== token) return;
    hud.reset(session.track, session);
    // Nei duelli parlano i rivali, e nelle terre non c'è una gara da commentare.
    voices = session.race.config.rules?.duel || session.race.config.rules?.roam ? null : createVoices();
    input.flush();
    t = 0; doneAt.length = 0;
    // Da soli contro il tempo non c'è nessuno da rivedere, e un giro di prova non è una gara.
    const { mode, players } = session.race.config;
    reel = app.save.options.replay && !job.over && mode !== MODE.TRIAL && players.length > 1 ? createReel(session) : null;
    if (session.kind === 'net' || job.skipIntro || session.track.arena) startRun();
    else {
      state = 'intro'; audio.jingle('intro');
      if (job.duel) talk.show(session.race.config.players.find((p) => p.rival), job.duel.before);
    }
  }

  function startRun() {
    state = 'run'; t = 0; screens = app.screens?.count ?? 1;      // conta chi se ne va da adesso, non dall'ultima gara
    input.flush();
    input.setTouchGame(true);
    session.update(performance.now());
    // Solo se la pagina ha perso il fuoco durante il caricamento: col gamepad si gioca anche senza averla mai cliccata.
    if (session.kind === 'local' && (document.hidden || (focused && !(input.focused ?? document.hasFocus())))) openPause();
  }

  function raceMusic(events) {
    if (events.some((e) => e.type === 'go') || (!musicOn && session.race.phase === PHASE.RACING)) {
      musicOn = true; audio.music(job.music ?? (session.track.arena ? 'battaglia' : session.track.id));
    }
  }

  function openPause({ by = '', lost = [] } = {}) {
    if (state !== 'run' || pause.open) return;
    pause.show({ net: session.kind === 'net', watch: spectating(), canRestart: !!job.restart, players: session.localIdxs.length, by, lost, screens: split() && !!app.screens?.possible, item: inHand(by) });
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

  /** L'oggetto già uscito dalla ruota di chi ha messo in pausa, o null: anche quando in più giocatori non si sa chi è stato. */
  function inHand(by) {
    if (split() && !by) return null;
    const k = mine()[by ? +by.slice(1) - 1 : 0];
    return k?.items[0] && !(k.roulette[0] > 0) ? k.items[0].id : null;
  }

  /** Chi ha premuto pausa, se in più giocatori si può dire. */
  function pausedBy() {
    if (!split()) return '';
    let n = session.localIdxs.findIndex((_, i) => input.menu(i).pause);
    // Esc e P sono di tutta la tastiera: dicono chi è stato solo se alla tastiera c'è una persona sola.
    if (n < 0 && input.device !== 'pad') { const typing = input.seats.list.flatMap((s, i) => (s.dev[0] === 'k' ? [i] : [])); if (typing.length === 1) [n] = typing; }
    return n < 0 ? '' : `G${n + 1}`;
  }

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
    // Un giro di prova non è una gara: niente tabella, niente premi.
    if (job.over) { state = 'left'; job.over(); return; }
    state = 'results'; audio.stopEngines();
    outcome = collectResults(session, job);
    if (!waiting()) record();
    results.show(outcome, job.actions(outcome));
    audio.music('podio');
  }

  /** L'esito aspetta solo se il trofeo dipende ancora da chi è in pista: ultima gara di una coppa, posto finale in bilico. */
  const waiting = () => (outcome.pending = session.kind === 'local' && !session.earned && !!job.pending?.(outcome));
  /** Scrive esito e premi, una volta sola. In LAN l'esito lo scrive il server e lo registra la lobby appena arriva. */
  function record() {
    if (session.kind !== 'local' || session.earned) return;
    const o = session.outcome(job.close(outcome));
    session.earned = { outcome: o, rewards: applyOutcome(app.save, o) };
    outcome.pending = false;
  }

  /** Finito il cartello d'arrivo: la moviola, se c'è qualcosa da rivedere, poi i risultati. */
  function afterFinish() {
    const film = reel; reel = null;
    if (!film || !replay.show(film, session)) { showResults(); return; }
    state = 'replay'; audio.stopEngines();
  }

  /** Su questo computer non corre più nessuno: si può andare dritti ai risultati. In rete no, la gara è anche degli altri. */
  const mayHurry = () => session.kind === 'local' && myRaceDone() && mine().every((k) => k.out);
  function direct(dt, m, p) {
    const idx = director.update(session.race, session.paused ? 0 : dt);
    if (session.spectator && idx >= 0) session.localIdxs[0] = idx;
    const free = spectating() || (myRaceDone() && t - Math.max(...outAt.map((v) => v ?? 0)) > OUT_S);
    if (!free) return;
    if (m.left || m.right) { director.turn(session.race, m.right ? 1 : -1); audio.sfx('menuMove'); }
    else if (mayHurry() && !session.hurry && (m.ok || p.pressed)) { session.hurry = true; audio.stopEngines(); audio.sfx('menuOk'); }
  }
  /** Quali motori si sentono da vicino: chi è fuori sente quello che guarda. */
  const heard = () => (directed() && director.idx >= 0 ? [...new Set(session.localIdxs.map((i) => (session.race.karts[i]?.out ? director.idx : i)))] : session.localIdxs);

  /** I kart da cui si ascolta: il proprio; quello inquadrato per chi guarda, è eliminato o è arrivato. */
  function voiceEars(frame) {
    return [...new Set(views().map((v) => v.kartIdx))].map((i) => frame.karts[i]).filter(Boolean).map((k) => ({ x: k.x, y: k.y, ang: k.ang, team: k.team }));
  }

  function runInputs() {
    const waiting = session.race.phase === PHASE.COUNTDOWN;
    session.localIdxs.forEach((_, n) => {
      if (directed() && session.spectator) return;   // chi guarda sceglie con la regia, non con la sessione
      const i = input.read(n, { waiting });
      looks[n] = i.look;
      session.setInput(n, i);
    });
  }

  return {
    get session() { return session; },
    get state() { return state; },
    /** Si sta guardando o guidando: non è il momento di aprire finestre. */
    get busy() { return ['intro', 'run', 'finish', 'replay'].includes(state) && !pause.open; },
    get replay() { return replay; }, get pause() { return pause; },
    /** La tabella d'arrivo mostrata, da `collectResults`. */
    get table() { return outcome; },
    get choices() { return state === 'results' ? results.choices : []; },
    enter(params) {
      job = params; session = null; state = 'load'; t = 0; watch = null; musicOn = false; outcome = null;
      looks.length = 0; outAt.length = 0; director.reset(); focused = document.hasFocus();
      // Un gamepad già spento nei menu non è una novità: chi è arrivato fin qui sta usando altro.
      gone = input.seated ? [] : input.missing;
      pause.hide(); results.hide(); replay.hide(); reel = null;
      tip = job.tip || tips.next(job.session?.race.config ?? { power: app.save.options.power, ...job.config }, { players: job.session ? 1 : app.flow.players, voice: !!job.session && !!app.voice?.on });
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
      // Uno schermo in meno o in più: i riquadri si spostano, ma a gara ferma.
      const had = screens; screens = app.screens?.count ?? 1;
      if (screens !== had && split() && state === 'run' && !pause.open) { openPause(); return; }
      const m = input.menu(), p = input.pointer();
      if (pause.open) {
        const act = pause.update(dt);
        if (act === 'resume') closePause();
        else if (act === 'restart') job.restart();
        else if (act === 'quit') job.quit();
        if (session?.kind !== 'net') return;
      } else if (state === 'intro') {
        if (job.duel) { talk.update(dt, m, p); if (talk.done) startRun(); } else if (t > FLYOVER_S || (t > 0.4 && (m.ok || m.pause || p.pressed))) startRun();
        return;
      } else if (state === 'run' && watchPads()) return;
      else if (state === 'run' && m.pause) { openPause({ by: pausedBy() }); return; }

      if (!pause.open) {
        if (state === 'run') runInputs();
        if (state === 'run' && directed()) direct(dt, m, p);
        else if (!session.spectator && spectating() && (m.left || m.right)) {
          const order = session.race.standings(), i = order.indexOf(watched());
          watch = order[(i + (m.right ? 1 : -1) + order.length) % order.length];
        }
      }
      session.update(performance.now());
      const events = session.drainEvents();
      const frame = session.frame();
      if (state === 'replay') {
        // La gara continua dietro le quinte: si vedono e si sentono solo le scene.
        if (replay.update(dt)) { replay.hide(); showResults(); }
        return;
      }
      if (!session.hurry) reel?.push(frame, events);     // in avanti veloce non c'è niente da rivedere
      if (state === 'run' || state === 'finish') rumble.handle(events, session);
      renderer.handleEvents(events);
      hud.handleEvents(events, session);
      audio.handleEvents(events, session, frame);
      if (state === 'run' || state === 'finish') cry(events, frame, dt);
      if (state !== 'results') { raceMusic(events); if (!session.hurry) audio.updateEngines(frame, heard(), seats()); }
      // Chat vocale: volume e panoramica dalla prossimità. In gare locali non succede nulla.
      if (session.kind === 'net') app.voice?.update(frame, voiceEars(frame));

      // Il server ha chiuso la gara prima dell'arrivo (ospite uscito, collegamento perso): si torna alla lobby col motivo.
      if (session.over && state === 'run') { state = 'left'; if (session.reason && !session.closed) app.toast(session.reason); job.quit(); return; }   // se è caduto il collegamento, il motivo lo scrive la lobby
      const over = session.race.phase === PHASE.FINISHED || session.race.isOver?.();
      if (state === 'run' && over) { if (pause.open) pause.hide(); finish(); }
      else if (state === 'finish') { finishT += dt; if (finishT > FINISH_S || (finishT > 1 && (m.ok || p.pressed))) afterFinish(); }
      else if (state === 'results' && !pause.open) {
        const next = results.update(dt);
        // Chi va avanti ferma la tabella com'è: premi e punti si scrivono con quell'ordine.
        if (!next) { if (!session.earned && !waiting()) record(); return; }
        const news = outcome.pending && GIRO_OPEN;
        outcome.frozen = true; record();
        if (news) results.part(next); else next();
      }
    },

    draw(ctx, dt) {
      if (state === 'load') return drawLoading(ctx);
      if (state === 'replay') return replay.draw(ctx, dt);
      const frame = session.frame(), v = views();
      const outs = spread() > 1 ? [ctx, ...app.screens.take(spread() - 1)] : [ctx];
      const voice = session.kind === 'net' && app.voice?.on ? app.voice : null;
      renderer.setVoice(voice); hud.setVoice(voice);
      renderer.render(frame, v, session.paused ? 0 : dt, outs);
      hud.setTouch(input.device === 'touch' && !split());
      outs.forEach((out, s) => {
        const here = v.filter((view) => (view.screen ?? 0) === s);
        if (here.length === 3) hud.drawOverview(out, frame, session, SPARE);
        if (state === 'run' || state === 'finish') hud.draw(out, frame, session, here, session.paused ? 0 : dt, s > 0);
        else drawDividers(out, here.length);
        if (session.hurry && state === 'run') notice(out, 'Avanti veloce…');
        if (split() && state === 'run') here.forEach((view) => waitingNote(out, frame, view));
      });
      if (state === 'intro') { if (job.duel) talk.draw(ctx); else drawIntro(ctx); }
      else if (state === 'run' && spectating()) { if (frame.phase !== PHASE.COUNTDOWN) drawWatching(ctx, frame, v[0].kartIdx); }   // lì in alto c'è il semaforo
      else if (told() && directed()) { if (myRaceDone() && !mine()[0].finished && t - (outAt[0] ?? t) > OUT_S) drawDirected(ctx); }
      else if (told()) banner(ctx, mine().every((k) => k.out) ? `Sei fuori: guardi ${frame.karts[v[0].kartIdx]?.name ?? 'gli altri'}` : 'Arrivato! Aspettiamo gli altri…');
      if (state === 'run' && session.notice) notice(ctx, session.notice);
      if (state === 'run' && !pause.open && input.device === 'touch') app.touch.draw(mine()[0], app.voice);
      if (state === 'results') results.draw(ctx);
      if (pause.open) for (const out of outs) pause.draw(out);
    },
  };

  /** Il verso di un pilota, ogni tanto; più piano se è un altro. */
  function cry(events, frame, dt) {
    const who = voices?.hear(events, frame, mine().map((k) => k.idx), dt);
    if (who) audio.sfx(`verso_${who.char}`, { vol: who.local ? 0.55 : 0.3 });
  }

  /** Chi ha già finito, mentre gli altri corrono: lo si dice nel suo riquadro, dopo il cartello d'arrivo. */
  function waitingNote(ctx, frame, view) {
    const k = session.race.karts[session.localIdxs[view.player]];
    if (!k?.finished && !k?.out) { doneAt[view.player] = null; return; }
    doneAt[view.player] ??= t;
    if (t - doneAt[view.player] < (k.out ? 3 : 4.6)) return;
    const text = k.out ? directed() ? shotText(director.shot, (i) => frame.karts[i]?.name) : `Sei fuori: guardi ${frame.karts[view.kartIdx]?.name ?? ''}` : `Arrivato ${k.rank}°. Aspettiamo gli altri`;
    const w = Math.ceil(art.measure(text, { font: 'small' })) + 14, x = view.x + Math.round((view.w - w) / 2), y = view.y + 48;
    chip(ctx, x - 1, y - 1, w + 2, 16, C.ink, 3); chip(ctx, x, y, w, 14, PLAYER_COLORS[view.player], 2);
    art.text(ctx, text, x + w / 2, y + 3, { color: C.ink, shadow: null, align: 'center', font: 'small' });
  }
  /** C'è una scritta in alto al centro: chi guarda, o chi ha finito e aspetta. */
  function told() { return state === 'run' && (spectating() || (myRaceDone() && !split())); }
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
    if (directed()) { drawDirected(ctx); return; }
    banner(ctx, `Stai guardando ${frame.karts[idx]?.name ?? ''}   ← → cambia kart   Giochi dalla prossima gara`);
  }

  /** La regia dell'eliminazione: un cartello col duello del momento e che cosa si può fare. */
  function drawDirected(ctx) {
    const text = shotText(director.shot, (i) => session.race.karts[i]?.name ?? '');
    if (!text || session.hurry) return;
    const can = `← → cambia kart${mayHurry() ? input.device === 'touch' ? '   Tocca: ai risultati' : `   ${input.device === 'pad' ? padWord('A', input.padKind) : 'Invio'}: ai risultati` : ''}`;
    const w = Math.max(Math.ceil(art.measure(text, { font: 'small' })), Math.ceil(art.measure(can, { font: 'small' }))) + 24, x = Math.round((W - w) / 2), y = input.device === 'touch' ? 26 : 8;
    chip(ctx, x, y, w, 28, C.ink, 3); rect(ctx, x + 4, y + 1, w - 8, 2, director.shot.kind === 'taglio' ? C.red : C.yellow);
    art.text(ctx, text, W / 2, y + 6, { color: C.cream, shadow: null, align: 'center', font: 'small' });
    art.text(ctx, can, W / 2, y + 17, { color: C.lilac, shadow: null, align: 'center', font: 'small' });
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
    // Il titolo dice anche che cosa serve per vincere: sul prato o sulla neve, senza fondo, non si leggerebbe.
    if (job.title) chip(ctx, x - 4, H - 95, Math.ceil(art.measure(job.title, { font: 'small' })) + 28, 20, C.ink, 3);
    chip(ctx, x - 4, H - 78, w, 40, C.ink, 3); rect(ctx, x, H - 76, w - 8, 3, th.accent);
    art.text(ctx, name, x + 14, H - 69, { color: C.white, shadow: C.plum, font: 'big', scale: 2 });
    if (job.goals) drawGoals(ctx, art, x + w, H - 58, job.goals);
    if (job.title) art.text(ctx, job.title, x + 14, H - 90, { color: C.cream, shadow: C.ink, font: 'small' });
    if (inn > 0.9) art.text(ctx, input.device === 'touch' ? 'Tocca per saltare' : input.device === 'pad' ? `${padWord('A', input.padKind)} per saltare` : 'Invio per saltare', W - 10, H - 15, { color: C.lilac, shadow: null, align: 'right', font: 'small' });
  }
}
