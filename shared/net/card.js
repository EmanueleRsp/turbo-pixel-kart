// Il biglietto da visita: la scheda ridotta che chi è in stanza mostra agli altri. È solo un vanto, non sposta nulla in gara.
// Chi lo riceve ne ricostruisce uno nuovo coi soli campi noti. Contratto: docs/CONTRATTI.md, sezione 17.
import { CARD_CHAR, CHARACTERS, CUPS, GIRO_PRIZES, KARTS, MEDALS, RELIC_GRADES, RELIC_PRIZES, TRACKS } from '../constants.js';
import { GIRO_TITLES, FEATS, RELIC_TITLES } from '../progress/feats.js';
import { medalCount } from '../progress/medals.js';
import { favorite } from '../progress/stats.js';
import { plainLook } from '../look.js';

const CLASSES = 5;                       // coppe vincibili per ogni coppa: tante quante le cilindrate, specchio compreso
const RACES_MAX = 99_999, GIRO_MAX = 101, SCAN = 64;
const PRIZE_KARTS = KARTS.filter((k) => k.unlock);

const count = (v, max) => (Number.isFinite(v) ? Math.min(max, Math.max(0, Math.floor(v))) : 0);
const known = (list, v) => (list.some((e) => e.id === v) ? v : '');
/** Gli elementi di `list` citati in `v`, una volta sola e nell'ordine nostro: di `v` si guardano solo le prime voci. */
const among = (list, v) => { const said = Array.isArray(v) ? v.slice(0, SCAN) : []; return list.filter((e) => said.includes(e.id)).map((e) => e.id); };
/** Una quantità per ogni gradino, che in tutto non può superare `max`. */
function steps(v, n, max) {
  let left = max;
  return Array.from({ length: n }, (_, i) => { const got = count(Array.isArray(v) ? v[i] : 0, left); left -= got; return got; });
}

/**
 * Una scheda da qualunque cosa sia arrivata: non lancia mai, non copia nulla che non conosca e toglie ciò che si contraddice
 * (più vittorie che gare, un titolo senza la sua impresa, il suo premio d'onore o le sue reliquie). Chi è onesto la ritrova identica. null se non è nemmeno un oggetto.
 */
export function cleanCard(v) {
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return null;
  const races = count(v.races, RACES_MAX), lanRaces = count(v.lanRaces, races), wins = count(v.wins, races), lanWins = count(v.lanWins, Math.min(lanRaces, wins)), feats = among(FEATS, v.feats), honors = among(GIRO_PRIZES, v.honors), relics = count(v.relics, RELIC_GRADES.length);
  return {
    title: feats.includes(v.title) || GIRO_TITLES.some((t) => t.id === v.title && honors.includes(t.honor)) || RELIC_TITLES.some((t) => t.id === v.title && relics >= t.grade) ? v.title : '', races, wins, lanRaces, lanWins,
    cups: steps(v.cups, 3, CUPS.length * CLASSES), medals: steps(v.medals, MEDALS.length, TRACKS.length),
    feats, karts: among(PRIZE_KARTS, v.karts), giro: count(v.giro, GIRO_MAX), honors, relics, [CARD_CHAR]: known(CHARACTERS, v[CARD_CHAR]), body: known(KARTS, v.body),
  };
}

/**
 * L'aspetto che una scheda giustifica: le tinte delle corone e delle reliquie restano solo a chi le ha, gli altri tornano ai colori del pilota.
 * Senza scheda (un ospite, o una che non è ancora arrivata) quelle tinte non si vedono.
 */
export function earnedLook(look, card) {
  const gives = ({ prize }) => prize?.kind === 'paint' && prize.id === look.paint, honor = GIRO_PRIZES.find(gives), relic = RELIC_PRIZES.find(gives);
  return (honor && !card?.honors.includes(honor.id)) || (relic && !(card?.relics >= relic.grade)) ? { ...look, paint: plainLook('paint') } : look;
}

/** La scheda di un account. `giro`, `karts`, `honors` e `relics` li dice chi conosce la campagna: percentuale, kart vinti, premi d'onore (`honorsOf`) e il grado che hanno tutte le reliquie. */
export function cardOf(account, { giro = 0, karts = [], honors = [], relics = 0 } = {}) {
  const { stats } = account, cups = [1, 2, 3].map((rank) => Object.values(account.trophies).filter((t) => t.rank === rank).length);
  return cleanCard({
    title: account.title, races: stats.races, wins: stats.wins, lanRaces: stats.lanRaces, lanWins: stats.lanWins, cups, medals: medalCount(account.medals),
    feats: Object.keys(account.feats), karts, giro, honors, relics, [CARD_CHAR]: favorite(stats.byChar), body: favorite(stats.byBody),
  });
}
