// Tabella d'arrivo sopra la gara che continua sullo sfondo, coi pulsanti per proseguire.
import { MODE, POINTS } from '/shared/constants.js';
import { C, W, H, board, chip, rect, ease, kerb, RANK_COLORS } from './kit.js';
import { drawVeil } from './scenery.js';
import { createFocus } from './focus.js';
import { fmtTime, fmtDelta } from '../game/format.js';
import { PLAYER_COLORS } from '../game/setup.js';

const sum = (a) => a.reduce((x, y) => x + y, 0);

export function collectResults(session, job) {
  const { race } = session, mode = race.config.mode, order = race.standings();
  const own = session.spectator ? [] : session.localIdxs; // chi guarda segue un kart, ma non è il suo
  const locals = new Set(own);
  const rows = order.map((idx) => {
    const k = race.karts[idx], laps = [...(k.lapTimes || [])];
    return {
      idx, id: k.id, pos: 0, name: k.name, char: k.char, body: k.body, local: locals.has(idx), human: !k.bot || locals.has(idx),
      ticks: k.finished && laps.length ? sum(laps) : 0, laps, score: k.score || 0, balloons: k.balloons || 0, points: 0,
    };
  });
  rows.forEach((r, i) => { r.pos = i + 1; r.points = POINTS[i] || 0; });
  // In più giocatori ognuno ritrova la propria riga dal colore.
  const many = own.length > 1;
  own.forEach((idx, n) => { const r = rows.find((e) => e.idx === idx); if (r) r.color = many ? PLAYER_COLORS[n] : C.yellow; });
  return { mode, rows, me: rows.find((r) => r.local) || null, trackId: session.track.id, session, job, ghostDelta: null, records: null };
}

export function createResults(app) {
  const { art, input, audio, chrome } = app;
  const nav = createFocus({ input, audio });
  let visible = false, data = null, actions = [], t = 0, ticks = 0;
  const placeColor = (i) => RANK_COLORS[i] || C.lilac;

  function table(ctx) {
    const battle = data.mode === MODE.BATTLE, gp = data.job.points, n = data.rows.length, h = 17, x = 60, w = 360, y0 = 30;
    board(ctx, x - 8, y0 - 5, w + 16, n * h + 9, { alpha: 0.86 });
    data.rows.forEach((r, i) => {
      const inn = ease.out((t - i * 0.05) / 0.22), rx = Math.round(x + (1 - inn) * 480), y = y0 + i * h;
      if (inn <= 0) return;
      chip(ctx, rx, y, w, h - 2, r.local ? r.color : i % 2 ? C.plum : '#2a1f52', 2);
      const ink = r.local ? C.ink : C.cream;
      const medal = i < 3 && !r.local;
      chip(ctx, rx + 3, y + 2, 20, 12, medal ? placeColor(i) : C.ink, 1);
      art.text(ctx, String(r.pos), rx + 13.5, y + 4, { color: medal ? C.ink : i < 3 ? placeColor(i) : C.cream, shadow: null, align: 'center', font: 'small' });
      ctx.drawImage(art.portrait(r.char, 16), rx + 28, y, 16, 16);
      art.text(ctx, r.name, rx + 50, y + 4, { color: ink, shadow: null, font: 'small' });
      const right = gp ? rx + w - 50 : rx + w - 10;
      if (battle) {
        art.text(ctx, `${r.score} ${r.score === 1 ? 'punto' : 'punti'}`, right, y + 4, { color: ink, shadow: null, align: 'right', font: 'small' });
        for (let b = 0; b < r.balloons; b++) { chip(ctx, right - 90 - b * 9, y + 4, 7, 8, C.red, 2); }
      } else art.text(ctx, r.ticks ? fmtTime(r.ticks) : r.human ? 'Non arrivato' : 'In pista', right, y + 4, { color: r.ticks ? ink : r.local ? C.wine : C.grey, shadow: null, align: 'right', font: 'small' });
      if (gp && inn >= 1) art.text(ctx, `+${r.points}`, rx + w - 10, y + 4, { color: r.local ? C.wine : C.yellow, shadow: null, align: 'right', font: 'small' });
    });
  }

  function trialCard(ctx) {
    const r = data.rows[0], best = Math.min(...r.laps), x = 110, w = 260, rec = data.records, h = 100 + r.laps.length * 16;
    const y = Math.round(34 - (1 - ease.out(t / 0.3)) * 160);
    board(ctx, x, y, w, h, { accent: C.teal, alpha: 0.95 });
    art.text(ctx, 'Tempo totale', W / 2, y + 10, { color: C.lilac, shadow: null, align: 'center', font: 'small' });
    art.text(ctx, fmtTime(r.ticks), W / 2, y + 26, { color: C.white, shadow: C.plum, align: 'center', font: 'big', scale: 2 });
    r.laps.forEach((l, i) => {
      const ly = y + 64 + i * 16;
      rect(ctx, x + 20, ly + 11, w - 40, 1, C.violet);
      art.text(ctx, `Giro ${i + 1}`, x + 22, ly, { color: C.sand, shadow: null, font: 'small' });
      if (l === best) art.text(ctx, 'migliore', W / 2, ly, { color: C.teal, shadow: null, align: 'center', font: 'small' });
      art.text(ctx, fmtTime(l), x + w - 22, ly, { color: l === best ? C.teal : C.cream, shadow: null, align: 'right', font: 'small' });
    });
    const fy = y + h - 26;
    if (rec?.total || rec?.lap) {
      const flash = Math.floor(t * 4) % 2;
      kerb(ctx, x + 8, fy, w - 16, 16, t * 30, C.orange, C.yellow);
      const msg = rec.total && rec.lap ? 'Nuovo record di gara e sul giro!' : rec.total ? 'Nuovo record di gara!' : 'Nuovo record sul giro!';
      const mw = art.measure(msg, { font: 'small' }) + 16;
      chip(ctx, (W - mw) / 2, fy + 1, mw, 14, C.ink, 2);
      art.text(ctx, msg, W / 2, fy + 4, { color: flash ? C.yellow : C.white, shadow: null, align: 'center', font: 'small' });
    } else if (data.ghostDelta !== null) {
      art.text(ctx, `${fmtDelta(data.ghostDelta)} rispetto al tuo record`, W / 2, fy + 3, { color: data.ghostDelta < 0 ? C.green : C.pink, shadow: null, align: 'center', font: 'small' });
    }
  }

  return {
    show(d, a) { visible = true; data = d; actions = a; t = 0; ticks = 0; nav.sel = a[0].id; input.flush(); },
    hide() { visible = false; data = null; },
    /** Ritorna la funzione scelta, o null. */
    update(dt) {
      if (!visible) return null;
      t += dt;
      const shown = Math.min(data.rows.length, Math.floor(t / 0.05));
      if (shown > ticks) { ticks = shown; if (ticks % 2) audio.sfx('menuMove', { vol: 0.4 }); }
      if (t < 0.5) return null;
      const ev = nav.update();
      if (ev?.type !== 'ok') return null;
      return actions.find((a) => a.id === ev.id)?.go || null;
    },
    draw(ctx) {
      if (!visible) return;
      drawVeil(ctx, 0.3);
      nav.begin();
      const locals = data.rows.filter((r) => r.local).sort((a, b) => (a.id < b.id ? -1 : 1));
      const title = data.mode === MODE.TRIAL ? 'Traguardo!' : !data.me ? 'Arrivo' : locals.length > 1 ? locals.map((r, i) => `G${i + 1}: ${r.pos}°`).join('   ')
        : data.me.pos === 1 ? 'Hai vinto!' : `${data.me.pos}° posto`;
      rect(ctx, 0, 0, W, 5, C.ink); kerb(ctx, 0, 0, W, 4, t * 30, C.yellow, C.ink);
      art.text(ctx, title, W / 2, 9, { color: data.me?.pos === 1 ? C.yellow : C.white, shadow: C.ink, align: 'center', font: 'big' });
      if (data.mode === MODE.TRIAL) trialCard(ctx); else table(ctx);
      const bw = Math.min(140, (W - 40) / actions.length - 8), x0 = (W - (bw + 8) * actions.length + 8) / 2;
      const y = Math.min(H - 25, data.mode === MODE.TRIAL ? 226 : 245);
      if (t > 0.4) actions.forEach((a, i) => chrome.button(ctx, nav, a.id, a.label, Math.round(x0 + i * (bw + 8)), y, bw, 20));
      nav.end();
    },
  };
}
