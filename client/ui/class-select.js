// Cilindrata: la prima domanda di ogni modalità.
import { C, W, plate, board, rect, chip, ease, star, RANK_COLORS } from './kit.js';
import { createFocus } from './focus.js';
import { CLASSES } from '../game/setup.js';
import { CUPS } from '/shared/constants.js';

const NEEDLE = { 50: 0.12, 100: 0.38, 150: 0.66, 200: 0.97, specchio: 0.66 };
const TINT = { 50: C.green, 100: C.blue, 150: C.orange, 200: C.red, specchio: C.pink };

export function createClassSelect(app) {
  const { art, input, audio, chrome, scene, save, flow } = app;
  const nav = createFocus({ input, audio });
  let t = 0, needle = 0.1;
  // Le arene non si ribaltano: in battaglia lo specchio sarebbe una 150 con un altro nome.
  const classes = () => CLASSES.filter((c) => !c.mirror || flow.mode !== 'battle');
  const chosen = () => classes().find((c) => c.id === save.profile.cc)?.id || '150';

  function gauge(ctx, cx, cy, v, color) {
    for (let i = 0; i <= 24; i++) {
      const a = Math.PI * (1 + i / 24), on = i / 24 <= v;
      for (let r = 25; r < 31; r++) rect(ctx, cx + Math.cos(a) * r, cy + Math.sin(a) * r, 2, 2, on ? color : C.violet);
    }
    const a = Math.PI * (1 + v);
    for (let r = 0; r < 22; r++) rect(ctx, cx + Math.cos(a) * r, cy + Math.sin(a) * r, 2, 2, C.cream);
    chip(ctx, cx - 3, cy - 3, 8, 8, C.red, 2);
  }

  return {
    music: 'menu',
    enter() { t = 0; nav.sel = `cc:${chosen()}`; scene.set(flow.sky); },
    update(dt) {
      t += dt;
      const p = save.profile, cls = nav.sel?.startsWith('cc:') ? nav.sel.slice(3) : chosen();
      needle += (NEEDLE[cls] + Math.sin(t * 23) * 0.012 - needle) * Math.min(1, dt * 9);
      const ev = nav.update();
      if (!ev) return;
      if (ev.type === 'back') return flow.backFromClass();
      if (ev.type === 'ok' && ev.id.startsWith('cc:')) { p.cc = ev.id.slice(3); save.persist(); app.go('driver'); }
    },
    draw(ctx) {
      scene.draw(ctx);
      nav.begin();
      const list = classes(), left = Math.round((W + 5 - list.length * 91) / 2), sel = list.find((c) => `cc:${c.id}` === nav.sel) || list[0];
      chrome.header(ctx, nav, flow.title, { accent: flow.accent, t, sub: flow.local ? `Cilindrata  ${flow.players} giocatori` : 'Cilindrata' });
      const top = 66;

      list.forEach((c, i) => {
        const on = `cc:${c.id}` === nav.sel, x = left + i * 91, y = Math.round(top + (1 - ease.out((t - i * 0.04) / 0.25)) * 60) - (on ? 4 : 0);
        nav.zone(`cc:${c.id}`, x, top, 86, 86);
        plate(ctx, x, y, 86, 82, { sel: on });
        chip(ctx, x + 6, y + 10, 74, 40, on ? C.night : C.ink, 3);
        if (c.id === 'specchio') {
          // Due curve allo specchio al posto del tachimetro: qui cambia la pista, non la velocità.
          for (const s of [-1, 1]) for (let k = 0; k < 22; k++) {
            const a = (k / 21) * Math.PI * 0.5;
            rect(ctx, x + 43 + s * (8 + Math.sin(a) * 20) - 2, y + 45 - (1 - Math.cos(a)) * 29, 5, 4, s < 0 ? C.lilac : TINT[c.id]);
          }
          for (let k = 0; k < 9; k++) rect(ctx, x + 42, y + 13 + k * 4, 1, 2, C.cream);
        } else gauge(ctx, x + 42, y + 46, on ? needle : NEEDLE[c.id], TINT[c.id]);
        art.text(ctx, c.name, x + 43, y + 55, { color: on ? C.ink : C.cream, shadow: null, align: 'center', font: 'big' });
        if (flow.mode === 'gp' && on) chip(ctx, x + 29, y + 68, 29, 11, C.ink, 2);
        if (flow.mode === 'gp') CUPS.forEach((cup, k) => {
          const tr = save.trophy(cup.id, c.id);
          star(ctx, x + 34 + k * 12, y + 71, !!tr, tr ? RANK_COLORS[tr.rank - 1] : C.violet);
        });
      });
      board(ctx, 110, top + 98, 260, 24, { accent: TINT[sel.id] });
      art.text(ctx, sel.desc, W / 2, top + 107, { color: C.cream, shadow: null, align: 'center', font: 'small' });
      chrome.footer(ctx, [['arrows', 'Scegli'], ['ok', 'Conferma'], ['back', 'Indietro']]);
      nav.end();
    },
  };
}
