// Come si raccontano i premi del Giro in una riga: [testo intero, testo corto]. Li usa la ricevuta in fondo ai risultati.
import { CHARACTERS, CUPS, GEMS, GIRO_CLASSES, LANDS, RELIC_GRADES, RIVALS, TRACKS } from '../constants.js';
import { articleOf } from '../garage.js';
import { titleName } from '../progress/feats.js';
import { crystalSeconds, eventOf, giroClass } from './events.js';

const nameOf = (list, id) => list.find((e) => e.id === id)?.name || id;
const rival = (id) => nameOf(CHARACTERS, RIVALS.find((r) => r.id === id)?.char);
const landOfTrack = (id) => LANDS.find((l) => CUPS.find((c) => c.id === l.cup).tracks.includes(id));
const TOKEN = { rossa: 'TPK rosso', verde: 'TPK verde', blu: 'TPK blu', viola: 'viola' };

export const giroWords = {
  trofeo: (i) => [`Trofeo di ${nameOf(TRACKS, i.id)}: ${i.n} su ${i.total} nel Mondo ${LANDS.indexOf(landOfTrack(i.id)) + 1}`, `Trofeo ${i.n} su ${i.total}`],
  reliquia: (i) => [`Reliquia ${i.n === 2 ? "d'" : 'di '}${RELIC_GRADES[i.n - 1]}: ${nameOf(TRACKS, i.id)}`, `Reliquia: ${RELIC_GRADES[i.n - 1]}`],
  gettone: (i) => [`Gettone ${TOKEN[i.color]}: ${i.n} su ${i.total}`, `Gettone ${TOKEN[i.color]}`],
  chiave: (i) => [`Hai la chiave di ${rival(i.id)}: ${i.n} su ${i.total}`, `Chiave ${i.n} su ${i.total}`],
  gemma: (i) => [`${nameOf(GEMS, i.id)}: ${i.n} su ${i.total}`, nameOf(GEMS, i.id)],
  articolo: (i) => [`Premio nel Garage: ${articleOf(i.id).name}`, articleOf(i.id).name],
  titolo: (i) => [`Il titolo «${titleName(i.id)}» è tuo`, `Titolo: ${titleName(i.id)}`],
  finale: (i) => [`Hai vinto la rivincita con ${rival(i.id)}!`, `${rival(i.id)} battuto!`],
};

const COUNT = { 3: 'tre', 4: 'quattro' }, MANY = { rossa: 'rossi', verde: 'verdi', blu: 'blu', viola: 'viola' };
/** Sotto a un trofeo appena preso: quanti se ne hanno in quel mondo, e che cosa si apre quando ci sono tutti ('' se ci sono già). */
export const trophyCount = ({ id, n, total }) => `${landOfTrack(id).name}: ${n === 1 ? '1 trofeo' : `${n} trofei`} su ${total}`;
export const trophyGoal = ({ n, total }) => (n < total ? `Con ${total} puoi sfidare il boss` : '');
/** Sotto a una pista appena aperta: è una sola, e si dice quante se ne possono correre adesso in quel mondo. */
export const trackOpened = (id, open) => { const land = landOfTrack(id); return `Nuova pista! ${land.name}: ${open} aperte su ${CUPS.find((c) => c.id === land.cup).tracks.length}`; };
/** Sotto a un gettone appena preso: col primo di un colore si dice a che cosa serve, poi basta il conto. */
export const tokenGoal = ({ n, total, color }) => `${n} su ${total}${n >= total ? ': ci sono tutti!' : n === 1 ? `: con ${COUNT[total]} ${MANY[color]} si apre la Coppa ${nameOf(GEMS, color)}, nel Mondo 1` : ''}`;
/** Dove si prendono gli altri gettoni di quel colore: si dice solo col primo, se no ''. */
export const tokenHint = ({ n, color }) => (n > 1 ? '' : `Gli altri: ${color === 'viola' ? 'fai la Sfida cristalli negli altri mondi' : `cerca «Sfida TPK ${color}» ai portali, anche negli altri mondi`}`);
/** Dal 101% in poi resta il platino: a che punto si è e che cosa dà, in due frasi senza punto. */
export const relicsLeft = (n) => (n < TRACKS.length ? [`Reliquie di platino: ${n} su ${TRACKS.length}`, `Con ${TRACKS.length} vinci una tinta e un titolo`] : ['Hai tutte le reliquie di platino', 'Hai preso tutto']);
const RIVALS_ARE = { facile: 'avversari facili', normale: 'avversari normali', difficile: 'avversari difficili' };
/** Che cosa comporta una cilindrata, sotto alla sua riga. */
export const classText = (cc) => `${cc}cc: ${RIVALS_ARE[giroClass(cc).skill]}`;
/** Che cosa cambia nella prova `id` scendendo di una, a `cc`, per chi la proposta la legge dopo tre sconfitte. */
export function slowerText(cc, id) {
  const { kind, target } = eventOf(id), { skill } = giroClass(cc), from = giroClass(GIRO_CLASSES[GIRO_CLASSES.findIndex((c) => c.cc === cc) + 1].cc);
  const change = kind === 'reliquia' ? 'tempi da battere più alti' : kind === 'cristalli' ? `${crystalSeconds(target, cc)} secondi invece di ${crystalSeconds(target, from.cc)}`
    : ['rivale', 'finale', 'rivincita'].includes(kind) ? 'boss più facile' : skill === from.skill ? `avversari ancora ${RIVALS_ARE[skill].split(' ')[1]}` : RIVALS_ARE[skill];
  return `A ${cc}cc: kart più lenti, ${change}`;
}
