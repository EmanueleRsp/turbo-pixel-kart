// Le persone in gara si riconoscono da un colore, lo stesso in classifica e sulla mappa.
import { TEAMS } from '/shared/constants.js';

const COLORS = ['#ff9a3c', '#45dccb', '#ff8ac0', '#c6e34b', '#7db8ff', '#ffe066', '#c79bff', '#ff7b6b', '#7ff09a', '#f0c0a0', '#9fe8ff', '#e8a0e8'];

/** A squadre il colore è quello della squadra. → Map indice del kart → colore, vuota quando di persone ce n'è una sola: allora non c'è nulla da distinguere. */
export function peopleColors(players) {
  // L'ordine è quello d'ingresso nella stanza (u1, u2…), che in una coppa non cambia da una gara all'altra.
  const list = players.map((p, idx) => ({ p, idx })).filter(({ p }) => !p.bot).sort((a, b) => a.p.id.localeCompare(b.p.id, 'en', { numeric: true }));
  return new Map(list.length < 2 ? [] : list.map(({ idx }, i) => [idx, players[idx].team != null ? TEAMS[players[idx].team].color : COLORS[i % COLORS.length]]));
}
