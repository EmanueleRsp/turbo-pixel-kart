// Che cosa dice «Impara a guidare»: un titolo, il gesto, al massimo due frasi. La logica sta in shared/sim/school/lessons.js; i numeri vengono da lì.
import { DRIFT_LEVELS, MAX_COINS } from '/shared/constants.js';
import { COINS_WANTED, START_CALL } from '/shared/sim/school/lessons.js';

export const SCHOOL_NAME = 'Impara a guidare';
const TIMES = { 2: 'il doppio', 3: 'il triplo', 4: 'quattro volte' }, [blue, , violet] = DRIFT_LEVELS;
const COINS = `Ogni moneta ti rende un po' più veloce, fino a ${MAX_COINS}.`;
const longer = TIMES[Math.round(violet.boost / blue.boost)] ?? 'di più';

/** Una derapata che si spegne da sola prima delle scintille chieste. */
const LOST = { gas: 'Hai smesso di accelerare e la derapata si è spenta', spenta: 'La derapata si è spenta: tieni il kart sulla strada' };

/** Per ogni lezione: `title`; `learned`, la riga del riepilogo; `verb`, che cosa si fa coi tasti disegnati; `lines(name)`, dove `name(azione)` è il comando tra graffe, che keys-text.js disegna come tastino (`steer`: i tasti per sterzare, a parole); `why`, che cosa dire se non riesce. */
export const LESSON_TEXT = {
  guida: { title: 'Accelera e sterza', learned: 'Accelerare e sterzare', verb: 'tieni premuto', touchTitle: 'Sterza', touchVerb: 'trascina il pollice',
    lines: (name) => [`Sterza con ${name('steer')}: raccogli ${COINS_WANTED} monete lungo la strada.`, COINS], touchLines: [`Il kart accelera da solo: raccogli ${COINS_WANTED} monete.`, COINS],
    why: { fine: `Servono ${COINS_WANTED} monete: riprova` } },
  derapata: { title: 'Salta e derapa', learned: 'Derapare fino alle scintille azzurre', verb: 'tieni premuti',
    lines: () => ['Tienili per tutta la curva. Con le scintille azzurre lascia il salto: parte un turbo.'],
    why: { presto: 'Hai lasciato prima delle scintille azzurre', oltre: 'Lascia il salto appena vedi le scintille azzurre', ...LOST, fine: 'In curva tieni premuti salto e sterzo' } },
  viola: { title: 'Fino alle viola', learned: 'Aspettare le scintille viola', verb: 'tieni premuti',
    lines: () => [`Dopo le azzurre e le arancio arrivano le viola: lascia lì e il turbo dura ${longer} di quello azzurro.`],
    why: { presto: 'Hai lasciato prima delle scintille viola', oltre: 'Lascia il salto appena vedi le scintille viola', ...LOST, fine: 'In curva tieni premuti salto e sterzo' } },
  scatole: { title: 'Ferma il sorteggio', learned: 'Fermare il sorteggio dei cubi oggetto', verb: 'premi',
    lines: () => ['L\'oggetto si ferma appena premi. Poi prendi un altro cubo oggetto: puoi tenere due oggetti.'],
    why: { fine: 'Prendi due cubi oggetto' } },
  lancio: { title: 'Lancia in avanti', learned: 'Colpire chi è davanti col Disco', verb: 'premi e lascia',
    lines: () => ['Il Disco va dritto e rimbalza sui bordi. Punta il kart lento e lancialo.'],
    why: { mancato: 'Il Disco non l\'ha preso: puntalo col muso del kart', tardi: 'Lancialo finché il kart è davanti', fine: 'Lancialo finché il kart è davanti' } },
  banana: { title: 'Lascia una Banana', learned: 'Lasciare la Banana a chi ti segue', verb: 'premi e lascia',
    lines: (name) => [`La Banana cade quando lasci il tasto. Qui guardi già dietro: in gara si fa con ${name('look')}.`],
    why: { mancato: 'La Banana non l\'ha preso', tieni: 'La Banana cade solo quando lasci il tasto', fine: 'Lascia la Banana davanti a chi ti segue' } },
  difesa: { title: 'Parati le spalle', learned: 'Tenere un oggetto dietro in difesa', verb: 'tieni premuto',
    lines: () => ['Finché tieni premuto la Banana resta attaccata dietro, e ferma il disco che ti insegue.'],
    why: { lasciato: 'Tieni premuto finché il disco non arriva', fine: 'Tieni premuto finché il disco non arriva' } },
  taglio: { title: 'Taglia sull\'erba', learned: 'Tagliare sull\'erba col turbo', verb: 'premi e lascia',
    lines: () => ['Finché dura un turbo l\'erba non ti rallenta. Accendi il Peperoncino e passa sopra le monete.'],
    why: { strada: 'Passa sull\'erba, sopra le monete', fine: 'Passa sull\'erba, sopra le monete' } },
  acrobazia: { title: 'Salto turbo', learned: 'Fare il salto turbo sulle rampe', verb: 'premi mentre sei in aria',
    lines: () => ['Il salto va premuto appena stacchi dalla rampa: quando atterri parte un turbo.'],
    why: { salto: 'Premi il salto appena stacchi dalla rampa', fine: 'Vai dritto sulla rampa' } },
  partenza: { title: 'Partenza razzo', learned: 'Fare la partenza razzo', verb: 'premi e tieni premuto',
    lines: () => [`Premi quando compare il ${START_CALL}: al via parti col turbo. Se premi prima, il motore si ingolfa.`],
    why: { presto: `Troppo presto: aspetta il ${START_CALL}`, tardi: `Troppo tardi: premi quando compare il ${START_CALL}`, lasciato: `Hai lasciato prima del via: premi al ${START_CALL} e tieni premuto`, fine: `Premi quando compare il ${START_CALL}` } },
};
/** Quando la lezione si rifà senza riquadro. */
export const AGAIN_ALONE = 'Ora tocca a te';
export const letGo = (key) => `Lascia ${key} e il conto comincia`;
export const RELEASE = 'lascialo e ripremi';
