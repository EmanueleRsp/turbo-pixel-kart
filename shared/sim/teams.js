// Squadre: chi sta con chi, punti di ciascuna e da che parte si parte. Non dipende dal resto della simulazione, così lo usano tutti.
import { TEAMS } from '../constants.js';

/** Compagni: stessa squadra, due kart diversi. Dove non ci sono squadre `team` è null per tutti. */
export const mates = (a, b) => !!a && !!b && a !== b && a.team != null && a.team === b.team;
/** Ciò che fa il pilota `by` (−1: nessuno) risparmia `k`, se è un suo compagno. */
export const spares = (race, by, k) => mates(race.karts[by], k);

/** Punti di ogni squadra: la somma di quelli dei suoi. Si ricavano dai kart, quindi valgono anche in rete. */
export const teamScores = (race) => TEAMS.map(({ id }) => race.karts.reduce((n, k) => n + (k.team === id ? k.score : 0), 0));

/** Chi vince: più punti, poi più palloncini rimasti, poi chi ha resistito di più. */
export function leadingTeam(race) {
  const of = (team, key) => race.karts.reduce((n, k) => n + (k.team === team ? k[key] || 0 : 0), 0);
  const last = (team) => Math.max(0, ...race.karts.filter((k) => k.team === team).map((k) => (k.out ? k.outTick : Infinity)));
  const [a, b] = teamScores(race), gap = b - a || of(1, 'balloons') - of(0, 'balloons');
  return (gap || (last(1) > last(0) ? 1 : 0)) > 0 ? 1 : 0;
}

/** Posto di partenza di un pilota: le squadre cominciano ai due lati opposti dell'arena. Senza squadre, nell'ordine della griglia. */
export function startSlot(config, starts, idx) {
  if (!config?.rules?.teams || starts.length < config.players.length) return idx % starts.length;
  const { team } = config.players[idx];
  const span = (axis) => Math.max(...starts.map((s) => s[axis])) - Math.min(...starts.map((s) => s[axis])), axis = span('y') > span('x') ? 'y' : 'x';
  const line = starts.map((_, i) => i).sort((a, b) => starts[a][axis] - starts[b][axis] || a - b);
  const place = config.players.slice(0, idx).filter((p) => p.team === team).length;
  return line[team === 0 ? place : line.length - 1 - place];
}
