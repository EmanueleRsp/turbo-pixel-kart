// Ciò che è di questo gioco e non dell'altro: porta, nome, piloti, aspetto in più e rivali dell'Avventura. Lo riesporta constants.js: il resto del codice importa di lì.

export const PORT = 4242;          // Turbo Pets Kart usa 4243: i due giochi possono stare accesi insieme
/** Quale gioco è: in LAN due giochi diversi non si collegano, e da qui vengono le chiavi del salvataggio. */
export const GAME = 'pixel';

// Statistiche da 1 a 5; quella del pilota e quella del kart si sommano (2..10, media 6).
// colors: corpo, chiaro, accento. La somma delle statistiche è 15 per tutti.
export const CHARACTERS = Object.freeze([
  { id: 'gatto',  name: 'Miciotto', desc: 'Gatto rosso, equilibrato',      quip: 'Parto quando mi va. Cioè adesso.', stats: { speed: 3, accel: 3, weight: 3, handling: 3, traction: 3 }, colors: ['#e8762c', '#fff1d6', '#2f4fa8'] },
  { id: 'rana',   name: 'Ranocchia', desc: 'Leggera, scatta subito',       quip: 'Un salto e sono già davanti. Cra!', stats: { speed: 2, accel: 5, weight: 1, handling: 4, traction: 3 }, colors: ['#4fbf4a', '#e9f7b0', '#c23b57'] },
  { id: 'robot',  name: 'Bullone',  desc: 'Robot pesante e veloce',        quip: 'Calcolo fatto: arrivo primo. Forse.', stats: { speed: 5, accel: 1, weight: 5, handling: 2, traction: 2 }, colors: ['#9fb2c4', '#48e0e8', '#d8453a'] },
  { id: 'volpe',  name: 'Fiammella', desc: 'Volpe agile in curva',         quip: 'Conosco una scorciatoia. Non te la dico.', stats: { speed: 3, accel: 3, weight: 2, handling: 5, traction: 2 }, colors: ['#d9531e', '#fff6ea', '#3a2a4d'] },
  { id: 'polpo',  name: 'Tentacolo', desc: 'Polpo, tiene su ogni fondo',   quip: 'Ventose sul volante: non mi stacco più.', stats: { speed: 3, accel: 3, weight: 2, handling: 2, traction: 5 }, colors: ['#8a4fd0', '#f0b8ff', '#f2c230'] },
  { id: 'orso',   name: 'Brunone',  desc: 'Orso, sposta chiunque',         quip: 'Permesso. Passo io.', stats: { speed: 4, accel: 2, weight: 5, handling: 2, traction: 2 }, colors: ['#7a4a2a', '#e6c79a', '#2f9e6b'] },
  { id: 'drago',  name: 'Scintilla', desc: 'Draghetta, gran velocità',     quip: 'Scaldo il motore. A fiammate.', stats: { speed: 5, accel: 2, weight: 3, handling: 3, traction: 2 }, colors: ['#d23a5e', '#ffd75e', '#3b7dd8'] },
  { id: 'pinguino', name: 'Ghiacciolo', desc: 'Pinguino, scatto e tenuta', quip: 'Ghiaccio? Finalmente si ragiona.', stats: { speed: 2, accel: 4, weight: 2, handling: 3, traction: 4 }, colors: ['#27324f', '#ffffff', '#f5a623'] },
  { id: 'squalo', name: 'Pinna',     desc: 'Squalo velocissimo, scatta poco', quip: 'Se vedi una pinna, è già tardi.', stats: { speed: 5, accel: 1, weight: 4, handling: 3, traction: 2 }, colors: ['#3d7ea6', '#f2f7f7', '#ff8a3c'] },
  { id: 'elefante', name: 'Trombone', desc: 'Elefante, il più pesante',   quip: 'Mi ricordo di chi mi ha tamponato.', stats: { speed: 3, accel: 2, weight: 5, handling: 2, traction: 3 }, colors: ['#a39cc0', '#f2b6c4', '#d9423f'] },
  { id: 'scimmia', name: 'Liana',     desc: 'Scimmia agile in curva',      quip: 'Le curve? Mi ci appendo.', stats: { speed: 2, accel: 4, weight: 2, handling: 5, traction: 2 }, colors: ['#a5602c', '#f6d3a4', '#ffd23f'] },
  { id: 'unicorno', name: 'Stellina', desc: 'Unicorno, scatto e sterzo',   quip: 'Il corno serve a prendere la mira.', stats: { speed: 2, accel: 5, weight: 2, handling: 4, traction: 2 }, colors: ['#f6f0fa', '#ff8fc8', '#5fc9e6'] },
  { id: 'dinosauro', name: 'Dentone', desc: 'Dinosauro pesante e veloce',  quip: 'Ho le braccia corte, ma il volante lo tengo.', stats: { speed: 4, accel: 1, weight: 5, handling: 3, traction: 2 }, colors: ['#1f9c8a', '#f7e7a6', '#f0702e'] },
  { id: 'procione', name: 'Mascherino', desc: 'Procione, leggero e svelto', quip: 'Le monete? Erano già mie. Giuro.', stats: { speed: 3, accel: 4, weight: 1, handling: 4, traction: 3 }, colors: ['#8b8592', '#f1ece4', '#e5484d'] },
  { id: 'mucca', name: 'Macchia',     desc: 'Mucca, tiene su ogni terreno', quip: 'Sul prato gioco in casa.', stats: { speed: 3, accel: 2, weight: 3, handling: 2, traction: 5 }, colors: ['#faf6ee', '#f4a7b3', '#3f7fd8'] },
  { id: 'alieno', name: 'Zorp',       desc: 'Alieno equilibrato, più o meno', quip: 'Da noi si guida contromano.', stats: { speed: 3, accel: 4, weight: 3, handling: 2, traction: 3 }, colors: ['#b4de3c', '#ecffb0', '#d63f9b'] },
]);
/** Aspetto a scelta del giocatore: non cambia la guida. '' = niente cappello; 'dot' = occhi normali del pilota. `fancy`: cappello elaborato, costa di più. */
export const HATS = Object.freeze([
  { id: '', name: 'Niente' }, { id: 'crown', name: 'Corona' }, { id: 'tophat', name: 'Cilindro' }, { id: 'propeller', name: 'Elica' }, { id: 'halo', name: 'Aureola' },
  { id: 'wizard', name: 'Mago' }, { id: 'beanie', name: 'Berretto' }, { id: 'tinyduck', name: 'Paperella' },
  { id: 'paglia', name: 'Paglia' }, { id: 'cuoco', name: 'Cuoco' }, { id: 'festa', name: 'Festa' }, { id: 'tocco', name: 'Laurea' },
  { id: 'pirata', name: 'Pirata', fancy: true }, { id: 'vichingo', name: 'Vichingo', fancy: true }, { id: 'torta', name: 'Torta', fancy: true }, { id: 'veliero', name: 'Veliero', fancy: true },
]);
export const EYES = Object.freeze([
  { id: 'dot', name: 'Normali' }, { id: 'star', name: 'Stelle' }, { id: 'cross', name: 'Croci' }, { id: 'ring', name: 'Tondi' }, { id: 'swirl', name: 'Spirali' }, { id: 'round', name: 'Dolci' },
]);
/** Il pilota che si usa quando quello scritto non esiste. */
export const PLAIN_CHAR = 'gatto';
/** Il campo del biglietto da visita in rete che dice il pilota preferito. */
export const CARD_CHAR = 'pilot';
/** Il secondo nome dei bot, per quando lo stesso pilota corre due volte; dalla terza copia roster.js aggiunge il numero. */
export const BOT_NAMES = Object.freeze({
  gatto: 'Briciola', rana: 'Girino', robot: 'Rondella', volpe: 'Tizzone', polpo: 'Ventosa', orso: 'Miele', drago: 'Brace', pinguino: 'Brina',
  squalo: 'Scoglio', elefante: 'Nocciolina', scimmia: 'Banana', unicorno: 'Cometa', dinosauro: 'Fossile', procione: 'Bidone', mucca: 'Panna', alieno: 'Blip',
});

/**
 * I quattro rivali dell'Avventura: uno per terra, nell'ordine delle terre, e per ultimo quello del finale (`land` null). `char` è il pilota, `body` il suo kart, `track` dove si fa
 * il duello, `voice` il repertorio di mosse e suoni (shared/sim/duel/cast.js), `fx` gli effetti (client/render/rival-fx.js), `dress` il vestito con cui si presenta, `den` il nome della sua tana;
 * `she` se il boss è una femmina.
 */
export const RIVALS = Object.freeze([
  { id: 'rana', char: 'rana', body: 'tinozza', land: 'terracasa', track: 'prato', cry: 'Cra!', voice: 'banane', fx: 'clacson', dress: { hat: 'tophat', eyes: 'dot' }, den: 'Capanna', she: true },
  { id: 'drago', char: 'drago', body: 'fornace', land: 'terraestrema', track: 'vulcano', cry: 'Vrooff!', voice: 'fuoco', fx: 'fuoco', dress: { hat: 'vichingo', eyes: 'dot' }, den: 'Fucina', she: true },
  { id: 'polpo', char: 'polpo', body: 'gommone', land: 'terramobile', track: 'laguna', cry: 'Blub!', voice: 'bolle', fx: 'acqua', dress: { hat: 'pirata', eyes: 'dot' }, den: 'Batiscafo' },
  { id: 'orso', char: 'orso', body: 'rullo', land: null, track: 'crinale', cry: 'Grrr.', voice: 'rullo', fx: 'stazza', dress: { hat: 'crown', eyes: 'dot' }, den: 'Fortino' },
].map((r) => Object.freeze({ ...r, dress: Object.freeze(r.dress) })));
/** Andatura in più di ogni boss a ciascuna cilindrata: i tre dei mondi, quello del finale e il finale nella rivincita. Si tara con tools/duelli.mjs, che si rilancia se cambiano i boss. */
export const DUEL_PUSH = Object.freeze({ 50: [-0.02, 0.03, 0.03, 0.045, 0.05], 100: [-0.01, -0.02, -0.035, -0.04, -0.07], 150: [-0.06, -0.01, -0.1, -0.06, -0.1], 200: [0.01, 0.05, 0.01, 0.005, 0.02] });
