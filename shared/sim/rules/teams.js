// Battaglia a squadre: i colpi tra compagni non fanno danno, vince la squadra con più punti.
// Chi risparmia chi lo dicono `mates` e chi colpisce (kart.js, items/); qui stanno punteggio e classifica. La fine la decide battle.js.
import { MODE, TEAMS } from '../../constants.js';
import { leadingTeam, teamScores } from '../teams.js';

/** In squadra si corre in divisa: il colore è quello della squadra, e tinte o livree proprie restano a casa per una gara. */
function uniform(p, team) {
  const q = { ...p, team, color: TEAMS[team].color };
  for (const key of ['paint', 'livery']) if (q[key]) q[key] = '';
  return q;
}
/** Si gioca solo in battaglia, e nessuno resta senza squadra. */
export const shape = (config) => ({ ...config, mode: MODE.BATTLE, players: config.players.map((p, i) => uniform(p, p.team === 0 || p.team === 1 ? p.team : i % 2)) });

export const init = () => ({ score: [0, 0] });
export function step(race) { race.rule.score = teamScores(race); }

/** Prima tutta la squadra che vince, poi l'altra; dentro ciascuna i punti di ognuno. */
export function rank(race) {
  const ks = race.karts, first = leadingTeam(race);
  return ks.map((k) => k.idx).sort((a, b) => (ks[a].team === first ? 0 : 1) - (ks[b].team === first ? 0 : 1)
    || ks[b].score - ks[a].score || ks[b].balloons - ks[a].balloons || ks[b].outTick - ks[a].outTick || a - b);
}
