// Tabella d'arrivo sopra la gara che continua sullo sfondo, coi pulsanti per proseguire.
import { GIRO_OPEN, MEDAL_CC, MODE, POINTS } from '/shared/constants.js';
import { cleanLook } from '/shared/look.js';
import { titleName } from '/shared/progress/feats.js';
import { medalFor } from '/shared/progress/medals.js';
import { quipFor } from '/shared/progress/quip.js';
import { arrivalOrder, trickling } from '/shared/sim/arrival.js';
import { C, W, H, face, board, chip, rect, ease, kerb, RANK_COLORS } from './kit.js';
import { drawVeil } from './scenery.js';
import { createFocus } from './focus.js';
import { drawReceipt } from './receipt.js';
import { drawDuelCard, duelTitle } from './duel-card.js';
import { drawRelicCard } from './relic-card.js';
import { drawMedals, drawTitle } from './medal-art.js';
import { createShinyParty } from './shiny.js';
import { fmtTime, fmtDelta } from '../game/format.js';
import { PLAYER_COLORS } from '../game/setup.js';
import { trialCard as trialOf } from './hud/trials.js';
import { teamHeadline, teamMark, teamResult } from './hud/teams.js';

const sum = (a) => a.reduce((x, y) => x + y, 0);
const SHUFFLE_S = 1;        // chi è in pista si riordina al più ogni tanto, o la tabella ballerebbe a ogni sorpasso
const PART_S = 1.8;         // quanto si leggono i premi scritti solo andando avanti
const FRESH_S = 1.6;        // per quanto resta in evidenza un tempo appena arrivato

export function collectResults(session, job) {
  const { race } = session, mode = race.config.mode, order = race.standings();
  const own = session.spectator ? [] : session.localIdxs; // chi guarda segue un kart, ma non è il suo
  const locals = new Set(own);
  const rows = order.map((idx) => {
    const k = race.karts[idx], laps = [...(k.lapTimes || [])];
    return {
      idx, id: k.id, pos: 0, name: k.name, char: k.char, body: k.body, ...cleanLook(k), title: race.config.players?.[idx]?.title || '', local: locals.has(idx), human: !k.bot || locals.has(idx),
      ticks: k.finished && laps.length ? sum(laps) : 0, laps, out: k.outRound || 0, quit: !!k.quit, team: k.team ?? null, score: k.score || 0, balloons: k.balloons || 0, points: 0,
    };
  });
  rows.forEach((r, i) => { r.pos = i + 1; r.points = r.quit ? 0 : POINTS[i] || 0; });
  // In più giocatori ognuno ritrova la propria riga dal colore.
  const many = own.length > 1;
  own.forEach((idx, n) => { const r = rows.find((e) => e.idx === idx); if (r) r.color = many ? PLAYER_COLORS[n] : C.yellow; });
  const data = {
    mode, rows, teams: race.config.rules?.teams ? teamResult(race) : null, own: race.karts[own[0]] ? trialOf(race, race.karts[own[0]], fmtTime) : null, me: rows.find((r) => r.local) || null, trackId: session.track.id, session, job, ghostDelta: null, records: null,
    // In LAN arrivano dal server, anche un attimo dopo la tabella.
    get outcome() { return session.earned?.outcome ?? null; },
    get rewards() { return session.earned?.rewards ?? []; },
  };
  refreshResults(data);
  return data;
}

/**
 * Porta la tabella a ciò che è successo dopo la bandiera: il tempo di chi ha tagliato il traguardo, al suo posto vero. Chi era già arrivato
 * non si muove. `shuffle`: riordina anche chi è ancora in pista. In LAN, chiusa la gara, vale l'ordine del server. → [righe appena arrivate]
 */
export function refreshResults(data, shuffle = true) {
  const { rows, session } = data, { race, final } = session;
  if (data.frozen || !trickling(race)) return [];
  const first = race.karts.find((k) => k.finished && k.lapTimes?.length), came = [];
  for (const r of rows) {
    const k = race.karts[r.idx], late = final ? final.late[r.idx] : k.lateTick;
    // In rete un kart può risultare arrivato un istante dopo la bandiera: il suo tempo è già quello vero.
    const ticks = k.finished && k.lapTimes?.length ? sum(k.lapTimes) : late && first ? sum(first.lapTimes) + late - first.finishTick : 0;
    if (!r.ticks && ticks) { r.ticks = ticks; came.push(r); }
    r.racing = !r.ticks && !r.out && !r.quit;
  }
  if (came.length || shuffle) {
    const order = final?.order ?? arrivalOrder(race);
    rows.sort((a, b) => order.indexOf(a.idx) - order.indexOf(b.idx));
    rows.forEach((r, i) => { r.pos = i + 1; r.points = r.quit ? 0 : POINTS[i] || 0; });
  }
  return came;
}

/** Che cosa dice in fondo la riga `i`: il tempo, o perché non ce l'ha. */
export function endText({ session }, r, i) {
  if (r.ticks) return fmtTime(r.ticks);
  if (r.quit) return 'Ritirato';
  if (r.out) return `Fuori al giro ${r.out}`;
  if (!i && session.race.config.rules?.knockout) return 'Ultimo in gara';
  return r.racing ? (session.over ? 'Non arrivato' : 'In pista') : r.human ? 'Non arrivato' : 'In pista';
}

export function createResults(app) {
  const { art, input, audio, chrome } = app;
  const nav = createFocus({ input, audio }), party = createShinyParty(app);
  let visible = false, data = null, actions = [], t = 0, ticks = 0, quips = null, shuffleT = 0, parting = null;
  const placeColor = (i) => RANK_COLORS[i] || C.lilac;

  /** Le targhette arrivano con l'esito: in LAN può essere un attimo dopo la tabella. */
  function quipOf(r) {
    if (!data.outcome) return null;
    quips ||= new Map(data.rows.map((e) => [e.idx, quipFor(data.outcome, e.idx)]));
    return quips.get(r.idx);
  }
  /** Da soli la targhetta intera sta accanto al titolo; in più d'uno ognuno ha la sua, breve, nella propria riga. */
  const quipSize = (q) => [Math.ceil(art.measure(q.title, { font: 'small' })) + 12, Math.ceil(art.measure(q.text, { font: 'small' })) + 14];
  function bigQuip(ctx, q, x1) {
    const o = { shadow: null, font: 'small' }, [a, b] = quipSize(q), x = x1 - a - b, inn = ease.back(Math.min(1, (t - 0.45) / 0.3));
    if (t < 0.45) return;
    const y = Math.round(8 - (1 - inn) * 30);
    chip(ctx, x - 1, y - 1, a + b + 2, 17, C.ink, 3); chip(ctx, x, y, a + b, 15, C.cream, 2); chip(ctx, x, y, a, 15, C.orange, 2);
    art.text(ctx, q.title, x + 6, y + 4, { ...o, color: C.ink }); art.text(ctx, q.text, x + a + 7, y + 4, { ...o, color: C.ink });
  }
  function rowQuip(ctx, q, r, x0, x1, y) {
    const w = Math.ceil(art.measure(q.title, { font: 'small' })) + 10;
    if (w > x1 - x0) return;
    chip(ctx, x1 - w, y + 2, w, 11, r.local ? C.ink : C.violet, 2);
    art.text(ctx, q.title, x1 - w + 5, y + 4, { color: r.local ? r.color : C.cream, shadow: null, font: 'small' });
  }

  /** Chi arriva adesso prende il suo tempo e sale al suo posto; le righe scivolano invece di saltare. */
  function follow(dt) {
    shuffleT += dt;
    const came = refreshResults(data, shuffleT >= SHUFFLE_S);
    if (shuffleT >= SHUFFLE_S) shuffleT = 0;
    for (const r of came) r.fresh = FRESH_S;
    if (came.length) { data.duelGap = undefined; audio.sfx('menuMove', { vol: 0.5 }); }
    data.rows.forEach((r, i) => {
      r.fresh = Math.max(0, (r.fresh || 0) - dt);
      const d = i - (r.at ?? i); r.at = Math.abs(d) < 0.03 ? i : i - d * Math.exp(-9 * dt);
    });
  }

  function table(ctx) {
    const alone = data.rows.filter((r) => r.local).length < 2;
    const battle = data.mode === MODE.BATTLE, gp = data.job.points, n = data.rows.length, h = GIRO_OPEN && n > 11 ? 16 : 17,   // in dodici la riga cede un pixel alla ricevuta
       x = 60, w = 360, y0 = 30;
    board(ctx, x - 8, y0 - 5, w + 16, n * h + 9, { alpha: 0.86 });
    // Chi sale passa sopra agli altri.
    [...data.rows.entries()].sort(([i, a], [j, b]) => (a.at ?? i) - i - (b.at ?? j) + j).forEach(([i, r]) => {
      const inn = ease.out((t - i * 0.05) / 0.22), rx = Math.round(x + (1 - inn) * 480), y = y0 + Math.round((r.at ?? i) * h);
      if (inn <= 0) return;
      chip(ctx, rx, y, w, h - 2, r.local ? r.color : i % 2 ? C.plum : '#2a1f52', 2);
      const ink = r.local ? C.ink : C.cream;
      const medal = i < 3 && !r.local && !data.teams;
      chip(ctx, rx + 3, y + 2, 20, 12, medal ? placeColor(i) : C.ink, 1);
      if (data.teams) teamMark(ctx, r.team, rx + 9, y + 4, 9);
      else art.text(ctx, String(r.pos), rx + 13.5, y + 4, { color: medal ? C.ink : i < 3 ? placeColor(i) : C.cream, shadow: null, align: 'center', font: 'small' });
      if (r.local && r.rarity >= 3) chip(ctx, rx + 26, y, 20, h - 2, C.night, 2);     // sulla riga colorata l'aura si perderebbe
      ctx.drawImage(face(art, r, 16), rx + 28, y, 16, 16);
      const nw = art.text(ctx, r.name, rx + 50, y + 4, { color: ink, shadow: null, font: 'small' });
      const right = gp ? rx + w - 50 : rx + w - 10, q = r.human && !(r.local && alone) ? quipOf(r) : null;
      const own = data.own?.title && r.local, end = own ? data.own.lines.map(([what, v], i) => (i ? `${what} ${v}` : v)).join('   ') : endText(data, r, i);
      const edge = right - (battle ? (r.balloons ? 84 : 58) + r.balloons * 9 : Math.max(62, Math.ceil(art.measure(end, { font: 'small' })) + 8));
      // Il titolo portato e la targhetta di questa gara stanno insieme se c'è posto; altrimenti vince la targhetta, che è la novità.
      const tag = q ? Math.ceil(art.measure(q.title, { font: 'small' })) + 14 : 0;
      if (art.measure(titleName(r.title), { font: 'small' }) <= edge - tag - (rx + 56 + nw)) drawTitle(ctx, art, r.title, rx + 56 + nw, y + 4, r.local ? C.wine : C.lilac, 200);
      if (q) rowQuip(ctx, q, r, rx + 58 + Math.ceil(nw), edge, y);
      if (battle) {
        art.text(ctx, `${r.score} ${r.score === 1 ? 'punto' : 'punti'}`, right, y + 4, { color: ink, shadow: null, align: 'right', font: 'small' });
        for (let b = 0; b < r.balloons; b++) { data.teams ? teamMark(ctx, r.team, right - 90 - b * 9, y + 4, 7) : chip(ctx, right - 90 - b * 9, y + 4, 7, 8, C.red, 2); }
      } else {
        const glow = r.fresh > 0 && r.ticks && !own, ew = glow ? Math.ceil(art.measure(end, { font: 'small' })) + 10 : 0;
        if (glow) { ctx.globalAlpha = Math.min(1, r.fresh / 0.5); chip(ctx, right - ew + 5, y + 2, ew, 11, r.local ? C.ink : C.yellow, 2); ctx.globalAlpha = 1; }
        art.text(ctx, end, right, y + 4, { color: glow && r.fresh > 0.25 ? (r.local ? C.yellow : C.ink) : r.ticks || own ? ink : r.local ? C.wine : C.grey, shadow: null, align: 'right', font: 'small' });
      }
      if (gp && inn >= 1) art.text(ctx, `+${r.points}`, rx + w - 10, y + 4, { color: r.local ? C.wine : C.yellow, shadow: null, align: 'right', font: 'small' });
    });
  }

  /** Al posto della ricevuta, finché il trofeo dipende da chi è ancora in pista. */
  function pendingNote(ctx, y) {
    const text = 'Mancano gli ultimi arrivi: i posti in coppa possono cambiare', w = Math.ceil(art.measure(text, { font: 'small' })) + 18, x = Math.round((W - w) / 2);
    chip(ctx, x - 1, y - 1, w + 2, 16, C.yellow, 3); chip(ctx, x, y, w, 14, C.ink, 2);
    art.text(ctx, text, W / 2, y + 3, { color: C.cream, shadow: null, align: 'center', font: 'small' });
  }

  function trialCard(ctx) {
    const r = data.rows[0], best = Math.min(...r.laps), x = 110, w = 260, rec = data.records, medals = GIRO_OPEN && data.session.config.cc === MEDAL_CC && !data.session.config.mirror && !Object.keys(data.session.config.rules || {}).length, h = 100 + r.laps.length * 16 + (medals ? 18 : 0);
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
    if (medals) drawMedals(ctx, art, data.trackId, medalFor(data.trackId, r.ticks), x + 12, y + h - 47, w - 24);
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
    /** I pulsanti mostrati, dal primo: le prove automatiche sanno così com'è andata. */
    get choices() { return actions.map((a) => a.id); },
    show(d, a) { visible = true; data = d; actions = a; t = 0; ticks = 0; quips = null; shuffleT = 0; parting = null; nav.sel = a[0].id; party.reset(); input.flush(); },
    hide() { visible = false; data = null; },
    /** Tabella ferma: si lascia il tempo di leggere i premi appena scritti, poi si prosegue con `go`. Un'altra pressione non aspetta. */
    part(go) { data.frozen = true; parting = { go, t: PART_S }; },
    /** Ritorna la funzione scelta, o null. */
    update(dt) {
      if (!visible) return null;
      t += dt;
      follow(dt);
      const shown = Math.min(data.rows.length, Math.floor(t / 0.05));
      if (shown > ticks) { ticks = shown; if (ticks % 2) audio.sfx('menuMove', { vol: 0.4 }); }
      if (t > 0.7 && !party.open) party.watch(data.rewards);
      if (party.open) { party.update(dt); return null; }
      if (parting && (parting.t -= dt) <= 0) { const { go } = parting; parting = null; return go; }   // una volta sola: durante la tendina si passa ancora di qui
      if (t < 0.5) return null;
      const ev = nav.update();
      if (ev?.type !== 'ok') return null;
      parting = null;
      // Il consiglio si apre e si chiude qui, sotto a com'è andata: il pulsante resta dov'è e non porta altrove.
      if (actions.find((a) => a.id === ev.id)?.advice) { data.advised = !data.advised; return null; }
      return actions.find((a) => a.id === ev.id)?.go || null;
    },
    draw(ctx) {
      if (!visible) return;
      drawVeil(ctx, 0.3);
      nav.begin();
      const locals = data.rows.filter((r) => r.local).sort((a, b) => (a.id < b.id ? -1 : 1));
      const title = data.headline ? data.headline.text : data.own?.title ? { true: data.mode === MODE.CRYSTALS ? 'Tutti presi!' : 'Traguardo!', false: 'Tempo scaduto!' }[data.own.won] : data.teams ? teamHeadline(data.teams) : data.mode === MODE.TRIAL ? 'Traguardo!' : !data.me ? `Vince ${data.rows[0].name}` : locals.length > 1 ? locals.map((r, i) => `G${i + 1}: ${r.pos}°`).join('   ')
        : data.job.duel ? duelTitle(data) : data.me.pos === 1 ? 'Hai vinto!' : `${data.me.pos}° posto`;
      rect(ctx, 0, 0, W, 5, C.ink); kerb(ctx, 0, 0, W, 4, t * 30, C.yellow, C.ink);
      const won = locals.length === 1 && data.mode !== MODE.TRIAL && !data.own?.title && (!data.headline || data.headline.quip) && !data.job.duel ? quipOf(locals[0]) : null, q = won && 68 + art.measure(title, { font: 'big' }) + quipSize(won).reduce((a, b) => a + b) <= 420 ? won : null;   // se non ci sta, il titolo resta al centro
      art.text(ctx, title, q ? 60 : W / 2, 9, { color: (data.headline ? data.headline.good : data.own?.title ? data.own.won : data.teams ? locals.some((r) => r.team === data.teams.win) : data.me?.pos === 1) ? C.yellow : C.white, shadow: C.ink, align: q ? 'left' : 'center', font: 'big' });
      if (q) bigQuip(ctx, q, 420);
      if (data.mode === MODE.TRIAL) trialCard(ctx); else if (data.job.duel) drawDuelCard(ctx, art, data, t); else if (data.grades) drawRelicCard(ctx, art, data, t); else table(ctx);
      const bw = Math.min(140, (W - 12) / actions.length - 8), x0 = (W - (bw + 8) * actions.length + 8) / 2;
      const y = Math.min(H - 25, data.mode === MODE.TRIAL ? 226 : 245);
      if (GIRO_OPEN && data.pending) pendingNote(ctx, y - 17); else if (GIRO_OPEN) drawReceipt(ctx, art, data.rewards, y - 17, t);
      if (t > 0.4) actions.forEach((a, i) => chrome.button(ctx, nav, a.id, a.advice && data.advised ? 'Chiudi il consiglio' : a.label, Math.round(x0 + i * (bw + 8)), y, bw, 20));
      nav.end();
      party.draw(ctx);
    },
  };
}
