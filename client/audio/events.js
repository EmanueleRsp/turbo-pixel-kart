// Dagli eventi della simulazione ai suoni. Ogni voce: (evento, contesto) → [nome, opzioni] | null.
// `local`: l'evento riguarda un giocatore di questo schermo. Senza `pos: false` il suono è collocato nello spazio.
import { RIVALS, SURF } from '/shared/constants.js';
import { spatial } from './spatial.js';
import { hornSound } from './sfx-defs.js';
import { isHushed, seenHere } from '../game/veil.js';

// I suoni di un rivale vanno per repertorio di mosse, non per chi è.
const voiceOf = (id) => RIVALS.find((r) => r.id === id)?.voice;
const only = (name, o) => (e, c) => (c.local ? [name, o] : null);
const USE = {
  buccia: 'posa', buccia3: 'posa', bomba: 'posa', disco: 'lancio', disco3: 'lancio', cacciatore: 'lancio', cacciatore3: 'lancio',
  corona: 'razzofine', fuoco: 'fuoco', boomerang: 'boomerang', pianta: 'pianta', molla: 'molla', otto: 'otto',
  // Questi hanno già il loro evento dedicato (turbo, stella, fulmine…): un suono solo.
  peperone: null, peperone3: null, peperoneoro: null, stella: null, fulmine: null, razzo: null, inchiostro: null, fantasma: 'fantasma',
  megafono: null, moneta: null, cassa: 'posa', ampolla: 'lancio', scudo: null, velo: null,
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
  itemUse: (e) => (USE[e.item] ? [USE[e.item], e.pow ? { rate: 1.18 } : {}] : null),
  itemHit: (e) => [HIT[e.kind] || 'testacoda'],
  blocked: () => ['parato'],
  rivalCue: (e, c) => [`rivale_${voiceOf(e.id)}`, { global: !!c.kart?.duel?.solo, far: 1.6 }],
  rivalMove: (e, c) => [`mossa_${voiceOf(e.id)}`, { global: !!c.kart?.duel?.solo, far: 1.4 }],
  rivalWeak: (e, c) => (e.t > 0 && c.kart?.duel?.solo ? ['debole', { global: true }] : null),
  rivalHit: () => ['testacoda', { vol: 0.8 }],
  coin: (e, c) => ['moneta', { vol: c.local ? 1 : 0.35 }],
  powerUp: only('potenza'),
  letter: () => ['lettera'],
  crate: (e) => [e.left ? 'rompicassa' : 'tuttelecasse', { rate: 0.9 + e.s * 0.1 }],
  crystal: (e) => ['cristallo', { rate: 1 + (e.left ? 0 : 0.2) }],
  coinsLost: (e) => (e.n > 0 ? ['perdimonete'] : null),
  explosion: (e) => [e.item === 'instabile' ? 'instabile' : 'esplosione', { far: 1.6 }],
  shellBounce: () => ['rimbalzo'],
  entityGone: () => ['svanisce'],
  lightning: () => ['fulmine', { global: true }],
  ink: () => ['inchiostro', { vol: 0.9 }],
  starStart: () => ['stellainizio'],
  starEnd: () => ['stellafine'],
  bulletStart: () => ['razzoinizio'],
  bulletEnd: () => ['razzofine'],
  horn: () => ['megafono', { far: 1.4 }],
  honk: (e, c) => [hornSound(c.kart?.horn, c.kart?.char), { far: 1.2 }],
  steal: () => ['fantasma'],
  plantBite: () => ['morso'],
  crateOn: () => ['cassa'],
  crateTick: (e, c) => ['ticchettio', { vol: c.local ? 1 : 0.6, rate: 1 + 0.18 * (3 - Math.min(3, e.n ?? 3)) }],
  crateShake: only('scrollata'),
  crateOff: () => ['liberato'],
  shieldOn: () => ['bolla'],
  shieldPop: () => ['bollascoppia'],
  shieldEnd: only('bollafine'),
  cloudOn: () => ['nuvola'],
  veilOn: (e) => ['velo', e.pow ? { rate: 1.12 } : {}],
  veilOff: () => ['velofine'],
  lap: only('giro'),
  wrongWay: only('contromano'),
  balloonLost: () => ['palloncino'],
  balloonStolen: () => ['rubato'],
  eliminated: () => ['eliminato'],
  toy: (e) => ['urto', { vol: 0.5 + 0.4 * (e.pow ?? 0.5), rate: 1.25 + ((e.toy * 7) % 5) / 14 }],
  ring: (e, c) => (c.local ? ['anello', { vol: 0.55 + 0.08 * (e.s ?? 0), rate: 1 + 0.12 * (e.s ?? 0) }] : null),
  trackWarn: () => ['preavviso', { global: true }],
  trackChange: () => ['cambio', { global: true }],
  redWarning: (e, c) => (c.local ? ['pericolo', { rate: near(e.dist) }] : null),
  blueWarning: (e, c) => (c.local ? ['pericoloblu', { rate: near(e.dist) }] : null),
};
/** Eventi senza un suono proprio: li gestiscono la musica, il HUD o la schermata (nei varchi: si parte, si sceglie o è chiuso). */
export const SILENT = ['itemSwap', 'finalLap', 'finish', 'lateFinish', 'raceOver', 'portal', 'door'];

// `pow` è la velocità d'impatto in unità/s oppure, se piccola, già una frazione.
function loud(pow) {
  if (pow === undefined) return 0.7;
  const p = pow > 1.5 ? pow / 220 : pow;
  return Math.max(0.25, Math.min(1, p));
}
const near = (d) => 1 + 0.35 * (1 - Math.min(1, Math.max(0, (d ?? 400) / 600)));

/** Traduce un evento in {name, vol, pan, rate} oppure null. `seats`: chi gioca qui (nessuno, se si guarda soltanto). */
export function soundFor(e, { karts, localIdxs, seats = localIdxs, theme }) {
  const make = MAP[e.type];
  const robbed = e.type === 'steal' && localIdxs.includes(e.from);   // chi è derubato lo sente sempre, ma non da dove
  if (!make || (isHushed(e) && !robbed && !seenHere(karts, seats, karts[e.k]))) return null;   // chi non lo vede non lo sente passare
  const local = robbed || localIdxs.includes(e.k);
  const r = make(e, { local, theme, kart: karts[e.k] });
  if (!r) return null;
  const [name, o = {}] = r;
  const base = o.vol ?? 1, rate = o.rate ?? 1;
  if (o.global || local) return { name, vol: base, pan: 0, rate };
  const k = karts[e.k], x = e.x ?? k?.x, y = e.y ?? k?.y;
  if (x === undefined) return { name, vol: base * 0.5, pan: 0, rate };
  const s = spatial(x, y, localIdxs.map((i) => karts[i]).filter(Boolean));
  return { name, vol: Math.min(1, s.vol * (o.far ?? 1)) * base * 0.85, pan: s.pan, rate };
}
