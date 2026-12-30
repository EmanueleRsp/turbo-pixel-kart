// Le parole dei rivali di questo gioco, per id di RIVALS: battute, saluti del finale, consigli e nomi delle mosse. Le legge lines.js.
// Battute di al massimo 90 lettere l'una: stanno in due righe e si leggono in tre secondi.
export const LINES = {
  rana: {
    prima: [
      ['Ferma lì! Questo è il mio stagno, e qui passa prima chi salta meglio.', 'Quando faccio CRA ti tremano le ruote. E occhio alle banane.'],
      ['Ancora tu? Mi sono scaldata la gola tutta la mattina. CRA!'],
    ],
    vinto: ['Cra… va bene, la chiave è tua. Non farla cadere in acqua.', 'Cra! Mi hai battuta di nuovo? Vado sott\'acqua a pensarci.'],
    perso: ['CRA CRA! Hai sentito? Vuol dire che ho vinto io.', 'Che spavento, eh? E dire che ho gracidato piano.'],
  },
  drago: {
    prima: [
      ['Benvenuto nella mia fucina! Attento a dove metti le ruote: qui scotta tutto.', 'Palle di fuoco e scie le faccio a mano, una per una. Modestamente, vengono benissimo.'],
      ['Ho soffiato sulla brace tutta la notte. Stavolta scotto di più.'],
    ],
    vinto: ['Uff… ho finito il fiato. Prendi la chiave, è ancora tiepida.', 'Spenta di nuovo! Mi toccherà riaccendermi con un fiammifero.'],
    perso: ['Hai il paraurti affumicato. Lavoro artigianale, offre la casa.', 'Visto che fiammata? L\'hai vista anche da molto vicino.'],
  },
  polpo: {
    prima: [
      ['Ti osservo dal batiscafo da un po\'. Ho preso appunti con quattro braccia.', 'Primo esperimento: che cosa succede a chi tocca le mie bolle?'],
      ['Ho pulito gli occhialoni e rifatto i calcoli. Stavolta vinco io.'],
    ],
    vinto: ['Il risultato non torna… Tieni la chiave, io rifaccio i conti.', 'Di nuovo! Allora non era un errore di misura.'],
    perso: ['Blub! Esperimento riuscito: le bolle funzionano benissimo.', 'Confermato. Scrivo «ho vinto» sul quaderno, e sottolineo.'],
  },
  orso: {
    prima: [
      ['Tre chiavi. Bene. La porta è aperta, la strada no.', 'Quando mi gonfio prendo tutta la corsia. Spostati in tempo.'],
      ['L\'altra volta ero gentile. Adesso guido sul serio.'],
    ],
    vinto: ['Mmh. Sei passato. Non succedeva da un bel pezzo.', 'Niente da dire. Anzi, una cosa sì: bravo.'],
    perso: ['I tronchi tengono. E anch\'io.', 'Te l\'avevo detto: di qui non si passa.'],
  },
};

/** Che cosa dicono tutti e quattro nel finale vero, battuto Brunone per la seconda volta. */
export const FAREWELL = Object.freeze([
  ['rana', 'CRA! Questo è il mio applauso più forte. Tappati pure le orecchie.'],
  ['drago', 'Stasera accendo la fucina per le castagne. Il primo cartoccio è tuo.'],
  ['polpo', 'Blub! Ho ricontrollato i dati: sei forte davvero. Otto strette di mano.'],
  ['orso', 'Hai vinto contro il mio meglio. Il miele adesso lo dividiamo.'],
]);

/** Che cosa dire a chi ha perso, per rivale. */
export const ADVICE = {
  rana: 'Quando carica, spostati di lato. Lo Scudo para gracidio e carica. Finite le mosse, nelle curve strette va larga: passala all\'interno.',
  drago: 'Da dietro tira le palle di fuoco nella tua corsia: spostati una volta. Finite le mosse resta senza turbo: usa il tuo e passala.',
  polpo: 'Un oggetto tenuto dietro para le bolle che arrivano alle spalle. Finite le mosse, sull\'asciutto scivola largo: passalo all\'interno.',
  orso: 'Se è gonfio stai largo; se tira cuscini cambia corsia. Se schivi tutte le mosse di fila resta senza fiato. Al tonfo, salta.',
};
/** Come si chiamano le mosse nel riepilogo, per rivale. */
export const NAMES = {
  rana: { megafono: 'il gracidio', carica: 'la carica', buccia: 'la banana' },
  drago: { fuoco: 'le palle di fuoco', scia: 'la scia di fuoco' },
  polpo: { bolla: 'le bolle', inchiostro: 'l\'inchiostro' },
  orso: { gonfio: 'la spinta', cuscino: 'i cuscini', onda: 'il tonfo' },
};
