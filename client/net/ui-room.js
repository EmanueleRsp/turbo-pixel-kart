// La lobby: chi c'è, che cosa si corre e il via. Le regole e l'invito hanno una pagina loro, così qui resta ciò che si guarda aspettando.
// E, tra una gara e l'altra, i risultati e la classifica di coppa.
import { TRACKS, ARENAS, GIRO_OPEN, MAX_KARTS, TEAMS } from '/shared/constants.js';
import { STAGE, LIMITS } from '/shared/net/protocol.js';
import { seatPeople, teamKarts } from '/shared/net/teams.js';
import { NIGHT, NIGHT_ID, nightKarts } from '/shared/night.js';
import { C, W, H, face, plate, board, rect, chip, wrapText, fitText, ease, RANK_COLORS } from '../ui/kit.js';
import { createFocus } from '../ui/focus.js';
import { drawMap } from '../ui/track-art.js';
import { drawTitle } from '../ui/medal-art.js';
import { titleName } from '/shared/progress/feats.js';
import { shinyNote, roomSetup, drawShinyNote } from '../ui/shiny.js';
import { teamHeadline, teamMark } from '../ui/hud/teams.js';
import { createPodiumShow, PODIUM_DONE } from '../ui/podium-art.js';
import { drawSignal, drawCrown, drawTick, drawMic } from './ui-parts.js';
import { changed, drawPlaces, drawRacePage, nameOfCup, placeName, summary, tracksOf } from './ui-race.js';
import { copyText, drawInvitePage, guestsOf, nextAccess } from './ui-invite.js';
import { STILL, drawFace, secondsText } from './ui-lobbies.js';
import { PILOT } from '../ui/words-own.js';

/**
 * Le righe di una classifica che stanno in una colonna → [[riga, posto]]. Con dodici kart in pista, chi è caduto tiene la sua e si passa la dozzina:
 * oltre quattordici si saltano gli ultimi bot, mai una persona.
 */
export function shownRows(table, max = 14) {
  let extra = table.length - max;
  const cut = new Set();
  for (let i = table.length - 1; i >= 0 && extra > 0; i--) if (table[i].bot) { cut.add(i); extra--; }
  return table.map((d, i) => [d, i]).filter(([, i]) => !cut.has(i));
}

const ALONE = { aperta: 'La tua lobby è visibile in rete: gli altri possono già unirsi.', richiesta: 'La tua lobby è visibile in rete: chi vuole unirsi ti manda una richiesta.', invito: 'La tua lobby non è visibile in rete: invita chi vuoi.' };

/** Oltre questa latenza la gara ne risente: solo allora accanto al nome compaiono le tacche del segnale. */
export const SLOW_PING = 90;

/** Le schede di chi c'è: poche grandi, tante piccole → {cols, w, h, big}. La più piccola ne tiene ventiquattro, quanti entrano in una stanza. */
export function cardGrid(n) {
  if (n <= 7) return { cols: n < 7 ? 6 : 7, w: n < 7 ? 72 : 62, gap: n < 7 ? 4 : 3, h: 94, big: true };
  return n <= 14 ? { cols: 7, w: 62, gap: 3, h: 46, big: false } : { cols: 8, w: 53, gap: 4, h: 30, big: false };
}

/** `account()`: chi gioca qui, per sapere che cosa gli manca. `act`: {settings(patch), ready(v), start(), spect(v), kick(m), card(m), profile(), watch(), next(), stop(), leave(), access(v), answer(id, sì), invite([pid]), mic(), say(testo)}. `net`: la rete (presence.js). `voice`: la chat vocale (createVoice). */
export function createRoomView({ art, input, audio, chrome, act, net, voice = null, account = () => null }) {
  const nav = createFocus({ input, audio });
  const show = createPodiumShow({ art, audio });
  let podiumOn = false;
  let t = 0, stageSeen = '', stageT = 0, leftAt = 0, left = 0, page = 'room', link = null, special = false, desk = { asks: [], link: '' }, deskAt = 0, guests = 0, still = 0, askSeen = 0;   // page: 'room', 'race' (le regole) o 'invite'; link: quello da copiare; desk: ciò che sa solo l'host; securePage: finestra del passaggio https

  const small = (color, align = 'left') => ({ color, shadow: null, align, font: 'small' });
  function open(to, sel) { page = to; nav.sel = sel; }
  const mainOf = (room, me) => (room.stage !== STAGE.LOBBY ? 'watch' : room.host === me ? 'start' : room.members.find((m) => m.id === me)?.spect ? 'spect' : 'ready');

  // --- chi c'è ---------------------------------------------------------------------------------------------------
  const PEOPLE = { x: 8, y: 32, w: 464, h: 131 };
  /** Che cosa sta facendo: [parola, colore, disegno]. */
  function stateOf(room, m) {
    if (!m.on) return ['Riconnessione', C.grey, null];
    if (m.spect) return m.id === room.host ? ['Spettatore', C.yellow, null] : ['Spettatore', C.lilac, null];
    if (room.stage !== STAGE.LOBBY) return m.racing && !room.ending ? m.out ? ['Eliminato', C.grey, null] : ['In gara', C.orange, null] : ['In attesa', C.sand, null];
    if (m.id === room.host) return ['Host', C.yellow, drawCrown];
    return m.ready ? ['Pronto', C.green, drawTick] : ['Non pronto', C.sand, null];
  }
  /** Chi sta parlando adesso: si aggiorna a ogni fotogramma. */
  const talkLevel = (id) => voice?.talking.find((t) => t.id === id)?.level ?? 0;
  function person(ctx, room, me, host, m, seat, x, y, { w, h, big }, to) {
    const mine = m.id === me, can = GIRO_OPEN || (host && !mine), sel = can && nav.zone(`m:${m.id}`, x, y, w, h, { to }), [word, color, icon] = stateOf(room, m), slow = m.on && m.ping >= SLOW_PING;
    const level = mine ? voice?.self ?? 0 : talkLevel(m.id), talking = m.on && level > 0, muted = !mine && voice?.muted(m.id);
    // Bordo che pulsa per chi sta parlando.
    if (talking) chip(ctx, x - 2, y - 2, w + 4, h + 4, C.green, 3);
    chip(ctx, x - 1, y - 1, w + 2, h + 2, C.ink, 3);
    chip(ctx, x, y, w, h, sel ? C.yellow : mine ? C.violet : C.plum, 2);
    const ink = sel ? C.ink : m.on ? C.cream : C.grey, name = (size) => fitText(art, m.name, size, { font: 'small' });
    // La squadra: piena se l'ha scelta, spenta se per ora ce lo mette il gioco.
    const team = (tx, ty) => { if (seat === undefined) return; ctx.globalAlpha = m.team === seat ? 1 : 0.45; teamMark(ctx, seat, tx, ty, 9); ctx.globalAlpha = 1; };
    // Sopra al ritratto e sulla riga scelta le tacche hanno bisogno di un fondo loro.
    const signal = (tx, ty) => { chip(ctx, tx - 2, ty - 2, 15, 13, C.ink, 1); drawSignal(ctx, tx, ty, m.ping); };
    // Microfono piccolo sulla scheda: chi ce l'ha acceso; barrato se silenziato da chi guarda.
    const mic = (mx, my) => { if (!m.mic && !muted) return; drawMic(ctx, mx, my, { color: muted ? C.grey : sel ? C.ink : C.cream, off: muted, level }); };
    if (big) {
      ctx.globalAlpha = m.on ? 1 : 0.4; ctx.drawImage(face(art, m, 48), x + (w - 48) / 2, y + 4); ctx.globalAlpha = 1;
      art.text(ctx, name(w - 2), x + w / 2, y + 55, small(ink, 'center'));
      const tw = Math.min(w - 8, art.measure(titleName(m.title), { font: 'small' }));
      if (tw) drawTitle(ctx, art, m.title, x + (w - tw) / 2, y + 66, sel ? C.wine : C.lilac, w - 8);
      rect(ctx, x + 2, y + h - 15, w - 4, 13, C.ink);
      const label = sel ? (GIRO_OPEN ? 'Profilo' : 'Espelli') : word, iw = icon && !sel ? 12 : 0, lw = art.measure(label, { font: 'small' }) + iw, lx = Math.round(x + (w - lw) / 2);
      if (iw) icon(ctx, lx, y + h - 11);
      art.text(ctx, label, lx + iw, y + h - 13, small(sel ? C.cream : color));
      team(x + 2, y + 4); mic(x + w - 10, y + 56); if (slow) signal(x + w - 14, y + 5);
      return;
    }
    const tall = h > 40, size = tall ? 32 : 16, fx = x + (tall ? 3 : 2);
    ctx.globalAlpha = m.on ? 1 : 0.4; ctx.drawImage(face(art, m, size), fx, y + 1); ctx.globalAlpha = 1;
    const ix = tall ? x + w - 14 : x + 20;
    if (icon) icon(ctx, ix, y + 5, sel ? C.ink : color); else for (let d = 0; d < 3; d++) rect(ctx, ix + d * 3, y + 9, 2, 2, m.on && Math.floor(t * 3) % 3 === d ? ink : C.lilac);
    if (tall) { team(ix, y + 15); mic(ix, y + 27); if (slow) signal(ix - 1, y + 36); } else { team(ix + 11, y + 4); mic(x + w - 10, y + 15); if (slow) signal(x + w - 13, y + 4); }
    art.text(ctx, name(w - 2), x + w / 2, y + h - 11, small(ink, 'center'));
  }
  /** Una scheda vuota, per invitare qualcuno. */
  function door(ctx, id, label, x, y, { w, h, big }, to) {
    const sel = nav.zone(id, x, y, w, h, { to }), ink = sel ? C.yellow : C.lilac, cx = Math.round(x + w / 2), lines = [label];
    chip(ctx, x - 1, y - 1, w + 2, h + 2, ink, 3); chip(ctx, x, y, w, h, C.night, 2);
    const cy = y + (big ? 32 : Math.round((h - 11) / 2)), s = big ? 9 : 5;
    rect(ctx, cx - s, cy - 1, s * 2 + 1, 3, ink); rect(ctx, cx - 1, cy - s, 3, s * 2 + 1, ink);
    lines.forEach((l, i) => art.text(ctx, l, cx, y + (big ? 55 + i * 11 : h - 11), small(sel ? C.yellow : C.cream, 'center')));
  }
  /** Chi partirebbe adesso: le persone, la loro squadra se si gioca a squadre, quanti per parte, e i kart in tutto. */
  function line(room) {
    const s = room.settings, going = room.members.filter((m) => !m.spect && m.on), seats = s.mode === 'squadre' && room.stage === STAGE.LOBBY ? seatPeople(going.map((m) => m.team)) : null;
    const karts = Math.max(going.length, seats ? teamKarts(seats, s.fill) : s.mode === 'serata' ? nightKarts(s.fill, going.length) : Math.min(MAX_KARTS, s.fill));
    // Coi bot le squadre sono pari; senza, si parte come ci si è divisi.
    const sides = seats && (s.fill < 2 ? [0, 1].map((n) => seats.filter((v) => v === n).length) : [karts / 2, karts / 2]);
    return { going, seats, sides, karts };
  }
  function people(ctx, room, me, host) {
    const racers = room.members.filter((m) => !m.spect), list = [...racers, ...room.members.filter((m) => m.spect)], lobby = room.stage === STAGE.LOBBY;
    // Chi è caduto resta tra le schede ma non corre: se non rientra, al suo posto parte un bot.
    const { going, seats, karts } = line(room), here = going.length, bots = Math.max(0, karts - here);
    const { x, y, w, h } = PEOPLE, solo = list.length === 1 && lobby;
    board(ctx, x, y, w, h, { accent: C.pink });
    art.text(ctx, 'Giocatori', x + 8, y + 6, small(C.pink));
    art.text(ctx, `${here} ${here === 1 ? 'giocatore' : 'giocatori'}${bots ? `, ${bots} CPU` : ''}`, x + w - 8, y + 6, small(C.sand, 'right'));
    const doors = [...(list.length < LIMITS.clients ? [['invite', 'Invita']] : [])], grid = cardGrid(list.length + doors.length);
    const at = (i) => [x + 6 + (i % grid.cols) * (grid.w + grid.gap), y + 18 + Math.floor(i / grid.cols) * (grid.h + 3)];
    // Di lato si resta sulla fila: dall'ultima scheda si torna alla prima, senza finire sui pulsanti sotto.
    const ids = [...list.map((m) => `m:${m.id}`), ...doors.map(([id]) => id)], side = (i) => { const from = i - (i % grid.cols), end = Math.min(ids.length, from + grid.cols) - 1; return { ...(i === end && { right: ids[from] }), ...(i === from && { left: ids[end] }) }; };
    list.forEach((m, i) => person(ctx, room, me, host, m, seats ? seats[going.indexOf(m)] : undefined, ...at(i), grid, side(i)));
    doors.forEach(([id, label], i) => door(ctx, id, label, ...at(list.length + i), grid, side(list.length + i)));
    if (solo) wrapText(art, `${ALONE[room.access] ?? ALONE.aperta} ${karts > 1 ? 'Puoi anche partire subito, contro la CPU.' : 'Per correre contro la CPU alza «Kart in gara».'}`, 212, { font: 'small' }).forEach((l, i) => art.text(ctx, l, x + 240, y + 44 + i * 13, small(C.sand)));
    if (room.results) lastRace(ctx, room.results, x + 8, y + h - 14);
  }
  /** I primi tre dell'ultima gara, in una riga. */
  function lastRace(ctx, r, x, y) {
    if (r.teams) { art.text(ctx, `Ultima gara: ${teamHeadline({ win: r.teams.win, score: [r.teams.score[r.teams.win], r.teams.score[1 - r.teams.win]] })}`, x, y, small(C.sand)); return; }
    x += art.text(ctx, `Ultima gara, ${r.track}:`, x, y, small(C.sand)) + 8;
    r.rows.slice(0, 3).forEach((d, i) => {
      chip(ctx, x, y - 2, 12, 11, RANK_COLORS[i], 1); art.text(ctx, String(i + 1), x + 6.5, y, small(C.ink, 'center'));
      x += 16 + art.text(ctx, d.name, x + 16, y, small(C.cream)) + 10;
    });
  }

  // --- che cosa si corre -----------------------------------------------------------------------------------------
  const CARD = { x: 8, y: 168, w: 298, h: 79 }, GO = { x: 314, w: 158 };
  /** La prossima gara, tutta un pulsante: apre la pagina delle regole. */
  function raceCard(ctx, room, me, host) {
    const { x, y, w, h } = CARD, s = room.settings, tx = x + 126, sel = nav.zone('race', x, y, w, h, { to: { right: mainOf(room, me) } }), [first, second] = summary(s, line(room)), note = shinyLine(room, me), soft = sel ? C.ink : C.sand;
    plate(ctx, x, y, w, h, { sel });
    drawPlaces(ctx, art, s, x + 8, y + 8, 110, h - 18, t);
    art.text(ctx, fitText(art, placeName(s), w - 134, { font: 'big' }), tx, y + 9, { color: sel ? C.ink : C.yellow, shadow: null, font: 'big' });
    art.text(ctx, fitText(art, first, w - 134, { font: 'small' }), tx, y + 26, small(sel ? C.ink : C.cream));
    art.text(ctx, fitText(art, second, w - 134, { font: 'small' }), tx, y + 38, small(soft));
    if (note) { if (sel) chip(ctx, tx - 3, y + 48, w - 128, 11, C.ink, 1); drawShinyNote(ctx, art, note, tx, y + 50, w - 136); }
    art.text(ctx, host ? 'Modifica gara →' : 'Regole →', x + w - 9, y + h - 15, small(sel ? C.wine : C.lilac, 'right'));
  }
  /** Le caselle shiny che questa gara può dare a chi legge; '' se non ne dà. */
  function shinyLine(room, me) {
    const m = room.members.find((x) => x.id === me), here = room.members.filter((x) => !x.spect && x.on).length;
    return m && !m.spect && ['gara', 'coppa'].includes(room.settings.mode) ? shinyNote(account(), m.char, tracksOf(room.settings), roomSetup(room.settings, here), true) : '';
  }
  /** Mentre gli altri corrono: la loro gara al posto della prossima. */
  function busyCard(ctx, room, m) {
    const { x, y, w, h } = CARD, name = room.race?.name || 'Gara', id = TRACKS.concat(ARENAS).find((k) => k.name === name)?.id, tx = x + 126;
    board(ctx, x, y, w, h, { accent: C.orange });
    if (id) { rect(ctx, x + 8, y + 9, 110, h - 18, C.ink); drawMap(ctx, id, x + 9, y + 10, 108, h - 20, { t: t * 1.5 }); }
    art.text(ctx, fitText(art, name, w - 134, { font: 'big' }), tx, y + 10, { color: C.yellow, shadow: null, font: 'big' });
    const text = room.ending ? 'Si aspettano gli ultimi arrivi, poi si va avanti.' : m?.out ? 'Gara in corso. Sei eliminato: puoi seguirla da spettatore.' : m?.racing ? 'Gara in corso. Il tuo kart è fermo in pista: rientra subito, o sarai ritirato.' : 'Gara in corso. Entri nella prossima: intanto puoi guardare.';
    wrapText(art, text, w - 136, { font: 'small' }).forEach((l, i) => art.text(ctx, l, tx, y + 28 + i * 12, small(C.cream)));
  }

  /** La richiesta a cui l'host può rispondere adesso. */
  const asking = (room, me) => (room.host === me && room.stage === STAGE.LOBBY ? desk.asks[0] : null);
  /** Prende il posto della prossima gara finché l'host non risponde. */
  function askCard(ctx, a) {
    const { x, y, w, h } = CARD, more = desk.asks.length - 1;
    chip(ctx, x - 1, y - 1, w + 2, h + 2, C.yellow, 3); chip(ctx, x, y, w, h, C.night, 2);
    drawFace(ctx, art, a, 32, x + 10, y + 9);
    art.text(ctx, fitText(art, `${a.name} chiede di unirsi`, w - 62, { font: 'big' }), x + 52, y + 9, { color: C.yellow, shadow: null, font: 'big' });
    art.text(ctx, `Scade tra ${secondsText(Math.max(0, Math.ceil(a.left - (t - deskAt))))}${more ? more > 1 ? `. Altre ${more} richieste` : '. Un\'altra richiesta' : ''}`, x + 52, y + 27, small(C.sand));
    chrome.button(ctx, nav, 'ask:yes', 'Accetta', x + 52, y + 48, 116, 22, { color: C.green });
    chrome.button(ctx, nav, 'ask:no', 'Rifiuta', x + 174, y + 48, 116, 22);
  }

  // --- il via ----------------------------------------------------------------------------------------------------
  /** Sotto al pulsante grande: chi manca, o chi si aspetta. */
  function waitingFor(room, m, host) {
    if (!host) return m.spect ? '' : m.ready ? `In attesa dell\'host, ${room.members.find((o) => o.id === room.host)?.name || '…'}` : '';
    const late = room.members.filter((o) => !o.spect && o.on && !o.ready && o.id !== room.host);
    if (late.length) return late.length === 1 ? `In attesa di ${late[0].name}` : `${late.length} giocatori non pronti`;
    return room.members.some((o) => !o.spect && o.on && o.id !== room.host) ? 'Tutti pronti' : '';
  }
  /** Il microfono, accanto al pulsante grande: arancio mentre il browser chiede il permesso, verde acceso. */
  function micButton(ctx, x, y, w, h) {
    const st = voice.mic, sel = nav.zone('mic', x, y, w, h), fill = st === 'chiedo' ? C.orange : st === 'acceso' ? C.green : null, top = sel ? y - 1 : y, k = h > 24 ? 2 : 1;
    plate(ctx, x, top, w, h, { sel, ...(fill && !sel ? { fill, light: C.cream, shade: C.ink } : {}) });
    const dark = sel || !!fill;
    drawMic(ctx, Math.round(x + (w - 7 * k) / 2), top + Math.round((h - 9 * k) / 2), { color: dark ? C.ink : C.cream, off: st !== 'acceso', k });
    if (st === 'acceso' && voice.self) rect(ctx, x + 3, top + h - 3, Math.round((w - 6) * voice.self), 2, dark ? C.ink : C.green);
  }
  function goButtons(ctx, room, m, host) {
    const { x, w } = GO, y = CARD.y, h = 34, lobby = room.stage === STAGE.LOBBY, squads = lobby && room.settings.mode === 'squadre' && !m.spect;
    // Il microfono si stringe accanto al pulsante grande: 34x34, poi il pulsante grande nel resto.
    const micW = voice?.on ? 34 : 0, gap = micW ? 4 : 0, bigX = x + micW + gap, bigW = w - micW - gap;
    if (micW) micButton(ctx, x, y, micW, h);
    if (!lobby) chrome.button(ctx, nav, 'watch', m.racing && !m.out && !room.ending ? 'Rientra' : 'Guarda', bigX, y, bigW, h, { font: 'big', color: C.green, to: micW ? { left: 'mic' } : {} });
    else if (host) chrome.button(ctx, nav, 'start', 'Via!', bigX, y, bigW, h, { font: 'big', color: C.green, to: micW ? { left: 'mic' } : {} });
    else if (!m.spect) chrome.button(ctx, nav, 'ready', m.ready ? 'Pronto!' : 'Sei pronto?', bigX, y, bigW, h, { font: 'big', color: m.ready ? C.green : C.orange, to: micW ? { left: 'mic' } : {} });
    else { chip(ctx, bigX, y, bigW, h, C.ink, 2); art.text(ctx, 'Sei uno spettatore', bigX + bigW / 2, y + 12, small(C.sand, 'center')); }
    const note = lobby ? waitingFor(room, m, host) : '';
    if (note) { const lw = Math.ceil(art.measure(note, { font: 'small' })) + 12; chip(ctx, x + (w - lw) / 2, y + 38, lw, 13, C.ink, 2); art.text(ctx, note, x + w / 2, y + 40, small(C.cream, 'center')); }
    const team = m.team ?? null, few = [['profile', PILOT], ...(squads ? [['team', team === null ? 'Squadra' : `   ${TEAMS[team].name}`]] : []), ...(lobby ? [['spect', m.spect ? 'Partecipa' : 'Spettatore']] : host ? [['stop', 'Termina gara']] : [])], bw = (w - (few.length - 1) * 4) / few.length, by = y + 55;
    few.forEach(([id, label], i) => { const bx = x + i * (bw + 4), sel = chrome.button(ctx, nav, id, label, bx, by, bw, 24, { to: i ? {} : { left: lobby ? 'race' : `m:${room.members[0].id}` } }); if (id === 'team' && team !== null) teamMark(ctx, team, bx + 6, by + (sel ? 6 : 7), 9); });
  }

  function results(ctx, room, me, host) {
    const { cup } = room, final = cup.round >= cup.total, rows = shownRows(cup.table), night = cup.id === NIGHT_ID;
    if (final) { finale(ctx, room, me, host); return; }
    const h = Math.min(16, Math.floor(196 / rows.length)), x = 60, w = 360, y0 = 33;   // sotto ci sono i pulsanti
    board(ctx, x - 8, y0 - 4, w + 16, rows.length * h + 8, { alpha: 0.92 });
    rows.forEach(([d, i], n) => {
      const inn = ease.out((stageT - n * 0.04) / 0.22), rx = Math.round(x + (1 - inn) * 460), y = y0 + n * h, mine = d.id === `u${me}`;
      if (inn <= 0) return;
      const who = GIRO_OPEN && !d.bot && room.members.find((m) => `u${m.id}` === d.id), sel = !!who && nav.zone(`m:${who.id}`, x, y, w, h - 1);
      if (sel) chip(ctx, rx - 2, y - 2, w + 4, h + 2, C.white, 3);
      chip(ctx, rx, y, w, h - 2, mine ? C.yellow : sel ? C.violet : n % 2 ? '#2a1f52' : C.plum, 2);
      chip(ctx, rx + 3, y + 2, 20, h - 6, i < 3 ? RANK_COLORS[i] : C.ink, 1);
      const ink = mine ? C.ink : C.cream, ty = y + (h > 14 ? 3 : 2);
      art.text(ctx, String(i + 1), rx + 13.5, ty, { color: i < 3 ? C.ink : C.cream, shadow: null, align: 'center', font: 'small' });
      ctx.drawImage(face(art, d, 16), 0, 1, 16, h - 2, rx + 28, y, 16, h - 2);
      const nw = art.text(ctx, d.name, rx + 50, ty, { color: ink, shadow: null, font: 'small' });
      if (who) drawTitle(ctx, art, who.title, rx + 56 + nw, ty, mine ? C.wine : C.lilac, 150 - nw);
      if (d.bot) art.text(ctx, 'CPU', rx + 170, ty, { color: C.lilac, shadow: null, font: 'small' });
      const right = rx + w - 10;
      art.text(ctx, `+${d.gained}`, right - 50, ty, { color: mine ? C.wine : C.orange, shadow: null, align: 'right', font: 'small' });
      art.text(ctx, String(d.points), right, ty, { color: ink, shadow: null, align: 'right', font: 'small' });
    });
    const secs = Math.max(0, Math.ceil(left - (t - leftAt))), next = night ? NIGHT[cup.round].name : 'Prossima gara';
    if (host) {
      chrome.button(ctx, nav, 'stop', night ? 'Chiudi il torneo' : 'Chiudi la coppa', 60, 231, 130, 20);
      chrome.button(ctx, nav, 'next', `${night ? `Avanti: ${next}` : next} (${secs})`, 200, 231, 220, 20, { color: C.orange });
    } else art.text(ctx, `${next} tra ${secs} secondi`, W / 2, 237, { color: C.cream, shadow: C.ink, align: 'center', font: 'small' });
  }

  /** Coppa o serata finita: il podio lo vede tutta la stanza, con la classifica intera accanto. */
  function finale(ctx, room, me, host) {
    const { table } = room.cup, rows = shownRows(table), mine = `u${me}`, secs = Math.max(0, Math.ceil(left - (t - leftAt)));
    if (!podiumOn) { podiumOn = true; show.enter(table, table.findIndex((d) => d.id === mine) < 3 && table.some((d) => d.id === mine)); }
    ctx.save(); ctx.translate(0, -11);   // sotto ci sta il pulsante
    show.draw(ctx, stageT, 164, (d) => (d.id === mine ? C.yellow : C.pink));
    ctx.restore();
    const x = 328, w = 146, h = 15, inn = ease.out((stageT - PODIUM_DONE + 0.4) / 0.35);
    if (inn > 0) {
      ctx.globalAlpha = inn;
      board(ctx, x - 4, 32, w + 8, rows.length * h + 8, { accent: C.yellow, alpha: 0.92 });
      rows.forEach(([d, i], n) => {
        const y = 37 + n * h, own = d.id === mine, ink = own ? C.ink : d.bot ? C.lilac : C.cream;
        chip(ctx, x, y, w, h - 1, own ? C.yellow : i % 2 ? '#2a1f52' : C.plum, 2);
        art.text(ctx, String(i + 1), x + 9, y + 3, { color: own ? C.ink : RANK_COLORS[i] || C.cream, shadow: null, align: 'center', font: 'small' });
        ctx.drawImage(face(art, d, 16), 0, 1, 16, 13, x + 19, y, 16, 13);
        art.text(ctx, d.name, x + 38, y + 3, { color: ink, shadow: null, font: 'small' });
        art.text(ctx, String(d.points), x + w - 6, y + 3, { color: ink, shadow: null, align: 'right', font: 'small' });
      });
      ctx.globalAlpha = 1;
    }
    if (host) chrome.button(ctx, nav, 'next', `Torna alla lobby (${secs})`, 84, 230, 160, 20, { color: C.orange });
    else art.text(ctx, `Ritorno alla lobby tra ${secondsText(secs)}`, 164, 236, { color: C.cream, shadow: C.ink, align: 'center', font: 'small' });
  }

  return {
    nav,
    /** L'orologio riparte da zero: gli istanti segnati prima non valgono più, o i pulsanti resterebbero muti per tutto il tempo già passato qui. */
    enter() { leftAt -= t; t = still = askSeen = 0; stageSeen = ''; open('room', null); desk = { asks: [], link: '' }; },
    /** Nuovo stato dal server. */
    sync(room) { left = room.left; leftAt = t; },
    /** Solo all'host: chi chiede di entrare, e il segreto del link. → chi si è aggiunto adesso */
    desk(msg) { const old = desk.asks; desk = { asks: msg.asks, link: msg.link }; deskAt = t; return msg.asks.filter((a) => !old.some((o) => o.id === a.id)); },
    /** Si vede la lobby, con le richieste in primo piano. */
    get home() { return page === 'room'; },
    update(dt, room, me) {
      t += dt; stageT += dt;
      if (room.stage !== stageSeen) { stageSeen = room.stage; stageT = 0; podiumOn = false; open('room', room.stage === STAGE.RESULTS ? 'next' : mainOf(room, me)); }
      // Il comando può passare di mano: il pulsante che conta resta sotto le dita.
      if (nav.sel === (room.host === me ? 'ready' : 'start')) { nav.sel = mainOf(room, me); still = t + STILL; }
      // Una richiesta è comparsa, scaduta o ha lasciato il posto alla prossima.
      const ask = asking(room, me)?.id ?? 0;
      if (ask !== askSeen) { askSeen = ask; still = t + STILL; }
      if (nav.sel?.startsWith('ask:') && !asking(room, me)) nav.sel = mainOf(room, me);
      else if (nav.sel === 'race' && page === 'room' && asking(room, me)) nav.sel = 'ask:yes';
      if (podiumOn) show.update(dt, stageT);
      const ev = nav.update();
      if (!ev) return;
      if (page !== 'room' && (ev.type === 'back' || (ev.type === 'ok' && ev.id === 'done'))) { open('room', ev.type === 'ok' && page === 'race' ? mainOf(room, me) : page); return; }
      if (ev.type === 'back') { act.leave(); return; }
      if ((ev.type === 'left' || ev.type === 'right' || ev.type === 'ok') && ev.id === 'access') { if (room.host === me) act.access(nextAccess(room.access, ev.type === 'left' ? -1 : 1)); return; }
      if ((ev.type === 'left' || ev.type === 'right' || ev.type === 'ok') && ev.id === 'kind') { special = !special; return; }
      if (ev.type === 'left' || ev.type === 'right') { const patch = room.host === me && changed(room.settings, ev.id, ev.type === 'left' ? -1 : 1); if (patch) act.settings(patch); return; }
      if (ev.type !== 'ok' || t < still) return;
      if (ev.id === 'race') { open('race', room.host === me ? 'mode' : 'done'); return; }
      if (ev.id === 'invite') { guests = 0; const [who] = guestsOf(net.lan, room); open('invite', who && (room.host === me || room.access === 'aperta') ? `i:${who.pid}` : 'copy'); return; }
      if (ev.id === 'more') { guests = (guests + 1) % Math.max(1, Math.ceil(guestsOf(net.lan, room).length / 4)); return; }
      if (ev.id === 'all') { act.invite(guestsOf(net.lan, room).map((p) => p.pid)); return; }
      if (ev.id.startsWith('i:')) { act.invite([ev.id.slice(2)]); nav.sel = 'copy'; return; }
      if (ev.id.startsWith('ask:')) { const a = asking(room, me); if (a) act.answer(a.id, ev.id === 'ask:yes'); return; }
      if (ev.id === 'copy') { copyText(link).then((ok) => act.say(ok ? 'Link copiato negli appunti' : 'Il browser non permette la copia: scrivi l\'indirizzo a mano')); return; }
      const m = room.members.find((x) => x.id === me);
      if (ev.id.startsWith('m:')) act[GIRO_OPEN ? 'card' : 'kick'](room.members.find((x) => x.id === Number(ev.id.slice(2))));
      else if (ev.id === 'mic') act.mic();
      else if (ev.id === 'ready') act.ready(!m.ready);
      else if (ev.id === 'spect') act.spect(!m.spect);
      else if (ev.id === 'team') act.team(m.team === null ? 0 : m.team === 0 ? 1 : null);   // Sole, Luna, decide il gioco
      else act[ev.id]?.();
    },
    /** `where`: l'indirizzo del collega che ospita, se non si è nella propria stanza. */
    draw(ctx, room, me, server, where = null) {
      const host = room.host === me, res = room.stage === STAGE.RESULTS && room.cup, { cup } = room, lobby = room.stage === STAGE.LOBBY, boss = room.members.find((m) => m.id === room.host)?.name || '…', chief = host ? 'Sei l\'host' : `Host: ${boss}`;
      nav.begin();
      if (!res && page !== 'room') {
        const race = page === 'race';
        chrome.header(ctx, nav, race ? 'Regole' : 'Invita', { accent: C.pink, t, sub: chief, help: 'room' });
        if (race) drawRacePage(ctx, art, chrome, nav, room.settings, host, t); else {
          link = drawInvitePage(ctx, art, chrome, nav, { room, host, lan: net.lan, server, where, link: desk.link, special, page: guests, left: (s) => Math.max(0, Math.ceil(s - (t - leftAt))) });
          chrome.button(ctx, nav, 'done', 'Fatto', 180, 226, 120, 20);
        }
        if (voice?.on) micButton(ctx, race ? 198 : 138, race ? 231 : 226, 34, 20);
        chrome.footer(ctx, race && host && nav.sel !== 'done' ? [['move', 'Riga'], ['side', 'Cambia'], ['back', 'Lobby']] : [['ok', 'Conferma'], ['back', 'Lobby']]);
        nav.end(); return;
      }
      const title = !res ? room.label || `Lobby di ${boss}` : cup.round >= cup.total ? nameOfCup(cup.id) : 'Classifica';
      const sub = res ? (cup.round >= cup.total ? 'Podio finale' : `${nameOfCup(cup.id)}  ${cup.round} di ${cup.total}`) : chief;
      chrome.header(ctx, nav, title, { accent: C.pink, t, sub, help: res ? null : 'room' });
      if (res) { results(ctx, room, me, host); if (voice?.on) micButton(ctx, 8, 231, 34, 20); }
      else {
        const m = room.members.find((x) => x.id === me);
        people(ctx, room, me, host);
        const ask = asking(room, me);
        if (ask) askCard(ctx, ask); else if (lobby) raceCard(ctx, room, me, host); else busyCard(ctx, room, m);
        if (m) goButtons(ctx, room, m, host);
      }
      chrome.footer(ctx, [['arrows', 'Scegli'], ['ok', 'Conferma'], ['back', 'Abbandona'], ...(voice?.on ? [['mic', 'Microfono']] : [])]);
      nav.end();
    },
  };
}
