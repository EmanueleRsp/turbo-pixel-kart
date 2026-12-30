// I dodici obiettivi (nel codice «imprese»): ognuna si fa in una volta, per bravura, e dà un titolo da portare accanto al nome. Funzioni pure.
// Contratto: docs/CONTRATTI.md, sezione 18.
import { NIGHT_ID } from '../night.js';
import { GIRO_PRIZES, MODE, POINTS, RELIC_PRIZES, SHINY, TRACKS } from '../constants.js';
import { honorsOf, relicsGrade } from '../giro/rules.js';
import { drove, strongFoes } from './tally.js';

/** Che cosa si intende per «gara valida» nei testi: la stessa asticella delle caselle shiny. */
export const REAL_RACE = `Gara valida: ${SHINY.cc}cc o più, almeno ${SHINY.laps} giri e ${SHINY.foes} avversari difficili. Ogni persona conta come un avversario difficile.`;
const real = (o, row) => o.mode === MODE.RACE && !o.rules && o.cc >= SHINY.cc && o.laps >= SHINY.laps && row.finished && strongFoes(o, row, SHINY.skill) >= SHINY.foes;
const won = (o, row) => row.rank === 1 && real(o, row);
const SPARKS = 6, FROM = 6, TARGETS = 5, MATES = 3, BIG = ['150', '200', 'specchio'], GOLD = 3;

/** `lan`: si può fare anche giocando solo in LAN. `name` è il titolo. `test(account, outcome, row)`: l'account è già aggiornato con questa gara. */
export const FEATS = Object.freeze([
  { id: 'equilibrista', name: 'Equilibrista', lan: true, text: 'Vinci una gara valida sull\'Autostrada Stellare senza mai cadere.', test: (a, o, r) => won(o, r) && o.trackId === 'stelle' && !r.falls },
  { id: 'pacifista', name: 'Purista', lan: true, text: 'Vinci una gara valida con gli oggetti accesi, senza usarne nessuno.', test: (a, o, r) => won(o, r) && o.items && !r.itemsUsed },
  { id: 'capofila', name: 'Capofila', lan: true, text: 'Vinci una gara valida restando in testa dalla fine del primo giro.', test: (a, o, r) => won(o, r) && r.worstRank === 1 },
  { id: 'rimonta', name: 'Mai domo', lan: true, text: `Vinci una gara valida risalendo dal ${FROM}° posto o peggio, dal secondo giro in poi.`, test: (a, o, r) => won(o, r) && r.worstRank >= FROM },
  { id: 'fulmine', name: 'Fulmine', lan: true, text: 'Vinci una gara valida a 200cc.', test: (a, o, r) => won(o, r) && o.cc === 200 },
  { id: 'scintilla', name: 'Funambolo', lan: true, text: `Arriva alle scintille viola ${SPARKS} volte in una gara di tre giri.`, test: (a, o, r) => o.mode === MODE.RACE && r.finished && o.laps <= 3 && r.drifts?.[2] >= SPARKS },
  { id: 'enplein', name: 'En plein', lan: true, text: 'Vinci una coppa a 150cc o più arrivando primo in tutte le gare.', test: (a, o, r) => cupSwept(o, r) || BIG.some((cls) => Object.entries(a.trophies).some(([id, t]) => id.endsWith(`:${cls}`) && t.rank === 1 && t.stars === GOLD)) },
  { id: 'flagello', name: 'Flagello', lan: true, text: `In una battaglia colpisci almeno ${TARGETS} avversari diversi.`, test: (a, o, r) => o.mode === MODE.BATTLE && o.rows.filter((e) => e !== r && e.hitsBy?.[r.idx] > 0 && (e.team === null || e.team !== r.team)).length >= TARGETS },
  { id: 'padrone', name: 'Re della sala', lan: true, text: `In LAN, vinci una gara con almeno altre ${MATES} persone in pista.`, test: (a, o, r) => o.kind === 'lan' && o.mode === MODE.RACE && r.rank === 1 && r.finished && o.rows.filter((e) => e !== r && drove(e)).length >= MATES },
  { id: 'allievo', name: 'Allievo d\'oro', lan: false, text: 'Batti il maestro su una pista, nella prova a tempo a 150cc.', test: (a) => TRACKS.some((t) => a.medals[t.id] >= 4) },
  { id: 'cronometro', name: 'Cronometro', lan: false, text: 'Prendi l\'oro, o meglio, su tutte le piste della prova a tempo a 150cc.', test: (a) => TRACKS.every((t) => a.medals[t.id] >= 3) },
  { id: 'campione', name: 'Giramondo', lan: false, text: 'Batti il boss finale dell\'Avventura.', test: (a) => a.giro?.final >= 1 },
].map(Object.freeze));

/** Coppa vinta a punteggio pieno. In LAN non dà trofeo, ma l'impresa vale lo stesso, se gli avversari erano veri fino all'ultima gara. */
function cupSwept(o, row) {
  const c = o.context?.cup;
  return !!c?.last && c.id !== NIGHT_ID && BIG.includes(c.cls) && row.cup?.place === 1 && row.cup.points === POINTS[0] * c.race && won(o, row);
}

const BY_ID = new Map(FEATS.map((f) => [f.id, f]));
export const featOf = (id) => BY_ID.get(id) || null;
/** Il titolo da scrivere accanto a un nome, o ''. */
export const titleName = (id) => (BY_ID.get(id) ?? [...GIRO_TITLES, ...RELIC_TITLES].find((t) => t.id === id))?.name || '';
export const featsDone = (account) => FEATS.filter((f) => account.feats[f.id]);
/** Quelli che dà l'Avventura, oltre a quelli delle imprese: {id, name, honor}. */
export const GIRO_TITLES = Object.freeze(GIRO_PRIZES.filter((p) => p.title).map((p) => Object.freeze({ ...p.title, honor: p.id })));
/** Quelli che danno le dodici reliquie: {id, name, grade}, col grado che devono avere tutte. */
export const RELIC_TITLES = Object.freeze(RELIC_PRIZES.filter((p) => p.title).map((p) => Object.freeze({ ...p.title, grade: p.grade })));
/** Tutti i titoli che un account può portare: [{id, name}]. */
export const titlesOf = (account) => { const honors = honorsOf(account.giro), relics = relicsGrade(account.giro); return [...featsDone(account), ...GIRO_TITLES.filter((t) => honors.includes(t.honor)), ...RELIC_TITLES.filter((t) => relics >= t.grade)]; };

/** Imprese che la riga `idx` ha appena compiuto e che l'account non aveva → [id]. */
export function newFeats(account, outcome, idx) {
  const row = outcome.rows.find((r) => r.idx === idx);
  if (!row || !outcome.complete || !drove(row)) return [];
  return FEATS.filter((f) => !account.feats[f.id] && f.test(account, outcome, row)).map((f) => f.id);
}
