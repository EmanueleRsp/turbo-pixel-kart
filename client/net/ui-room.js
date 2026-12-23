// La stanza: chi c'è, dove si entra, cosa si corre. E, tra una gara e l'altra, i risultati e la classifica di coppa.
import { TRACKS, ARENAS, CUPS, MAX_KARTS } from '/shared/constants.js';
import { NET_MODES, NET_CC, NET_SKILLS, STAGE } from '/shared/net/protocol.js';
import { C, W, plate, board, rect, chip, wrapText, ease, RANK_COLORS } from '../ui/kit.js';
import { createFocus } from '../ui/focus.js';
import { drawMap, themeOf, nameOf } from '../ui/track-art.js';
import { drawSignal, drawCrown, drawTick, drawEye, drawQr } from './ui-parts.js';

const LEFT = { x: 8, w: 222 }, RIGHT = { x: 238, w: 234 };
const step = (list, cur, d, id = (e) => e) => id(list[(list.findIndex((e) => id(e) === cur) + d + list.length) % list.length]);
const byId = (e) => e.id;
const cupOf = (id) => CUPS.find((c) => c.id === id) || CUPS[0];

/** Indirizzi da mostrare: quello con cui si è entrati, se non è «localhost», altrimenti quelli della rete locale. */
export function shareAddresses(server, loc) {
  const local = /^(localhost|127\.|\[::1\])/.test(loc.hostname), port = server?.port || Number(loc.port) || 80;
  const full = (ip) => (port === 80 ? ip : `${ip}:${port}`);
  const list = (server?.lan || []).map(full), first = local ? null : loc.host;
  const out = [...(first ? [first] : []), ...list.filter((a) => a !== first)];
  return { main: out[0] || null, other: out[1] || null, tailscale: server?.tailscale?.[0] && server.tailscale[0] !== loc.hostname ? full(server.tailscale[0]) : null };
}

/** `act`: {settings(patch), ready(v), start(), spect(v), kick(m), profile(), watch(), next(), stop(), leave()} */
export function createRoomView({ art, input, audio, chrome, act }) {
  const nav = createFocus({ input, audio });
  let t = 0, stageSeen = '', stageT = 0, leftAt = 0, left = 0;

  function change(id, d, room) {
    const s = room.settings;
    if (id === 'mode') act.settings({ mode: step(NET_MODES, s.mode, d, byId) });
    else if (id === 'where') {
      if (s.mode === 'coppa') act.settings({ cup: step(CUPS, s.cup, d, byId) });
      else if (s.mode === 'battaglia') act.settings({ arena: step(ARENAS, s.arena, d, byId) });
      else act.settings({ track: step(TRACKS, s.track, d, byId) });
    } else if (id === 'cc') act.settings({ cc: step(NET_CC, s.cc, d) });
    else if (id === 'fill') act.settings({ fill: (s.fill + d + MAX_KARTS + 1) % (MAX_KARTS + 1) });
    else if (id === 'skill') act.settings({ skill: step(NET_SKILLS, s.skill, d, byId) });
    else if (id === 'items') act.settings({ items: !s.items });
    else if (id === 'mirror') act.settings({ mirror: !s.mirror });
  }

  // --- pezzi -----------------------------------------------------------------------------------------------------
  function people(ctx, room, me) {
    const host = room.host === me, racers = room.members.filter((m) => !m.spect), watchers = room.members.filter((m) => m.spect);
    // Chi è caduto resta in elenco ma non corre: se non rientra, al suo posto parte un bot.
    const here = racers.filter((m) => m.on).length, bots = Math.max(0, Math.min(MAX_KARTS, room.settings.fill) - here), list = [...racers, ...watchers];
    board(ctx, LEFT.x, 32, LEFT.w, 184, { accent: C.pink });
    art.text(ctx, 'In stanza', LEFT.x + 8, 38, { color: C.pink, shadow: null, font: 'small' });
    art.text(ctx, `${here} ${here === 1 ? 'pilota' : 'piloti'}${bots ? ` e ${bots} bot` : ''}`, LEFT.x + LEFT.w - 8, 38, { color: C.sand, shadow: null, align: 'right', font: 'small' });
    // Fino a undici righe comode; in dodici e più si stringono, e oltre si riassume.
    const pitch = list.length > 11 ? 13 : 15, h = pitch - 1, ty = list.length > 11 ? 2 : 3, shown = list.slice(0, list.length > 12 ? 11 : 12);
    shown.forEach((m, i) => {
      const y = 50 + i * pitch, mine = m.id === me, can = host && !mine;
      const sel = can && nav.zone(`m:${m.id}`, LEFT.x + 4, y, LEFT.w - 8, h);
      chip(ctx, LEFT.x + 4, y, LEFT.w - 8, h, sel ? C.yellow : mine ? C.violet : i % 2 ? '#2a1f52' : C.plum, 2);
      const ink = sel ? C.ink : m.on ? C.cream : C.grey;
      ctx.drawImage(art.portrait(m.char, 16), 0, 1, 16, h, LEFT.x + 8, y, 16, h);
      art.text(ctx, m.name, LEFT.x + 29, y + ty, { color: ink, shadow: null, font: 'small' });
      const rx = LEFT.x + LEFT.w;
      if (sel) { art.text(ctx, 'togli', rx - 12, y + ty, { color: C.wine, shadow: null, align: 'right', font: 'small' }); return; }
      if (m.id === room.host) drawCrown(ctx, rx - 90, y + 4);
      if (m.spect) drawEye(ctx, rx - 74, y + 4, C.lilac);
      else if (m.ready || m.id === room.host) drawTick(ctx, rx - 74, y + 4);
      else for (let d = 0; d < 3; d++) rect(ctx, rx - 73 + d * 3, y + 8, 2, 2, Math.floor(t * 3) % 3 === d ? C.cream : C.lilac);
      if (m.on) {
        drawSignal(ctx, rx - 58, y + 2, m.ping);
        art.text(ctx, `${Math.min(999, m.ping)} ms`, rx - 9, y + ty, { color: C.sand, shadow: null, align: 'right', font: 'small' });
      } else art.text(ctx, 'rientra…', rx - 9, y + ty, { color: C.grey, shadow: null, align: 'right', font: 'small' });
    });
    if (list.length > shown.length) art.text(ctx, `e altri ${list.length - shown.length}`, LEFT.x + LEFT.w / 2, 50 + shown.length * pitch + 2, { color: C.sand, shadow: null, align: 'center', font: 'small' });
    if (room.results && list.length < 8) podium(ctx, room.results);
    else if (list.length === 1) {
      wrapText(art, 'Per ora ci sei solo tu. Dai agli altri l\'indirizzo qui a destra, o fai inquadrare il codice col telefono.', LEFT.w - 30, { font: 'small' })
        .forEach((l, i) => art.text(ctx, l, LEFT.x + LEFT.w / 2, 96 + i * 12, { color: C.sand, shadow: null, align: 'center', font: 'small' }));
    }
  }

  /** I primi tre dell'ultima gara, in fondo all'elenco. */
  function podium(ctx, r) {
    const y = 158;
    rect(ctx, LEFT.x + 8, y, LEFT.w - 16, 1, C.violet);
    art.text(ctx, `Ultima gara: ${r.track}`, LEFT.x + 10, y + 5, { color: C.sand, shadow: null, font: 'small' });
    r.rows.slice(0, 3).forEach((d, i) => {
      const ry = y + 17 + i * 13;
      chip(ctx, LEFT.x + 10, ry, 14, 11, RANK_COLORS[i], 1);
      art.text(ctx, String(i + 1), LEFT.x + 17.5, ry + 2, { color: C.ink, shadow: null, align: 'center', font: 'small' });
      art.text(ctx, d.name, LEFT.x + 30, ry + 2, { color: C.cream, shadow: null, font: 'small' });
      const score = r.battle ? `${d.score} ${d.score === 1 ? 'punto' : 'punti'}` : d.gap === null ? 'non arrivato' : d.gap > 0 ? `+${(d.gap / 60).toFixed(2)} s` : '';
      art.text(ctx, score, LEFT.x + LEFT.w - 12, ry + 2, { color: C.lilac, shadow: null, align: 'right', font: 'small' });
    });
  }

  function share(ctx, server) {
    const a = shareAddresses(server, location), x = RIGHT.x;
    board(ctx, x, 32, RIGHT.w, 70, { accent: C.yellow });
    if (!a.main) {
      wrapText(art, 'Questo computer non è collegato a una rete: accendi il Wi-Fi o attacca il cavo, poi riavvia il gioco.', RIGHT.w - 24, { font: 'small' })
        .forEach((l, i) => art.text(ctx, l, x + 10, 44 + i * 12, { color: C.cream, shadow: null, font: 'small' }));
      return;
    }
    const side = drawQr(ctx, `http://${a.main}`, x + RIGHT.w - 66, 36, 2), w = RIGHT.w - (side ? 72 : 10);
    art.text(ctx, 'Per entrare, nel browser:', x + 9, 39, { color: C.sand, shadow: null, font: 'small' });
    const big = art.measure(a.main, { font: 'big' }) <= w - 12;
    chip(ctx, x + 6, 51, w - 4, 19, C.yellow, 2);
    art.text(ctx, a.main, x + 6 + (w - 4) / 2, big ? 54 : 56, { color: C.ink, shadow: null, align: 'center', font: big ? 'big' : 'small' });
    const second = a.other ? `oppure ${a.other}` : a.tailscale ? `Tailscale ${a.tailscale}` : 'stessa rete Wi-Fi o cavo';
    art.text(ctx, second, x + 9, 75, { color: C.cream, shadow: null, font: 'small' });
    art.text(ctx, a.other && a.tailscale ? `Tailscale ${a.tailscale}` : 'o inquadra il codice', x + 9, 87, { color: C.lilac, shadow: null, font: 'small' });
  }

  function rules(ctx, room, host) {
    const s = room.settings, x = RIGHT.x, battle = s.mode === 'battaglia', cup = s.mode === 'coppa';
    const where = battle ? nameOf(s.arena) : cup ? cupOf(s.cup).name : nameOf(s.track);
    const rows = [
      ['mode', 'Gioco', NET_MODES.find((m) => m.id === s.mode).name],
      ['where', battle ? 'Arena' : cup ? 'Coppa' : 'Pista', where],
      ['cc', 'Cilindrata', `${s.cc}cc`],
      ['fill', 'Kart in gara', s.fill < 2 ? 'Solo persone' : `almeno ${s.fill}`],
      ['skill', 'Bot', NET_SKILLS.find((k) => k.id === s.skill).name, s.fill < 2],
      ...(battle ? [] : [['items', 'Oggetti', s.items ? 'Sì' : 'No'], ['mirror', 'Specchio', s.mirror ? 'Sì' : 'No']]),
    ];
    if (host) {
      // Scendendo dall'ultima regola si arriva al via, e salendo dalla prima pure: è lì che si va quasi sempre.
      const last = rows.findLast(([, , , off]) => !off)[0];
      rows.forEach(([id, label, value, off], i) => chrome.row(ctx, nav, id, label, value, x, 105 + i * 16, RIGHT.w, { off, h: 15, valueW: 124, to: { ...(i ? {} : { up: 'start' }), ...(id === last ? { down: 'start' } : {}) } }));
      return;
    }
    board(ctx, x, 105, RIGHT.w, 111, { accent: C.teal });
    rows.forEach(([, label, value, off], i) => {
      const y = 112 + i * 14;
      art.text(ctx, label, x + 10, y, { color: C.sand, shadow: null, font: 'small' });
      art.text(ctx, value, x + RIGHT.w - 10, y, { color: off ? C.grey : C.cream, shadow: null, align: 'right', font: 'small' });
      if (i) rect(ctx, x + 8, y - 3, RIGHT.w - 16, 1, C.plum);
    });
  }

  function place(ctx, room) {
    const s = room.settings, ids = s.mode === 'coppa' ? cupOf(s.cup).tracks : [s.mode === 'battaglia' ? s.arena : s.track];
    const w = ids.length > 1 ? 52 : 74, x0 = LEFT.x;
    ids.forEach((id, i) => {
      const x = x0 + i * (w + 4), th = themeOf(id);
      rect(ctx, x, 219, w, 33, C.ink); drawMap(ctx, id, x + 1, 220, w - 2, 31, { mirror: s.mirror && s.mode !== 'battaglia', t });
      rect(ctx, x + 1, 250, w - 2, 1, th.accent);
    });
    if (ids.length > 1) return;
    const th = themeOf(ids[0]);
    chip(ctx, x0 + w + 4, 219, LEFT.w - w - 4, 33, C.ink, 2);
    art.text(ctx, nameOf(ids[0]), x0 + w + 12, 224, { color: th.accent, shadow: null, font: 'small' });
    art.text(ctx, s.mode === 'battaglia' ? 'Arena, tre minuti' : `Tre giri a ${s.cc}cc`, x0 + w + 12, 237, { color: C.sand, shadow: null, font: 'small' });
  }

  function lobbyButtons(ctx, room, me, host) {
    const m = room.members.find((x) => x.id === me), y = 222, x = RIGHT.x, h = 27;
    if (!m) return;
    const others = room.members.filter((o) => !o.spect && o.on && o.id !== room.host), waiting = others.filter((o) => !o.ready).length;
    chrome.button(ctx, nav, 'profile', 'Pilota', x, y, 60, h);
    chrome.button(ctx, nav, 'spect', m.spect ? 'Gioca' : 'Guarda', x + 64, y, 60, h);
    if (host) chrome.button(ctx, nav, 'start', waiting ? `Via (${others.length - waiting}/${others.length})` : 'Via!', x + 128, y, 106, h, { font: 'big', color: waiting ? C.lilac : C.green });
    else if (!m.spect) chrome.button(ctx, nav, 'ready', m.ready ? 'Pronto!' : 'Sei pronto?', x + 128, y, 106, h, { font: m.ready ? 'big' : 'small', color: m.ready ? C.green : C.orange });
    else art.text(ctx, 'Guardi e basta', x + 181, y + 9, { color: C.sand, shadow: C.ink, align: 'center', font: 'small' });
  }

  function busyButtons(ctx, room, me, host) {
    const m = room.members.find((x) => x.id === me), racing = m?.racing, x = RIGHT.x, y = 222;
    const text = `Gara in corso: ${room.race?.name || ''}. ${racing ? 'Il tuo kart corre col pilota automatico.' : 'Tu giochi dalla prossima.'}`;
    board(ctx, x, 105, RIGHT.w, 111, { accent: C.orange });
    wrapText(art, text, RIGHT.w - 24, { font: 'small' }).forEach((l, i) => art.text(ctx, l, x + RIGHT.w / 2, 116 + i * 12, { color: C.cream, shadow: null, align: 'center', font: 'small' }));
    const id = TRACKS.concat(ARENAS).find((k) => k.name === room.race?.name)?.id;
    if (id) { rect(ctx, x + 62, 152, 110, 58, C.ink); drawMap(ctx, id, x + 63, 153, 108, 56, { t: t * 1.5 }); }
    chrome.button(ctx, nav, 'profile', 'Pilota', x, y, 60, 27);
    if (host) chrome.button(ctx, nav, 'stop', 'Ferma', x + 64, y, 60, 27);
    chrome.button(ctx, nav, 'watch', racing ? 'Rientra' : 'Guarda', x + (host ? 128 : 64), y, host ? 106 : 170, 27, { font: 'big', color: C.green });
  }

  function results(ctx, room, me, host) {
    const { cup } = room, final = cup.round >= cup.total, rows = cup.table;
    const h = 16, x = 60, w = 360, y0 = 33;
    board(ctx, x - 8, y0 - 4, w + 16, rows.length * h + 8, { alpha: 0.92 });
    rows.forEach((d, i) => {
      const inn = ease.out((stageT - i * 0.04) / 0.22), rx = Math.round(x + (1 - inn) * 460), y = y0 + i * h, mine = d.id === `u${me}`;
      if (inn <= 0) return;
      chip(ctx, rx, y, w, h - 2, mine ? C.yellow : i % 2 ? '#2a1f52' : C.plum, 2);
      chip(ctx, rx + 3, y + 2, 20, 10, i < 3 ? RANK_COLORS[i] : C.ink, 1);
      const ink = mine ? C.ink : C.cream;
      art.text(ctx, String(i + 1), rx + 13.5, y + 3, { color: i < 3 ? C.ink : C.cream, shadow: null, align: 'center', font: 'small' });
      ctx.drawImage(art.portrait(d.char, 16), 0, 1, 16, 14, rx + 28, y, 16, 14);
      art.text(ctx, d.name, rx + 50, y + 3, { color: ink, shadow: null, font: 'small' });
      if (d.bot) art.text(ctx, 'bot', rx + 170, y + 3, { color: C.lilac, shadow: null, font: 'small' });
      const right = rx + w - 10;
      art.text(ctx, `+${d.gained}`, right - 50, y + 3, { color: mine ? C.wine : C.orange, shadow: null, align: 'right', font: 'small' });
      art.text(ctx, String(d.points), right, y + 3, { color: ink, shadow: null, align: 'right', font: 'small' });
    });
    const more = !final, secs = Math.max(0, Math.ceil(left - (t - leftAt)));
    if (host) {
      if (more) chrome.button(ctx, nav, 'stop', 'Chiudi la coppa', 60, 231, 130, 20);
      chrome.button(ctx, nav, 'next', more ? `Prossima gara (${secs})` : `Torna in stanza (${secs})`, more ? 200 : 140, 231, more ? 220 : 200, 20, { color: C.orange });
    } else art.text(ctx, `${more ? 'Prossima gara' : 'Si torna in stanza'} tra ${secs} secondi`, W / 2, 237, { color: C.cream, shadow: C.ink, align: 'center', font: 'small' });
  }

  return {
    nav,
    enter() { t = 0; stageSeen = ''; nav.sel = null; },
    /** Nuovo stato dal server. */
    sync(room) { left = room.left; leftAt = t; },
    update(dt, room, me) {
      t += dt; stageT += dt;
      if (room.stage !== stageSeen) { stageSeen = room.stage; stageT = 0; nav.sel = { [STAGE.LOBBY]: room.host === me ? 'start' : 'ready', [STAGE.RESULTS]: 'next' }[room.stage] || 'watch'; }
      const ev = nav.update();
      if (!ev) return;
      if (ev.type === 'back') { act.leave(); return; }
      if (ev.type === 'left' || ev.type === 'right') { change(ev.id, ev.type === 'left' ? -1 : 1, room); return; }
      if (ev.type !== 'ok') return;
      const m = room.members.find((x) => x.id === me);
      if (ev.id.startsWith('m:')) act.kick(room.members.find((x) => x.id === Number(ev.id.slice(2))));
      else if (ev.id === 'ready') act.ready(!m.ready);
      else if (ev.id === 'spect') act.spect(!m.spect);
      else act[ev.id]?.();
    },
    draw(ctx, room, me, server) {
      const host = room.host === me, res = room.stage === STAGE.RESULTS && room.cup, { cup } = room;
      nav.begin();
      const title = !res ? 'Partita in LAN' : cup.round >= cup.total ? 'Classifica finale' : 'Classifica';
      const sub = res ? `${cupOf(cup.id).name}  gara ${cup.round} di ${cup.total}` : host ? 'Decidi tu' : `Decide ${room.members.find((m) => m.id === room.host)?.name || '…'}`;
      chrome.header(ctx, nav, title, { accent: C.pink, t, sub });
      if (res) results(ctx, room, me, host);
      else {
        people(ctx, room, me);
        share(ctx, server);
        if (room.stage === STAGE.LOBBY) { rules(ctx, room, host); lobbyButtons(ctx, room, me, host); } else busyButtons(ctx, room, me, host);
        place(ctx, room);
      }
      chrome.footer(ctx, host && !res && room.stage === STAGE.LOBBY ? [['move', 'Riga'], ['side', 'Cambia'], ['ok', 'Conferma'], ['back', 'Esci']] : [['arrows', 'Scegli'], ['ok', 'Conferma'], ['back', 'Esci']]);
      nav.end();
    },
  };
}
