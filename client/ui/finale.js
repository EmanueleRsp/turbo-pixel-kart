// La fine del Grande Giro: il podio in pista, col campione in alto e i rivali attorno. Battuto il boss finale la seconda volta salutano tutti e si tirano le somme.
import { MODE, RIVALS, FINAL_RIVAL, FINAL_NAME } from '/shared/constants.js';
import { FAREWELL, linesOf } from '/shared/giro/lines.js';
import { rivalPlayer } from '/shared/sim/duel/setup.js';
import { relicsAt } from '/shared/giro/rules.js';
import { relicsLeft } from '/shared/giro/words.js';
import { C, W, H, rect, chip, board, kerb, ease, wrapText } from './kit.js';
import { createFocus } from './focus.js';
import { drawSpeech } from './duel-talk.js';
import { drawGrades, prizeIcon } from './prize-icons.js';
import { createLocalSession } from '../game/local-session.js';
import { guideOf, totals } from '../game/campaign.js';

const small = { shadow: null, font: 'small' }, SPEED = 46;
const TRACK = RIVALS.find((r) => r.id === FINAL_RIVAL).track;
const ICON = { trofeo: C.yellow, gettone: '#5bd67a', cristalli: '#a85cf0' };

export function createFinale(app) {
  const { art, input, audio, renderer, chrome, flow } = app;
  const nav = createFocus({ input, audio });
  let t = 0, at = 0, job = null, session = null, token = 0, step = 0, steps = [], hero = null, guide = null, cheered = false;

  /** `level`: 1 boss finale battuto, 2 la rivincita. `next()`: dove si va dopo. */
  async function load() {
    const my = ++token;
    await app.nextFrame(); await app.nextFrame();
    if (my !== token) return;
    // Sui gradini: chi ha vinto, poi i rivali.
    const rivals = [...RIVALS].reverse().map(({ id }) => id).map((id) => rivalPlayer(id, { as: id })), cast = [hero, ...rivals].slice(0, job.level === 2 ? 5 : 3);
    try {
      const made = createLocalSession({ trackId: TRACK, mode: MODE.RACE, cc: 150, laps: 3, items: false, seed: 1, players: cast }, []);
      made.race.karts.forEach((k, i) => { k.rank = i + 1; });
      await renderer.loadTrack(made.track, art, { states: made.states });
      for (const p of cast) { if (my !== token) return; renderer.warm?.([p]); await app.nextFrame(); }
      if (my !== token) return;
      session = made; t = 0; at = 0;
    } catch (e) { console.error('Podio non disponibile:', e); if (my === token) job.next(); }
  }

  const label = () => (step + 1 < steps.length ? 'Avanti' : 'Fine');
  function forward() { if (step + 1 < steps.length) { step++; at = t; nav.sel = 'next'; input.flush(); } else job.next(); }
  const speech = () => (typeof steps[step] === 'object' ? steps[step] : null);

  function drawTitle(ctx) {
    const k = ease.back(Math.min(1, Math.max(0, (t - 0.8) / 0.4))), y = Math.round(18 - (1 - k) * 90), text = job.level === 2 ? 'Hai vinto la rivincita!' : `Hai battuto ${FINAL_NAME}!`;
    rect(ctx, 0, y - 6, W, 42, C.ink); kerb(ctx, 0, y - 6, W, 4, t * 30, C.yellow, C.ink); kerb(ctx, 0, y + 32, W, 4, -t * 30, C.yellow, C.ink);
    art.text(ctx, text, W / 2, y + 4, { color: C.yellow, shadow: C.plum, align: 'center', font: 'big', scale: 2 });
    const line = job.level === 2 ? 'Hai battuto tutti i boss dell\'Avventura' : 'Hai finito l\'Avventura', w = Math.ceil(art.measure(line, small)) + 20;
    if (t > 1.4) { chip(ctx, (W - w) / 2, 60, w, 16, C.ink, 2); art.text(ctx, line, W / 2, 64, { ...small, color: C.cream, align: 'center' }); }
  }

  /** I conti finali: tutto ciò che si è preso, e che cosa resta a chi vuole il 101%. */
  function drawSums(ctx) {
    const inn = ease.out((t - at) / 0.3), y = Math.round(6 - (1 - inn) * 160), g = guide.giro, list = totals(g);
    board(ctx, 90, y, 300, 85, { accent: C.yellow, alpha: 0.95 });
    // Tutto in alto e basso: sotto c'è il podio, e chi ci sta sopra si deve vedere.
    art.text(ctx, `${guide.percent}%`, 106, y + 10, { color: guide.percent > 100 ? '#7fe9ff' : C.yellow, shadow: C.plum, font: 'big', scale: 2 });
    art.text(ctx, 'Grazie per aver giocato!', 374, y + 15, { color: C.white, shadow: C.plum, align: 'right', font: 'big' });
    list.forEach((c, i) => { const x = 116 + [0, 58, 150, 218][i]; if (c.grades) { drawGrades(ctx, art, c.grades, x, y + 42); return; } prizeIcon(ctx, c.kind, x, y + 42, { color: ICON[c.kind], on: c.n > 0 }); art.text(ctx, `${c.n}/${c.of}`, x + 14, y + 43, { ...small, color: c.n === c.of ? C.yellow : C.cream }); });
    const left = guide.percent > 100 ? `Hai vinto tutte le prove. ${relicsLeft(relicsAt(g, 3)).join('. ')}.` : guide.percent === 100 ? `Hai vinto tutte le prove. Per il 101% porta le 12 reliquie almeno a oro: ne hai ${relicsAt(g, 2)}.` : 'Nei mondi ti restano altre prove.';
    wrapText(art, left, 270, small).forEach((l, i) => art.text(ctx, l, W / 2, y + 59 + i * 11, { ...small, color: C.sand, align: 'center' }));
  }

  return {
    music: 'podio',
    get step() { return step; }, get ready() { return !!session; },
    enter(params) {
      job = params; hero = flow.giro.hero; guide = guideOf(flow.giro.giro); session = null; t = 0; step = 0; cheered = false;
      steps = ['title', ...(job.level === 2 ? [...FAREWELL.map(([id, text]) => ({ who: rivalPlayer(id), text })), 'sums'] : [{ who: rivalPlayer(FINAL_RIVAL), text: linesOf(FINAL_RIVAL, 'vinto', 1)[0] }])];
      nav.sel = 'next';
      load();
    },
    leave() { token++; session?.destroy(); session = null; },
    update(dt) {
      t += dt;
      if (!session) return;
      if (!cheered && t > 0.8) { cheered = true; audio.jingle('vittoria'); }
      const ev = nav.update(), said = speech();
      if (ev?.type !== 'ok' || t < 1.2) return;
      if (said && (t - at) * SPEED < said.text.length) { at = t - said.text.length / SPEED; return; }   // prima si finisce la battuta
      forward();
    },
    draw(ctx, dt) {
      if (!session) {
        rect(ctx, 0, 0, W, H, C.ink); kerb(ctx, 0, 128, W, 6, t * 50, C.yellow, C.ink);
        art.text(ctx, 'Il podio', W / 2, 104, { color: C.white, shadow: C.plum, align: 'center', font: 'big', scale: 1 });
        return;
      }
      renderer.render(session.frame(), [{ kartIdx: 0, x: 0, y: 0, w: W, h: H, mode: 'podium' }], dt);
      const said = speech();
      if (steps[step] === 'title') drawTitle(ctx);
      else if (said) drawSpeech(ctx, art, said.who, said.text, { x: 50, y: Math.round(18 - (1 - ease.out((t - at) / 0.25)) * 90), w: W - 100, h: 62, shown: Math.floor((t - at) * SPEED), accent: C.orange });
      else drawSums(ctx);
      nav.begin();
      if (t > 1.2) chrome.button(ctx, nav, 'next', label(), (W - 130) / 2, 229, 130, 21, { color: C.orange });
      nav.end();
    },
  };
}
