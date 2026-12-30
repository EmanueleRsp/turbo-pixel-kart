// Crediti: scorrono da soli accanto ai piloti che sfilano. Si accelerano tenendo giù, o il dito sul foglio.
import { CHARACTERS, FREE_KARTS } from '/shared/constants.js';
import { NEWS } from '/shared/news.js';
import { CREDITS, LINKS } from '../data/credits.js';
import { C, W, rect, chip, board, checker, ease, wrapText, drawKart, shadowBlob, ride } from './kit.js';
import { drawVeil } from './scenery.js';
import { createFocus, createTouchScroll } from './focus.js';

const BOX = { x: 10, y: 34, w: 262, h: 190 }, SPEED = 17, FAST = 130, SHOW = 3.2;

export function createCredits(app) {
  const { art, input, audio, chrome, scene } = app;
  const nav = createFocus({ input, audio }), scroll = createTouchScroll(), small = { font: 'small', shadow: null };
  let t = 0, y = 0, push = 0, roll = null, height = 0, parade = 0;

  /** Il foglio intero, una volta sola: [{y, draw}]. */
  function build() {
    roll = []; height = 0;
    const add = (h, draw) => { roll.push({ y: height, h, draw }); height += h; };
    const mid = BOX.x + BOX.w / 2, logo = art.logo(), k = Math.min(1, (BOX.w - 16) / logo.width);
    add(Math.round(logo.height * k) + 10, (ctx, ly) => { ctx.imageSmoothingEnabled = false; ctx.drawImage(logo, Math.round(mid - (logo.width * k) / 2), ly, Math.round(logo.width * k), Math.round(logo.height * k)); });
    add(34, (ctx, ly) => art.text(ctx, `Versione ${NEWS[0].version}`, mid, ly, { ...small, color: C.sand, align: 'center' }));
    for (const { title, lines } of CREDITS) {
      add(20, (ctx, ly) => art.text(ctx, title, mid, ly, { color: C.yellow, shadow: C.ink, align: 'center', font: 'big' }));
      for (const line of lines) {
        for (const l of wrapText(art, line, BOX.w - 40, small)) add(12, (ctx, ly) => art.text(ctx, l, mid, ly, { ...small, color: C.cream, align: 'center' }));
        add(4, () => {});
      }
      add(22, () => {});
    }
    add(30, (ctx, ly) => { checker(ctx, mid - 60, ly, 120, 12, 4, C.cream, C.ink); });
    add(14, (ctx, ly) => art.text(ctx, 'Grazie per aver giocato!', mid, ly, { color: C.cream, shadow: C.ink, align: 'center', font: 'big' }));
  }
  /** Dove si ferma: i ringraziamenti restano a metà del foglio. */
  const end = () => height - BOX.h / 2 - 14;

  /** Un'altra scheda del browser. Se non lo permette (dal gamepad di solito no), si dice l'indirizzo. */
  function open(url) {
    const tab = globalThis.open(url, '_blank');
    if (tab) tab.opener = null; else app.toast(url.replace('https://', ''));
  }

  return {
    music: 'podio',
    get done() { return y >= end(); },
    enter() { t = 0; y = -24; push = 0; parade = Math.floor(Math.random() * CHARACTERS.length); if (!roll) build(); nav.sel = 'repo'; scene.set('notte'); },
    update(dt) {
      t += dt; push = Math.max(0, push - dt);
      const m = input.menu(), p = input.pointer(), held = p.down && p.type !== 'touch' && p.x < BOX.x + BOX.w && p.y > BOX.y && p.y < BOX.y + BOX.h;
      // Col dito si trascina l'elenco
      const drag = scroll.update(p);
      // La ripetizione dei tasti comincia dopo quasi mezzo secondo: la spinta dura abbastanza da non fare singhiozzi.
      if (m.down) push = 0.45;
      if (m.up) { push = 0; y -= 46; }
      y = Math.max(-24, Math.min(end(), y + dt * (held || push > 0 ? FAST : SPEED) + p.wheel * 40 + drag));
      const ev = nav.update({ ...m, up: false, down: false });
      if (ev?.type === 'back') app.go('extra', { sel: 'credits' });
      else if (ev?.type === 'ok') open(LINKS[ev.id]);
    },
    draw(ctx) {
      scene.draw(ctx); drawVeil(ctx, 0.2);
      nav.begin();
      chrome.header(ctx, nav, 'Crediti', { accent: C.pink, t });
      board(ctx, BOX.x, BOX.y, BOX.w, BOX.h, { accent: C.pink });
      ctx.save(); ctx.beginPath(); ctx.rect(BOX.x + 2, BOX.y + 5, BOX.w - 4, BOX.h - 8); ctx.clip();
      for (const r of roll) { const ly = Math.round(BOX.y + r.y - y); if (ly + r.h > BOX.y - 10 && ly < BOX.y + BOX.h) r.draw(ctx, ly); }
      ctx.restore();

      const n = Math.floor(t / SHOW), f = t / SHOW - n, who = CHARACTERS[(parade + n) % CHARACTERS.length], body = FREE_KARTS[(parade + n) % FREE_KARTS.length].id, cx = 377;
      // Entra da destra, gira su sé stesso e se ne va a sinistra dietro al foglio.
      const dx = f < 0.2 ? (1 - ease.out(f / 0.2)) * 130 : f > 0.85 ? -(((f - 0.85) / 0.15) ** 2) * 190 : 0;
      ctx.save(); ctx.beginPath(); ctx.rect(BOX.x + BOX.w + 4, 30, W, 224); ctx.clip();
      shadowBlob(ctx, cx + dx, 182, 88);
      drawKart(ctx, art, ride(art, { char: who.id, body }), 18 + f * 24, cx + dx, 180, 2);
      const w = Math.ceil(Math.max(art.measure(who.name, { font: 'big' }), art.measure(who.desc, small))) + 20;
      chip(ctx, cx - w / 2, 206, w, 34, C.ink, 3); rect(ctx, cx - w / 2 + 5, 207, w - 10, 2, C.pink);
      art.text(ctx, who.name, cx, 213, { color: C.yellow, shadow: null, align: 'center', font: 'big' });
      art.text(ctx, who.desc, cx, 228, { ...small, color: C.cream, align: 'center' });
      ctx.restore();

      chrome.button(ctx, nav, 'repo', 'Pagina del progetto', BOX.x, 229, 128, 20);
      chrome.button(ctx, nav, 'issues', 'Segnala un problema', BOX.x + 134, 229, 128, 20);
      chrome.footer(ctx, [['move', 'Tieni premuto: più veloce'], ['side', 'Scegli'], ['ok', 'Apri'], ['back', 'Chiudi']]);
      nav.end();
    },
  };
}
