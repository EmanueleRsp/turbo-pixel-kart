// Classifica di coppa: prima i punti della gara che scorrono nel totale, poi le righe che si scambiano di posto.
import { C, W, face, chip, board, ease, RANK_COLORS } from './kit.js';
import { createFocus } from './focus.js';
import { drawTitle } from './medal-art.js';
import { CLASSES, PLAYER_COLORS } from '../game/setup.js';

const POUR_AT = 0.9, POUR_S = 1.1, SWAP_AT = 2.2, SWAP_S = 0.6;

export function createStandings(app) {
  const { art, input, audio, chrome, scene, flow } = app;
  const nav = createFocus({ input, audio });
  let t = 0, cup = null, rows = [], ticked = 0, acts = [];

  return {
    music: 'podio',
    get choices() { return acts.map((a) => a.id); },
    enter() {
      t = 0; ticked = 0; cup = flow.cup; scene.set('tramonto');
      rows = cup.standings().map((r, i) => ({ ...r, pos: i, from: r.points - r.gained }));
      // Ordine di partenza: la classifica com'era prima di questa gara.
      const before = [...rows].sort((a, b) => (a.prevPos < 0 ? b.gained - a.gained : a.prevPos - b.prevPos));
      before.forEach((r, i) => { r.start = i; });
      // Alla fine una coppa può avere i suoi pulsanti: quelle delle gemme si riprovano o si lasciano.
      acts = (cup.done && cup.finish?.()) || [{ id: 'next', label: cup.done ? 'Al podio' : flow.nextEvent ? `Avanti: ${flow.nextEvent.name}` : 'Prossima gara', go: flow.afterStandings }];
      nav.sel = acts[0].id;
    },
    update(dt) {
      t += dt;
      const pour = Math.floor(Math.max(0, Math.min(1, (t - POUR_AT) / POUR_S)) * 15);
      if (pour > ticked) { ticked = pour; audio.sfx('menuMove', { vol: 0.5, rate: 1 + pour * 0.03 }); }
      const ev = nav.update();
      if (ev?.type !== 'ok') return;
      // La prima conferma porta alla fine dell'animazione, la seconda prosegue.
      if (t < SWAP_AT + SWAP_S) t = SWAP_AT + SWAP_S; else acts.find((a) => a.id === ev.id)?.go();
    },
    draw(ctx) {
      scene.draw(ctx);
      nav.begin();
      const cls = CLASSES.find((c) => c.id === cup.cls);
      chrome.header(ctx, nav, 'Classifica', { accent: flow.accent, back: false, t, sub: acts.find((a) => a.note)?.note ?? `${cup.cup.name}  ${cls.name}  ${cup.raceN} di ${cup.cup.tracks.length}` });
      const pour = ease.out((t - POUR_AT) / POUR_S) * (t > POUR_AT ? 1 : 0), swap = t > SWAP_AT ? ease.out((t - SWAP_AT) / SWAP_S) : 0;
      const many = rows.filter((r) => !r.driver.bot).length > 1, tint = (d) => (many ? PLAYER_COLORS[+d.id.slice(1) - 1] : C.yellow);
      const h = 17, x = 70, w = 340, y0 = 33;
      board(ctx, x - 8, y0 - 4, w + 16, rows.length * h + 7, { alpha: 0.88 });
      [...rows].sort((a, b) => b.pos - a.pos).forEach((r) => {
        const at = r.start + (r.pos - r.start) * swap, inn = ease.out((t - r.start * 0.03) / 0.22);
        const rx = Math.round(x - (1 - inn) * 460), y = Math.round(y0 + at * h), place = Math.round(at), me = !r.driver.bot, left = Math.round(r.gained * (1 - pour));
        chip(ctx, rx, y, w, h - 2, me ? tint(r.driver) : r.pos % 2 ? C.plum : '#2a1f52', 2);
        const ink = me ? C.ink : C.cream, top = place < 3 && swap >= 1;
        chip(ctx, rx + 3, y + 2, 20, 11, top && !me ? RANK_COLORS[place] : C.ink, 1);
        art.text(ctx, String(place + 1), rx + 13.5, y + 4, { color: top ? (me ? RANK_COLORS[place] : C.ink) : C.cream, shadow: null, align: 'center', font: 'small' });
        if (me && r.driver.rarity >= 3) chip(ctx, rx + 26, y, 20, h - 2, C.night, 2);     // sulla riga colorata l'aura si perderebbe
        ctx.drawImage(face(art, r.driver, 16), rx + 28, y, 16, 15);
        const nw = art.text(ctx, r.driver.name, rx + 50, y + 4, { color: ink, shadow: null, font: 'small' });
        drawTitle(ctx, art, r.driver.title, rx + 56 + nw, y + 4, C.wine, 160 - nw);
        if (left > 0) art.text(ctx, `+${left}`, rx + w - 62, y + 4, { color: me ? C.wine : C.orange, shadow: null, align: 'right', font: 'small' });
        const shift = r.start - r.pos;
        if (swap >= 1 && shift && cup.raceN > 1) art.text(ctx, shift > 0 ? '↑' : '↓', rx + w - 62, y + 4, { color: shift > 0 ? (me ? '#1f7a3a' : C.green) : C.red, shadow: null, align: 'right', font: 'small' });
        art.text(ctx, String(r.points - left), rx + w - 12, y + 4, { color: ink, shadow: null, align: 'right', font: 'small' });
      });
      const bw = acts.length > 2 ? 146 : 150, x0 = Math.round((W - (bw + 6) * acts.length + 6) / 2);
      acts.forEach((a, i) => chrome.button(ctx, nav, a.id, a.label, x0 + i * (bw + 6), 246, bw, 20, i ? {} : { color: C.orange }));
      nav.end();
    },
  };
}
