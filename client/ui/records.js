// Bacheca: trofei per coppa e cilindrata, tempi migliori per pista.
import { C, W, board, chip, plate, rect, star, ease, RANK_COLORS } from './kit.js';
import { drawVeil } from './scenery.js';
import { createFocus } from './focus.js';
import { drawMap } from './track-art.js';
import { CUPS, TRACKS } from '/shared/constants.js';
import { CLASSES } from '../game/setup.js';
import { fmtTime } from '../game/format.js';

export function createRecords(app) {
  const { art, input, audio, chrome, scene, save } = app;
  const nav = createFocus({ input, audio });
  let t = 0, page = 'cups', cls = '100';

  function drawCups(ctx) {
    CUPS.forEach((cup, i) => {
      const y = 60 + i * 97;   // celle alte quanto serve alla coppa, che è 50 pixel
      board(ctx, 10, y, W - 20, 95, { accent: i ? C.blue : C.orange });
      art.text(ctx, cup.name, 20, y + 6, { color: C.yellow, shadow: null, font: 'small' });
      CLASSES.forEach((c, k) => {
        const x = 20 + k * 89, tr = save.trophy(cup.id, c.id), pop = ease.out((t - k * 0.04 - i * 0.1) / 0.25);
        chip(ctx, x, y + 17, 84, 75, C.ink, 3);
        if (tr) {
          const img = art.cup(cup.id, tr.rank), s = Math.max(1, Math.floor(50 / img.height));
          rect(ctx, x + 8, y + 69, 68, 2, RANK_COLORS[tr.rank - 1]);
          ctx.drawImage(img, Math.round(x + 42 - (img.width * s) / 2), Math.round(y + 69 - img.height * s * pop), img.width * s, Math.round(img.height * s * pop));
          for (let q = 0; q < 3; q++) star(ctx, x + 26 + q * 12, y + 72, q < tr.stars);
        } else {
          art.text(ctx, '?', x + 42, y + 36, { color: C.violet, shadow: null, align: 'center', font: 'big', scale: 2 });
        }
        art.text(ctx, c.name, x + 42, y + 81, { color: tr ? C.cream : C.lilac, shadow: null, align: 'center', font: 'small' });
      });
    });
  }

  function drawTimes(ctx) {
    chrome.row(ctx, nav, 'cls', 'Cilindrata', CLASSES.find((c) => c.id === cls).name, 250, 38, 220, { h: 18 });
    TRACKS.forEach((tr, i) => {
      const x = 10 + (i % 2) * 232, y = 64 + Math.floor(i / 2) * 46, rec = save.record(tr.id, cls), inn = Math.round((1 - ease.out((t - i * 0.03) / 0.2)) * 40);
      board(ctx, x, y + inn, 228, 43);
      drawMap(ctx, tr.id, x + 5, y + 5 + inn, 56, 33, { mirror: cls === 'specchio' });
      art.text(ctx, tr.name, x + 68, y + 5 + inn, { color: C.yellow, shadow: null, font: 'small' });
      [['Gara', rec.total], ['Giro', rec.lap]].forEach(([l, r], k) => {
        const ty = y + 17 + k * 11 + inn;
        art.text(ctx, l, x + 68, ty, { color: C.lilac, shadow: null, font: 'small' });
        art.text(ctx, fmtTime(r?.ticks), x + 172, ty, { color: r ? C.cream : C.grey, shadow: null, align: 'right', font: 'small' });
      });
      if (rec.total) ctx.drawImage(art.portrait(rec.total.char, 32), x + 188, y + 6 + inn, 32, 32);
    });
  }

  return {
    music: 'menu',
    enter() { t = 0; page = 'cups'; cls = save.profile.cc; nav.sel = 'tab:cups'; scene.set('tramonto'); },
    update(dt) {
      t += dt;
      const ev = nav.update();
      if (nav.sel?.startsWith('tab:') && nav.sel.slice(4) !== page) { page = nav.sel.slice(4); t = 0; }
      if (!ev) return;
      if (ev.type === 'back') return app.go('main');
      if (ev.id === 'cls' && (ev.type === 'left' || ev.type === 'right')) {
        const i = CLASSES.findIndex((c) => c.id === cls);
        cls = CLASSES[(i + (ev.type === 'left' ? -1 : 1) + CLASSES.length) % CLASSES.length].id; t = 0.1;
      }
    },
    draw(ctx) {
      scene.draw(ctx); drawVeil(ctx, 0.25);
      nav.begin();
      chrome.header(ctx, nav, 'Record', { accent: C.yellow, t });
      [['cups', 'Trofei'], ['times', 'Tempi']].forEach(([id, label], i) => {
        const x = 12 + i * 90, foc = nav.zone(`tab:${id}`, x, 38, 84, 20), on = page === id;
        plate(ctx, x, 38, 84, 18, { sel: foc, screws: false, ...(on && !foc ? { fill: C.orange, light: C.cream, shade: C.wine } : {}) });
        art.text(ctx, label, x + 42, 42, { color: on || foc ? C.ink : C.cream, shadow: null, align: 'center', font: 'small' });
      });
      if (page === 'cups') drawCups(ctx); else drawTimes(ctx);
      chrome.footer(ctx, page === 'cups' ? [['side', 'Trofei o tempi'], ['back', 'Indietro']] : [['side', 'Cambia'], ['back', 'Indietro']]);
      nav.end();
    },
  };
}
