// Scelta della pista (o dell'arena) e della coppa.
import { C, W, plate, board, chip, rect, kerb, star, ease, wrapText, RANK_COLORS } from './kit.js';
import { createFocus } from './focus.js';
import { drawMap, lapsOf, plansOf, themeOf } from './track-art.js';
import { CUPS, GIRO_OPEN, MEDAL_CC, TRACKS, ARENAS } from '/shared/constants.js';
import { classOf } from '../game/setup.js';
import { fmtTime } from '../game/format.js';
import { drawMedals } from './medal-art.js';

export function createTrackSelect(app) {
  const { art, input, audio, chrome, scene, save, flow } = app;
  const nav = createFocus({ input, audio });
  let t = 0, picked = 0, last = null;

  const battle = () => flow.arena, trial = () => GIRO_OPEN && flow.mode === 'trial';
  /** Che cosa si insegue nella prova a tempo: opzione del computer e scelta di chi gioca, in una riga sola. */
  const CHASE = [['mio', 'Il tuo'], ['maestro', 'Il maestro'], ['', 'Nessuno']];
  const chase = () => (save.options.ghost ? save.profile.chase : '');
  function turnChase(d) {
    const next = CHASE[(CHASE.findIndex(([id]) => id === chase()) + d + CHASE.length) % CHASE.length][0];
    save.options.ghost = !!next;
    if (next) save.profile.chase = next;
    save.persist();
  }

  function detail(ctx, id, name, x, y, w, h) {
    const th = themeOf(id), cls = classOf(save.profile.cc), pop = ease.out(picked / 0.2), cut = trial() ? 18 : 0, mh = 132 - cut;   // la prova a tempo cede un pezzo di pianta alle medaglie
    board(ctx, x, y, w, h, { accent: th.accent });
    chip(ctx, x + 7, y + 9, w - 14, mh + 4, C.ink, 2);
    // Se cambia anche la pianta si mostra un giro alla volta, coi numeri; se no ne basta una.
    const changes = lapsOf(id).length > 1, laps = plansOf(id), lap = laps[Math.floor(picked / 2.6) % laps.length];
    drawMap(ctx, id, x + 9, y + 11, w - 18, changes ? mh - 14 : mh, { mirror: cls.mirror && !battle(), t, lap });
    if (changes) {
      if (laps.length > 1) laps.forEach((n, i) => { chip(ctx, x + 12 + i * 16, y + 14, 14, 13, n === lap ? C.yellow : C.ink, 2); art.text(ctx, String(n), x + 19 + i * 16, y + 17, { color: n === lap ? C.ink : C.lilac, shadow: null, align: 'center', font: 'small' }); });
      art.text(ctx, 'Cambia a ogni giro', x + w / 2, y + mh, { color: C.cream, shadow: null, align: 'center', font: 'small' });
    }
    // La pianta si scopre dall'alto al cambio di pista.
    if (pop < 1) rect(ctx, x + 9, y + 11 + Math.round(mh * pop), w - 18, Math.round(mh * (1 - pop)), C.ink);
    y -= cut;
    art.text(ctx, name, x + 10, y + 152, { color: th.accent, shadow: C.ink, font: 'big' });
    if (battle()) { art.text(ctx, 'Cinque palloncini, tre minuti', x + 10, y + 171, { color: C.cream, shadow: null, font: 'small' }); return; }
    const rec = save.record(id, save.profile.cc);
    art.text(ctx, `Record ${cls.name}`, x + 10, y + 171, { color: C.lilac, shadow: null, font: 'small' });
    art.text(ctx, fmtTime(rec.total?.ticks), x + 100, y + 171, { color: C.cream, shadow: null, font: 'small' });
    art.text(ctx, 'Giro', x + w - 84, y + 171, { color: C.lilac, shadow: null, font: 'small' });
    art.text(ctx, fmtTime(rec.lap?.ticks), x + w - 10, y + 171, { color: C.cream, shadow: null, align: 'right', font: 'small' });
    if (!trial()) return;
    if (flow.medals(save.profile.cc)) drawMedals(ctx, art, id, save.active.medals[id] || 0, x + 10, y + 185, w - 14);
    else art.text(ctx, `Le medaglie si vincono a ${MEDAL_CC}cc`, x + 10, y + 188, { color: C.lilac, shadow: null, font: 'small' });
  }

  return {
    music: 'menu',
    enter() { t = 0; last = null; picked = 0; nav.sel = battle() ? save.profile.arenaId : save.profile.trackId; },
    update(dt) {
      t += dt; picked += dt;
      if (nav.sel !== last && nav.sel !== 'chase') { last = nav.sel; picked = 0; if (last) scene.set(themeOf(last).sky); }
      const ev = nav.update();
      if (!ev) return;
      if (ev.id === 'chase' && (ev.type === 'left' || ev.type === 'right')) { turnChase(ev.type === 'left' ? -1 : 1); return; }
      if (ev.type === 'back') return app.go('driver');
      if (ev.type !== 'ok') return;
      if (battle()) save.profile.arenaId = ev.id; else save.profile.trackId = ev.id;
      save.persist();
      if (flow.mode === 'trial') flow.launch(); else app.go('rules');
    },
    draw(ctx) {
      scene.draw(ctx);
      nav.begin();
      chrome.header(ctx, nav, battle() ? 'Scegli l\'arena' : 'Scegli la pista', { accent: flow.accent, t, help: 'track', sub: battle() ? flow.title : `${flow.title}  ${classOf(save.profile.cc).name}` });
      const list = battle() ? ARENAS : TRACKS, rowH = battle() ? 48 : Math.min(26, Math.floor(212 / list.length)), h = rowH - (rowH < 22 ? 2 : 5);   // tante piste: righe più basse, mai fuori schermo
      list.forEach((tr, i) => {
        const y = 34 + i * rowH, sel = nav.zone(tr.id, 10, y, 178, rowH - 1, trial() && flow.medals(save.profile.cc) ? { to: { right: 'chase', ...(i === list.length - 1 ? { down: 'chase' } : {}), ...(i ? {} : { up: 'chase' }) } } : {}), th = themeOf(tr.id);
        const x = Math.round(10 - (1 - ease.out((t - i * 0.025) / 0.22)) * 190) + (sel ? 6 : 0);
        plate(ctx, x, y, 172, h, { sel, screws: false });
        chip(ctx, x + 4, y + 3, 20, h - 6, C.ink, 1); rect(ctx, x + 5, y + 4, 18, h - 8, th.ground); rect(ctx, x + 12, y + 4, 4, h - 8, th.road);
        art.text(ctx, tr.name, x + 30, y + Math.floor(h / 2) - 5, { color: sel ? C.ink : C.cream, shadow: null, font: 'small' });
      });
      const cur = list.find((e) => e.id === (nav.sel === 'chase' ? last : nav.sel)) || list[0];
      detail(ctx, cur.id, cur.name, 200, 36, 270, 188);
      if (trial() && flow.medals(save.profile.cc)) chrome.row(ctx, nav, 'chase', 'Fantasma', CHASE.find(([id]) => id === chase())[1], 200, 230, 270, { h: 19, valueW: 104, to: { up: list.at(-1).id, down: list[0].id } });
      chrome.footer(ctx, nav.sel === 'chase' ? [['side', 'Cambia'], ['move', 'Alle piste'], ['back', 'Indietro']] : [['move', 'Scegli'], ['ok', flow.mode === 'trial' ? 'Parti' : 'Conferma'], ['back', 'Indietro']]);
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
      chrome.header(ctx, nav, 'Scegli la coppa', { accent: flow.accent, t, help: 'cup', sub: `${flow.title}  ${cls.name}` });
      const rowH = Math.floor(216 / CUPS.length), cur = CUPS.find((c) => c.id === nav.sel) || CUPS[0];
      CUPS.forEach((cup, i) => {
        const y = 34 + i * rowH, h = rowH - 5, sel = nav.zone(cup.id, 8, y, 184, rowH - 2);
        const x = Math.round(8 - (1 - ease.out((t - i * 0.05) / 0.25)) * 200) + (sel ? 4 : 0);
        plate(ctx, x, y, 178, h, { sel });
        kerb(ctx, x + 4, y + 8, 5, h - 16, sel ? t * 26 : 0, sel ? C.red : C.violet, sel ? C.cream : C.night);
        const img = art.cup(cup.id), hop = sel ? Math.round(Math.abs(Math.sin(t * 4)) * 4) : 0, tr = save.trophy(cup.id, save.profile.cc);
        ctx.drawImage(img, Math.round(x + 38 - img.width / 2), Math.round(y + h - 6 - img.height - hop));
        wrapText(art, cup.name, 100, { font: 'big' }).forEach((l, n) => art.text(ctx, l, x + 68, y + 8 + n * 14, { color: sel ? C.ink : C.cream, shadow: null, font: 'big' }));
        if (tr) for (let s = 0; s < 3; s++) star(ctx, x + 134 + s * 11, y + h - 17, s < tr.stars, sel ? C.wine : C.yellow);
        art.text(ctx, tr ? ['Oro', 'Argento', 'Bronzo'][tr.rank - 1] : 'Da vincere', x + 68, y + h - 18, { color: sel ? C.wine : tr ? RANK_COLORS[tr.rank - 1] : C.lilac, shadow: null, font: 'small' });
      });
      board(ctx, 196, 34, 276, 211, { accent: flow.accent });
      cur.tracks.forEach((id, k) => {
        const x = 203 + (k % 2) * 133, y = 42 + (k >> 1) * 101;
        chip(ctx, x, y, 129, 82, C.ink, 2);
        drawMap(ctx, id, x + 2, y + 2, 125, 78, { mirror: cls.mirror, t: t + k * 2 });
        art.text(ctx, `${k + 1}. ${TRACKS.find((tk) => tk.id === id).name}`, x + 64, y + 85, { color: C.cream, shadow: null, align: 'center', font: 'small' });
      });
      chrome.footer(ctx, [['move', 'Scegli'], ['ok', 'Avvia'], ['back', 'Indietro']]);
      nav.end();
    },
  };
}
