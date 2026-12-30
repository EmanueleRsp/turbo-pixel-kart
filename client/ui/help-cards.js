// Che cosa spiega il «?» di ogni schermata: poche schede, solo ciò che lì non si vede già. Una schermata dice il suo argomento a
// chrome.header({help}); senza schede il «?» non compare. Le schede di un gioco solo stanno in howto-own.js.
// Nel testo valgono i comandi tra graffe di keys-text.js. Contratto: docs/CONTRATTI.md, «Il manuale e i «?»».
import { GONE_TICKS } from '/shared/sim/retire.js';
import { BATTLE, CUPS, GIRO_OPEN, KNOCKOUT_PER_LAP, MAX_COINS, MEDAL_CC, POINTS, STATE_WARN, TEAMS, TICK, TRACKS } from '/shared/constants.js';
import { NIGHT } from '/shared/night.js';
import { STAR_LOSS } from '/shared/progress/cups.js';
import { cupSkill, SKILLS } from '../game/setup.js';
import { HELP_OWN } from './howto-own.js';

const skillOf = (cc) => SKILLS.find((s) => s.id === cupSkill(cc)).name;
const full = POINTS[0] * CUPS[0].tracks.length;

/** Le schede delle regole: le usano la schermata delle regole e la stanza in LAN. */
const RULES = {
  battle: [
    { figure: 'battaglia', title: 'Vince chi fa più punti', text: `Ogni colpo a segno vale un punto. La battaglia dura ${BATTLE.seconds / 60} minuti. A pari punti vince chi ha più palloncini.` },
    { figure: 'oggetti:stella,peperone,molla', title: 'I palloncini', text: `Ne hai ${BATTLE.balloons} e ne perdi uno a colpo. Senza sei fuori, ma i tuoi punti restano. Questi oggetti li rubano agli altri.` },
  ],
  teams: [
    { figure: 'squadre', title: 'Contano i punti di squadra', text: `Vince la squadra che ne somma di più. ${TEAMS[0].name} ha il simbolo del cerchio, ${TEAMS[1].name} quello del rombo.` },
    { figure: 'battaglia', title: 'I compagni sono al sicuro', text: `I tuoi oggetti non li colpiscono. Ogni colpo a un avversario vale un punto e gli toglie uno dei suoi ${BATTLE.balloons} palloncini.` },
  ],
  knockout: [
    { figure: 'eliminazione', title: 'Fuori gli ultimi due', text: `A ogni giro escono gli ultimi ${KNOCKOUT_PER_LAP} a tagliare il traguardo. Vince chi resta. I giri dipendono da quanti siete.` },
    { figure: 'rischio', title: '«Salvo» o «A rischio»', text: `In gara leggi sempre se adesso usciresti. La barra è il giro dell'ultimo che si salva: quando è piena, chi è dietro di lui è fuori.` },
  ],
  night: [
    { figure: 'serata', title: `${NIGHT.length} prove, una classifica`, text: `Vince chi ha più punti alla fine. Le piste sono a sorpresa e per l'ultima prova le squadre si fanno in base alla classifica.` },
    { figure: 'coppa', title: 'I punti di ogni prova', text: `${POINTS.slice(0, 3).join(', ')} ai primi tre, poi sempre meno fino all'ultimo. Il torneo non dà trofei.` },
  ],
  race: [
    { figure: 'gara', title: 'Vince chi arriva primo', text: 'Imposta il numero di avversari, il livello della CPU, i giri e gli oggetti.' },
    { figure: 'monete', title: 'Oggetti e monete', text: `Con gli oggetti accesi, a ${MAX_COINS} monete l'oggetto è potenziato, a meno che non sia spento nelle Opzioni. Senza oggetti restano le monete, che danno velocità.` },
  ],
};
const CHANGES = { figure: 'giri:crinale', title: 'La pista cambia', text: `Succede quando il primo comincia il secondo giro e il terzo. ${STATE_WARN / TICK} secondi prima il tratto lampeggia sulla mappa; dopo, i cartelli con la freccia indicano dove passare.` };
const STATS = [
  { figure: 'barre', title: 'Le barre si sommano', text: 'Ogni barra somma le statistiche del pilota e quelle del kart. Nessuna combinazione è la migliore: scegli quella adatta al tuo stile di guida.' },
  { figure: 'barre:accel', title: 'Velocità, Scatto, Peso', text: 'Velocità: più punta sul dritto. Scatto: riparti prima e i turbo delle derapate durano di più. Peso: sposti gli altri e ti riprendi prima dai colpi.' },
  { figure: 'barre:handling', title: 'Sterzo e Tenuta', text: 'Sterzo: giri più stretto e le scintille cambiano colore prima. Tenuta: scivoli meno e l\'erba ti rallenta meno.' },
];

/** {argomento: (app) => schede}. */
const HELP = {
  class: ({ flow }) => (flow.arena ? [
    { figure: 'cilindrate', title: 'La cilindrata è la velocità', text: 'Più è alta, più tutti i kart vanno forte. Arena e oggetti restano gli stessi.' },
    { figure: 'bravura:solo', title: 'Il livello della CPU', text: `Lo scegli dopo l'arena, insieme al numero di avversari: ${SKILLS.map((s) => s.name).join(', ')}.` },
  ] : [
    { figure: 'cilindrate', title: 'La cilindrata è la velocità', text: 'Più è alta, più tutti i kart vanno forte. Piste e oggetti restano gli stessi. Trofei e tempi si salvano a parte per ognuna.' },
    ...(flow.mode === 'gp' ? [{ figure: 'bravura', title: 'Il livello della CPU', text: `Nel Gran Premio a 50cc è ${skillOf('50')}, a 100cc ${skillOf('100')}, dalle altre in su ${skillOf('150')}. Nelle altre modalità lo scegli tu.` }] : []),
    { figure: 'specchio', title: 'Specchio', text: 'Si corre a 150cc, ma destra e sinistra sono scambiate: le curve che conosci girano dall\'altra parte.' },
  ]),
  driver: () => STATS,
  track: ({ flow }) => (flow.arena ? RULES[flow.mode] : [
    CHANGES,
    ...(flow.mode === 'trial' ? [
      { figure: 'prova', title: 'Prova a tempo', text: `Corri da solo per ${TRACKS[0].laps} giri, senza cubi oggetto. Parti con un Triplo peperoncino: scegli tu dove usarlo.` },
      ...(GIRO_OPEN ? [{ figure: 'medaglie', title: 'Le quattro medaglie', text: `Si vincono a ${MEDAL_CC}cc, stando sotto ai tempi scritti accanto alla pianta. La più difficile è quella del maestro.` }] : []),
    ] : [{ figure: 'prova', title: 'Il tuo record', text: 'Sotto alla pianta ci sono la tua gara e il tuo giro più veloci in Prova a tempo, con questa cilindrata.' }]),
  ]),
  cup: () => [
    { figure: 'coppa', title: `${CUPS[0].tracks.length} gare, un trofeo`, text: `${POINTS.slice(0, 3).join(', ')} punti ai primi tre, poi sempre meno fino all'ultimo. Alla fine i primi tre vincono oro, argento e bronzo.` },
    { figure: 'stelle', title: 'Le stelle dell\'oro', text: `Chi vince la coppa prende anche delle stelle: una con ${full - STAR_LOSS[2]} punti, due con ${full - STAR_LOSS[1]}, tre con ${full}, cioè vincendo tutte le gare.` },
    CHANGES,
  ],
  rules: ({ flow }) => RULES[flow.mode] ?? RULES.race,
  records: () => [
    { figure: 'stelle', title: 'I trofei', text: `Per ogni coppa e cilindrata resta il migliore. Con l'oro arrivano le stelle: tre se hai vinto tutte e ${CUPS[0].tracks.length} le gare.` },
    { figure: 'prova', title: 'I tempi', text: 'Si segnano solo in Prova a tempo: «Gara» è la corsa intera, «Giro» il giro più veloce. Ogni cilindrata ha i suoi.' },
  ],
  room: () => [
    { figure: 'rete', title: 'Unirsi a una lobby', text: 'In «Partita in LAN» trovi le lobby aperte nella tua rete: «Unisciti» entra subito, «Richiedi» aspetta la risposta dell\'host. Da «Invita» mandi un invito o il link; dal telefono si inquadra il codice.' },
    { figure: 'rete', title: 'Giocare dal link', text: 'Se giochi dal link, i progressi restano in questo browser. Per farli contare sul tuo profilo, entra dal gioco sul tuo computer.' },
    { figure: 'stanza', title: 'L\'host', text: 'L\'host sceglie la gara, dà il via e stabilisce chi può entrare. Dalla scheda di un giocatore può nominarlo host o espellerlo. «Kart in gara» riempie i posti vuoti con la CPU.' },
    { figure: 'voce', title: 'Chat vocale', text: 'V o VIEW accendono il microfono: in gara senti chi ti è vicino, e i compagni di squadra ovunque. Accanto al nome vedi chi puoi sentire: più onde, più forte; verde se parla. Lo silenzi dalla sua scheda.' },
    { figure: 'gara', title: 'La pausa non ferma nessuno', text: `In LAN la gara va avanti anche col menu aperto. Chi si disconnette resta fermo in pista: ha ${GONE_TICKS / TICK} secondi per rientrare, poi è fuori, ultimo e senza punti. Qui le coppe non danno trofei.` },
  ],
  profile: () => STATS,
};

/** Le schede di un argomento, o una lista vuota. */
export const helpCards = (topic, app) => (HELP_OWN[topic] ?? HELP[topic])?.(app) ?? [];
export const HELP_TOPICS = Object.freeze([...new Set([...Object.keys(HELP), ...Object.keys(HELP_OWN)])]);
