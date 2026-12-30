// La moviola a fine gara: colpo più crudele, sorpasso decisivo e arrivo, a tutto schermo anche quando si gioca in più d'uno. Un tasto di chiunque
// sia a questo computer la salta; in LAN ognuno guarda e salta la sua. La usa race-screen.js tra il cartello d'arrivo e i risultati.
import { TICK } from '/shared/constants.js';
import { C, W, H, rect, chip, kerb, checker, ease, fitText } from './kit.js';
import { lettering } from './hud/lettering.js';
import { padWord } from './pad-art.js';
import { PLAYER_COLORS } from '../game/setup.js';
import { others, toName } from '../game/format.js';

const BAR = 26;
const HIT_SFX = { spin: 'testacoda', tumble: 'capriola', squash: 'schiaccia', zap: 'scossa' };
/** Con che cosa si è colpito. Chi non c'è (una regola nuova, un urto) si racconta senza arma. */
const WITH = {
  buccia: 'con una banana', disco: 'con un disco', cacciatore: 'con un disco a ricerca', corona: 'con la corona', peperone: 'col peperoncino', peperoneoro: 'col peperoncino',
  stella: 'con la stella', razzo: 'col super razzo', fulmine: 'col fulmine', bomba: 'con una bomba', fuoco: 'con una palla di fuoco', boomerang: 'col boomerang', pianta: 'con la pianta carnivora',
  megafono: 'col megafono', cassa: 'con una Cassa TNT', scudo: 'con lo scudo', molla: 'con la molla', scia: 'con la scia di fuoco', carica: 'con una carica', instabile: 'con una cassa instabile', bolla: 'con le bolle', gonfio: 'con una spinta', cuscino: 'con un cuscino', onda: 'con un tonfo',
};
export const armed = (item) => WITH[String(item || '').replace(/3$/, '')] || '';
/** Secondi con due cifre e la virgola: 0,05. */
export const seconds = (ticks) => (Math.abs(ticks) / TICK).toFixed(2).replace('.', ',');

/** Come si racconta una scena: titolo, frase e cifra in evidenza. `name(i)` dà il nome di un kart. */
export function captionOf(scene, name, rankOf) {
  const [a, b] = scene.focus;
  if (scene.kind === 'colpo') {
    const { item, lost, self, victims, last, out } = scene.hit, arm = armed(item);
    const text = self ? `${name(a)} ha fatto tutto da sé${arm && `, ${arm}`}` : `${name(b)} ha colpito ${name(a)}${victims > 1 ? ` e ${others(victims - 1)}` : ''} ${arm}`.trim();
    return { title: self ? 'AUTOGOL!' : 'COLPO CRUDELE!', text, badge: out ? 'Eliminato!' : lost > 1 ? `${lost} posizioni perse` : last ? 'Ultimo giro' : '' };
  }
  const { pass } = scene, passes = pass && `${name(pass.by)} supera ${name(pass.on)}`, left = pass && Math.round(pass.left / TICK);
  if (scene.kind === 'sorpasso') {
    const title = pass.up ? 'SORPASSO DECISIVO!' : pass.place === 1 ? 'PRIMO POSTO PERSO' : 'POSTO PERSO';
    return { title, text: `${passes} e ${pass.place === 1 ? 'va in testa' : `passa al ${pass.place}° posto`}`, badge: `A ${left} s dal traguardo` };
  }
  const pair = pass && [pass.by, pass.on].includes(b);
  if (pass && (pair || !scene.photo)) {
    const text = `${passes} ${left ? `a ${left} s dal traguardo` : 'sul traguardo'}${rankOf(pass.by) === 1 ? ' e vince' : ''}`, gap = Math.abs(scene.gap);
    return { title: scene.photo ? 'FOTOFINISH!' : 'ARRIVO', text, badge: !pair ? '' : gap < 1 ? 'Meno di 0,02 s' : `${seconds(gap)} s` };
  }
  if (b === null) return { title: 'ARRIVO', text: `${name(a)}: ${rankOf(a)}° al traguardo`, badge: '' };
  const first = (scene.gap || rankOf(b) - rankOf(a)) > 0 ? a : b, second = first === a ? b : a, gap = Math.abs(scene.gap);
  const text = gap < 1 ? `${name(first)} batte ${name(second)} per un soffio` : `${name(first)} davanti ${toName(name(second))}`;
  return { title: scene.photo ? 'FOTOFINISH!' : 'ARRIVO', text, badge: gap < 1 ? 'Meno di 0,02 s' : `${seconds(gap)} s` };
}

export function createReplay(app) {
  const { art, input, audio, renderer } = app;
  let scenes = [], at = 0, t = 0, clock = 0, frame = null, session = null, struck = false, last = -1;

  const scene = () => scenes[at];
  const begin = (n) => { at = n; t = 0; last = -1; struck = false; if (scene()) { frame = scene().at(0); audio.sfx('riavvolgi'); } };
  const people = () => (session.spectator ? [] : session.localIdxs);
  const nameOf = (i) => session.race.karts[i]?.name || '';
  const tint = (i) => { const n = people().indexOf(i); return n < 0 ? C.cream : people().length > 1 ? PLAYER_COLORS[n] : C.yellow; };
  const rankOf = (i) => session.race.karts[i].rank;

  return {
    /** Prepara le scene registrate. Ritorna false se non c'è nulla da rivedere. */
    show(reel, s) {
      session = s; scenes = reel.scenes(); clock = 0;
      if (!scenes.length) return false;
      input.flush(); begin(0);
      return true;
    },
    hide() { scenes = []; session = frame = null; },
    get scene() { return scene() || null; },
    get progress() { return t; },
    /** Ritorna true quando è finita o qualcuno l'ha saltata. */
    update(dt) {
      if (!scene()) return true;
      clock += dt;
      const m = input.menu(), p = input.pointer();
      if (clock > 0.35 && (m.ok || m.back || m.pause || p.pressed)) { input.flush(); audio.sfx('ok'); return true; }
      const s = scene(), next = Math.min(1, t + dt / s.seconds);
      renderer.handleEvents(s.eventsIn(last < 0 ? 0 : t, next));
      last = t = next;
      if (!struck && t >= s.peak) {
        struck = true;
        if (s.kind === 'colpo') audio.sfx(HIT_SFX[s.hit.kind] || 'testacoda', { rate: 0.6 });
        else if (s.kind === 'sorpasso') audio.sfx('scia', { rate: 0.7 });
        else audio.sfx(s.photo ? 'foto' : 'arrivo');
      }
      if (t >= 1) begin(at + 1);
      return !scene();
    },
    draw(ctx, dt) {
      const s = scene();
      if (!s) return;
      frame = s.at(t);
      renderer.render(frame, [{ x: 0, y: 0, w: W, h: H, mode: 'scene', scene: s, kartIdx: s.focus[0], focus: s.focus, t }], dt * s.rate(t));
      const flash = s.photo && !app.save.options.calm ? 1 - Math.abs(t - s.peak) * s.seconds / 0.12 : 0;
      if (flash > 0) { ctx.globalAlpha = flash * 0.8; rect(ctx, 0, 0, W, H, C.white); ctx.globalAlpha = 1; }
      const taken = [];
      s.focus.forEach((i) => { if (i !== null) tag(ctx, i, taken); });
      frameUp(ctx, s);
    },
  };

  /** Nome e posto sopra chi conta; se i due si coprono, il secondo sale. */
  function tag(ctx, i, taken) {
    const k = frame.karts[i], p = renderer.project(0, k.x, k.y, k.z + 38);
    if (k.out || !p.visible || p.dist < 40) return;
    const text = fitText(art, nameOf(i), 110, { font: 'small' }), w = Math.ceil(art.measure(text, { font: 'small' })) + 10, color = tint(i);
    const x = Math.round(Math.max(4, Math.min(W - w - 4, p.sx - w / 2)));
    let y = Math.round(Math.max(BAR + 6, Math.min(H - BAR - 24, p.sy - 18)));
    for (const o of taken) if (Math.abs(o.x + o.w / 2 - x - w / 2) < (o.w + w) / 2 + 2 && Math.abs(o.y - y) < 16) y = o.y - 17 < BAR + 4 ? o.y + 17 : o.y - 17;
    taken.push({ x, y, w });
    chip(ctx, x - 1, y - 1, w + 2, 15, C.ink, 3); chip(ctx, x, y, w, 13, color, 2);
    art.text(ctx, text, x + w / 2, y + 3, { color: C.ink, shadow: null, align: 'center', font: 'small' });
    const ax = Math.round(Math.max(x + 4, Math.min(x + w - 4, p.sx)));
    for (let r = 0; r < 4; r++) rect(ctx, ax - 3 + r, y + 13 + r, 7 - r * 2, 1, color);
  }

  /** Bande, titolo, frase e cifra. */
  function frameUp(ctx, s) {
    const inn = ease.out((t * s.seconds) / 0.35), bar = Math.round(BAR * (at ? 1 : inn)), cap = captionOf(s, nameOf, rankOf), hot = s.photo && t >= s.peak;
    rect(ctx, 0, 0, W, bar, C.ink); rect(ctx, 0, H - bar, W, bar, C.ink);
    if (s.kind === 'arrivo') { checker(ctx, 0, bar, W, 4, 2, C.ink, C.cream); checker(ctx, 0, H - bar - 4, W, 4, 2, C.ink, C.cream); } else { kerb(ctx, 0, bar, W, 3, clock * 24, C.red, C.cream); kerb(ctx, 0, H - bar - 3, W, 3, -clock * 24, C.red, C.cream); }
    // Doppia freccia all'indietro che lampeggia: si sta rivedendo, non è la gara.
    if (clock % 1 < 0.65) for (const o of [0, 7]) for (let r = 0; r < 5; r++) rect(ctx, 10 + o + r, 8 + 4 - r, 1, 2 * r + 1, C.red);
    art.text(ctx, 'Replay', 30, 9, { color: C.sand, shadow: null, font: 'small' });
    const head = lettering(cap.title, { h: 19, paint: hot ? 'gold' : s.kind === 'colpo' ? 'red' : s.kind === 'sorpasso' && s.pass.up ? 'gold' : 'cream', border: 2, depth: 2 });
    ctx.drawImage(head, Math.round((W - head.width) / 2 - (1 - inn) * W * 0.7), Math.round(14 - head.height / 2));
    const skip = input.device === 'touch' ? 'Tocca per saltare' : input.device === 'pad' ? `${padWord('A', input.padKind)} per saltare` : 'Invio per saltare';
    art.text(ctx, skip, W - 10, 9, { color: C.lilac, shadow: null, align: 'right', font: 'small' });
    const badge = s.kind === 'colpo' || t >= s.peak ? cap.badge : '', bw = badge ? Math.ceil(art.measure(badge, { font: 'small' })) + 12 : 0;
    let x = 10;
    if (badge) { const c = hot && Math.floor(clock * 6) % 2 ? C.white : C.yellow; chip(ctx, x, H - 20, bw, 14, c, 2); art.text(ctx, badge, x + 6, H - 16, { color: C.ink, shadow: null, font: 'small' }); x += bw + 8; }
    art.text(ctx, fitText(art, cap.text, W - 10 - x, { font: 'small' }), x, H - 16, { color: C.cream, shadow: null, font: 'small' });
  }
}
