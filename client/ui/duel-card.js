// Esito di un duello: chi è arrivato e di quanto, che cosa dice il rivale e, a chi ha perso, perché. Come si batte lo legge solo chi lo chiede.
import { TICK } from '/shared/constants.js';
import { C, chip, board, ease, face, wrapText } from './kit.js';
import { fmtTime, fmtDelta } from '../game/format.js';
import { drawSpeech } from './duel-talk.js';

const small = (color, align = 'left') => ({ color, shadow: null, align, font: 'small' });
const CLOSE = 1.5 * TICK;
const times = (n) => (n === 1 ? 'una volta' : n === 2 ? 'due volte' : `${n} volte`);

/** Distacco in tick tra due kart: dai tempi se sono arrivati entrambi, altrimenti da quanta strada manca a chi insegue. */
export function gapTicks(race, a, b) {
  const end = (k) => (k.finished ? k.finishTick : k.lateTick);          // chi passa dopo la bandiera ha comunque il suo tempo
  if (end(a) && end(b)) return Math.abs(end(a) - end(b));
  const [first, last] = a.finished ? [a, b] : [b, a], goal = race.config.laps * race.track.lapUnit, pace = goal / Math.max(1, first.finishTick - race.goTick);
  return Math.max(1, Math.round((goal - last.prog) / pace));
}

/** Che cosa ha deciso il duello, in una frase. `struck`: mosse subite dal rivale, {colpo: volte}; `row`: riga dell'esito di gara; `names`: come si chiama ogni colpo. */
export function reasonOf(struck, row, names, won) {
  const own = Object.entries(struck || {}).filter(([id]) => names[id]).sort((a, b) => b[1] - a[1]), n = own.reduce((s, [, v]) => s + v, 0);
  if (n) return won ? `Hai resistito a ${n === 1 ? 'una mossa' : `${n} mosse`}: ${own.map(([id]) => names[id]).join(', ')}.` : `Ti ha preso ${times(n)}: ${own.map(([id, v]) => (own.length > 1 ? `${names[id]} (${v})` : names[id])).join(', ')}.`;
  if (won) return 'Le sue mosse non ti hanno mai preso.';
  if (row?.falls) return `Sei uscito di pista ${times(row.falls)} e hai perso tempo.`;
  return row?.hitsTaken ? 'Le sue mosse non ti hanno preso, ma altri colpi ti hanno rallentato.' : 'Le sue mosse non ti hanno preso, ma correva più veloce di te.';
}

const rivalOf = (data) => data.rows.find((r) => !r.local);
/** Il distacco si misura una volta sola, e di nuovo quando chi mancava taglia il traguardo (results.js): i kart continuano a correre sullo sfondo. */
const gapOf = (data) => (data.duelGap ??= gapTicks(data.session.race, data.session.race.karts[rivalOf(data).idx], data.session.race.karts[data.me.idx]));
export const duelTitle = (data) => (data.rows[0].local ? 'Hai vinto!' : gapOf(data) < CLOSE ? 'Perso per un soffio!' : `Ha vinto ${rivalOf(data).name}`);

export function drawDuelCard(ctx, art, data, t) {
  const { duel } = data.job, { race } = data.session, x = 60, w = 360, y0 = 32, won = data.rows[0].local, rival = rivalOf(data);
  gapOf(data);
  data.rows.forEach((r, i) => {
    const inn = ease.out((t - i * 0.08) / 0.25), rx = Math.round(x + (1 - inn) * 480), y = y0 + i * 20, ink = r.local ? C.ink : C.cream;
    if (inn <= 0) return;
    chip(ctx, rx - 1, y - 1, w + 2, 20, C.ink, 3); chip(ctx, rx, y, w, 18, r.local ? r.color : C.plum, 2);
    chip(ctx, rx + 3, y + 3, 20, 12, i ? C.ink : C.gold, 1);
    art.text(ctx, String(r.pos), rx + 13.5, y + 5, small(i ? C.cream : C.ink, 'center'));
    ctx.drawImage(face(art, r, 16), rx + 28, y + 1, 16, 16);
    art.text(ctx, r.local && r.name === rival.name ? `${r.name} (tu)` : r.name, rx + 50, y + 5, small(ink));   // si può sfidare un rivale col suo stesso personaggio
    const gap = r === rival || r === data.me ? data.duelGap : 0;
    art.text(ctx, i && gap ? `${fmtDelta(gap / TICK)} s` : r.ticks ? fmtTime(r.ticks) : 'In pista', rx + w - 10, y + 5, small(i && r.local ? C.wine : ink, 'right'));
  });
  const inn = ease.out((t - 0.2) / 0.25), top = y0 + data.rows.length * 20 + 6, talk = 50;
  if (inn <= 0) return;
  const line = (won ? duel.won : duel.lost)[0];
  ctx.globalAlpha = inn;
  drawSpeech(ctx, art, rival, line, { x, y: top, w, h: talk, accent: won ? C.teal : C.red });
  const row = data.outcome?.rows.find((r) => r.idx === data.me.idx), parts = [['Com\'è andata', reasonOf(race.karts[rival.idx].duel?.struck[data.me.idx], row, duel.names, won), C.sand]];
  if (data.advised) parts.push(['Come si batte', duel.advice, C.yellow]);
  const blocks = parts.map(([k, s, c]) => [k, wrapText(art, s, w - 24, small()), c]), h = blocks.reduce((s, [, l]) => s + 14 + l.length * 11, 0) + 8;
  board(ctx, x, top + talk + 6, w, h, { accent: won ? C.teal : C.red, alpha: 0.95 });
  let y = top + talk + 14;
  for (const [k, lines, c] of blocks) {
    art.text(ctx, k, x + 12, y, small(C.lilac)); y += 11;
    for (const l of lines) { art.text(ctx, l, x + 12, y, small(c)); y += 11; }
    y += 3;
  }
  ctx.globalAlpha = 1;
}
