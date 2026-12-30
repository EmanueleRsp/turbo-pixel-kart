// La scheda di chi è in stanza: i suoi vanti in pochi numeri e, con chi la guarda, il conto degli scontri diretti.
import { KARTS, MEDALS } from '/shared/constants.js';
import { cleanCard } from '/shared/net/card.js';
import { FEATS, titleName } from '/shared/progress/feats.js';
import { C, W, RANK_COLORS, ride, board, chip, kerb, rect, wrapText, drawKart, shadowBlob } from '../ui/kit.js';
import { standKart, tallOf } from '../ui/kart-stand.js';
import { createFocus } from '../ui/focus.js';
import { drawVeil } from '../ui/scenery.js';
import { drawMedal, drawTitle } from '../ui/medal-art.js';

const BOX = { x: 40, y: 34, w: 400, h: 200 };
const one = (n, s, p) => `${n} ${n === 1 ? s : p}`;

/** `stats()`: le statistiche di chi guarda. `act`: {kick(m), host(m), claim(), mute(m, bool)}. `voice`: la chat vocale. */
export function createCardView({ art, input, audio, chrome, stats, voice = null, act }) {
  const nav = createFocus({ input, audio });
  let who = null, card = null, tag = null, waiting = true, mine = false, host = false, claim = false, t = 0;

  function numbers(ctx, x, y) {
    const cell = (i, big, label, small = '') => {
      const cx = x + (i % 2) * 124, cy = y + (i >> 1) * 40;
      chip(ctx, cx, cy, 119, 36, C.plum, 2);
      const w = art.text(ctx, big, cx + 8, cy + 5, { color: C.yellow, shadow: C.ink, font: 'big' });
      if (small) art.text(ctx, small, cx + 13 + w, cy + 8, { color: C.lilac, shadow: null, font: 'small' });
      art.text(ctx, label, cx + 8, cy + 22, { color: C.cream, shadow: null, font: 'small' });
    };
    cell(0, String(card.wins), card.wins === 1 ? 'vittoria' : 'vittorie', `in ${one(card.races, 'gara', 'gare')}`);
    cell(1, String(card.lanWins), 'in LAN', `su ${card.lanRaces}`);
    cell(2, String(card.feats.length), card.feats.length === 1 ? 'obiettivo' : 'obiettivi', `su ${FEATS.length}`);
    cell(3, `${card.giro}%`, 'Avventura', card.karts.length ? `${card.karts.length} kart su ${KARTS.filter((k) => k.unlock).length}` : '');
    const ry = y + 82;
    chip(ctx, x, ry, 243, 21, C.plum, 2);
    let cx = x + 8;
    art.text(ctx, 'Coppe', cx, ry + 6, { color: C.cream, shadow: null, font: 'small' }); cx += 32;
    card.cups.forEach((n, i) => { chip(ctx, cx, ry + 5, 9, 9, C.ink, 2); rect(ctx, cx + 1, ry + 6, 7, 7, RANK_COLORS[i]); cx += 12; cx += art.text(ctx, String(n), cx, ry + 6, { color: C.white, shadow: null, font: 'small' }) + 4; });
    cx = x + 109;
    cx += art.text(ctx, 'Medaglie', cx, ry + 6, { color: C.cream, shadow: null, font: 'small' }) + 7;
    MEDALS.forEach((_, i) => { drawMedal(ctx, cx, ry + 3, i + 1); cx += 13; cx += art.text(ctx, String(card.medals[i]), cx, ry + 6, { color: C.white, shadow: null, font: 'small' }) + 5; });
  }

  /** Il conto è quello di chi guarda, non dell'altro: così nessuno se lo può inventare. */
  function between(ctx, x, y) {
    const d = tag && stats()?.duels?.[tag];
    if (mine) { art.text(ctx, 'Così ti vedono gli altri.', x, y, { color: C.sand, shadow: null, font: 'small' }); return; }
    const w = art.text(ctx, 'Tra voi due', x, y, { color: C.pink, shadow: null, font: 'small' });
    const text = !d ? 'mai affrontati finora' : `${d.w} a ${d.l}, ${d.w > d.l ? 'sei avanti tu' : d.w < d.l ? `è avanti ${who.name}` : 'pari'}`;
    art.text(ctx, text, x + w + 8, y, { color: C.white, shadow: null, font: 'small' });
  }

  return {
    get open() { return !!who; },
    show(member, { mine: own = false, host: boss = false, claim: back = false } = {}) { claim = back; who = member; card = null; tag = null; waiting = true; mine = own; host = boss; t = 0; nav.sel = 'close'; },
    /** Risposta del server: vale solo se è della scheda aperta. */
    fill(msg) { if (msg.id !== who?.id) return; card = cleanCard(msg.card); tag = typeof msg.tag === 'string' ? msg.tag : null; waiting = false; },
    close() { who = null; },
    update(dt) {
      t += dt;
      const ev = nav.update();
      if (!ev) return;
      if (ev.type === 'back' || (ev.type === 'ok' && ev.id === 'close')) who = null;
      else if (ev.type === 'ok' && ev.id === 'kick') { const m = who; who = null; act.kick(m); }
      else if (ev.type === 'ok' && ev.id === 'host') { const m = who; who = null; act.host(m); }
      else if (ev.type === 'ok' && ev.id === 'claim') { who = null; act.claim(); }
      else if (ev.type === 'ok' && (ev.id === 'mute' || ev.id === 'unmute')) { act.mute(who, ev.id === 'mute'); who = null; }
    },
    /** `members`: chi c'è adesso; se intanto è uscito la scheda resta, ma non lo si può più togliere. */
    draw(ctx, members = []) {
      const { x, y, w, h } = BOX, m = members.find((e) => e.id === who.id), can = host && !mine && !!m;
      Object.assign(who, m);
      drawVeil(ctx, 0.35);
      nav.begin();
      board(ctx, x, y, w, h, { alpha: 1 });
      kerb(ctx, x + 4, y + 2, w - 8, 4, t * 14, C.pink, C.cream);
      const set = ride(art, who), { scale, by } = standKart(who.body, tallOf(set.frames), { by: y + 164, top: y + 30, drop: 4, max: 1.5 });
      shadowBlob(ctx, x + 68, by, 40 * scale);
      drawKart(ctx, art, set, t * 5, x + 68, by, scale);
      // Le scritte dopo il kart: le punte più alte passano dietro.
      art.text(ctx, who.name, x + 68, y + 14, { color: C.yellow, shadow: C.ink, align: 'center', font: 'big' });
      const tw = art.measure(titleOf(), { font: 'small' });
      if (tw) drawTitle(ctx, art, card.title, x + 68 - tw / 2, y + 31, C.lilac, 130);
      art.text(ctx, KARTS.find((k) => k.id === who.body)?.name || '', x + 68, y + 180, { color: C.sand, shadow: null, align: 'center', font: 'small' });
      if (card) { numbers(ctx, x + 146, y + 14); between(ctx, x + 148, y + 126); }
      else wrapText(art, waiting ? 'Aspetta un attimo…' : `${who.name} non ha un profilo da mostrare.`, 200, { font: 'small' }).forEach((l, i) => art.text(ctx, l, x + 268, y + 60 + i * 12, { color: C.cream, shadow: null, align: 'center', font: 'small' }));
      // Chi ospita nomina un altro host o espelle; chi è al computer della lobby può riprendersi il ruolo.
      const isMuted = !mine && voice?.muted(who.id);
      const muteAction = !mine && voice?.on ? [[isMuted ? 'unmute' : 'mute', isMuted ? 'Riattiva voce' : 'Silenzia']] : [];
      const row = [...muteAction, ...(can && m.on ? [['host', 'Nomina host']] : []), ...(can && !m.own ? [['kick', 'Espelli']] : []), ...(claim ? [['claim', 'Riprendi il ruolo di host']] : [])], bw = row.length > 2 ? 68 : row.length > 1 ? 78 : 118, bx = row.length ? x + 146 : W / 2 - 59;
      [...row, ['close', 'Chiudi']].forEach(([id, label], i) => chrome.button(ctx, nav, id, label, bx + i * (bw + 5) - (claim && i === 0 ? 14 : 0), y + h - 28, bw + (claim && i === 0 ? 14 : 0), 20, id === 'close' ? { color: C.orange } : {}));
      nav.end();
    },
  };
  function titleOf() { return titleName(card?.title); }
}
