// Chi gioca con chi: vale per la stanza in LAN e per le battaglie su un solo schermo. Il server decide con queste stesse funzioni,
// così la sala d'attesa mostra già le squadre che ci saranno.
import { MAX_KARTS } from '../constants.js';

export const TEAM_MAX = MAX_KARTS / 2;
const count = (teams) => [0, 1].map((t) => teams.filter((v) => v === t).length);

/** Le persone, nell'ordine d'ingresso: chi ha scelto (0 o 1) sta lì finché c'è posto, gli altri vanno dove c'è meno gente. */
export function seatPeople(wants) {
  const out = wants.map(() => null), n = [0, 0];
  const put = (i, t) => { out[i] = t; n[t]++; };
  wants.forEach((w, i) => { if ((w === 0 || w === 1) && n[w] < TEAM_MAX) put(i, w); });
  wants.forEach((_, i) => { if (out[i] === null) put(i, n[1] < n[0] ? 1 : 0); });
  return out;
}

/** Quanti kart in tutto: due squadre pari, grandi almeno quanto la più numerosa. Sotto i due kart chiesti i bot non ci sono. */
export function teamKarts(teams, fill) {
  return fill < 2 ? teams.length : Math.min(MAX_KARTS, Math.max(Math.ceil(fill / 2) * 2, 2 * Math.max(...count(teams))));
}

/** I bot riempiono i posti vuoti: a turno, dal più bravo, vanno alla squadra che finora ne ha avuti di più deboli. → [squadra per ciascuno] */
export function seatBots(teams, bots) {
  const n = count(teams), half = Math.ceil((teams.length + bots.length) / 2), sum = [0, 0], out = [];
  for (const i of bots.map((_, i) => i).sort((a, b) => bots[b].skill - bots[a].skill || a - b)) {
    const t = n[0] >= half ? 1 : n[1] >= half ? 0 : sum[1] < sum[0] || (sum[1] === sum[0] && n[1] < n[0]) ? 1 : 0;
    out[i] = t; n[t]++; sum[t] += bots[i].skill;
  }
  return out;
}

/** Due squadre alla pari da una classifica: 1ª e 4ª contro 2ª e 3ª, e così via; prima le persone, poi i bot. `drivers` già in ordine. */
export function snakeTeams(drivers) {
  const line = [...drivers.filter((d) => !d.bot), ...drivers.filter((d) => d.bot)], team = new Map(line.map((d, i) => [d.id, i % 4 === 0 || i % 4 === 3 ? 0 : 1]));
  return drivers.map((d) => team.get(d.id));
}

/** Persone e bot con la loro squadra. `people` porta la scelta in `want`. */
export function dealTeams(people, bots) {
  const seats = seatPeople(people.map((p) => p.want ?? null)), rest = seatBots(seats, bots);
  return [...people.map(({ want, ...p }, i) => ({ ...p, team: seats[i] })), ...bots.map((b, i) => ({ ...b, team: rest[i] }))];
}
