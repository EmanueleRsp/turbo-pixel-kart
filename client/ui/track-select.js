// Scelta della pista (o dell'arena) e della coppa.
import { C, W, plate, board, chip, rect, kerb, star, ease, wrapText, RANK_COLORS } from './kit.js';
import { createFocus } from './focus.js';
import { drawMap, themeOf } from './track-art.js';
import { CUPS, TRACKS, ARENAS } from '/shared/constants.js';
import { classOf } from '../game/setup.js';
import { fmtTime } from '../game/format.js';

export function createTrackSelect(app) {
  const { art, input, audio, chrome, scene, save, flow } = app;
  const nav = createFocus({ input, audio });
  let t = 0, picked = 0, last = null;

  const battle = () => flow.mode === 'battle';

  function detail(ctx, id, name, x, y, w, h) {
    const th = themeOf(id), cls = classOf(save.profile.cc), pop = ease.out(picked / 0.2);
    board(ctx, x, y, w, h, { accent: th.accent });
    chip(ctx, x + 7, y + 9, w - 14, 136, C.ink, 2);
    drawMap(ctx, id, x + 9, y + 11, w - 18, 132, { mirror: cls.mirror && !battle(), t });
    // La pianta si scopre dall'alto al cambio di pista.
    if (pop < 1) rect(ctx, x + 9, y + 11 + Math.round(132 * pop), w - 18, Math.round(132 * (1 - pop)), C.ink);
    art.text(ctx, name, x + 10, y + 152, { color: th.accent, shadow: C.ink, font: 'big' });
    if (battle()) { art.text(ctx, 'Cinque palloncini, tre minuti', x + 10, y + 171, { color: C.cream, shadow: null, font: 'small' }); return; }
    const rec = save.record(id, save.profile.cc);
    art.text(ctx, `Record ${cls.name}`, x + 10, y + 171, { color: C.lilac, shadow: null, font: 'small' });
    art.text(ctx, fmtTime(rec.total?.ticks), x + 100, y + 171, { color: C.cream, shadow: null, font: 'small' });
    art.text(ctx, 'Giro', x + w - 84, y + 171, { color: C.lilac, shadow: null, font: 'small' });
    art.text(ctx, fmtTime(rec.lap?.ticks), x + w - 10, y + 171, { color: C.cream, shadow: null, align: 'right', font: 'small' });
  }

  return {
    music: 'menu',
    enter() { t = 0; last = null; nav.sel = battle() ? save.profile.arenaId : save.profile.trackId; },
    update(dt) {
      t += dt; picked += dt;
      if (nav.sel !== last) { last = nav.sel; picked = 0; if (last) scene.set(themeOf(last).sky); }
      const ev = nav.update();
      if (!ev) return;
      if (ev.type === 'back') return app.go('driver');
      if (ev.type !== 'ok') return;
      if (battle()) save.profile.arenaId = ev.id; else save.profile.trackId = ev.id;
      save.persist();
      if (flow.mode === 'trial') flow.launch(); else app.go('rules');
    },
    draw(ctx) {
      scene.draw(ctx);
      nav.begin();
      chrome.header(ctx, nav, battle() ? 'Scegli l\'arena' : 'Scegli la pista', { accent: flow.accent, t, sub: battle() ? flow.title : `${flow.title}  ${classOf(save.profile.cc).name}` });
      const list = battle() ? ARENAS : TRACKS, rowH = battle() ? 48 : 26;
      list.forEach((tr, i) => {
        const y = 36 + i * rowH, sel = nav.zone(tr.id, 10, y, 178, rowH - 2), th = themeOf(tr.id);
        const x = Math.round(10 - (1 - ease.out((t - i * 0.025) / 0.22)) * 190) + (sel ? 6 : 0);
        plate(ctx, x, y, 172, rowH - 5, { sel, screws: false });
        chip(ctx, x + 4, y + 3, 20, rowH - 12, C.ink, 1); rect(ctx, x + 5, y + 4, 18, rowH - 14, th.ground); rect(ctx, x + 12, y + 4, 4, rowH - 14, th.road);
        art.text(ctx, tr.name, x + 30, y + Math.floor((rowH - 5) / 2) - 5, { color: sel ? C.ink : C.cream, shadow: null, font: 'small' });
      });
      const cur = list.find((e) => e.id === nav.sel) || list[0];
      detail(ctx, cur.id, cur.name, 200, 36, 270, 188);
      chrome.footer(ctx, [['move', 'Scegli'], ['ok', flow.mode === 'trial' ? 'Parti' : 'Conferma'], ['back', 'Indietro']]);
      nav.end();
    },
  };
}

export function createCupSelect(app) {
  const { art, input, audio, chrome, scene, save, flow } = app;
  const nav = createFocus({ input, audio });
  let t = 0;
  return {
    music: 'menu',
    enter() { t = 0; nav.sel = save.profile.cup; scene.set(flow.sky); },
    update(dt) {
      t += dt;
      const ev = nav.update();
      if (!ev) return;
      if (ev.type === 'back') return app.go('driver');
      if (ev.type === 'ok') { save.profile.cup = ev.id; save.persist(); flow.launch(); }
    },
    draw(ctx) {
      scene.draw(ctx);
      nav.begin();
      const cls = classOf(save.profile.cc);
      chrome.header(ctx, nav, 'Scegli la coppa', { accent: flow.accent, t, sub: `${flow.title}  ${cls.name}` });
      CUPS.forEach((cup, i) => {
        const y = 38 + i * 104, sel = nav.zone(cup.id, 12, y, 456, 98);
        const x = Math.round(12 + (1 - ease.out((t - i * 0.07) / 0.28)) * 480 * (i ? 1 : -1));
        plate(ctx, x, y, 456, 96, { sel });
        kerb(ctx, x + 4, y + 11, 6, 72, sel ? t * 26 : 0, sel ? C.red : C.violet, sel ? C.cream : C.night);
        const img = art.cup(cup.id), hop = sel ? Math.round(Math.abs(Math.sin(t * 4)) * 4) : 0, k = Math.max(1, Math.floor(56 / img.height));
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, Math.round(x + 48 - (img.width * k) / 2), Math.round(y + 76 - img.height * k - hop), img.width * k, img.height * k);
        art.text(ctx, cup.name, x + 92, y + 7, { color: sel ? C.ink : C.cream, shadow: null, font: 'big' });
        const tr = save.trophy(cup.id, save.profile.cc);
        if (tr) {
          art.text(ctx, ['Oro', 'Argento', 'Bronzo'][tr.rank - 1], x + 398, y + 9, { color: sel ? C.wine : RANK_COLORS[tr.rank - 1], shadow: null, align: 'right', font: 'small' });
          for (let s = 0; s < 3; s++) star(ctx, x + 408 + s * 11, y + 10, s < tr.stars, sel ? C.wine : C.yellow);
        } else art.text(ctx, 'Ancora da vincere', x + 442, y + 9, { color: sel ? C.wine : C.lilac, shadow: null, align: 'right', font: 'small' });
        cup.tracks.forEach((id, k2) => {
          const mx = x + 92 + k2 * 90;
          chip(ctx, mx - 2, y + 24, 86, 46, C.ink, 2);
          drawMap(ctx, id, mx, y + 26, 82, 42, { mirror: cls.mirror, t: sel ? t + k2 * 2 : null });
          wrapText(art, TRACKS.find((tk) => tk.id === id).name, 62, { font: 'small' })
            .forEach((l, n) => art.text(ctx, l, mx + 41, y + 73 + n * 9, { color: sel ? C.ink : C.sand, shadow: null, align: 'center', font: 'small' }));
        });
      });
      chrome.footer(ctx, [['move', 'Scegli'], ['ok', 'Al via'], ['back', 'Indietro']]);
      nav.end();
    },
  };
}
