// Fonte unica di enumerazioni, tabelle e numeri condivisi. Contratto: docs/CONTRATTI.md
// Ciò che cambia da un gioco all'altro sta in constants-own.js e si riesporta da qui.
import { CHARACTERS, EYES, HATS, RIVALS } from './constants-own.js';

export * from './constants-own.js';
/** Il rivale del finale, quello che non sta in una terra. */
export const FINAL_RIVAL = RIVALS.find((r) => r.land === null).id;
const nameOfRival = (r) => CHARACTERS.find((c) => c.id === r.char).name;
/** Il nome di un rivale come lo legge chi gioca, e quello del finale. */
export const rivalName = (id) => nameOfRival(RIVALS.find((r) => r.id === id));
export const FINAL_NAME = rivalName(FINAL_RIVAL);
/** Il kart di un rivale si vince battendolo: quale, e come si racconta, lo dice RIVALS. */
const fromRival = (body) => {
  const r = RIVALS.find((x) => x.body === body);
  return r.land ? { unlock: { kind: 'rivale', id: r.id }, hint: `Batti ${nameOfRival(r)} nell'Avventura` } : { unlock: { kind: 'finale', id: r.id }, hint: `Batti ${nameOfRival(r)}, il boss finale` };
};
export const TICK = 60;
export const DT = 1 / TICK;
export const WORLD = 4096;          // lato del mondo in unità
export const CELL = 4;              // unità per cella della griglia superfici
export const GRID = WORLD / CELL;   // 1024
export const MAX_KARTS = 12;
export const KART_R = 14;           // raggio di collisione
export const GRAVITY = 520;         // unità/s²

export const SURF = Object.freeze({
  OFFROAD: 0, ROAD: 1, WALL: 2, VOID: 3, WATER: 4, BOOST: 5, RAMP: 6, GLIDE: 7,
  ICE: 8, ANTIGRAV: 9, MUD: 10, SHALLOW: 11,
});
// VOID e WATER fanno cadere (WATER comprende la lava: cambia solo il tema). SHALLOW rallenta appena.

export const PHASE = Object.freeze({ COUNTDOWN: 'countdown', RACING: 'racing', FINISHED: 'finished' });
export const MODE = Object.freeze({ RACE: 'race', TRIAL: 'trial', BATTLE: 'battle', ROAM: 'terra', CRYSTALS: 'cristalli' });
// ROAM: una terra del Giro, si guida senza gara. CRYSTALS: prova in arena. Le due regole stanno in shared/sim/rules/.
export const COUNTDOWN_TICKS = 4 * TICK; // 3-2-1-VIA: 'countdown' {n} a 3,2,1 e 'go' allo zero
/** Partenza razzo: quanto conto alla rovescia (tick) resta quando si preme il gas. Sopra `early` il motore si ingolfa, fino a `best` il turbo dura di più, sotto `late` non c'è. */
export const ROCKET = Object.freeze({ early: 122, best: 92, late: 58 });

/** Velocità massima di base (unità/s) prima di statistiche, monete e turbo. */
export const BASE_SPEED = 336;
/** Quanto il gioco è più svelto dei 300 su cui sono disegnate le piste: scala ciò che deve restare al passo (salti, freno, spinta). */
export const PACE = BASE_SPEED / 300;
export const CC = Object.freeze({
  50: { speed: 0.82, bot: 0.93 }, 100: { speed: 1.0, bot: 0.93 },
  150: { speed: 1.18, bot: 0.935 }, 200: { speed: 1.45, bot: 0.925 },
});
/** A questa cilindrata alzare il gas non basta più: i bot guidano con ai/fast.js e nel rientro si evitano le frecce turbo. */
export const isFast = (cc) => cc >= 200;

/** Tinta della carrozzeria: '' = i colori del pilota. `metal`: metallizzata. `won`: non si compra. */
export const PAINTS = Object.freeze([
  { id: '', name: 'Di serie' }, { id: 'ciliegia', name: 'Ciliegia', color: '#d8343f' }, { id: 'mandarino', name: 'Mandarino', color: '#f28a2a' }, { id: 'limone', name: 'Limone', color: '#f0d038' },
  { id: 'mela', name: 'Mela', color: '#86bf3c' }, { id: 'menta', name: 'Menta', color: '#56cfa6' }, { id: 'cielo', name: 'Cielo', color: '#58b2ee' }, { id: 'oltremare', name: 'Oltremare', color: '#3654cc' },
  { id: 'glicine', name: 'Glicine', color: '#9a6ae0' }, { id: 'confetto', name: 'Confetto', color: '#f58fc0' }, { id: 'panna', name: 'Panna', color: '#f3e8cf' }, { id: 'grafite', name: 'Grafite', color: '#666a80' },
  { id: 'oro', name: 'Oro', color: '#dfa322', metal: true }, { id: 'argento', name: 'Argento', color: '#aeb9ca', metal: true }, { id: 'rame', name: 'Rame', color: '#c26a38', metal: true },
  { id: 'petrolio', name: 'Petrolio', color: '#1d8c98', metal: true }, { id: 'prugna', name: 'Prugna', color: '#93308f', metal: true }, { id: 'notte', name: 'Notte', color: '#4356b0', metal: true },
  // Le prime due le danno le dodici reliquie (RELIC_PRIZES), l'ultima tutte le prove dell'Avventura (GIRO_PRIZES): cambia colore da sé, `color` serve solo a chi vuole una tinta ferma.
  { id: 'zecchino', name: 'Oro puro', color: '#ffc91f', metal: true, won: true }, { id: 'platino', name: 'Platino', color: '#e6f2ff', metal: true, won: true },
  { id: 'cangiante', name: 'Cangiante', color: '#ffb43c', metal: true, won: true },
]);
/** Livrea sopra la tinta. `won`: non si compra (vedi GEMS). */
export const LIVERIES = Object.freeze([
  { id: '', name: 'Nessuna' }, { id: 'strisce', name: 'Strisce' }, { id: 'fiamme', name: 'Fiamme' }, { id: 'scacchi', name: 'Scacchi' }, { id: 'smeraldo', name: 'Smeraldo', won: true },
]);
/** Portafortuna in cima all'antenna. */
export const CHARMS = Object.freeze([
  { id: '', name: 'Nessuno' }, { id: 'quadrifoglio', name: 'Quadrifoglio' }, { id: 'dado', name: 'Dado' }, { id: 'stellina', name: 'Stellina' }, { id: 'pesciolino', name: 'Pesciolino' },
  { id: 'ciambella', name: 'Ciambella' }, { id: 'cuore', name: 'Cuore' }, { id: 'zaffiro', name: 'Zaffiro', won: true },
]);
/** Festa d'arrivo: che cosa vola in aria quando si taglia il traguardo. */
export const PARTIES = Object.freeze([
  { id: '', name: 'Coriandoli' }, { id: 'stelle', name: 'Stelle' }, { id: 'petali', name: 'Petali' }, { id: 'palloncini', name: 'Palloncini' }, { id: 'ametista', name: 'Ametista', won: true },
]);
/** Clacson: solo suono, uno per voce in client/audio/sfx-defs.js (`clacson_<id>`); `verso` è quello del pilota che guida (`verso_<pilota>`). */
export const HORNS = Object.freeze([
  { id: '', name: 'Di serie' }, { id: 'verso', name: 'Il suo verso' }, { id: 'campanello', name: 'Campanello' }, { id: 'papera', name: 'Papera' }, { id: 'nave', name: 'Nave' }, { id: 'trombetta', name: 'Trombetta' }, { id: 'treno', name: 'Treno' },
]);
export const KARTS = Object.freeze([
  { id: 'classico', name: 'Classico',  stats: { speed: 3, accel: 3, weight: 3, handling: 3, traction: 3 } },
  { id: 'freccia',  name: 'Freccia',   stats: { speed: 5, accel: 1, weight: 3, handling: 2, traction: 2 } },
  { id: 'bolla',    name: 'Bolla',     stats: { speed: 2, accel: 5, weight: 1, handling: 4, traction: 4 } },
  { id: 'carro',    name: 'Carrarmatino', stats: { speed: 4, accel: 2, weight: 5, handling: 1, traction: 3 } },
  { id: 'moto',     name: 'Vespino',   stats: { speed: 3, accel: 3, weight: 1, handling: 5, traction: 3 } },
  { id: 'fuoristrada', name: 'Fuoristrada', stats: { speed: 2, accel: 3, weight: 4, handling: 2, traction: 5 } },
  // Da vincere: `unlock` dice con che cosa e `hint` come si racconta. I menu e i bot leggono FREE_KARTS.
  { id: 'tinozza',  name: 'Tinozza',  stats: { speed: 3, accel: 4, weight: 4, handling: 1, traction: 3 }, ...fromRival('tinozza') },
  { id: 'fornace',  name: 'Fornace',  stats: { speed: 4, accel: 1, weight: 3, handling: 5, traction: 2 }, ...fromRival('fornace') },
  { id: 'gommone',  name: 'Gommone',  stats: { speed: 3, accel: 3, weight: 1, handling: 2, traction: 5 }, ...fromRival('gommone') },
  { id: 'rullo',    name: 'Rullo',    stats: { speed: 4, accel: 1, weight: 5, handling: 1, traction: 4 }, ...fromRival('rullo') },
  { id: 'carrello', name: 'Carrello', stats: { speed: 4, accel: 4, weight: 2, handling: 2, traction: 2 }, unlock: { kind: 'gemma', id: 'rossa' },  hint: 'Vinci la Coppa Gemma rossa' },
  { id: 'girevole', name: 'Girevole', stats: { speed: 3, accel: 4, weight: 2, handling: 4, traction: 2 }, unlock: { kind: 'lan', n: 30 },          hint: 'Finisci 30 gare in LAN' },
]);

/** Oggetti. `slot`: carica iniziale; `hold`: si può tenere dietro come scudo; `back`: lanciabile indietro; `battle`: esce solo in battaglia. */
export const ITEMS = Object.freeze({
  buccia:      { name: 'Banana', charges: 1, hold: true, back: true },
  buccia3:     { name: 'Tripla banana', charges: 3, orbit: true, back: true },
  disco:       { name: 'Disco', charges: 1, hold: true, back: true },
  disco3:      { name: 'Triplo disco', charges: 3, orbit: true, back: true },
  cacciatore:  { name: 'Disco a ricerca', charges: 1, hold: true, back: true },
  cacciatore3: { name: 'Triplo disco a ricerca', charges: 3, orbit: true, back: true },
  corona:      { name: 'Corona', charges: 1 },
  peperone:    { name: 'Peperoncino', charges: 1 },
  peperone3:   { name: 'Triplo peperoncino', charges: 3 },
  peperoneoro: { name: "Peperoncino d'oro", charges: 1 },
  stella:      { name: 'Stella', charges: 1 },
  fulmine:     { name: 'Fulmine', charges: 1 },
  razzo:       { name: 'Super razzo', charges: 1 },
  inchiostro:  { name: 'Inchiostro', charges: 1 },
  bomba:       { name: 'Bomba', charges: 1, hold: true, back: true },
  fantasma:    { name: 'Fantasmino', charges: 1 },
  megafono:    { name: 'Megafono', charges: 1 },
  fuoco:       { name: 'Palle di fuoco', charges: 1, back: true },
  boomerang:   { name: 'Boomerang', charges: 1, back: true },
  pianta:      { name: 'Pianta carnivora', charges: 1 },
  moneta:      { name: 'Moneta', charges: 1 },
  molla:       { name: 'Molla', charges: 1 },
  otto:        { name: 'Otto in uno', charges: 1 },
  cassa:       { name: 'Cassa TNT', charges: 1, hold: true, back: true },
  scudo:       { name: 'Scudo', charges: 1 },
  ampolla:     { name: 'Pozione', charges: 1, hold: true, back: true },
  velo:        { name: 'Invisibilità', charges: 1, battle: true },
});
export const ITEM_IDS = Object.freeze(Object.keys(ITEMS));

/** Tipi di entità mobili in race.entities (campo `type`). */
export const ENTITY_TYPES = Object.freeze([
  'buccia', 'disco', 'cacciatore', 'corona', 'bomba', 'fuoco', 'boomerang', 'moneta', 'esplosione',
  'scia', 'bolla', 'cuscino', 'onda',   // dei rivali: shared/sim/duel/entities.js
  'cassa', 'ampolla',
  'instabile',       // cassa che scoppia appena la si tocca: solo nella prova dei cristalli
]);

export const TRACKS = Object.freeze([
  { id: 'prato',      name: 'Prato Lucente',      theme: 'prato',    laps: 3 },
  { id: 'spiaggia',   name: 'Spiaggia Corallo',   theme: 'spiaggia', laps: 3 },
  { id: 'fabbrica',   name: 'Fabbrica Ingranaggi', theme: 'fabbrica', laps: 3 },
  { id: 'bosco',      name: 'Bosco Stregato',     theme: 'bosco',    laps: 3 },
  { id: 'ghiaccio',   name: 'Vetta Ghiacciata',   theme: 'ghiaccio', laps: 3 },
  { id: 'vulcano',    name: 'Canyon Vulcano',     theme: 'vulcano',  laps: 3 },
  { id: 'neon',       name: 'Metropoli Neon',     theme: 'neon',     laps: 3 },
  { id: 'stelle',     name: 'Autostrada Stellare', theme: 'stelle',  laps: 3 },
  { id: 'rovine',     name: 'Rovine Sospese',     theme: 'rovine',   laps: 3 },   // perde pezzi a ogni giro
  { id: 'laguna',     name: 'Laguna del Faro',    theme: 'laguna',   laps: 3 },   // la marea scende e viene notte
  { id: 'scalo',      name: 'Scalo degli Scambi', theme: 'scalo',    laps: 3 },   // un bivio che i cancelli spostano
  { id: 'crinale',    name: 'Discesa del Crinale', theme: 'crinale', laps: 3 },   // un tratto nuovo a ogni giro
]);
export const ARENAS = Object.freeze([
  { id: 'cortile', name: 'Arena Cortile', theme: 'prato' },
  { id: 'cratere', name: 'Arena Cratere', theme: 'vulcano' },
  { id: 'darsena', name: 'Arena Darsena', theme: 'laguna' },
]);
export const CUPS = Object.freeze([
  { id: 'peperoncino', name: 'Coppa Peperoncino', tracks: ['prato', 'spiaggia', 'fabbrica', 'bosco'] },
  { id: 'saetta',      name: 'Coppa Saetta',      tracks: ['ghiaccio', 'vulcano', 'neon', 'stelle'] },
  { id: 'bussola',     name: 'Coppa Bussola',     tracks: ['rovine', 'laguna', 'scalo', 'crinale'] },
]);
export const THEMES = Object.freeze(['prato', 'spiaggia', 'fabbrica', 'bosco', 'ghiaccio', 'vulcano', 'neon', 'stelle', 'rovine', 'laguna', 'scalo', 'crinale']);

/** Punti per posizione, dal primo al dodicesimo. */
export const POINTS = Object.freeze([15, 12, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);

/** Soglie di carica della derapata in tick, livelli 1/2/3, e durata del mini-turbo. */
export const DRIFT_LEVELS = Object.freeze([
  { charge: 42, boost: 40, color: '#4ab8ff' },
  { charge: 82, boost: 75, color: '#ff9a2e' },
  { charge: 132, boost: 120, color: '#d45cff' },
]);
/** Turbo: moltiplicatore della velocità massima e durata predefinita in tick. */
export const BOOSTS = Object.freeze({
  mini: { mul: 1.25, t: 40 }, pad: { mul: 1.42, t: 48 }, pepper: { mul: 1.48, t: 90 },
  trick: { mul: 1.28, t: 38 }, start: { mul: 1.4, t: 80 }, slip: { mul: 1.22, t: 50 },
  spin: { mul: 1.22, t: 32 },   // urto tra kart in zona ANTIGRAV
  plant: { mul: 1.22, t: 24 },
});
export const MAX_COINS = 10;      // ogni moneta +0,8% di velocità massima
export const COIN_SPEED = 0.008;
export const BATTLE = Object.freeze({ balloons: 5, seconds: 180 });

/** Schermo logico e telecamera predefinita. */
export const SCREEN = Object.freeze({ W: 480, H: 270 });
export const CAM = Object.freeze({ dist: 98, height: 46, focal: 225, horizon: 0.37 });
/** Senso di velocità: tra `from` e `full` (unità/s, assolute: la 200cc ne ha più della 50cc) la visuale si apre e compaiono le linee. */
export const RUSH = Object.freeze({ from: 220, full: 480, fov: 0.1, boostFov: 0.1, lines: 0.5 });
export const KART_ANGLES = 24;    // fotogrammi per giro degli sprite dei kart

/** Bit del comando di gioco (vedi packInput). */
export const BTN = Object.freeze({ ACCEL: 1, BRAKE: 2, DRIFT: 4, ITEM: 8, LOOK: 16, FWD: 32, BACK: 64 });
/** input = {steer:-1..1, accel, brake, drift, item, look, aim:-1|0|1} ⇄ [bit, steer*127] */
export function packInput(i) {
  let b = 0;
  if (i.accel) b |= 1; if (i.brake) b |= 2; if (i.drift) b |= 4; if (i.item) b |= 8;
  if (i.look) b |= 16; if (i.aim > 0) b |= 32; if (i.aim < 0) b |= 64;
  return [b, Math.round(Math.max(-1, Math.min(1, Number(i.steer) || 0)) * 127)];
}
export function unpackInput(p) {
  const b = p[0] | 0, s = Math.max(-127, Math.min(127, p[1] | 0));
  return { steer: s / 127, accel: !!(b & 1), brake: !!(b & 2), drift: !!(b & 4), item: !!(b & 8),
    look: !!(b & 16), aim: b & 32 ? 1 : b & 64 ? -1 : 0 };
}
export const NO_INPUT = Object.freeze({ steer: 0, accel: false, brake: false, drift: false, item: false, look: false, aim: 0 });

// --- Il Grande Giro: tabelle comuni. Contratto: docs/CONTRATTI.md, sezioni 9-20. ----------------------------------

/** Giro, Garage e Passaporto compaiono nei menu solo se vero. È l'unico interruttore: nessun altro controllo sul nome del gioco. */
export const GIRO_OPEN = true;

/**
 * Contenuti con identificatore già deciso ma non ancora costruiti. Nessun menu li legge. Chi ne finisce uno sposta la sua riga
 * nella tabella vera (TRACKS, ARENAS, CUPS, THEMES, KARTS) nello stesso commit; la coppa per ultima, quando le sue piste ci sono tutte.
 */
export const PLANNED = Object.freeze({
  tracks: Object.freeze([]),
  arenas: Object.freeze([]),
  cups: Object.freeze([]),
  themes: Object.freeze([]),
  karts: Object.freeze([]),
});

/** Stati di una pista: 1 al via, 2 e 3 quando il primo comincia quel giro. `warn`: preavviso in tick. */
export const TRACK_STATES = 3;
export const STATE_WARN = 10 * TICK;

/** Kart di tutti: quelli senza `unlock`. I bot usano solo questi, così un kart da vincere non si vede prima del tempo. */
export const FREE_KARTS = Object.freeze(KARTS.filter((k) => !k.unlock));

/** Paga di una gara: monete raccolte fino a `cap` (in proporzione ai giri se sono meno di `laps`) più il premio per posizione. */
export const COIN_PAY = Object.freeze({
  cap: 20, laps: 3, byRank: Object.freeze([10, 8, 7, 6, 5]),   // oltre l'elenco vale l'ultimo valore
  fewFoes: 3,                                                  // sotto questo numero di avversari il premio è il più basso
  aloneCap: 8,                                                 // pista vuota: solo le raccolte, fino a qui
});
/** Coppa per posizione (oro, argento, bronzo); chi migliora riceve la differenza. */
export const CUP_PAY = Object.freeze([20, 10, 5]);
/** Premi del Giro, una volta sola. `relic` vale per ogni grado. */
export const ONCE_PAY = Object.freeze({ trophy: 5, token: 5, relic: 5, gem: 10 });

/**
 * Campi dell'aspetto a scelta e valori ammessi: il primo è quello di chi non ha scelto. Li leggono shared/look.js e tutto ciò che
 * porta in giro un pilota. Gli elenchi stanno accanto a CHARACTERS; `rarity` è l'indice in RARITIES.
 */
const idsOf = (list) => Object.freeze(list.map((e) => e.id));
export const LOOK_FIELDS = Object.freeze({
  ...(HATS.length && { hat: idsOf(HATS) }), ...(EYES.length && { eyes: idsOf(EYES) }), paint: idsOf(PAINTS), livery: idsOf(LIVERIES), charm: idsOf(CHARMS), horn: idsOf(HORNS), party: idsOf(PARTIES),
  rarity: Object.freeze([0, 1, 2, 3, 4]), shiny: Object.freeze([false, true]),
});

/** L'unico listino. Gli articoli stanno in shared/garage.js e citano la loro voce di qui. */
export const PRICES = Object.freeze({
  tinta: 50, noncomune: 80, occhi: 100, clacson: 100, cappello: 150, rara: 200, livrea: 250, metallizzata: 250,
  portafortuna: 300, epica: 400, elaborato: 400, festa: 600, leggendaria: 900,
});
/** Rarità in ordine: `player.rarity` è l'indice, 0 = Comune. */
export const RARITIES = Object.freeze([
  { id: 'comune', name: 'Comune', color: '#c9c3d6' }, { id: 'noncomune', name: 'Non comune', color: '#5bbf6a' }, { id: 'rara', name: 'Rara', color: '#4a90f0' },
  { id: 'epica', name: 'Epica', color: '#a85cf0' }, { id: 'leggendaria', name: 'Leggendaria', color: '#ffcf33' },
]);
/** Condizioni di una casella shiny: una vittoria con quel pilota su ogni pista di queste coppe. */
export const SHINY = Object.freeze({ cups: Object.freeze(['peperoncino', 'saetta', 'bussola']), cc: 150, laps: 3, foes: 7, skill: 'difficile' });

/** Medaglie a tempo, dalla più facile; l'ultima batte il fantasma del maestro. Si corre a questa cilindrata. */
export const MEDALS = Object.freeze(['bronzo', 'argento', 'oro', 'maestro']);
export const MEDAL_CC = 150;

/** Gradi della reliquia, dal più facile. Le casse fermano il cronometro per 1, 2 o 3 secondi; tutte rotte tolgono `allBonus`. */
export const RELIC_GRADES = Object.freeze(['zaffiro', 'oro', 'platino']);
export const RELIC = Object.freeze({ laps: 3, freeze: Object.freeze([1, 2, 3]), allBonus: 10 * TICK });
export const LETTERS = Object.freeze(['T', 'P', 'K']);
export const CRYSTALS = 20;

/** Eliminazione: quanti escono a ogni giro. */
export const KNOCKOUT_PER_LAP = 2;
/** Squadre: colore e simbolo insieme, perché il colore da solo non basta a tutti. */
export const TEAMS = Object.freeze([
  { id: 0, name: 'Sole', color: '#ff9a2e', mark: 'cerchio' }, { id: 1, name: 'Luna', color: '#4a90f0', mark: 'rombo' },
]);
export const MAX_ACCOUNTS = 8;

/** Le tre terre del Giro, in ordine. L'id è anche quello della mappa da guidare (getTrack); `cup` dà le quattro prove. */
export const LANDS = Object.freeze([
  { id: 'terracasa',    name: 'Valle Verde',   theme: 'prato',    cup: 'peperoncino', arena: 'cortile' },
  { id: 'terraestrema', name: 'Isole Estreme', theme: 'ghiaccio', cup: 'saetta',      arena: 'cratere' },
  { id: 'terramobile',  name: 'Terre Mutanti', theme: 'laguna',   cup: 'bussola',     arena: 'darsena' },
].map((l) => Object.freeze({ ...l, rival: RIVALS.find((r) => r.land === l.id).id })));
/** Colore del gettone di ogni pista: quattro per colore, mescolati tra le terre. I cristalli danno sempre il viola. */
export const TOKENS = Object.freeze({
  prato: 'rossa', spiaggia: 'verde', fabbrica: 'blu', bosco: 'rossa', ghiaccio: 'verde', vulcano: 'rossa', neon: 'blu', stelle: 'verde',
  rovine: 'blu', laguna: 'verde', scalo: 'rossa', crinale: 'blu',
});
/** Coppe di gemme: `need` gettoni di quel colore, quattro piste, un premio che non si compra (`kind`: kart o tipo di articolo in shared/garage.js). */
export const GEMS = Object.freeze([
  { id: 'rossa', name: 'Gemma rossa', color: '#ff5a5a', need: 4, tracks: ['prato', 'bosco', 'vulcano', 'scalo'],     prize: { kind: 'kart', id: 'carrello' } },
  { id: 'verde', name: 'Gemma verde', color: '#5bd67a', need: 4, tracks: ['spiaggia', 'ghiaccio', 'stelle', 'laguna'], prize: { kind: 'livery', id: 'smeraldo' } },
  { id: 'blu',   name: 'Gemma blu',   color: '#4a90f0', need: 4, tracks: ['fabbrica', 'neon', 'rovine', 'crinale'],  prize: { kind: 'charm', id: 'zaffiro' } },
  { id: 'viola', name: 'Gemma viola', color: '#a85cf0', need: 3, tracks: ['spiaggia', 'neon', 'rovine', 'crinale'],  prize: { kind: 'party', id: 'ametista' } },
]);
/**
 * Le cilindrate dell'Avventura, tutte aperte da subito: quella scelta vale in ogni mondo e decide anche gli avversari. `skill`: la bravura che dà quella cilindrata nelle coppe;
 * `field`: la loro bravura dalla prima gara all'ultima (`least`: sotto non calano mai, così i difficili restano tali); `rival` e `rematch`: quella del rivale e del boss finale nella rivincita.
 */
const HARD_FIELD = { skill: 'difficile', field: Object.freeze([0.93, 1]), least: 0.72, rival: 0.95, rematch: 1 };
export const GIRO_CLASSES = Object.freeze([
  { cc: 50, skill: 'facile', field: Object.freeze([0.24, 0.3]), rival: 0.2, rematch: 0.3 },
  { cc: 100, skill: 'normale', field: Object.freeze([0.64, 0.94]), least: 0.5, rival: 0.6, rematch: 0.7 },
  { cc: 150, ...HARD_FIELD },
  { cc: 200, ...HARD_FIELD },
].map(Object.freeze));
/** Che cosa dà l'Avventura oltre a gemme e reliquie: `rivincita` a chi vince la rivincita col boss finale, `tutto` a chi vince tutte le prove (`honorsOf` in giro/rules.js). */
export const GIRO_PRIZES = Object.freeze([
  { id: 'rivincita', title: Object.freeze({ id: 'fuoriclasse', name: 'Fuoriclasse' }) },
  { id: 'tutto', prize: Object.freeze({ kind: 'paint', id: 'cangiante' }) },
].map(Object.freeze));
/** Che cosa danno le dodici reliquie quando sono tutte almeno di quel grado (2 oro, 3 platino), a qualunque cilindrata. Premi e titoli come in GIRO_PRIZES. */
export const RELIC_PRIZES = Object.freeze([
  { grade: 2, prize: Object.freeze({ kind: 'paint', id: 'zecchino' }) },
  { grade: 3, prize: Object.freeze({ kind: 'paint', id: 'platino' }), title: Object.freeze({ id: 'imprendibile', name: 'Imprendibile' }) },
].map(Object.freeze));
