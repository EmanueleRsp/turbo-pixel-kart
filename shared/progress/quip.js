// La targhetta spiritosa dell'arrivo: una battuta per ogni persona, scelta da ciò che è successo davvero nella sua gara.
// Legge l'esito (docs/CONTRATTI.md, sezione 11) e non premia nulla. Stesso esito, stessa targhetta, su ogni computer.
import { MODE, TICK } from '../constants.js';
import { hashCode } from '../hash.js';

const secs = (ticks) => (Math.abs(ticks) / TICK).toFixed(2).replace('.', ',');
const sum = (a) => a.reduce((x, y) => x + y, 0);
/** Tempo al traguardo dal via, anche per chi passa dopo la bandiera; null se non ci è arrivato. */
const timeOf = (o, r) => r.ticks ?? (r.late === null ? null : o.ticks + r.late);

/**
 * Le battute, ognuna col suo peso (0 = non c'entra) e la sua frase. Vince la più pesante che si applica: prima ciò che capita di rado.
 * `c`: {o, r, rows, n, gap(posto) → tick da quel posto, foe: chi l'ha colpito di più}.
 */
const RACE = [
  { id: 'pelo', title: 'Per un pelo', w: ({ r, gap }) => (r.rank === 1 && gap(2) < 6 ? 100 : 0), say: ({ gap }) => (gap(2) < 1 ? 'Vittoria per un soffio' : `Vittoria per ${secs(gap(2))} secondi`) },
  { id: 'beffa', title: 'Che beffa', w: ({ r, gap }) => (r.rank > 1 && gap(r.rank - 1) < 6 ? 95 : 0), say: ({ r, gap }) => (gap(r.rank - 1) < 1 ? 'Un posto perso per un soffio' : `Un posto perso per ${secs(gap(r.rank - 1))} secondi`) },
  { id: 'sfuggita', title: 'Sul più bello', w: ({ r }) => (r.rankLastLap === 1 && r.rank > 1 ? 80 + r.rank : 0), say: ({ r }) => `In testa all'ultimo giro, ${r.rank}° al traguardo` },
  { id: 'uscita', title: 'Gita breve', w: ({ r, n }) => (r.out === 1 && n > 3 ? 76 : 0), say: () => 'Eliminato già al primo giro' },
  { id: 'rimonta', title: 'Dal fondo', w: ({ r }) => (r.worstRank - r.rank >= 6 ? 70 + r.worstRank - r.rank : 0), say: ({ r }) => `${r.worstRank === 8 || r.worstRank === 11 ? 'Dall\'' : 'Dal '}${r.worstRank}° al ${r.rank}° posto` },
  { id: 'mirino', title: 'Preso di mira', w: ({ r, foe }) => (foe && foe.n >= 3 && foe.n * 2 > r.hitsTaken ? 72 + foe.n : 0), say: ({ foe }) => `${foe.name}: ${foe.n} colpi, tutti a te` },
  { id: 'calamita', title: 'Calamita', w: ({ r }) => (r.hitsTaken >= 7 ? 60 + r.hitsTaken : 0), say: ({ r }) => `${r.hitsTaken} colpi presi: li attiri tutti tu` },
  { id: 'mira', title: 'Mira infallibile', w: ({ hits }) => (hits >= 4 ? 62 + hits : 0), say: ({ hits }) => `${hits} colpi a segno` },
  { id: 'tuffi', title: 'Fuori programma', w: ({ r }) => (r.falls >= 3 ? 64 + r.falls : 0), say: ({ r }) => `${r.falls} voli fuori pista` },
  { id: 'fuga', title: 'In fuga', w: ({ r }) => (r.rank === 1 && r.worstRank === 1 && r.laps.length > 1 ? 58 : 0), say: () => 'In testa dal primo giro alla fine' },
  { id: 'intatto', title: 'Intoccabile', w: ({ o, r, n }) => (o.items && n > 4 && !r.hitsTaken && !r.falls ? 56 : 0), say: () => 'Nessun colpo, nessuna caduta' },
  { id: 'orologio', title: 'Orologio', w: ({ r }) => (r.laps.length > 2 && Math.max(...r.laps.slice(1)) - Math.min(...r.laps.slice(1)) < 12 ? 54 : 0), say: () => 'Dopo il primo, giri quasi identici' },
  { id: 'gomme', title: 'Gomme fumanti', w: ({ r }) => (r.drifts[2] >= 8 ? 50 + Math.min(8, r.drifts[2] - 8) : 0), say: ({ r }) => `${r.drifts[2]} derapate fino alla scintilla viola` },
  { id: 'dritto', title: 'Tutto dritto', w: ({ r }) => (r.laps.length > 1 && !sum(r.drifts) ? 48 : 0), say: () => 'Nemmeno un miniturbo in tutta la gara' },
  { id: 'salvadanaio', title: 'Salvadanaio', w: ({ r }) => (r.coins >= 30 ? 44 + Math.min(8, r.coins - 30) : 0), say: ({ r }) => `${r.coins} monete raccolte per strada` },
  { id: 'pacifista', title: 'Pacifista', w: ({ o, r }) => (o.items && r.laps.length > 1 && !r.itemsUsed ? 46 : 0), say: () => 'Non hai usato nessun oggetto' },
  { id: 'tasche', title: 'Tasche vuote', w: ({ r }) => (r.laps.length > 1 && !r.coins ? 42 : 0), say: () => 'Neanche una moneta' },
  { id: 'panorama', title: 'Gita panoramica', w: ({ r, n }) => (r.rank === n && n > 2 ? 40 : 0), say: () => 'Ultimo, ma li hai visti correre tutti' },
  { id: 'legno', title: 'Medaglia di legno', w: ({ r, n }) => (r.rank === 4 && n > 5 ? 34 : 0), say: () => 'Quarto, a un posto dal podio' },
  { id: 'vittoria', title: 'Tutto facile', w: ({ r }) => (r.rank === 1 ? 20 : 0), say: () => 'E adesso il giro d\'onore' },
  { id: 'podio', title: 'Sorriso da podio', w: ({ r, n }) => (r.rank < 4 && n > 3 ? 18 : 0), say: ({ r }) => `${r.rank}° posto: è pur sempre un podio` },
  { id: 'mezzo', title: 'Nel gruppo', w: () => 10, say: ({ r, n }) => `${r.rank}° su ${n}, sempre in compagnia` },
];
const BATTLE = [
  { id: 'spilli', title: 'Mani di spillo', w: ({ r }) => (r.score >= 5 ? 60 + r.score : 0), say: ({ r }) => `${r.score} palloncini scoppiati` },
  { id: 'mirino', title: 'Preso di mira', w: ({ r, foe }) => (foe && foe.n >= 2 && r.rank > 1 ? 50 + foe.n : 0), say: ({ foe }) => `${foe.name}: ${foe.n} colpi, tutti a te` },
  { id: 'vittoria', title: 'Ultima parola', w: ({ r }) => (r.rank === 1 ? 45 : 0), say: () => 'Primo posto in battaglia' },
  { id: 'panorama', title: 'Bersaglio facile', w: ({ r, n }) => (r.rank === n && n > 2 ? 40 : 0), say: () => 'Ultimo posto: andrà meglio la prossima' },
  { id: 'intatto', title: 'Anguilla', w: ({ r }) => (!r.hitsTaken ? 38 : 0), say: () => 'Nessuno ti ha mai preso' },
  { id: 'pacifista', title: 'Pacifista', w: ({ r }) => (!r.score ? 30 : 0), say: () => 'Zero palloncini: li preferisci interi' },
  { id: 'mezzo', title: 'Nella mischia', w: () => 10, say: ({ r }) => `${r.rank}° posto, qualche ammaccatura` },
];

/** → {id, title, text} per la riga `idx`, o null se non c'è nulla da dire (prova a tempo, gara guidata dal computer). */
export function quipFor(outcome, idx) {
  const r = outcome.rows.find((e) => e.idx === idx), { rows } = outcome;
  if (!r || r.bot || rows.length < 2 || outcome.mode === MODE.TRIAL || !outcome.complete) return null;
  const battle = outcome.mode === MODE.BATTLE, mine = battle ? null : timeOf(outcome, r);
  // Chi non è arrivato non ha niente da raccontare, a meno che non l'abbiano eliminato.
  if (!battle && mine === null && !r.out) return null;
  const gap = (rank) => { const o = rows.find((e) => e.rank === rank), t = o ? timeOf(outcome, o) : null; return t === null || mine === null ? Infinity : Math.abs(t - mine); };
  const [who, n] = Object.entries(r.hitsBy).sort((a, b) => b[1] - a[1] || a[0] - b[0])[0] || [];
  const c = { o: outcome, r, rows, n: rows.length, gap, foe: n ? { n, name: rows.find((e) => e.idx === +who)?.name || '' } : null, hits: sum(rows.map((e) => (e.idx === idx ? 0 : e.hitsBy[idx] || 0))) };
  // A parità di peso decide l'esito, non il caso: due computer mostrano la stessa cosa.
  const best = (battle ? BATTLE : RACE).map((q) => ({ q, w: q.w(c) })).filter((e) => e.w > 0).sort((a, b) => b.w - a.w || (hashCode(outcome.id + a.q.id) < hashCode(outcome.id + b.q.id) ? -1 : 1))[0]?.q;
  return best ? { id: best.id, title: best.title, text: best.say(c) } : null;
}
export const QUIP_IDS = [...new Set([...RACE, ...BATTLE].map((q) => q.id))];
