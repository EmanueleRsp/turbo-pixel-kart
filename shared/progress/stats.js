// Statistiche di un account: si aggiornano solo dall'esito di una gara. Funzioni pure.
import { MODE } from '../constants.js';
import { drove } from './tally.js';

export const MAX_DUELS = 60;

export const newStats = () => ({
  races: 0, wins: 0, podiums: 0, ticks: 0, lanRaces: 0, lanWins: 0, coins: 0, byChar: {}, byBody: {}, byTrack: {},
  comeback: null, duels: {}, battles: { n: 0, w: 0 }, knockouts: { n: 0, w: 0 },
});

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const count = (v, max = 1e9) => (Number.isFinite(v) ? Math.min(max, Math.max(0, Math.round(v))) : 0);
const KEY = /^[a-z0-9]{1,24}$/;
const pair = (v) => { const n = count(v?.n); return { n, w: Math.min(n, count(v?.w)) }; };
const table = (v, read) => Object.fromEntries(isObj(v) ? Object.entries(v).filter(([k, e]) => KEY.test(k) && isObj(e)).slice(0, 80).map(([k, e]) => [k, read(e)]) : []);

/** Statistiche leggibili da qualunque cosa ci fosse nel salvataggio; non lancia mai. */
export function cleanStats(v) {
  const s = isObj(v) ? v : {}, races = count(s.races), lanRaces = count(s.lanRaces);
  const from = count(s.comeback?.from, 12);
  return {
    races, wins: Math.min(races, count(s.wins)), podiums: Math.min(races, count(s.podiums)), ticks: count(s.ticks, 1e12),
    lanRaces, lanWins: Math.min(lanRaces, count(s.lanWins)), coins: count(s.coins),
    byChar: table(s.byChar, pair), byBody: table(s.byBody, pair), byTrack: table(s.byTrack, (e) => ({ ...pair(e), sum: count(e.sum) })),
    comeback: from > 1 && KEY.test(s.comeback.trackId) ? { from, trackId: s.comeback.trackId } : null,
    duels: Object.fromEntries(Object.entries(table(s.duels, (e) => ({ name: typeof e.name === 'string' ? e.name.slice(0, 12) : '', w: count(e.w), l: count(e.l) }))).slice(-MAX_DUELS)),
    battles: pair(s.battles), knockouts: pair(s.knockouts),
  };
}

const bump = (t, key, won, rank = null) => {
  const e = t[key] || (rank === null ? { n: 0, w: 0 } : { n: 0, w: 0, sum: 0 });
  return { ...t, [key]: { ...e, n: e.n + 1, w: e.w + (won ? 1 : 0), ...(rank === null ? {} : { sum: e.sum + rank }) } };
};

/**
 * Aggiunge la gara della riga `idx`. Contano solo le gare arrivate alla fine e guidate davvero. Tempo e monete contano
 * sempre; gare, vittorie e preferenze solo con almeno un avversario: girare da soli non fa statistica.
 */
export function addToStats(stats, outcome, idx) {
  const row = outcome.rows.find((r) => r.idx === idx);
  if (!outcome.complete || !row || !drove(row)) return stats;
  const s = { ...stats, ticks: stats.ticks + (row.ticks ?? outcome.ticks), coins: stats.coins + row.coins };
  const battle = outcome.mode === MODE.BATTLE;
  if ((!battle && outcome.mode !== MODE.RACE) || outcome.rows.length < 2) return s;

  // Nell'eliminazione chi esce ha comunque giocato la sua gara fino in fondo.
  const played = battle || row.finished || !!outcome.rules?.knockout;
  const mates = outcome.rules?.teams ? outcome.rows.filter((r) => r.team === row.team) : [row];
  // A squadre vince chi sta con il primo classificato.
  const won = mates.some((r) => r.rank === 1) && played;
  s.byChar = bump(s.byChar, row.char, won); s.byBody = bump(s.byBody, row.body, won);
  if (battle) s.battles = { n: s.battles.n + 1, w: s.battles.w + (won ? 1 : 0) };
  else {
    s.races++;
    if (won) s.wins++;
    if (row.rank <= 3 && row.finished && outcome.rows.length > 3) s.podiums++;
    s.byTrack = bump(s.byTrack, outcome.trackId, won, row.rank);
    // Quanti ne aveva davanti all'inizio dell'ultimo giro di una gara vinta.
    if (won && row.rankLastLap > (s.comeback?.from ?? 1)) s.comeback = { from: row.rankLastLap, trackId: outcome.trackId };
    if (outcome.rules?.knockout) s.knockouts = { n: s.knockouts.n + 1, w: s.knockouts.w + (won ? 1 : 0) };
  }

  const people = outcome.rows.filter((r) => r !== row && drove(r));
  if (outcome.kind === 'lan' && people.length && played) { s.lanRaces++; if (won) s.lanWins++; }
  const duels = { ...s.duels };
  for (const o of people) {
    if (!o.tag || o.tag === row.tag || (mates.length > 1 && mates.includes(o))) continue;
    const d = duels[o.tag] || { w: 0, l: 0 };
    delete duels[o.tag];   // chi si è appena sfidato torna in fondo: esce per primo chi non si vede da più tempo
    duels[o.tag] = { name: o.name.slice(0, 12), w: d.w + (row.rank < o.rank ? 1 : 0), l: d.l + (row.rank < o.rank ? 0 : 1) };
  }
  for (const old of Object.keys(duels).slice(0, Math.max(0, Object.keys(duels).length - MAX_DUELS))) delete duels[old];
  s.duels = duels;
  return s;
}

/** Il più usato di una tabella `byChar` o `byBody`: a parità di gare quello con più vittorie. '' se non ce n'è. */
export const favorite = (table) => Object.entries(table).sort(([, a], [, b]) => b.n - a.n || b.w - a.w)[0]?.[0] || '';

/** Piste dalla migliore alla peggiore, per piazzamento medio → [{id, n, w, place}]. */
export const tracksByPlace = (stats) => Object.entries(stats.byTrack).filter(([, e]) => e.n > 0)
  .map(([id, e]) => ({ id, n: e.n, w: e.w, place: e.sum / e.n })).sort((a, b) => a.place - b.place || b.n - a.n);

/** Scontri diretti, prima chi si è sfidato di più → [{tag, name, w, l}]. */
export const rivalries = (stats) => Object.entries(stats.duels).map(([tag, d]) => ({ tag, ...d })).reverse().sort((a, b) => b.w + b.l - a.w - a.l);
