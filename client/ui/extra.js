// Extra: ciò che sta attorno al gioco. Tre schede: novità, versione e crediti.
import { CHARACTERS, FREE_KARTS } from '/shared/constants.js';
import { NEWS } from '/shared/news.js';
import { C, W, rect, chip, board, plate, checker, ease, wrapText, drawKart, shadowBlob, ride } from './kit.js';
import { drawRoad, drawVeil } from './scenery.js';
import { createFocus } from './focus.js';

const ITEMS = [
  { id: 'news', name: 'Novità', desc: 'Che cosa è cambiato, versione per versione.', color: C.orange, sky: 'tramonto' },
  { id: 'version', name: 'Versione', desc: 'La versione installata e gli aggiornamenti.', color: C.teal, sky: 'giorno' },
  { id: 'credits', name: 'Crediti', desc: 'Chi ha fatto il gioco e dove segnalare un problema.', color: C.pink, sky: 'notte' },
];
const CW = 148, CH = 192, PIC = 96;

/** Segno di qualcosa di nuovo: un bollino che pulsa, uguale nel menu e qui. */
export function newMark(ctx, x, y, t) {
  const k = Math.floor(t * 3) % 2;
  chip(ctx, x - 1, y - 1, 11, 11, C.ink, 3); chip(ctx, x, y, 9, 9, k ? C.red : C.orange, 2);
  rect(ctx, x + 4, y + 2, 1, 3, C.white); rect(ctx, x + 4, y + 6, 1, 1, C.white);
}

export function createExtra(app) {
  const { art, input, audio, chrome, scene, updates } = app;
  const nav = createFocus({ input, audio });
  let t = 0;

  function picture(ctx, id, w) {
    if (id === 'news') {
      const s = art.entity('scatola', t), img = art.toCanvas(s);
      shadowBlob(ctx, w / 2, 86, 48);
      ctx.drawImage(img, Math.round((w - img.width) / 2), Math.round(82 - img.height + Math.sin(t * 2.4) * 3));
    } else if (id === 'version') {
      const up = updates.newer, v = updates.info?.version || NEWS[0].version;
      checker(ctx, w / 2 - 52, 18, 104, 16, 8, C.cream, C.ink); rect(ctx, w / 2 - 54, 16, 3, 74, C.ink); rect(ctx, w / 2 + 51, 16, 3, 74, C.ink);
      plate(ctx, w / 2 - 42, 40, 84, 30);
      art.text(ctx, v, w / 2, 48, { color: C.white, shadow: C.ink, align: 'center', font: 'big' });
      if (up) { chip(ctx, w / 2 - 44, 74, 88, 14, C.yellow, 2); art.text(ctx, `C'è la ${up}`, w / 2, 77, { color: C.ink, shadow: null, align: 'center', font: 'small' }); }
    } else {
      const n = Math.floor(t / 2.2), f = t / 2.2 - n;
      for (const d of [0, 1]) { const i = n + d, c = CHARACTERS[i % CHARACTERS.length], x = w / 2 + (d - ease.out((f - 0.55) / 0.45)) * w; shadowBlob(ctx, x, 86, 44); drawKart(ctx, art, ride(art, { char: c.id, body: FREE_KARTS[i % FREE_KARTS.length].id }), 3, x, 86, 1); }
    }
  }

  return {
    music: 'menu',
    enter({ sel = 'news' } = {}) { t = 0; nav.sel = sel; updates.load(); },
    update(dt) {
      t += dt;
      scene.set(ITEMS.find((i) => i.id === nav.sel)?.sky || 'giorno');
      const ev = nav.update();
      if (ev?.type === 'back') app.go('main');
      else if (ev?.type === 'ok') app.go(ev.id, ev.id === 'news' ? { news: NEWS, next: () => app.go('extra', { sel: 'news' }) } : undefined);
    },
    draw(ctx) {
      scene.draw(ctx); drawVeil(ctx, 0.2);
      nav.begin();
      chrome.header(ctx, nav, 'Extra', { accent: C.orange, t });
      ITEMS.forEach((it, i) => {
        const x = 10 + i * (CW + 8), sel = nav.zone(it.id, x, 42, CW, CH), y = 42 + (sel ? -3 : 0) + Math.round((1 - ease.out((t - i * 0.06) / 0.25)) * 60);
        if (sel) { chip(ctx, x - 3, y - 3, CW + 6, CH + 6, C.ink, 4); chip(ctx, x - 2, y - 2, CW + 4, CH + 4, C.yellow, 4); }
        board(ctx, x, y, CW, CH, { alpha: 1 });
        ctx.save(); ctx.beginPath(); ctx.rect(x + 4, y + 4, CW - 8, PIC); ctx.clip(); ctx.translate(x + 4, y + 4);
        ctx.save(); ctx.translate((CW - 8 - W) / 2, -80); drawRoad(ctx, it.sky, t); ctx.restore();
        picture(ctx, it.id, CW - 8);
        ctx.restore();
        rect(ctx, x + 4, y + PIC + 4, CW - 8, 3, it.color);
        art.text(ctx, it.name, x + CW / 2, y + PIC + 16, { color: sel ? C.yellow : it.color, shadow: C.ink, align: 'center', font: 'big' });
        wrapText(art, it.desc, CW - 20, { font: 'small' }).forEach((l, k) => art.text(ctx, l, x + CW / 2, y + PIC + 38 + k * 12, { color: C.cream, shadow: null, align: 'center', font: 'small' }));
        if (it.id === 'version' && updates.newer) newMark(ctx, x + CW - 14, y + 6, t);
      });
      chrome.footer(ctx, [['side', 'Scegli'], ['ok', 'Apri'], ['back', 'Indietro']]);
      nav.end();
    },
  };
}
