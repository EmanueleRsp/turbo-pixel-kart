// Bacheca: trofei per coppa e cilindrata, tempi migliori per pista.
import { C, W, face, board, chip, plate, rect, star, ease, fitText, wrapText } from './kit.js';
import { drawVeil } from './scenery.js';
import { createFocus } from './focus.js';
import { drawMap, themeOf } from './track-art.js';
import { CUPS, TRACKS } from '/shared/constants.js';
import { CLASSES } from '../game/setup.js';
import { fmtTime } from '../game/format.js';

export function createRecords(app) {
  const { art, input, audio, chrome, scene, save } = app;
  const nav = createFocus({ input, audio });
  let t = 0, page = 'cups', cls = '100';

  /** Una riga per coppa, una colonna per cilindrata. */
  function drawCups(ctx) {
    const rowH = Math.floor(176 / CUPS.length);
    CLASSES.forEach((c, k) => art.text(ctx, c.name, 133 + k * 76, 61, { color: C.cream, shadow: C.ink, align: 'center', font: 'small' }));
    CUPS.forEach((cup, i) => {
      const y = 73 + i * rowH, h = rowH - 3;
      board(ctx, 8, y, W - 16, h, { accent: themeOf(cup.tracks[0]).accent });
      wrapText(art, cup.name, 78, { font: 'small' }).forEach((l, n, all) => art.text(ctx, l, 16, y + Math.round(h / 2) + n * 11 - all.length * 6 + 1, { color: C.yellow, shadow: null, font: 'small' }));
      CLASSES.forEach((c, k) => {
        const x = 97 + k * 76, tr = save.trophy(cup.id, c.id), pop = ease.out((t - k * 0.04 - i * 0.1) / 0.25);
        chip(ctx, x, y + 4, 72, h - 7, C.ink, 2);
        if (!tr) { art.text(ctx, '?', x + 36, y + Math.round(h / 2) - 11, { color: C.violet, shadow: null, align: 'center', font: 'big', scale: 2 }); return; }
        const img = art.cup(cup.id, tr.rank), H = Math.min(img.height, h - 8), top = Math.round(H * pop);
        ctx.drawImage(img, 0, 0, img.width, top, Math.round(x + 30 - img.width / 2), y + h - 4 - top, img.width, top);
        for (let q = 0; q < 3; q++) star(ctx, x + 59, y + 9 + q * 13, q < tr.stars);
      });
    });
  }

  /** Una colonna per coppa: le piste stanno sotto la loro. */
  function drawTimes(ctx) {
    chrome.row(ctx, nav, 'cls', 'Cilindrata', CLASSES.find((c) => c.id === cls).name, 250, 38, 220, { h: 18 });
    const many = save.accounts.length > 1, colW = Math.floor((W - 12) / CUPS.length);
    CUPS.forEach((cup, i) => {
      art.text(ctx, cup.name, 8 + i * colW + (colW >> 1) - 2, 61, { color: C.cream, shadow: C.ink, align: 'center', font: 'small' });
      cup.tracks.forEach((id, j) => {
        const rec = save.record(id, cls), x = 8 + i * colW, w = colW - 4, y = 73 + j * 44 + Math.round((1 - ease.out((t - (i + j) * 0.03) / 0.2)) * 40);
        board(ctx, x, y, w, 42);
        drawMap(ctx, id, x + 4, y + 16, 34, 22, { mirror: cls === 'specchio' });
        art.text(ctx, TRACKS.find((tr) => tr.id === id).name, x + 6, y + 4, { color: C.yellow, shadow: null, font: 'small' });
        [['Gara', rec.total], ['Giro', rec.lap]].forEach(([l, r], k) => {
          art.text(ctx, l, x + 42, y + 17 + k * 11, { color: C.lilac, shadow: null, font: 'small' });
          art.text(ctx, fmtTime(r?.ticks), x + w - 26, y + 17 + k * 11, { color: r ? C.cream : C.grey, shadow: null, align: 'right', font: 'small' });
        });
        // Di chi è il tempo si dice solo se qui gioca più d'uno: il nome prende il posto della pianta.
        if (rec.total) ctx.drawImage(face(art, rec.total, 16), x + w - 22, y + 18, 16, 16);
        if (rec.total && many) { rect(ctx, x + 4, y + 16, 34, 22, C.night); art.text(ctx, fitText(art, save.timeBy(rec.total), 34, { font: 'small' }), x + 21, y + 22, { color: C.sand, shadow: null, align: 'center', font: 'small' }); }
      });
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
      chrome.header(ctx, nav, 'Record', { accent: C.yellow, t, help: 'records' });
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
