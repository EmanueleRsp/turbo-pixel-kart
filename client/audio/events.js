// Dagli eventi della simulazione ai suoni. Ogni voce: (evento, contesto) → [nome, opzioni] | null.
// `local`: l'evento riguarda un giocatore di questo schermo. Senza `pos: false` il suono è collocato nello spazio.
import { SURF } from '/shared/constants.js';
import { spatial } from './spatial.js';

const only = (name, o) => (e, c) => (c.local ? [name, o] : null);
const USE = {
  buccia: 'posa', buccia3: 'posa', bomba: 'posa', disco: 'lancio', disco3: 'lancio', cacciatore: 'lancio', cacciatore3: 'lancio',
  corona: 'razzofine', fuoco: 'fuoco', boomerang: 'boomerang', pianta: 'pianta', molla: 'molla', otto: 'otto',
  // Questi hanno già il loro evento dedicato (turbo, stella, fulmine…): un suono solo.
  peperone: null, peperone3: null, peperoneoro: null, stella: null, fulmine: null, razzo: null, inchiostro: null, fantasma: 'fantasma',
  megafono: null, moneta: null,
};
const HIT = { spin: 'testacoda', tumble: 'capriola', squash: 'schiaccia', zap: 'scossa' };
const BOOST = { pad: 'freccia', pepper: 'peperoncino', trick: 'turbo1', start: 'scatto', slip: 'scia', spin: null, plant: 'turbo1', mini: null };

export const MAP = {
  countdown: () => ['conto', { global: true }],
  go: () => ['via', { global: true }],
  rocketStart: () => ['scatto'],
  stall: () => ['ingolfa'],
  hop: () => ['salto', { vol: 0.8 }],
  driftStart: () => ['derapata'],
  driftLevel: (e, c) => (c.local ? ['carica' + Math.max(1, Math.min(3, e.lv | 0))] : null),
  miniTurbo: (e) => ['turbo' + Math.max(1, Math.min(3, e.lv | 0))],
  boost: (e) => (BOOST[e.kind] ? [BOOST[e.kind]] : null),
  trick: () => ['acrobazia'],
  land: () => ['atterra'],
  bump: (e) => ['urto', { vol: loud(e.pow), rate: 0.92 + ((e.k * 37) % 10) / 60 }],
  wall: (e) => ['muro', { vol: loud(e.pow) }],
  fall: (e, c) => [e.surf === SURF.WATER ? (c.theme === 'vulcano' ? 'lava' : 'tuffo') : 'caduta'],
  respawn: () => ['ritorno'],
  slipstream: only('scia', { vol: 0.8 }),
  glideStart: () => ['planata'],
  glideEnd: () => ['fineplanata'],
  antigravBoost: () => ['antigrav'],
  boxHit: () => ['scatola'],
  itemGot: only('oggetto'),
  itemUse: (e) => (USE[e.item] ? [USE[e.item]] : null),
  itemHit: (e) => [HIT[e.kind] || 'testacoda'],
  blocked: () => ['parato'],
  coin: (e, c) => ['moneta', { vol: c.local ? 1 : 0.35 }],
  coinsLost: (e) => (e.n > 0 ? ['perdimonete'] : null),
  explosion: () => ['esplosione', { far: 1.6 }],
  shellBounce: () => ['rimbalzo'],
  entityGone: () => ['svanisce'],
  lightning: () => ['fulmine', { global: true }],
  ink: () => ['inchiostro', { vol: 0.9 }],
  starStart: () => ['stellainizio'],
  starEnd: () => ['stellafine'],
  bulletStart: () => ['razzoinizio'],
  bulletEnd: () => ['razzofine'],
  horn: () => ['megafono', { far: 1.4 }],
  steal: () => ['fantasma'],
  plantBite: () => ['morso'],
  lap: only('giro'),
  wrongWay: only('contromano'),
  balloonLost: () => ['palloncino'],
  balloonStolen: () => ['rubato'],
  eliminated: () => ['eliminato'],
  redWarning: (e, c) => (c.local ? ['pericolo', { rate: near(e.dist) }] : null),
  blueWarning: (e, c) => (c.local ? ['pericoloblu', { rate: near(e.dist) }] : null),
};
/** Eventi senza un suono proprio: li gestiscono la musica o il HUD. */
export const SILENT = ['finalLap', 'finish', 'raceOver'];

// `pow` è la velocità d'impatto in unità/s oppure, se piccola, già una frazione.
function loud(pow) {
  if (pow === undefined) return 0.7;
  const p = pow > 1.5 ? pow / 220 : pow;
  return Math.max(0.25, Math.min(1, p));
}
const near = (d) => 1 + 0.35 * (1 - Math.min(1, Math.max(0, (d ?? 400) / 600)));

/** Traduce un evento in {name, vol, pan, rate} oppure null. */
export function soundFor(e, { karts, localIdxs, theme }) {
  const make = MAP[e.type];
  if (!make) return null;
  const local = localIdxs.includes(e.k);
  const r = make(e, { local, theme });
  if (!r) return null;
  const [name, o = {}] = r;
  const base = o.vol ?? 1, rate = o.rate ?? 1;
  if (o.global || local) return { name, vol: base, pan: 0, rate };
  const k = karts[e.k], x = e.x ?? k?.x, y = e.y ?? k?.y;
  if (x === undefined) return { name, vol: base * 0.5, pan: 0, rate };
  const s = spatial(x, y, localIdxs.map((i) => karts[i]).filter(Boolean));
  return { name, vol: Math.min(1, s.vol * (o.far ?? 1)) * base * 0.85, pan: s.pan, rate };
}
