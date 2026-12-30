// Titolo: logo sopra una gara dimostrativa di soli bot; se la macchina arranca resta la strada dei menu.
import { C, W, H, rect, chip, ease, kerb } from './kit.js';
import { drawRoad } from './scenery.js';
import { padWord } from './pad-art.js';
import { buildDrivers, raceConfig } from '../game/setup.js';
import { createLocalSession } from '../game/local-session.js';
import { TRACKS } from '/shared/constants.js';
import { NEWS } from '/shared/news.js';
import { CREDIT_LINE } from './words-own.js';

const SHOT_SECONDS = 7;
const SLOW_MS = 13;

export function createTitleScreen(app) {
  const { art, input, audio, renderer } = app;
  let t = 0, demo = null, token = 0, slow = 0, tooSlow = false, wanted = false, trackN = Math.floor(Math.random() * TRACKS.length), logo = null;

  async function loadDemo() {
    const mine = ++token;
    demo = null;
    if (tooSlow) return;
    await app.nextFrame(); await app.nextFrame();
    if (mine !== token) return;
    const seed = Math.floor(Math.random() * 1e9);
    const drivers = buildDrivers({ picks: [], players: 0, bots: 10, skill: 'difficile', seed });
    const track = TRACKS[trackN++ % TRACKS.length];
    try {
      const session = createLocalSession(raceConfig({ trackId: track.id, cls: '150', drivers, seed }), []);
      await renderer.loadTrack(session.track, art, { states: session.states });
      if (mine !== token) return session.destroy();
      // Si entra a gara lanciata: il conto alla rovescia sul titolo non dice niente.
      for (let i = 0; i < 60 * 9; i++) session.race.step();
      session.drainEvents();
      demo = { session, t: 0, kart: 0, name: track.name };
    } catch (e) { console.warn('Gara dimostrativa non disponibile:', e); tooSlow = true; }
  }

  /** Le novità di una versione appena installata, se ci sono; poi chi gioca, o il menu. */
  function leaveTitle() {
    const next = () => app.go(app.save.accounts.length > 1 ? 'accounts' : 'main', { from: 'title' }), news = app.newsSeen.pending();
    if (news.length) app.go('news', { news, first: true, next: () => { app.newsSeen.mark(); next(); } }); else next();
  }

  return {
    music: 'menu',
    enter() { t = 0; wanted = false; logo ||= art.logo(); if (!demo) loadDemo(); },
    leave() { token++; demo?.session.destroy(); demo = null; },
    update(dt) {
      t += dt;
      const m = input.menu(), p = input.pointer();
      if (demo) {
        demo.t += dt;
        demo.session.update(performance.now());
        renderer.handleEvents(demo.session.drainEvents().filter((e) => e.type !== 'lightning'));
        if (demo.session.race.isOver() || demo.t > 75) loadDemo();
      }
      // Mentre si prepara la gara dimostrativa i fotogrammi durano anche mezzo secondo: chi preme in quel momento non deve ripremere.
      wanted ||= m.ok || m.pause || p.pressed;
      if (t > 0.3 && wanted) { wanted = false; audio.sfx('menuOk'); app.autoFullscreen(); leaveTitle(); }
    },
    draw(ctx, dt) {
      if (demo) {
        const t0 = performance.now(), n = Math.floor(demo.t / SHOT_SECONDS), order = demo.session.race.standings();
        const kartIdx = order[(n * 3) % Math.min(6, order.length)];
        renderer.render(demo.session.frame(), [{ kartIdx, x: 0, y: 0, w: W, h: H - 22, lookBack: n % 4 === 3, mode: n % 3 === 1 ? 'orbit' : 'chase', t: demo.t }], dt);
        slow = slow * 0.95 + (performance.now() - t0) * 0.05;
        if (slow > SLOW_MS && demo.t > 3) { tooSlow = true; demo.session.destroy(); demo = null; }
      } else drawRoad(ctx, 'tramonto', t);

      const drop = ease.back(Math.min(1, t / 0.6)), bob = Math.round(Math.sin(t * 2) * 1.5);
      ctx.drawImage(logo, Math.round((W - logo.width) / 2), Math.round(-logo.height + (logo.height + 26) * drop) + bob);

      if (Math.floor(t * 1.6) % 2 === 0 || t < 0.6) {
        const msg = input.device === 'touch' || matchMedia('(pointer: coarse)').matches ? 'Tocca per iniziare' : input.device === 'pad' ? `Premi ${padWord('A', input.padKind)} per iniziare` : 'Premi Invio per iniziare';
        art.text(ctx, msg, W / 2, 198, { color: C.white, shadow: C.ink, align: 'center', font: 'big' });
      }
      if (CREDIT_LINE) {
        const by = CREDIT_LINE, bw = Math.ceil(art.measure(by, { font: 'small' })) + 12;
        chip(ctx, W - bw - 4, H - 40, bw, 14, 'rgba(21,15,43,.72)', 2);
        art.text(ctx, by, W - 10, H - 37, { color: C.sand, shadow: null, align: 'right', font: 'small' });
      }
      if (app.season) {
        const w = Math.ceil(art.measure(app.season.greet, { font: 'small' })) + 12;
        chip(ctx, 4, H - 40, w, 14, C.yellow, 2);
        art.text(ctx, app.season.greet, 10, H - 37, { color: C.ink, shadow: null, font: 'small' });
      }
      rect(ctx, 0, H - 20, W, 20, C.ink);
      kerb(ctx, 0, H - 22, W, 4, t * 40);
      art.text(ctx, 'Da soli, fino a 4 sullo stesso schermo o fino a 12 in LAN', W / 2, H - 13, { color: C.sand, shadow: null, align: 'center', font: 'small' });
      art.text(ctx, `v${NEWS[0].version}`, W - 8, H - 13, { color: C.lilac, shadow: null, align: 'right', font: 'small' });
    },
  };
}
