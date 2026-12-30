// Ciò che il manuale e i «?» dicono dell'Avventura, del Garage e del Profilo. Contratto: docs/CONTRATTI.md, «Il manuale e i «?»».
import { CRYSTALS, CUPS, FINAL_NAME, FINAL_RIVAL, GEMS, GIRO_OPEN, GIRO_PRIZES, LANDS, MEDAL_CC, RELIC, RELIC_GRADES, RIVALS, SHINY, TICK, TRACKS } from '/shared/constants.js';
import { TROPHY_NEED } from '/shared/giro/events.js';
import { MODES_PARTS } from './howto-text.js';
import { GARAGE_KINDS, PILOT } from './words-own.js';

const races = CUPS[0].tracks.length, free = TROPHY_NEED.filter((n) => !n).length, tpk = GEMS[0].need;
const TITLE = GIRO_PRIZES.find((p) => p.title).title.name;
const den = RIVALS.find((r) => r.id === FINAL_RIVAL).den.toLowerCase(), pilot = PILOT.toLowerCase();

/** L'Avventura, una voce per cosa: che cosa si fa, come va, che cosa si vince. Le parti si chiamano come quelle delle modalità. */
const GIRO = [
  { id: 'storia', name: 'La storia', figure: 'storia', win: `Vinci le ${races} gare di un mondo e sfidi il suo boss. La sua chiave apre il mondo dopo.`,
    how: `I mondi sono ${LANDS.length}. Con tutte le chiavi si apre il ${den} di ${FINAL_NAME}, nel Mondo 1.`, note: 'Ogni boss ti dà il suo kart. Vinci tutte le prove e hai la tinta «Cangiante».' },
  { id: 'portali', name: 'I portali', figure: 'portale', win: 'Fermati davanti a un portale finché l\'anello di luce è pieno, oppure guidaci dentro.', winName: 'Si entra',
    how: `Le prime ${free} piste di ogni mondo sono aperte da subito. La terza si apre con ${TROPHY_NEED[2]} trofeo di quel mondo, la quarta con ${TROPHY_NEED[3]}.`,
    note: 'Il «!» segna le prove nuove, il cerchio vuoto ciò che ti resta da fare.' },
  { id: 'reliquie', name: 'Corsa reliquia', figure: 'premio:reliquia', win: `Tre giri da solo contro il tempo. I gradi sono ${RELIC_GRADES.join(', ')}.`,
    how: `Le casse fermano il cronometro per ${RELIC.freeze.slice(0, 2).join(', ')} o ${RELIC.freeze.at(-1)} secondi. Se le rompi tutte togli altri ${RELIC.allBonus / TICK} secondi.`, note: `Si apre dopo il boss di quel mondo. Con ${TRACKS.length} reliquie si apre la rivincita con ${FINAL_NAME}: vincila e hai il titolo «${TITLE}».` },
  { id: 'tpk', name: 'Sfida TPK', figure: 'premio:gettone', win: 'Prendi le lettere T, P e K sparse sulla pista e arriva primo: servono tutte e due le cose.',
    how: 'Di solito stanno vicino ai bordi della strada. Hai tre giri: puoi prenderne una per giro.', note: `Vinci un gettone rosso, verde o blu. Con ${tpk} dello stesso colore si apre una Coppa Gemma.` },
  { id: 'cristalli', name: 'Sfida cristalli', figure: 'premio:cristalli', win: `Raccogli ${CRYSTALS} cristalli in un'arena prima che finisca il tempo.`,
    how: 'I cristalli stanno sempre negli stessi posti: impara il giro. Quelli in aria si prendono saltando dalle rampe.', note: 'Vinci un gettone viola. Con uno per mondo si apre la Coppa Gemma viola.' },
  { id: 'gemme', name: 'Coppa Gemma', figure: 'premio:gemma', win: `${races} gare di fila: alla fine devi essere primo in classifica.`,
    how: 'I portali delle coppe sono nel Mondo 1, uno per colore.', note: 'Dà una gemma e un premio che nel Garage non si compra.' },
  { id: 'cilindrata', name: 'Cilindrata', figure: 'cilindrate', win: 'Quando vuoi, dalla prima schermata o dalla pausa.', winName: 'Si cambia',
    how: 'Vale in tutti i mondi: 50cc avversari facili, 100cc normali, 150cc e 200cc difficili.', note: 'Una vittoria vale uguale a ogni cilindrata.' },
];

/** La scheda in più del manuale, dopo «Modalità»: [{id, name, parts, entries}], come PAGES di howto.js. */
export const GIRO_PAGES = GIRO_OPEN ? [{ id: 'giro', name: 'Avventura', parts: MODES_PARTS, entries: GIRO }] : [];
/** Schede del «?»: {argomento: (app) => [{figure, title, text}]}. */
export const GIRO_HELP = {
  giro: () => [
    { figure: 'storia', title: 'Come si va avanti', text: `Vinci le ${races} gare di un mondo e sfidi il boss. La sua chiave apre il mondo dopo. Con ${LANDS.length} chiavi affronti ${FINAL_NAME}.` },
    { figure: 'portale', title: 'I portali', text: `Fermati davanti, o guidaci dentro. Le prime ${free} piste di un mondo sono aperte, le altre si aprono coi trofei che vinci lì.` },
    { figure: 'cilindrate', title: 'La cilindrata', text: 'Più è alta, più i kart vanno forte. A 50cc gli avversari sono facili, a 100cc normali, a 150cc e 200cc difficili. I premi sono gli stessi.' },
  ],
  prove: () => [
    { figure: 'storia', title: 'Trofei e boss', text: `Il trofeo va a chi arriva primo. Con ${races} trofei dello stesso mondo puoi sfidare il suo boss.` },
    { figure: 'premio:reliquia,gettone,cristalli', title: 'Le prove dopo il boss', text: 'Reliquie contro il tempo, gettoni con le lettere T, P e K, cristalli nelle arene. Non servono per finire la storia.' },
    { figure: 'premio:gemma', title: 'Le Coppe Gemma', text: `Si aprono nel Mondo 1 con ${tpk} gettoni TPK dello stesso colore, o con uno viola per mondo. Danno premi che non si comprano.` },
  ],
  garage: () => [
    { figure: 'garage', title: 'Solo aspetto', text: `${GARAGE_KINDS} non cambiano come va il kart. Provi tutto addosso prima di pagare.` },
    { figure: 'monete', title: 'Le monete', text: 'Guadagni quelle che raccogli in pista e un premio per il posto in classifica. Coppe e Avventura ne danno altre, una volta sola.' },
    { figure: 'rarita', title: 'Rarità e shiny', text: `Le rarità si comprano in ordine, per ogni ${pilot}. Lo shiny no: vinci con quel ${pilot} su tutte e ${TRACKS.length} le piste: ${SHINY.cc}cc o più, almeno ${SHINY.laps} giri e ${SHINY.foes} avversari Difficili.` },
  ],
  passport: () => [
    { figure: 'passaporto', title: 'Il tuo profilo', text: 'Vittorie, medaglie, premi e obiettivi di questo account. In LAN gli altri lo vedono se aprono il tuo nome.' },
    { figure: 'medaglie', title: 'Le medaglie', text: `Si vincono in Prova a tempo, a ${MEDAL_CC}cc: quattro per pista, con tempi sempre più difficili.` },
    { figure: 'passaporto', title: 'Obiettivi e titoli', text: 'Ogni obiettivo raggiunto ti dà un titolo. Scegli tu quale mostrare accanto al nome.' },
  ],
};
