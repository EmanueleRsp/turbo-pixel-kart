// «Impara a guidare»: la pista scuola, una lezione per volta. A tempo fermo un riquadro dice il gesto e il tasto; premuto quello si riparte e si prova, con lo schermo libero.
// Le regole stanno in shared/sim/rules/school.js e le lezioni in shared/sim/school/lessons.js. Qui si disegna e si passano i comandi: niente monete, record o statistiche.
import { PHASE, TICK } from '/shared/constants.js';
import { LESSONS, TRACK_ID, COINS_WANTED } from '/shared/sim/school/lessons.js';
import { AGAIN_TICKS, GO_TICKS, answer, doneFor, helm, lessonOf, pressing, repsOf, resume, skip, wantOf } from '/shared/sim/rules/school.js';
import { AGAIN_ALONE, LESSON_TEXT, RELEASE, SCHOOL_NAME, letGo } from './school-text.js';
import { C, W, H, board, checker, chip, ease, rect } from './kit.js';
import { drawRich, richLines, richWidth } from './keys-text.js';
import { capWidth, keycap } from './chrome.js';
import { padCap, padInk } from './pad-art.js';
import { drawVeil } from './scenery.js';
import { createFocus } from './focus.js';
import { createPauseMenu } from './pause.js';
import { drawLettering } from './hud/lettering.js';
import { buildDrivers, raceConfig } from '../game/setup.js';
import { createLocalSession } from '../game/local-session.js';
import { createRumble } from '../game/rumble.js';

const PAD = { accel: 'A', left: 'Stick ←', right: 'Stick →', drift: 'RB', item: 'LB', look: 'Y' };
const TOUCH = { accel: 'SALTO', left: '←', right: '→', drift: 'SALTO', item: 'OGG', look: '↓' };   // al semaforo si accelera col salto
const CARD_W = 304, FADE_S = 0.22, FADE_TICKS = 12;
const small = { font: 'small', shadow: null };

export function createSchool(app) {
  const { art, input, audio, renderer, hud, chrome, save } = app;
  const pause = createPauseMenu(app), nav = createFocus({ input, audio }), rumble = createRumble(input);
  let gone = [];            // gamepad già segnalato come scollegato
  let session = null, state = 'load', token = 0, t = 0, from = 'main', begun = 0, cut = false, shade = 0, cardT = 0, late = 0, read = null, ended = 0;

  const touch = () => input.device === 'touch', race = () => session.race, rule = () => session.race.rule;
  /** Il tasto di chi gioca per quell'azione, com'è scritto sul suo dispositivo. */
  const label = (action) => (touch() ? TOUCH[action] : input.device === 'pad' ? padCap(PAD[action], input.padKind) : chrome.keyLabel(input.keyHalf(action), action));
  /** Lo stesso dentro una frase, dove sterzare è una cosa sola. Gli altri si disegnano come tastini: i simboli del gamepad non sono lettere. */
  const named = (action) => (action !== 'steer' ? `{${action}}` : input.device === 'pad' ? 'lo stick' : `${label('left')} e ${label('right')}`);
  const words = () => LESSON_TEXT[lessonOf(race()).id];

  async function load() {
    const my = ++token;
    await app.nextFrame(); await app.nextFrame();
    if (my !== token) return;
    try {
      const drivers = buildDrivers({ picks: [app.flow.driver()], players: 1, bots: 2, skill: 'facile', seed: 1 });
      const made = createLocalSession({ ...raceConfig({ trackId: TRACK_ID, cls: '50', drivers, rules: { school: true }, seed: 1 }), power: false }, [0]);
      await renderer.loadTrack(made.track, art, { states: made.states, rules: made.race.config.rules });
      for (const player of made.race.config.players) { renderer.warm?.([player]); await new Promise((r) => setTimeout(r, 0)); }
      if (my !== token) { made.destroy(); return; }
      session = made;
    } catch (e) {
      console.error('Lezioni non avviate:', e);
      if (my === token) { app.toast('Impossibile avviare le lezioni'); app.go(from); }
      return;
    }
    hud.reset(session.track, session);
    input.flush(); input.setTouchGame(true);
    state = 'run'; t = 0; begun = 0;
    session.update(performance.now());
    audio.music('prato');
    if (document.hidden) openPause();
  }

  function openPause(lost = []) {
    if (state !== 'run' || pause.open || rule().phase === 'end') return;
    pause.show({ players: 1, lost, skip: 'Salta questa lezione', leave: 'Esci' });
    session.setPaused(true); input.setTouchGame(false);
    audio.stopEngines(); audio.sfx('pausa');
  }
  function closePause() { gone = input.missing; pause.hide(); resume(race()); session.setPaused(false); input.flush(); input.setTouchGame(true); }

  /** Un tentativo nuovo: la telecamera ci salta, dietro una tendina breve. */
  function watchBegin() {
    if (rule().begun === begun) return;
    hud.reset(session.track, session);      // i colpi della lezione di prima non si leggono in questa
    begun = rule().begun; cut = true; shade = 1; cardT = 0; late = 0;
  }

  function end() {
    state = 'end'; ended = t; nav.sel = 'race';
    input.setTouchGame(false); input.flush(); audio.stopEngines(); audio.jingle('vittoria');
  }

  return {
    get session() { return session; },
    get state() { return state; },
    /** Si sta leggendo o guidando: non è il momento di aprire finestre. */
    get busy() { return state === 'run' && !pause.open; },
    get pointing() { return state === 'end' || pause.open; },
    /** `from`: la schermata a cui si torna uscendo. */
    enter({ from: back = 'main' } = {}) {
      from = back; session = null; state = 'load'; t = 0; shade = 1; read = null;
      gone = input.missing;      // già spento nei menu: chi è arrivato qui sta usando altro
      app.screens?.close(); input.seated = false; input.forgetHalves();
      pause.hide(); audio.music(null);
      load();
    },
    leave() { token++; input.setTouchGame(false); audio.stopEngines(); session?.destroy(); session = null; },
    onBlur() { if (session) openPause(); },

    update(dt) {
      t += dt;
      if (state === 'load') return;
      if (state === 'end') { choose(); return; }
      if (pause.open) {
        const act = pause.update(dt);
        if (act === 'resume') closePause();
        else if (act === 'skip') { skip(race()); closePause(); if (rule().phase === 'end') end(); }
        else if (act === 'quit') app.go(from);
        return;
      }
      const off = input.missing, fresh = off.filter((n) => !gone.includes(n));
      gone = off;
      if (fresh.length) { openPause(fresh); return; }
      if (input.menu().pause) { openPause(); return; }
      watchBegin();
      shade = Math.max(0, shade - dt / FADE_S); cardT += dt;
      read = input.read(0, { waiting: race().phase === PHASE.COUNTDOWN });
      if (rule().hold) {
        // Il tasto era già giù quando è comparso il riquadro: dopo poco si dice che va ripremuto.
        late = rule().armed ? 0 : late + dt;
        if (answer(race(), read, { auto: touch() })) audio.sfx('menuOk');
      }
      if (!rule().hold) session.setInput(0, helm(race(), read));
      const was = rule().phase, held = rule().hold;
      session.update(performance.now());
      const events = session.drainEvents(), frame = session.frame(), now = rule().phase;
      renderer.handleEvents(events); hud.handleEvents(events, session); audio.handleEvents(events, session, frame);
      rumble.handle(events, session);
      if (rule().hold) { if (!held) { audio.stopEngines(); cardT = 0; } } else audio.updateEngines(frame, [0], [0]);
      if (now !== was && now === 'done') audio.sfx('potenza');
      if (now === 'end') end();
      watchBegin();
    },

    draw(ctx, dt) {
      if (state === 'load') return drawLoading(ctx);
      const frame = session.frame(), r = rule(), still = r.hold || session.paused || state === 'end';
      if (cut) { frame.karts[0].cut = true; cut = false; } else frame.karts[0].cut = false;
      const view = { kartIdx: 0, own: 0, x: 0, y: 0, w: W, h: H, mode: state === 'end' ? 'orbit' : 'chase', lookBack: !!lessonOf(race()).look && state !== 'end' };
      renderer.render(frame, [view], still && state !== 'end' ? 0 : dt, [ctx]);
      if (state === 'end') { drawEnd(ctx); return; }
      hud.setTouch(touch());
      hud.draw(ctx, frame, session, [view], still ? 0 : dt);
      if (!pause.open) {
        if (touch()) app.touch.draw(session.race.karts[0]);
        if (r.phase === 'card') drawCard(ctx);
        else { drawCorner(ctx); if (r.phase === 'release') note(ctx, letGo(touch() ? label('accel') : '{accel}'), C.yellow, 104); else if (r.phase === 'done') drawDone(ctx); else if (r.phase === 'again') note(ctx, words().why[r.why] ?? 'Riprova', C.red, 64, ease.out(r.t / 10)); }
      }
      const out = r.phase === 'done' ? (r.t - doneFor(lessonOf(race())) + FADE_TICKS) / FADE_TICKS : r.phase === 'again' ? (r.t - AGAIN_TICKS + FADE_TICKS) / FADE_TICKS : 0, dark = Math.max(shade, out);
      if (dark > 0) { ctx.globalAlpha = Math.min(1, dark); rect(ctx, 0, 0, W, H, C.ink); ctx.globalAlpha = 1; }
      if (pause.open) pause.draw(ctx);
    },
  };

  // --- A tempo fermo ------------------------------------------------------------------------------------------------

  /** I tasti del gesto: [{action, on}]. */
  function gesture() {
    const want = wantOf(race(), touch()), now = read || {}, side = (s) => (now.steer || 0) * s > 0.3;
    if (want.key === 'steer') return [{ action: 'left', on: side(-1) }, { action: 'right', on: side(1), or: true }];
    return [...(want.gas && !touch() ? [{ action: 'accel', on: !!now.accel }] : []), ...(want.steer ? [{ action: want.steer < 0 ? 'left' : 'right', on: side(want.steer) }] : []), { action: want.key, on: pressing(now, want.key) }];
  }

  /** A capo in righe di lunghezza simile, senza una parola sola in fondo. */
  function even(text) {
    let w = CARD_W - 28, lines = richLines(art, input, text, w);
    for (const n = lines.length; n > 1 && w > 120; w -= 6) { const next = richLines(art, input, text, w); if (next.length > n) break; lines = next; }
    return lines;
  }

  function drawCard(ctx) {
    const lesson = lessonOf(race()), text = words(), auto = touch(), own = auto && lesson.auto;
    const lines = (own && text.touchLines ? text.touchLines : text.lines(named)).flatMap(even);
    const h = 72 + lines.length * 12, x = Math.round((W - CARD_W) / 2), inn = ease.out(cardT / 0.2);
    // Alla partenza in alto c'è il semaforo e al centro la cifra: il riquadro sta sotto. Col tocco, in alto, si lascia libero il pulsante di pausa.
    const y = Math.round(lesson.start !== undefined ? H - h - 6 + (1 - inn) * 30 : (auto ? 26 : 12) - (1 - inn) * 30);
    board(ctx, x, y, CARD_W, h, { accent: C.yellow, alpha: 0.96 });
    art.text(ctx, own ? text.touchTitle : text.title, x + 14, y + 10, { color: C.yellow, shadow: C.ink, font: 'big' });
    art.text(ctx, `${rule().n + 1} di ${LESSONS.length}`, x + CARD_W - 14, y + 12, { ...small, color: C.lilac, align: 'right' });

    const caps = gesture(), stale = late > 0.5, verb = stale ? RELEASE : own ? text.touchVerb : text.verb;
    const widths = caps.map((c) => capWidth(art, label(c.action)) * 2), total = widths.reduce((s, w) => s + w, 0) + (caps.length - 1) * 16 + 10 + Math.ceil(art.measure(verb, { font: 'big' }));
    let cx = Math.round((W - total) / 2);
    const ky = y + 32, beat = Math.floor(cardT * 2.4) % 2;
    caps.forEach((c, i) => {
      if (i) { art.text(ctx, c.or ? 'o' : '+', cx + 8, ky + 7, { ...small, color: C.sand, align: 'center' }); cx += 16; }
      const pad = input.device === 'pad' && padInk(PAD[c.action], input.padKind);
      ctx.save(); ctx.translate(cx, ky + (c.on ? 2 : beat ? 1 : 0)); ctx.scale(2, 2);
      keycap(ctx, art, label(c.action), 0, 0, { color: c.on ? C.yellow : pad || C.cream });
      ctx.restore();
      cx += widths[i];
    });
    art.text(ctx, verb, cx + 10, ky + 5, { color: stale ? C.orange : C.white, shadow: C.ink, font: 'big' });
    drawRich(ctx, art, lines, W / 2, y + 64, { pitch: 12, center: true });
    if (auto) caps.forEach((c) => ringOn(c.action, beat));
  }

  /** Col tocco si accende il pulsante vero, dove il dito lo troverà anche in gara. */
  function ringOn(action, beat) { app.touch.mark(action === 'accel' ? 'drift' : action, beat); }

  // --- Mentre si prova ----------------------------------------------------------------------------------------------

  /** L'angolo in alto a destra: che lezione è e, se serve, a che punto si è. */
  function drawCorner(ctx) {
    const lesson = lessonOf(race()), r = rule(), reps = repsOf(lesson), title = touch() && lesson.auto ? words().touchTitle : words().title;
    const count = lesson.id === 'guida' ? `${Math.min(COINS_WANTED, r.d.got || 0)}/${COINS_WANTED}` : lesson.boxes ? `${Math.min(2, r.d.got || 0)}/2` : '';
    const pips = reps > 1 ? reps * 9 : count ? Math.ceil(art.measure(count, small)) + 2 : 0, w = Math.ceil(art.measure(title, small)) + 14 + (pips ? pips + 5 : 0), x = W - 8 - w, y = 8;
    chip(ctx, x - 1, y - 1, w + 2, 17, C.ink, 3); chip(ctx, x, y, w, 15, C.night, 2);
    art.text(ctx, title, x + 7, y + 4, { ...small, color: C.cream });
    if (count) art.text(ctx, count, x + w - 7, y + 4, { ...small, color: C.yellow, align: 'right' });
    else for (let i = 0; i < reps && reps > 1; i++) { chip(ctx, x + w - 6 - pips + i * 9, y + 4, 7, 7, C.ink, 1); chip(ctx, x + w - 5 - pips + i * 9, y + 5, 5, 5, i < r.rep ? C.green : C.violet, 1); }
    // La seconda volta tocca a chi impara: lo si dice per un momento, finché non serve lo schermo.
    if (r.rep && r.phase === 'try' && (race().phase === PHASE.COUNTDOWN ? race().countdown > 3 * TICK : r.t < 60)) note(ctx, AGAIN_ALONE, C.yellow, 64);
  }

  /** Una riga sola, su targhetta scura con un filo di colore. */
  function note(ctx, text, color, y, k = 1) {
    const lines = richLines(art, input, text, W), w = Math.ceil(richWidth(art, lines[0])) + 24, x = Math.round((W - w) / 2);
    ctx.globalAlpha = k;
    chip(ctx, x - 1, y - 1, w + 2, 22, C.ink, 3); chip(ctx, x, y, w, 20, C.night, 3); rect(ctx, x + 4, y + 1, w - 8, 2, color);
    drawRich(ctx, art, lines, W / 2, y + 8, { color: C.white, center: true });
    ctx.globalAlpha = 1;
  }

  function drawDone(ctx) {
    const at = rule().t - (lessonOf(race()).start === undefined ? 0 : GO_TICKS), k = ease.out(at / 8);
    if (at < 0) return;
    ctx.globalAlpha = k;
    drawLettering(ctx, 'FATTO!', W / 2, 54 - (1 - k) * 12, { align: 'center', h: 30, paint: 'green', border: 2, depth: 3 });
    ctx.globalAlpha = 1;
  }

  // --- Prima e dopo -------------------------------------------------------------------------------------------------

  function drawLoading(ctx) {
    rect(ctx, 0, 0, W, H, C.night);
    checker(ctx, 0, 96, W, 8, 8, C.ink, C.plum); checker(ctx, 0, 166, W, 8, 8, C.ink, C.plum);
    art.text(ctx, SCHOOL_NAME, W / 2, 120, { color: C.white, shadow: C.plum, align: 'center', font: 'big', scale: 2 });
  }

  function choose() {
    const ev = nav.update();
    if (!ev || t - ended < 0.35) return;
    if (ev.type === 'back') app.go('main');
    else if (ev.type === 'ok') { if (ev.id === 'race') app.flow.easyRace(); else app.go(ev.id, ev.id === 'howto' ? { from: 'main' } : undefined); }
  }

  function drawEnd(ctx) {
    drawVeil(ctx, 0.35);
    nav.begin();
    const { passed } = rule(), all = passed.every(Boolean), w = 432, h = 204, x = (W - w) / 2, y = Math.round(18 - (1 - ease.out((t - ended) / 0.25)) * 24), half = LESSONS.length / 2;
    board(ctx, x, y, w, h, { accent: C.yellow, alpha: 1 });
    art.text(ctx, all ? 'Ora sai guidare' : 'Lezioni finite', W / 2, y + 12, { color: C.yellow, shadow: C.ink, align: 'center', font: 'big' });
    LESSONS.forEach((l, i) => {
      const cx = x + 14 + (i >= half ? 198 : 0), cy = y + 38 + (i % half) * 15;
      art.text(ctx, passed[i] ? '✓' : '·', cx + 4, cy, { ...small, color: C.green, align: 'center' });
      art.text(ctx, LESSON_TEXT[l.id].learned, cx + 13, cy, { ...small, color: passed[i] ? C.cream : C.grey });
    });
    art.text(ctx, all ? 'Tutti gli oggetti sono in Come si gioca.' : 'Puoi rifarle quando vuoi da Come si gioca, dove trovi anche tutti gli oggetti.', W / 2, y + 124, { ...small, color: C.sand, align: 'center' });
    chrome.button(ctx, nav, 'race', 'Gara singola facile', x + 116, y + 143, 200, 24, { color: C.orange, font: 'big' });
    chrome.button(ctx, nav, 'howto', 'Come si gioca', x + 116, y + 174, 97, 20);
    chrome.button(ctx, nav, 'main', 'Menu', x + 219, y + 174, 97, 20);
    chrome.footer(ctx, [['arrows', 'Scegli'], ['ok', 'Conferma'], ['back', 'Menu']]);
    nav.end();
  }
}
