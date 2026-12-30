// La squadra di ciascuno, sempre con colore e forma insieme: disco per la squadra 0, rombo per la 1. Chi non distingue i colori legge la forma.
import { TEAMS } from '/shared/constants.js';
import { leadingTeam, teamScores } from '/shared/sim/teams.js';
import { C, chip, rect } from '../kit.js';
import { drawLettering, INK } from './lettering.js';

const PANEL = 'rgba(21,15,43,.86)';
export const teamName = (team) => `Squadra ${TEAMS[team].name}`;

/** Simbolo della squadra in un quadrato di lato dispari `s`, con un filo scuro attorno. `color`: per una scritta in negativo. */
export function teamMark(ctx, team, x, y, s, color = TEAMS[team].color, edge = INK) {
  const r = (s - 1) / 2, half = (d, R) => (team === 1 ? R - d : Math.round(Math.sqrt(Math.max(0, R * R - d * d + R * 0.6))));
  const paint = (R, fill) => { ctx.fillStyle = fill; for (let j = -R; j <= R; j++) { const w = half(Math.abs(j), R); ctx.fillRect(x + r - w, y + r + j, w * 2 + 1, 1); } };
  if (edge) paint(r + 1 + (team === 1 ? 1 : 0), edge);
  paint(r, color);
  if (s >= 9 && edge) { ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fillRect(x + r - (team === 1 ? 1 : (r >> 1)), y + (r >> 1), 2, 1); }
}

/** Punteggio delle squadre al posto della posizione personale: la propria grande, l'altra accanto. `beat`: secondi dall'ultimo punto di ciascuna. */
export function drawTeamScore(ctx, art, L, race, team, st, dt) {
  const score = teamScores(race), { x, y, h } = L.rank;
  st.team ||= { score, t: [9, 9] };
  for (const i of [0, 1]) { st.team.t[i] = score[i] !== st.team.score[i] ? 0 : st.team.t[i] + dt; }
  st.team.score = score;
  const box = (t, bx, by, w, bh, big) => {
    const pop = st.team.t[t] < 0.35, lead = score[t] > score[1 - t];
    chip(ctx, bx - 1, by - 1, w + 2, bh + 2, pop ? C.white : INK, 3); chip(ctx, bx, by, w, bh, big ? '#2b2050' : PANEL, 2);
    rect(ctx, bx + 3, by + bh - 2, w - 6, 1, TEAMS[t].color);
    const m = big ? 15 : L.compact ? 9 : 11;
    teamMark(ctx, t, bx + 5, by + ((bh - m) >> 1), m);
    drawLettering(ctx, String(score[t]), bx + w - 5, by + Math.round((bh - (big ? 19 : 12)) / 2) - (pop ? 1 : 0), { align: 'right', h: big ? 18 : 11, weight: 0.22, border: 1, depth: 1, slant: 0, paint: lead ? 'gold' : 'cream' });
  };
  if (L.compact) { const w = L.narrow ? 36 : 42; box(team, x, y, w, 17); box(1 - team, x + w + 4, y, w, 17); return; }
  box(team, x, y - 1, 82, 26, true); box(1 - team, x, y + h - 11, 82, 17);
}

/** Prima del via si dice a ciascuno da che parte sta. */
export function drawTeamCall(ctx, art, L, team, left) {
  const text = teamName(team), w = Math.ceil(art.measure(text, { font: 'big' })) + 46, h = 24, inn = Math.min(1, left / 0.35), x = Math.round((L.w - w) / 2), y = L.h - (L.compact ? 44 : 57);
  ctx.globalAlpha = inn;
  chip(ctx, x - 1, y - 1, w + 2, h + 2, INK, 4); chip(ctx, x, y, w, h, TEAMS[team].color, 3); chip(ctx, x + 2, y + 2, w - 4, h - 4, '#2b2050', 2);
  teamMark(ctx, team, x + 9, y + 6, 13); art.text(ctx, text, x + 30, y + 5, { color: C.white, shadow: null, font: 'big' });
  ctx.globalAlpha = 1;
}

/** Chi ha vinto e di quanto, quando la battaglia è finita: [di chi vince, dell'altra]. A pari punti decidono i palloncini rimasti. */
export function teamResult(race) {
  const win = leadingTeam(race), score = teamScores(race), left = (t) => race.karts.reduce((n, k) => n + (k.team === t ? Math.max(0, k.balloons) : 0), 0);
  return { win, score: [score[win], score[1 - win]], balloons: [left(win), left(1 - win)] };
}
/** «Luna vince 9 a 4»; a pari punti «10 pari: vince Luna», o sembrerebbe un errore. `score`: [di chi vince, dell'altra]. */
export const teamHeadline = ({ win, score: [a, b] }) => (a === b ? `${a} pari: vince ${TEAMS[win].name}` : `${TEAMS[win].name} vince ${a} a ${b}`);
