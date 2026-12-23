// Fonte unica di enumerazioni, tabelle e numeri condivisi. Contratto: docs/CONTRATTI.md
export const TICK = 60;
export const DT = 1 / TICK;
export const WORLD = 4096;          // lato del mondo in unità
export const CELL = 4;              // unità per cella della griglia superfici
export const GRID = WORLD / CELL;   // 1024
export const MAX_KARTS = 12;
export const KART_R = 14;           // raggio di collisione
export const GRAVITY = 520;         // unità/s²
export const PORT = 4242;

export const SURF = Object.freeze({
  OFFROAD: 0, ROAD: 1, WALL: 2, VOID: 3, WATER: 4, BOOST: 5, RAMP: 6, GLIDE: 7,
  ICE: 8, ANTIGRAV: 9, MUD: 10, SHALLOW: 11,
});
// VOID e WATER fanno cadere (WATER comprende la lava: cambia solo il tema). SHALLOW rallenta appena.

export const PHASE = Object.freeze({ COUNTDOWN: 'countdown', RACING: 'racing', FINISHED: 'finished' });
export const MODE = Object.freeze({ RACE: 'race', TRIAL: 'trial', BATTLE: 'battle' });
export const COUNTDOWN_TICKS = 4 * TICK; // 3-2-1-VIA: 'countdown' {n} a 3,2,1 e 'go' allo zero

/** Velocità massima di base (unità/s) prima di statistiche, monete e turbo. */
export const BASE_SPEED = 336;
/** Quanto il gioco è più svelto dei 300 su cui sono disegnate le piste: scala ciò che deve restare al passo (salti, freno, spinta). */
export const PACE = BASE_SPEED / 300;
export const CC = Object.freeze({
  50: { speed: 0.82, bot: 0.86 }, 100: { speed: 1.0, bot: 0.93 },
  150: { speed: 1.18, bot: 0.935 }, 200: { speed: 1.45, bot: 0.905 },
});

// Statistiche da 1 a 5; quella del pilota e quella del kart si sommano (2..10, media 6).
export const CHARACTERS = Object.freeze([
  { id: 'gatto',  name: 'Miciotto', desc: 'Gatto rosso, equilibrato',      stats: { speed: 3, accel: 3, weight: 3, handling: 3, traction: 3 }, colors: ['#e8762c', '#fff1d6', '#2f4fa8'] },
  { id: 'rana',   name: 'Ranocchia', desc: 'Leggera, scatta subito',       stats: { speed: 2, accel: 5, weight: 1, handling: 4, traction: 3 }, colors: ['#4fbf4a', '#e9f7b0', '#c23b57'] },
  { id: 'robot',  name: 'Bullone',  desc: 'Robot pesante e veloce',        stats: { speed: 5, accel: 1, weight: 5, handling: 2, traction: 2 }, colors: ['#9fb2c4', '#48e0e8', '#d8453a'] },
  { id: 'volpe',  name: 'Fiammella', desc: 'Volpe agile in curva',         stats: { speed: 3, accel: 3, weight: 2, handling: 5, traction: 2 }, colors: ['#d9531e', '#fff6ea', '#3a2a4d'] },
  { id: 'polpo',  name: 'Tentacolo', desc: 'Polpo, tiene su ogni fondo',   stats: { speed: 3, accel: 3, weight: 2, handling: 2, traction: 5 }, colors: ['#8a4fd0', '#f0b8ff', '#f2c230'] },
  { id: 'orso',   name: 'Brunone',  desc: 'Orso, sposta chiunque',         stats: { speed: 4, accel: 2, weight: 5, handling: 2, traction: 2 }, colors: ['#7a4a2a', '#e6c79a', '#2f9e6b'] },
  { id: 'drago',  name: 'Scintilla', desc: 'Draghetta, gran velocità',     stats: { speed: 5, accel: 2, weight: 3, handling: 3, traction: 2 }, colors: ['#d23a5e', '#ffd75e', '#3b7dd8'] },
  { id: 'pinguino', name: 'Ghiacciolo', desc: 'Pinguino, scatto e tenuta', stats: { speed: 2, accel: 4, weight: 2, handling: 3, traction: 4 }, colors: ['#27324f', '#ffffff', '#f5a623'] },
]);
export const KARTS = Object.freeze([
  { id: 'classico', name: 'Classico',  stats: { speed: 3, accel: 3, weight: 3, handling: 3, traction: 3 } },
  { id: 'freccia',  name: 'Freccia',   stats: { speed: 5, accel: 1, weight: 3, handling: 2, traction: 2 } },
  { id: 'bolla',    name: 'Bolla',     stats: { speed: 1, accel: 5, weight: 1, handling: 4, traction: 3 } },
  { id: 'carro',    name: 'Carrarmatino', stats: { speed: 4, accel: 2, weight: 5, handling: 1, traction: 4 } },
  { id: 'moto',     name: 'Vespino',   stats: { speed: 3, accel: 3, weight: 1, handling: 5, traction: 2 } },
  { id: 'fuoristrada', name: 'Fuoristrada', stats: { speed: 2, accel: 3, weight: 4, handling: 2, traction: 5 } },
]);

/** Oggetti. `slot`: carica iniziale; `hold`: si può tenere dietro come scudo; `back`: lanciabile indietro. */
export const ITEMS = Object.freeze({
  buccia:      { name: 'Buccia', charges: 1, hold: true, back: true },
  buccia3:     { name: 'Tripla buccia', charges: 3, orbit: true, back: true },
  disco:       { name: 'Dischetto', charges: 1, hold: true, back: true },
  disco3:      { name: 'Triplo dischetto', charges: 3, orbit: true, back: true },
  cacciatore:  { name: 'Cercatore', charges: 1, hold: true, back: true },
  cacciatore3: { name: 'Triplo cercatore', charges: 3, orbit: true, back: true },
  corona:      { name: 'Corona', charges: 1 },
  peperone:    { name: 'Peperoncino', charges: 1 },
  peperone3:   { name: 'Triplo peperoncino', charges: 3 },
  peperoneoro: { name: "Peperoncino d'oro", charges: 1 },
  stella:      { name: 'Stella', charges: 1 },
  fulmine:     { name: 'Fulmine', charges: 1 },
  razzo:       { name: 'Razzo pilota', charges: 1 },
  inchiostro:  { name: 'Calamaio', charges: 1 },
  bomba:       { name: 'Bomba', charges: 1, hold: true, back: true },
  fantasma:    { name: 'Fantasmino', charges: 1 },
  megafono:    { name: 'Megafono', charges: 1 },
  fuoco:       { name: 'Palle di fuoco', charges: 1, back: true },
  boomerang:   { name: 'Boomerang', charges: 1, back: true },
  pianta:      { name: 'Acchiappamosche', charges: 1 },
  moneta:      { name: 'Moneta', charges: 1 },
  molla:       { name: 'Molla', charges: 1 },
  otto:        { name: 'Jolly', charges: 1 },
});
export const ITEM_IDS = Object.freeze(Object.keys(ITEMS));

/** Tipi di entità mobili in race.entities (campo `type`). */
export const ENTITY_TYPES = Object.freeze([
  'buccia', 'disco', 'cacciatore', 'corona', 'bomba', 'fuoco', 'boomerang', 'moneta', 'esplosione',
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
]);
export const ARENAS = Object.freeze([
  { id: 'cortile', name: 'Arena Cortile', theme: 'prato' },
  { id: 'cratere', name: 'Arena Cratere', theme: 'vulcano' },
]);
export const CUPS = Object.freeze([
  { id: 'peperoncino', name: 'Coppa Peperoncino', tracks: ['prato', 'spiaggia', 'fabbrica', 'bosco'] },
  { id: 'saetta',      name: 'Coppa Saetta',      tracks: ['ghiaccio', 'vulcano', 'neon', 'stelle'] },
]);
export const THEMES = Object.freeze(['prato', 'spiaggia', 'fabbrica', 'bosco', 'ghiaccio', 'vulcano', 'neon', 'stelle']);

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
