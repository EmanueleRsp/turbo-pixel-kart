// I testi del manuale: tecniche, oggetti, statistiche e modalità. I numeri vengono dalle costanti della simulazione.
// Tra graffe il comando di chi legge ({drift}, {item}, {accel}, {brake}, {fwd}, {back}): lo mette client/ui/keys-text.js.
// `touch` e `pad`: la stessa cosa detta a chi gioca col tocco o col gamepad, dove si fa in un altro modo.
// Le voci di un gioco solo stanno in howto-own.js. Contratto: docs/CONTRATTI.md, «Il manuale e i «?»».
import { GONE_TICKS } from '/shared/sim/retire.js';
import { LAST_CALL } from '/shared/sim/arrival.js';
import { BATTLE, CUPS, DRIFT_LEVELS, KNOCKOUT_PER_LAP, MAX_COINS, MAX_KARTS, POINTS, STATE_WARN, TEAMS, TICK } from '/shared/constants.js';
import { NIGHT, NIGHT_NAME } from '/shared/night.js';
import { SLIP_TICKS } from '/shared/sim/collisions.js';
import { FALL_COINS, HITS } from '/shared/sim/kart.js';
import { STALL_TICKS } from '/shared/sim/race.js';
import { BRIEF, TRUCE } from '/shared/sim/truce.js';
import { REAR_COIN } from '/shared/sim/items/power.js';
import { CHARGES, CRATE_HOPS, DISC_BOUNCES, LIFE, POWER, T } from '/shared/sim/items/tuning.js';

/** Tick in secondi, come si scrivono: 7,5. */
export const secs = (ticks) => String(Math.round((ticks / TICK) * 10) / 10).replace('.', ',');
const HIT = HITS.spin.coins, minutes = BATTLE.seconds / 60, word = (n) => ['zero', 'uno', 'due', 'tre', 'quattro', 'cinque', 'sei', 'sette', 'otto', 'nove', 'dieci', 'undici', 'dodici'][n] ?? String(n);
const more = (id, by = POWER[id]) => secs(T[id] * by);

/** I tre peperoncini in battaglia: urtare durante lo scatto è un colpo a segno. */
const RAM = 'In battaglia chi urti mentre scatti va in testacoda e ti dà un palloncino, se ne hai perso qualcuno.';
const RAMMED = 'In battaglia stagli lontano: se ti urta perdi un palloncino e vai in testacoda.';

/** Ogni oggetto: `what` che cosa fa, `use` come si usa, `hit` come se ne esce, `gold` che cosa cambia con dieci monete (solo chi ha una versione potente). */
export const ITEM_TEXT = {
  buccia: {
    what: `Chi ci passa sopra va in testacoda e perde ${HIT} monete. Resta in pista ${secs(LIFE.buccia)} secondi.`,
    use: '{item}: la lasci dietro. {fwd}: la lanci avanti. Se tieni premuto, resta dietro e para un colpo.',
    hit: 'Con lo Scudo, o con tre pezzi che ti girano attorno, ci passi sopra senza danni.',
    gold: `Testacoda più lungo della metà e ${POWER.spill} monete perse invece di ${HIT}.`,
  },
  buccia3: {
    what: 'Tre banane ti girano attorno. Chi le tocca va in testacoda, e ognuna para un colpo da qualsiasi lato.',
    use: 'La prima volta {item} le mette in giro. Poi ne lascia una dietro a ogni pressione; {fwd} la lancia avanti.',
    hit: 'Non affiancare chi le ha attorno: basta sfiorarle.',
    gold: `Ogni banana fa perdere ${POWER.spill} monete invece di ${HIT}.`,
  },
  disco: {
    what: `Corre dritto, rimbalza sui muri fino a ${DISC_BOUNCES} volte e manda in testacoda chi tocca, anche te.`,
    use: '{item}: parte avanti. {back}: parte indietro. Se tieni premuto, resta dietro e para un colpo.',
    hit: 'Da dietro lo ferma un oggetto che tieni attaccato al kart.',
    gold: 'È più veloce e, dopo il primo colpo, ne cerca un secondo.',
  },
  disco3: {
    what: 'Tre dischi ti girano attorno. Colpiscono chi li tocca, e ognuno para un colpo da qualsiasi lato.',
    use: 'La prima volta {item} li mette in giro. Poi ne lancia uno avanti a ogni pressione; {back} lo lancia indietro.',
    hit: 'Non affiancare chi li ha attorno: basta sfiorarli.',
    gold: 'Ogni disco è più veloce e può colpirne due.',
  },
  cacciatore: {
    what: 'Segue la pista fino al kart che hai davanti in classifica e lo manda in testacoda.',
    use: '{item}: insegue chi è davanti. {back}: parte indietro, ma va dritto. Se tieni premuto, resta dietro e para un colpo.',
    hit: 'Un riquadro lampeggia dal lato da cui arriva: tieni un oggetto dietro.',
    gold: 'È più veloce e sfonda la prima difesa.',
  },
  cacciatore3: {
    what: 'Tre dischi a ricerca ti girano attorno. Ognuno para un colpo, oppure insegue chi hai davanti.',
    use: 'La prima volta {item} li mette in giro. Poi ne lancia uno a ogni pressione; {back} lo lancia indietro, dritto.',
    hit: 'Ne possono arrivare tre: una difesa ne ferma uno solo.',
    gold: 'Ogni disco è più veloce e sfonda una difesa.',
  },
  corona: {
    what: 'Vola fino al primo in classifica e scoppia su di lui e su chi gli sta vicino.',
    use: '{item} in qualsiasi momento: trova il primo da sola.',
    hit: 'Un riquadro con la corona avvisa il primo. La fermano Megafono e Scudo; Stella, Super razzo e Fantasmino la rendono innocua.',
    gold: 'Vola bassa e colpisce tutti quelli che incontra.',
  },
  peperone: {
    what: 'Uno scatto molto forte. Finché dura, erba e fango non ti rallentano.',
    use: `{item}: parte subito. ${RAM}`,
    hit: RAMMED,
    gold: `Lo scatto dura ${String(POWER.scatto).replace('.', ',')} volte tanto.`,
  },
  peperone3: {
    what: 'Tre scatti come quello del Peperoncino, da usare quando vuoi.',
    use: `{item}: uno scatto a ogni pressione. Due insieme non si sommano. ${RAM}`,
    hit: RAMMED,
    gold: `Ogni scatto dura ${String(POWER.scatto).replace('.', ',')} volte tanto.`,
  },
  peperoneoro: {
    what: `Per ${secs(T.peperoneoro)} secondi dalla prima pressione puoi scattare tutte le volte che vuoi.`,
    use: `{item}: uno scatto a ogni pressione, più radi se tieni premuto. ${RAM}`,
    hit: RAMMED,
    gold: `Dura ${more('peperoneoro')} secondi.`,
  },
  stella: {
    what: `Per ${secs(T.stella)} secondi sei più veloce, nessuno ti può colpire e chi tocchi va in testacoda.`,
    use: '{item}: parte subito. In battaglia ogni kart che travolgi ti dà un suo palloncino, se ne hai perso qualcuno.',
    hit: 'Chi ce l\'ha brilla: lascialo passare senza toccarlo.',
    gold: `Dura ${more('stella')} secondi.`,
  },
  fulmine: {
    what: `Manda in testacoda tutti quelli che hai davanti: perdono gli oggetti e una moneta, e restano piccoli e lenti da ${secs(T.fulmineMin)} a ${secs(T.fulmineMax)} secondi, chi è in testa più a lungo.`,
    use: '{item} in qualsiasi momento: non si mira.',
    hit: 'Ti salvano Scudo, Stella, Super razzo e Fantasmino. Da piccolo stai lontano dagli altri: ti schiacciano.',
    gold: 'Restano piccoli un terzo di tempo in più.',
  },
  razzo: {
    what: `Guida da solo, velocissimo, e travolge chi incontra. Dura da ${secs(T.razzoMin)} a ${secs(T.razzoMax)} secondi, di più se sei indietro.`,
    use: '{item}: parte subito. Si ferma poco dopo che sei passato in testa. Nelle arene vale come una Stella breve.',
    hit: 'Arriva da dietro lungo la strada: spostati di lato.',
    gold: 'Vola per un quarto di tempo in più.',
  },
  inchiostro: {
    what: `Sporca per ${secs(T.inchiostro)} secondi lo schermo di tutti quelli che hai davanti.`,
    use: '{item} in qualsiasi momento: non si mira.',
    hit: 'Prendi un turbo, anche quello di una derapata: finché dura, l\'inchiostro va via molto prima.',
    gold: `Dura ${more('inchiostro')} secondi, e in curva fa scivolare.`,
  },
  bomba: {
    what: `Scoppia appena tocca un kart, o dopo ${secs(LIFE.bomba)} secondi (${secs(LIFE.bombaDietro)} se la lasci dietro). Lo scoppio colpisce chiunque sia vicino, anche te.`,
    use: '{item}: la lanci avanti. {back}: la lasci dietro. Se tieni premuto, resta dietro e para un colpo.',
    hit: 'Quando è ferma giraci largo: lo scoppio è più grande di lei.',
    gold: 'Lo scoppio arriva un terzo più lontano.',
  },
  fantasma: {
    what: `Per ${secs(T.fantasma)} secondi nessuno ti può colpire, e rubi un oggetto a un avversario scelto a caso.`,
    use: '{item}: parte subito. L\'oggetto rubato arriva nella tua casella dopo un attimo.',
    hit: 'Se ti deruba non puoi farci niente. Un oggetto che ti gira già attorno, però, non te lo può prendere.',
  },
  megafono: {
    what: 'Un\'onda attorno a te distrugge gli oggetti vicini, Corona compresa, e manda in testacoda i kart che raggiunge.',
    use: '{item} quando il pericolo ti è addosso: l\'onda dura un istante.',
    hit: 'Lo Scudo ti protegge. Ciò che tieni dietro no: lo perdi.',
    gold: 'L\'onda arriva un terzo più lontano.',
  },
  fuoco: {
    what: `Lanci fino a ${word(CHARGES.fuoco)} palle in ${secs(T.fuoco)} secondi. Rimbalzano sulla strada e sui muri, e mandano in testacoda chi colpiscono.`,
    use: '{item}: una palla a ogni pressione, o in serie se tieni premuto. {back}: partono indietro.',
    hit: 'Una difesa ne ferma una sola: spostati di lato.',
  },
  boomerang: {
    what: `Colpisce all'andata e al ritorno. Si lancia ${word(CHARGES.boomerang)} volte.`,
    use: '{item}: parte avanti. {back}: parte indietro. Per il lancio dopo aspetta che torni.',
    hit: 'Dopo che ti ha superato, torna indietro sulla stessa strada.',
  },
  pianta: {
    what: `Per ${secs(T.pianta)} secondi morde i kart che hai davanti o di fianco e mangia gli oggetti in arrivo. A ogni morso dà uno scatto.`,
    use: '{item}: parte subito. Poi avvicinati agli altri.',
    hit: 'Resta dietro a chi ce l\'ha: alle spalle non morde.',
  },
  moneta: {
    what: 'Vale due monete, e ogni moneta ti rende più veloce.',
    use: `{item}: le prendi subito. Con ${MAX_COINS} monete non aggiunge altro.`,
  },
  molla: {
    what: 'Un balzo in avanti, sopra buche e oggetti fermi. Se atterri su un kart lo schiacci: si ferma, poi va piano.',
    use: '{item}: salti subito. Premi {drift} appena sei in aria: quando atterri parte un turbo. In battaglia, se cadi su un kart gli prendi un palloncino.',
    hit: 'Se hai lo Scudo o la Stella non ti schiaccia. In battaglia chi ti atterra addosso ti prende un palloncino.',
  },
  otto: {
    what: 'Otto oggetti diversi ti girano attorno: Moneta, Banana, Disco, Peperoncino, Disco a ricerca, Bomba, Inchiostro e Stella.',
    use: `La prima volta {item} li mette in giro. Poi usa quello che ti passa davanti. Dopo ${secs(T.otto)} secondi spariscono.`,
    hit: 'Non affiancare chi li ha attorno: basta sfiorarli.',
    gold: 'Partono tutti potenziati, Moneta a parte.',
  },
  cassa: {
    what: `Chi la tocca se la ritrova in testa, e dopo ${secs(T.cassa)} secondi scoppia.`,
    use: '{item}: la lasci dietro. {fwd}: la lanci avanti. Se tieni premuto, resta dietro e para un colpo.',
    hit: `Salta subito con {drift}: dopo ${word(CRATE_HOPS)} salti si stacca.`,
    gold: 'Scoppia subito, appena la toccano.',
  },
  scudo: {
    what: `Para un colpo di qualsiasi tipo, Corona compresa, e manda in testacoda chi tocchi. Dura ${secs(T.scudo)} secondi.`,
    use: '{item} quando vedi arrivare il pericolo.',
    hit: 'Non urtare chi ce l\'ha. Un oggetto qualunque glielo fa scoppiare.',
    gold: 'Non scade: resta finché non para un colpo.',
  },
  ampolla: {
    what: `Chi la tocca rallenta per ${secs(T.nuvola)} secondi, e l'oggetto che ha in mano cambia, di solito con uno meno forte.`,
    use: '{item}: la lanci avanti. {back}: la lasci dietro. Se tieni premuto, resta dietro e para un colpo.',
    hit: 'La nuvola sopra al kart dice quanto dura. Stella e Super razzo la cacciano via.',
    gold: `Rallenta per ${secs(T.nuvola * POWER.nuvola)} secondi.`,
  },
  velo: {
    what: `Solo in battaglia. Per ${secs(T.velo)} secondi gli avversari non ti vedono e i dischi a ricerca non ti scelgono.`,
    use: '{item}: sparisci subito. Se attacchi o ti colpiscono, riappari.',
    hit: 'Da vicino si vede l\'aria tremolare: è lì.',
    gold: `Dura ${more('velo')} secondi, e il primo attacco non ti fa riapparire.`,
  },
};

/** Etichette delle quattro parti della scheda di un oggetto. */
export const ITEM_PARTS = [['what', 'Che cosa fa'], ['use', 'Come si usa'], ['hit', 'Se lo subisci'], ['gold', `Con ${MAX_COINS} monete`]];

const drift = (i) => secs(DRIFT_LEVELS[i].boost);
/** Le tecniche: `do` il gesto, `see` il segnale, `get` il risultato. `figure`: un disegno di news-art.js. */
export const TECH = [
  { id: 'partenza', name: 'Partenza razzo', figure: 'partenza',
    do: 'Premi {accel} appena compare il 2 e tieni premuto fino al via.', touch: { do: 'Tieni {drift} appena compare il 2 e non lasciarlo fino al via.' },
    see: 'I numeri grandi al centro dello schermo: 3, 2, 1, VIA!',
    get: `Parti col turbo, più lungo se premi nel primo mezzo secondo. Se premi già sul 3, il motore si ingolfa e resti fermo ${secs(STALL_TICKS)} secondi.` },
  { id: 'derapata', name: 'Derapata', figure: 'derapata',
    do: 'Mentre curvi tieni premuto {drift}. Sterza verso l\'interno per caricare prima.',
    see: 'Le scintille diventano azzurre, poi arancio, poi viola.',
    get: `Quando rilasci parte un turbo. La forza non cambia, la durata sì: con lo Scatto medio ${drift(0)}, ${drift(1)} o ${drift(2)} secondi. Se sbatti contro un muro lo perdi.` },
  { id: 'scia', name: 'Scia', figure: 'scia',
    do: `Resta dietro a un kart, in linea con lui, per ${secs(SLIP_TICKS)} secondi.`,
    see: 'Attorno al kart scorrono strisce chiare d\'aria.',
    get: 'Parte un turbo: usalo per sorpassare. In battaglia la scia non c\'è.' },
  { id: 'acrobazie', name: 'Salto turbo', figure: 'acrobazia',
    do: 'Premi {drift} appena stacchi da una rampa. Vale anche con la Molla.',
    see: 'Il kart fa una piroetta in aria.',
    get: 'Quando atterri parte un turbo.' },
  { id: 'planata', name: 'Planata', figure: 'planata',
    do: 'In volo {fwd} abbassa il muso, ma usa anche l\'oggetto che hai in mano. {brake} lo alza.', pad: { do: 'In volo {dive} abbassa il muso, {climb} o {brake} lo alzano.' }, touch: { do: 'In volo trascina OGG in su per abbassare il muso (usa anche l\'oggetto). {brake} lo alza.' },
    see: 'Sulla rampa blu con le ali dipinte il deltaplano si apre da solo.',
    get: 'Muso giù: vai più veloce e atterri prima. Muso su: resti in aria più a lungo. Se esci di lato sul vuoto, cadi.' },
  { id: 'monete', name: 'Monete', figure: 'monete',
    do: `Raccoglile in pista: ne porti fino a ${MAX_COINS}.`,
    see: `A ${MAX_COINS}, se gli oggetti potenziati sono accesi, la casella diventa d'oro e l'oggetto è più forte.`,
    get: `Ognuna ti rende un po' più veloce. Un colpo te ne toglie ${HIT}. Con gli oggetti potenziati accesi, a chi è nella seconda metà del gruppo ogni moneta ne vale ${word(REAR_COIN)}.` },
  { id: 'caselle', name: 'Due oggetti', figure: 'caselle',
    do: 'Prendi un cubo oggetto. Dopo un attimo {item} ferma la ruota, una seconda pressione usa l\'oggetto.',
    see: 'La casella grande è l\'oggetto che parte, la piccola quello dopo.',
    get: 'Usato il primo, il secondo passa avanti. Se sono piene, il cubo oggetto non ti dà niente.' },
  { id: 'difesa', name: 'Difesa', figure: 'difesa',
    do: 'Tieni premuto {item} con Banana, Disco, Disco a ricerca, Bomba, Cassa TNT o Pozione.',
    see: 'L\'oggetto resta attaccato dietro al kart.',
    get: 'Para un colpo che arriva da dietro, poi si perde. Non ferma Fulmine, Inchiostro e Corona. Gli altri oggetti non si possono tenere dietro.' },
  { id: 'lanci', name: 'Avanti e indietro', figure: 'lanci',
    do: '{fwd} lancia avanti, {back} indietro.', touch: { do: 'Tieni il dito su OGG e trascinalo: in su lanci avanti, in giù indietro.' },
    see: 'Nella scheda di ogni oggetto c\'è scritto se si può mirare.',
    get: 'Senza mirare, Banana e Cassa TNT restano dietro, gli altri vanno avanti. Il Disco a ricerca lanciato indietro va dritto.' },
  { id: 'erba', name: 'Erba e scorciatoie', figure: 'erba',
    do: 'Taglia sull\'erba o sul fango solo mentre hai un turbo.',
    see: 'Senza turbo il kart alza polvere e rallenta.',
    get: 'Fuori strada vai a circa metà velocità. Con qualsiasi turbo, con la Stella o col razzo non rallenti.' },
  { id: 'cadute', name: 'Cadute', figure: 'caduta',
    do: 'Se esci di pista nel vuoto o nell\'acqua non fare niente: ti riportano dentro.',
    see: 'Il kart scende dall\'alto sul punto da cui eri uscito.',
    get: `Perdi ${FALL_COINS} monete, il turbo, la Stella e lo Scudo. Gli oggetti in mano restano.` },
  { id: 'tregua', name: 'Dopo un colpo', figure: 'tregua',
    do: 'Riparti e allontanati dal gruppo.',
    see: 'Un anello di luce sotto al kart, che si stringe mentre il tempo passa.',
    get: `In gara per ${secs(TRUCE)} secondi nessuno ti colpisce e gli altri ti passano attraverso. Se attacchi scendono a ${secs(BRIEF)}. In battaglia, o in due soli, sono sempre ${secs(BRIEF)}.` },
  { id: 'antigrav', name: 'Antigravità', figure: 'antigrav',
    do: 'Nei tratti antigravità urta gli altri kart invece di evitarli.',
    see: 'La strada è scura, con file di luci viola, e il kart galleggia.',
    get: 'L\'urto dà una spinta a tutti e due.' },
  { id: 'cambi', name: 'Piste che cambiano', figure: 'giri:crinale',
    do: 'Segui i cartelli con la freccia. Dove ci sono le transenne è chiuso.',
    see: `${secs(STATE_WARN)} secondi prima, il tratto che cambia lampeggia sulla mappa.`,
    get: 'La pista cambia quando il primo comincia il secondo giro e il terzo. Se resti nel tratto chiuso, ti riportano in pista e non perdi monete.' },
];
export const TECH_PARTS = [['do', 'Il gesto'], ['see', 'Il segnale'], ['get', 'Il risultato']];

/** Le cinque barre: `up` con tante tacche, `down` con poche. */
export const STATS_TEXT = [
  { id: 'somma', name: 'Come si leggono', figure: 'barre',
    up: 'Ogni barra somma le statistiche del pilota e quelle del kart: cambiando uno dei due cambiano le barre.', upName: 'La somma',
    down: 'La differenza è piccola: contano di più derapate, turbo e oggetti. Scegli chi si adatta a come guidi.', downName: 'Quanto pesa' },
  { id: 'speed', name: 'Velocità', figure: 'barre:speed', up: 'Più velocità massima sul dritto. È la barra che si sente meno: la punta cambia di poco.', down: 'Resti un po\' indietro nei rettilinei lunghi.' },
  { id: 'accel', name: 'Scatto', figure: 'barre:accel', up: 'Riprendi velocità prima da fermo e dopo un colpo, e i turbo delle derapate durano di più.', down: 'Dopo ogni colpo ci metti di più a tornare in velocità.' },
  { id: 'weight', name: 'Peso', figure: 'barre:weight', up: 'Negli urti sposti gli altri, e il testacoda finisce prima.', down: 'Chi pesa di più ti sposta, e resti in testacoda più a lungo.' },
  { id: 'handling', name: 'Sterzo', figure: 'barre:handling', up: 'Giri più stretto, in curva perdi meno velocità e le scintille della derapata cambiano colore prima.', down: 'Le curve strette vanno preparate prima, con la derapata.' },
  { id: 'traction', name: 'Tenuta', figure: 'barre:traction', up: 'Scivoli meno, l\'erba ti rallenta meno e i turbo di frecce, salti e scia durano di più.', down: 'Sul ghiaccio e sul fango il kart va largo.' },
];
export const STATS_PARTS = [['up', 'Tante tacche'], ['down', 'Poche tacche']];

const top = POINTS.slice(0, 3).join(', ');
/** Le modalità: `win` come si vince, `how` come funziona, `note` che cosa conviene sapere. */
export const MODES_TEXT = [
  { id: 'gp', name: 'Gran Premio', figure: 'coppa', win: `Chi ha più punti dopo ${word(CUPS[0].tracks.length)} gare.`,
    how: `Ogni gara dà ${top} punti ai primi tre, poi sempre meno fino all'ultimo, che ne prende ${POINTS.at(-1)}.`,
    note: 'La cilindrata stabilisce anche il livello della CPU. I primi tre vincono un trofeo.' },
  { id: 'single', name: 'Gara singola', figure: 'gara', win: 'Chi arriva primo.',
    how: 'Scegli pista, giri, avversari, livello della CPU e oggetti.', note: 'Va bene per imparare una pista: puoi correre anche senza avversari.' },
  { id: 'trial', name: 'Prova a tempo', figure: 'prova', win: 'Non ci sono avversari: batti il tuo tempo migliore.',
    how: 'Tre giri da solo e nessun cubo oggetto. Parti con un Triplo peperoncino: scegli tu dove usarlo.', note: 'Il fantasma rifà la tua corsa migliore: ci passi attraverso.' },
  { id: 'battle', name: 'Battaglia', figure: 'battaglia', win: `Chi ha più punti dopo ${word(minutes)} minuti. Ogni colpo a segno vale un punto.`,
    how: `Hai ${word(BATTLE.balloons)} palloncini e ogni colpo te ne toglie uno. Senza sei fuori, ma i tuoi punti restano.`,
    note: 'A pari punti conta chi ha più palloncini. Stella, Peperoncino e Molla li rubano agli altri.' },
  { id: 'teams', name: 'Battaglia a squadre', figure: 'squadre', win: 'La squadra che somma più punti.',
    how: `${TEAMS[0].name} ha il simbolo del cerchio, ${TEAMS[1].name} quello del rombo. Le regole sono quelle della battaglia.`, note: 'I compagni non si colpiscono, nemmeno per sbaglio.' },
  { id: 'knockout', name: 'Eliminazione', figure: 'eliminazione', win: 'Chi resta per ultimo in pista.',
    how: `A ogni giro escono gli ultimi ${word(KNOCKOUT_PER_LAP)} a tagliare il traguardo.`, note: 'In gara «A rischio» dice che adesso usciresti. La barra sotto la scritta è il giro dell\'ultimo che si salva.' },
  { id: 'night', name: NIGHT_NAME, figure: 'serata', win: `Chi ha più punti dopo ${word(NIGHT.length)} prove diverse.`,
    how: `${NIGHT.map((e, i) => (i ? e.name.toLowerCase() : e.name)).join(', ')}. Le piste sono a sorpresa.`, note: 'Per l\'ultima prova le squadre si fanno in base alla classifica. Il torneo non dà trofei.' },
  { id: 'amici', name: 'In compagnia', figure: 'rete', win: 'Le regole sono quelle della modalità che scegliete.',
    how: `In 2, 3 o 4 sullo stesso computer, oppure in LAN: fino a ${MAX_KARTS} kart, ognuno dal suo schermo.`, note: `In LAN la pausa non ferma la gara. Chi resta fermo ${GONE_TICKS / TICK} secondi è fuori; dopo il primo arrivo se ne aspettano al massimo ${LAST_CALL / TICK}.` },
];
export const MODES_PARTS = [['win', 'Si vince'], ['how', 'Come va'], ['note', 'Da sapere']];
