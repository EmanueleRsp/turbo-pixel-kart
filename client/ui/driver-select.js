// Scelta di pilota e kart: griglia intera da soli, un pannello a testa in compagnia (due metà, o i quattro quadranti della gara).
import { C, W, plate, board, rect, chip, statBar, drawKart, shadowBlob, ease, wrapText, fitText } from './kit.js';
import { createFocus } from './focus.js';
import { deviceTag } from './players.js';
import { keycap } from './chrome.js';
import { padCap, padInk } from './pad-art.js';
import { padKind } from '../game/pad.js';
import { PLAYER_COLORS, liveries } from '../game/setup.js';
import { CHARACTERS, KARTS } from '/shared/constants.js';

const STATS = [['speed', 'Velocità'], ['accel', 'Scatto'], ['weight', 'Peso'], ['handling', 'Sterzo'], ['traction', 'Tenuta']];
const PLAYER = PLAYER_COLORS;
const ROOM = [0, 1, 2, 3];
const cycle = (list, id, d) => list[(list.findIndex((e) => e.id === id) + d + list.length) % list.length].id;

export function createDriverSelect(app) {
  const { art, input, audio, chrome, scene, save, flow } = app;
  const nav = createFocus({ input, audio });
  const team = ROOM.map(() => ({ row: 0, ready: false }));
  const shown = ROOM.map(() => ({}));                 // valori animati delle barre
  const icons = new Map();
  let t = 0, spin = 0, picks = [], locked = null;

  const statsOf = (p) => {
    const c = CHARACTERS.find((e) => e.id === p.char).stats, k = KARTS.find((e) => e.id === p.body).stats;
    return Object.fromEntries(STATS.map(([id]) => [id, c[id] + k[id]]));
  };
  // Preparare un kart costa qualche millisecondo: lo si chiede solo quando la scelta sta ferma un attimo.
  const ready = ROOM.map(() => null), since = ROOM.map(() => 0);
  function kartOf(i, p) {
    const color = liveries(picks.slice(0, flow.players))[i], key = `${p.char}/${p.body}/${color || ''}`;
    if (ready[i]?.want !== key) { ready[i] = { ...ready[i], want: key }; since[i] = t; }
    if (ready[i].key !== key && (t - since[i] > 0.09 || !ready[i].set)) Object.assign(ready[i], { key, set: art.kart(p.char, p.body, color) });
    return ready[i].set;
  }
  const bodyIcon = (body) => {
    if (!icons.has(body)) icons.set(body, art.kart(picks[0].char, body));
    return icons.get(body);
  };

  function confirm() { save.persist(); flow.afterDrivers(); }

  function preview(ctx, i, cx, by, scale) {
    const set = kartOf(i, picks[i]);
    for (let r = 0; r < 10; r++) {
      const hw = Math.round(36 * scale * Math.sqrt(1 - ((r - 4.5) / 5.5) ** 2));
      rect(ctx, cx - hw, by - 6 + r, hw * 2, 1, r % 2 ? C.violet : C.plum);
    }
    rect(ctx, cx - 24 * scale, by + 4, 48 * scale, 3, C.ink);
    shadowBlob(ctx, cx, by - 1, 34 * scale);
    drawKart(ctx, art, set, spin, cx, by - 1, scale);
  }

  function bars(ctx, i, x, y, gap = 11, cols = 1) {
    const rows = Math.ceil(STATS.length / cols);
    const s = statsOf(picks[i]);
    STATS.forEach(([id, label], k) => {
      shown[i][id] = (shown[i][id] ?? s[id]) + (s[id] - (shown[i][id] ?? s[id])) * 0.25;
      const cx = x + Math.floor(k / rows) * 120, cy = y + (k % rows) * gap;
      art.text(ctx, label, cx, cy, { color: C.sand, shadow: null, font: 'small' });
      statBar(ctx, cx + 45, cy + 1, shown[i][id], { color: PLAYER[i] });
    });
  }

  /** Riquadri dei giocatori: in due metà affiancate, in tre e quattro gli stessi quadranti che avranno in gara. */
  const panel = (i) => (flow.players === 2 ? { x: i * 240 + 8, y: 34, w: 224, h: 218 } : { x: (i % 2) * 236 + 6, y: 31 + (i >> 1) * 120, w: 232, h: 117 });
  const spots = (i) => {
    const b = panel(i);
    return flow.players === 2
      ? { rows: [{ x: b.x + 10, y: 150, w: 204, h: 21 }, { x: b.x + 10, y: 176, w: 204, h: 21 }], go: { x: b.x + 52, y: 222, w: 120, h: 21 } }
      : { rows: [{ x: b.x + 88, y: b.y + 6, w: 138, h: 18 }, { x: b.x + 88, y: b.y + 27, w: 138, h: 18 }], go: { x: b.x + 88, y: b.y + 97, w: 138, h: 16 } };
  };
  const inside = (p, b) => p.x >= b.x && p.x < b.x + b.w && p.y >= b.y && p.y < b.y + b.h;

  function updateTeam() {
    const n = flow.players;
    const act = (i, a) => {
      const d = team[i];
      if (a === 'back') {
        audio.sfx('menuBack');
        if (d.ready) d.ready = false; else app.go('class');
      } else if (d.ready) return;
      else if (a === 'ok') { audio.sfx('menuOk'); d.ready = true; if (team.slice(0, n).every((e) => e.ready)) confirm(); }
      else if (a === 'up' || a === 'down') { audio.sfx('menuMove'); d.row ^= 1; }
      else {
        audio.sfx('menuMove');
        const s = a === 'left' ? -1 : 1;
        if (d.row === 0) picks[i].char = cycle(CHARACTERS, picks[i].char, s); else picks[i].body = cycle(KARTS, picks[i].body, s);
      }
    };
    let personal = false;
    for (let i = 0; i < n; i++) {
      const m = input.menu(i);
      personal ||= m.back;
      for (const a of ['back', 'ok', 'up', 'down', 'left', 'right']) if (m[a]) { act(i, a); break; }
    }
    // Esc non è di nessuno in particolare: riporta tutti alla schermata prima.
    if (!personal && input.menu().back) { audio.sfx('menuBack'); return app.go('class'); }
    const p = input.pointer();
    if (!p.pressed) return;
    if (p.x < 32 && p.y < 30) { audio.sfx('menuBack'); return app.go('class'); }
    for (let i = 0; i < n; i++) {
      const { rows, go } = spots(i), r = rows.findIndex((b) => inside(p, b));
      if (r >= 0) { team[i].row = r; act(i, p.x < rows[r].x + rows[r].w / 2 ? 'left' : 'right'); }
      else if (inside(p, go)) act(i, team[i].ready ? 'back' : 'ok');
    }
  }

  function choiceRows(ctx, i) {
    const d = team[i], ch = CHARACTERS.find((c) => c.id === picks[i].char), k = KARTS.find((c) => c.id === picks[i].body), { rows, go } = spots(i), big = flow.players === 2;
    [ch.name, k.name].forEach((name, r) => {
      const b = rows[r], sel = d.row === r && !d.ready, ty = b.y + (big ? 4 : 3), font = big ? 'big' : 'small';
      plate(ctx, b.x, b.y, b.w, b.h, { sel, screws: big });
      if (r === 0) ctx.drawImage(art.portrait(ch.id, big ? 32 : 16), b.x + (big ? 22 : 15), b.y + 1, big ? 18 : 16, big ? 18 : 16);
      art.text(ctx, name, b.x + b.w / 2 + (r || big ? 0 : 4), ty + (big ? 0 : 1), { color: sel ? C.ink : C.cream, shadow: null, align: 'center', font });
      art.text(ctx, '←', b.x + 7, ty + (big ? 2 : 1), { color: sel ? C.wine : C.lilac, shadow: null, font: 'small' });
      art.text(ctx, '→', b.x + b.w - 7, ty + (big ? 2 : 1), { color: sel ? C.wine : C.lilac, shadow: null, align: 'right', font: 'small' });
    });
    const pulse = Math.floor(t * 2) % 2;
    plate(ctx, go.x, go.y, go.w, go.h, { screws: big, ...(d.ready ? { fill: C.green, light: C.cream, shade: '#2c7a3a' } : {}) });
    art.text(ctx, d.ready ? 'Pronto!' : 'Conferma', go.x + go.w / 2, go.y + (big ? 4 : 3), { color: d.ready ? C.ink : pulse ? C.yellow : C.cream, shadow: null, align: 'center', font: big ? 'big' : 'small' });
    return ch;
  }

  function drawTeam(ctx) {
    const n = flow.players, devices = input.devices();
    chrome.header(ctx, nav, 'Pilota e kart', { accent: flow.accent, t, sub: `${flow.title}  ${n} giocatori` });
    for (let i = 0; i < n; i++) {
      const { x, y, w, h } = panel(i), seat = input.seats.list[i], dev = devices.find((e) => e.dev === seat?.dev);
      board(ctx, x, y, w, h, { accent: PLAYER[i] });
      const ch = choiceRows(ctx, i), name = seat?.missing ? 'Scollegato' : dev?.name || 'Gamepad', tint = seat?.missing ? C.pink : C.lilac;
      if (n === 2) {
        deviceTag(ctx, art, seat?.dev || 'p0', name, x + 38, y + 10, tint);
        preview(ctx, i, x + 50, 128, 1);
        bars(ctx, i, x + 98, 66, 14);
        art.text(ctx, ch.desc, x + 112, 206, { color: C.sand, shadow: null, align: 'center', font: 'small' });
      } else {
        deviceTag(ctx, art, seat?.dev || 'p0', fitText(art, name, 64, { font: 'small' }), x + 6, y + h - 14, tint);
        preview(ctx, i, x + 43, y + 88, 1);
        bars(ctx, i, x + 98, y + 50, 9);
      }
      chip(ctx, x + 5, y + 6, 28, 16, C.ink, 2); chip(ctx, x + 6, y + 7, 26, 14, PLAYER[i], 2);
      art.text(ctx, `G${i + 1}`, x + 19, y + 10, { color: C.ink, shadow: null, align: 'center', font: 'small' });
    }
    if (n === 3) helpPanel(ctx);
  }

  /** In tre il quarto quadrante resta libero anche in gara: qui spiega i comandi, là farà da tabellone. */
  function helpPanel(ctx) {
    const { x, y, w, h } = panel(3);
    board(ctx, x, y, w, h, { accent: C.lilac });
    const kinds = [...new Set(input.seats.list.filter((s) => s.dev[0] === 'p').map((s) => padKind(s.padId)))];
    const caps = (k, keys) => [...kinds.map((kind) => [padCap(k, kind), { color: padInk(k, kind) }]), ...keys.map((s) => [s])];
    [['Stick o frecce', 'scegli'], [caps('A', ['Spazio', 'Invio']), 'conferma'], [caps('B', ['Q', 'Backspace']), 'annulla'], [[['Esc']], 'torna indietro']].forEach(([a, b], i) => {
      let cx = x + 14;
      if (typeof a === 'string') art.text(ctx, a, cx, y + 16 + i * 16, { color: C.cream, shadow: null, font: 'small' });
      else for (const [label, style] of a) cx += keycap(ctx, art, label, cx, y + 14 + i * 16, style) + 3;
      art.text(ctx, b, x + w - 14, y + 16 + i * 16, { color: C.lilac, shadow: null, align: 'right', font: 'small' });
    });
    art.text(ctx, 'Si parte quando siete tutti pronti', x + w / 2, y + h - 22, { color: C.yellow, shadow: null, align: 'center', font: 'small' });
  }

  function drawSolo(ctx) {
    chrome.header(ctx, nav, 'Pilota e kart', { accent: flow.accent, t });
    CHARACTERS.forEach((c, i) => {
      const x = 12 + (i % 4) * 50, y = 38 + Math.floor(i / 4) * 47, on = picks[0].char === c.id;
      const foc = nav.zone(`c:${c.id}`, x, y, 47, 44), up = foc ? 2 : 0;
      plate(ctx, x, y - up, 46, 42, { sel: foc, screws: false, ...(on && !foc ? { fill: PLAYER[0], light: C.cream, shade: C.wine } : {}) });
      chip(ctx, x + 5, y + 3 - up, 36, 34, on || foc ? C.night : C.ink, 2);
      ctx.drawImage(art.portrait(c.id, 32), x + 7, y + 4 - up);
    });
    KARTS.forEach((k, i) => {
      const x = 12 + (i % 3) * 67, y = 136 + Math.floor(i / 3) * 56, on = picks[0].body === k.id;
      const foc = nav.zone(`k:${k.id}`, x, y, 65, 52), up = foc ? 2 : 0;
      plate(ctx, x, y - up, 65, 50, { sel: foc, screws: false, ...(on && !foc ? { fill: PLAYER[0], light: C.cream, shade: C.wine } : {}) });
      chip(ctx, x + 4, y + 3 - up, 57, 32, on || foc ? C.night : C.ink, 2);
      ctx.save(); ctx.beginPath(); ctx.rect(x + 4, y + 3 - up, 57, 32); ctx.clip();
      drawKart(ctx, art, bodyIcon(k.id), foc ? spin : 14, x + 32, y + 28 - up, 1);
      ctx.restore();
      art.text(ctx, k.name, x + 33, y + 38 - up, { color: on || foc ? C.ink : C.cream, shadow: null, align: 'center', font: 'small' });
    });
    const c = CHARACTERS.find((e) => e.id === picks[0].char), k = KARTS.find((e) => e.id === picks[0].body);
    const px = Math.round(220 + (1 - ease.out(t / 0.3)) * 60);
    board(ctx, px, 36, 250, 180, { accent: PLAYER[0] });
    art.text(ctx, c.name, px + 10, 44, { color: C.yellow, shadow: C.ink, font: 'big' });
    wrapText(art, c.desc, 78, { font: 'small' }).forEach((l, i) => art.text(ctx, l, px + 10, 62 + i * 11, { color: C.sand, shadow: null, font: 'small' }));
    preview(ctx, 0, px + 162, 155, 2);
    art.text(ctx, k.name, px + 10, 152, { color: C.cream, shadow: null, font: 'small' });
    bars(ctx, 0, px + 10, 181, 11, 2);
    chrome.button(ctx, nav, 'go', locked ? 'Si parte!' : 'Avanti', px + 60, 224, 130, 24, { font: 'big', color: C.orange });
  }

  return {
    music: 'menu',
    enter() {
      t = 0; locked = null; scene.set(flow.sky);
      picks = save.profile.picks;
      team.forEach((d) => { d.row = 0; d.ready = false; });
      nav.sel = `c:${picks[0].char}`;
      icons.clear();
    },
    update(dt) {
      t += dt; spin = (spin + dt * 7) % 24;
      if (flow.players > 1) return updateTeam();
      const ev = nav.update();
      if (!ev) return;
      if (ev.type === 'back') return app.go('class');
      const [kind, id] = (ev.id || '').split(':');
      // Il pilota segue il cursore; la conferma scende ai kart e poi al via, senza passi a vuoto.
      if (kind === 'c') { if (picks[0].char !== id) picks[0].char = id; if (ev.type === 'ok') nav.sel = `k:${picks[0].body}`; }
      else if (kind === 'k') { picks[0].body = id; if (ev.type === 'ok') nav.sel = 'go'; }
      else if (kind === 'go' && ev.type === 'ok') confirm();
    },
    draw(ctx) {
      scene.draw(ctx);
      nav.begin();
      if (flow.players > 1) drawTeam(ctx);
      else drawSolo(ctx);
      if (flow.players === 1) chrome.footer(ctx, [['arrows', 'Scegli'], ['ok', 'Conferma'], ['back', 'Indietro']]);
      nav.end();
    },
  };
}
