// Fisica del singolo kart. stepKart dipende solo da kart, comandi e pista (niente rng, niente altri kart):
// il client la riesegue più volte per la previsione in LAN e deve ottenere sempre lo stesso risultato.
import {
  BASE_SPEED, BOOSTS, CC, CELL, CHARACTERS, COIN_SPEED, DRIFT_LEVELS, DT, GRAVITY, GRID, KARTS, KART_R, MAX_COINS, NO_INPUT, SURF, TICK, WORLD,
} from '../constants.js';
import { cleanLook } from '../look.js';
import { angleDiff, approach, clamp, sign, wrapAngle } from '../math.js';
import { inTube } from '../track/tube.js';
import { initProgress, locate, prepareProgress, relocate } from './progress.js';
import { battleHit } from './battle.js';
import { POW, hasPow, setPow } from './items/power.js';
import { POWER } from './items/tuning.js';
import { attackFromVeil, reveal } from './items/veil.js';
import { crowded, truceTicks } from './truce.js';
import { spares, startSlot } from './teams.js';
import { PACE, isFast } from '../constants.js'; // quanto si va più svelti della taratura delle piste

// --- Taratura della guida -------------------------------------------------------------------------------------------
const HOP_V = 60, HOP_TICKS = 20;        // saltello breve (0,23 s): a 200cc la derapata deve cominciare prima della curva, non dentro
const DRIFT_STEER = 0.3;                 // sterzo minimo per impostare la derapata
const TRICK_WINDOW = 36;                 // tick dopo il salto in cui il tasto fa l'acrobazia
export const FALL_TICKS = 90;
const CARRY_TICKS = 58;              // caduta (1,5 s in tutto), di cui trasporto e discesa sul punto sicuro
export const FALL_COINS = 3;
const CARRY_Z = 76;
/** Dopo un cambio di pista, per questo tempo, chi cade non perde monete: potrebbe non aver avuto modo di evitarlo. */
export const GRACE = 2 * TICK;
const MAX_STEP = 6;                      // unità per sottopasso: meno del raggio, così nessun muro si salta
const PLAY = 2;                          // gioco ammesso nel contatto coi muri
const ROLL_V = 55, ROLL_ROOM = 12;       // velocità con cui da fermi si scivola attorno a un oggetto tondo, e spazio libero che serve
const NOSE_V = 70, NOSE_YAW = 5;         // sotto questa velocità, col muso contro un muro, sterzare gira il kart sul posto (rad/s)
const MAX_GLIDE_ASSIST = 420;
const STRAY_SINK = 170 * PACE;           // chi plana fuori dal corridoio, sul vuoto, scende in fretta
const GLIDE_SINK = 44 * PACE;            // chi va più svelto scende più in fretta: la planata atterra dove la pista la aspetta
// Imbardata in derapata = base + span · sterzo (rad/s a prontezza 1): stretta 1,7, neutra 0,95, larga 0,2.
// La neutra segue una curva tipica delle piste, la larga i curvoni: test/sim/guida.test.js lo controlla sulle piste vere.
export const DRIFT_YAW = Object.freeze({ base: 0.95, span: 0.75 });

/**
 * Quanto conta ogni statistica, all'estremo della scala (±1 = quattro punti sopra o sotto la media di pilota e kart).
 * Un punto vale all'incirca lo stesso dovunque, così una scheda si sceglie per gusto e non perché vince: nelle gare simulate
 * ogni kart sta tra 0,85 e 1,15 volte le vittorie attese. Chi tocca questi numeri rilancia `tools/sim-races.mjs --equilibrio`.
 */
const WORTH = Object.freeze({
  top: 0.022,       // velocità: punta
  push: 0.32,       // scatto: spinta da fermo e dopo un colpo
  mini: 0.38,       // scatto: durata del mini-turbo
  mass: 0.38,       // peso: chi sposta chi negli urti
  stun: 0.25,       // peso: quanto poco si resta in testacoda
  yaw: 0.13,        // sterzo: prontezza
  scrub: 0.8,       // sterzo: quanta parte della velocità persa girando si risparmia
  spark: 0.2,       // sterzo: quanto in fretta si caricano le scintille
  grip: 0.24,       // tenuta: presa a terra
  track: 0.17,      // tenuta: durata delle spinte prese dalla pista (frecce, salti, scie)
});
/** Turbo che vengono dalla pista e non da un oggetto o da una derapata. */
const TRACK_BOOSTS = new Set(['pad', 'trick', 'slip', 'spin']);

const GRIP = { [SURF.ICE]: 2.7, [SURF.MUD]: 6, [SURF.OFFROAD]: 6.5, [SURF.SHALLOW]: 8 };
const ROAD_GRIP = 10, DRIFT_GRIP = 5.5, AIR_GRIP = 1.6;

// --- Statistiche ----------------------------------------------------------------------------------------------------
const byId = (list, id) => list.find((e) => e.id === id) || list[0];
const statCache = new Map();
/** Statistiche sommate di pilota e kart, da −1 a 1 (0 = media). */
export function statsOf(k) {
  const key = k.char + '|' + k.body;
  let s = statCache.get(key);
  if (!s) {
    const a = byId(CHARACTERS, k.char).stats, b = byId(KARTS, k.body).stats;
    s = {};
    for (const n of ['speed', 'accel', 'weight', 'handling', 'traction']) s[n] = (a[n] + b[n] - 6) / 4;
    statCache.set(key, s);
  }
  return s;
}
/** Quanto dura uno stordimento rispetto alla media: i pesanti ne escono prima. Lo usa anche chi disegna il testacoda. */
export const stunScale = (k) => 1 - WORTH.stun * statsOf(k).weight;
/** Durata di una spinta presa dalla pista: chi ha tenuta la scarica a terra più a lungo. */
const trackBoost = (k, t) => Math.round(t * (1 + WORTH.track * statsOf(k).traction));
export function kartMass(k) {
  let m = 1 + WORTH.mass * statsOf(k).weight;
  if (k.shrinkT > 0) m *= 0.4;
  if (k.starT > 0 || k.bulletT > 0) m *= 3;
  return m;
}
export const kartRadius = (k) => (k.shrinkT > 0 ? KART_R * 0.65 : KART_R);

const ccSpeed = (race) => (CC[race.config.cc] || CC[100]).speed;

/** Velocità massima del kart su asfalto, senza turbo né malus: è il riferimento per sterzo e soglie. */
export function cruiseSpeed(race, k) {
  return BASE_SPEED * ccSpeed(race) * (1 + WORTH.top * statsOf(k).speed) * (1 + COIN_SPEED * Math.min(MAX_COINS, k.coins));
}

/** Prontezza di sterzo. Alle cilindrate alte si sterza un po' di più, ma non in proporzione: a 200cc bisogna frenare o derapare. */
export const handlingOf = (race, k) => (1 + WORTH.yaw * statsOf(k).handling) * ccSpeed(race) ** 0.45 * PACE ** 0.8;

/** Tenuta laterale a terra (quanto in fretta la velocità segue il muso, 1/s). */
export function groundGrip(k, drifting) {
  const { weight, traction } = statsOf(k), grip = (GRIP[k.surf] ?? ROAD_GRIP) * (1 + WORTH.grip * traction);
  return (drifting ? Math.min(grip, DRIFT_GRIP * (1 + 0.1 * traction - 0.06 * weight)) : grip) * (k.inkT > 0 && hasPow(k, POW.inchiostro) ? POWER.slick : 1);
}

function surfaceFactor(race, k) {
  const t = statsOf(k).traction;
  switch (k.surf) {
    case SURF.OFFROAD: return race.config.rules?.roam ? 0.8 + 0.05 * t : 0.5 + 0.09 * t;   // in giro per una terra il prato è fatto per andarci
    case SURF.MUD: return 0.58 + 0.09 * t;
    case SURF.SHALLOW: return 0.86 + 0.05 * t;
    default: return 1;
  }
}

/** Velocità massima in questo istante, con tutto: fondo, turbo, stella, monete, rimpicciolimento. */
export function kartMaxSpeed(race, k) {
  let m = cruiseSpeed(race, k);
  const rush = Math.max(k.boostT > 0 ? k.boostMul : 1, k.starT > 0 ? 1.16 : 1, k.bulletT > 0 ? 1.6 : 1);
  if (rush > 1) m *= rush;
  else if (k.onGround || k.hopT > 0) m *= surfaceFactor(race, k);
  if (k.shrinkT > 0) m *= 0.74;
  if (k.squashT > 0) m *= 0.62;
  if (k.cloudT > 0 && !(k.starT > 0 || k.bulletT > 0)) m *= CLOUD_SLOW;
  if (k.gliding) m *= 1 - 0.13 * k.pitch;
  if (k.bot && k.ai && k.ai.pace > 0) m *= clamp(k.ai.pace, 0.6, k.duel?.solo ? k.duel.cap : 1.12); // andatura decisa dal bot (abilità, elastico); in un duello il rivale ha più margine
  return m;
}

/** Nessun colpo lo può toccare. */
export function isUntouchable(k) {
  return k.starT > 0 || k.bulletT > 0 || k.ghostT > 0 || k.invT > 0 || k.respawnT > 0 || k.finished || k.out;
}

// --- Creazione ------------------------------------------------------------------------------------------------------
export function createKart(player, idx, race) {
  const st = race.track.starts[startSlot(race.config, race.track.starts, idx)];
  const k = {
    idx, id: player.id ?? `k${idx}`, name: player.name ?? `Pilota ${idx + 1}`, char: byId(CHARACTERS, player.char).id, body: byId(KARTS, player.body).id,
    ...cleanLook(player), // solo aspetto: la guida non lo guarda
    color: player.color ?? null, team: player.team ?? null, bot: !!player.bot, skill: Number.isFinite(player.skill) ? player.skill : 0.6,
    x: st.x, y: st.y, z: 0, vx: 0, vy: 0, vz: 0, ang: wrapAngle(st.ang), steer: 0, speed: 0, surf: SURF.ROAD, onGround: true,
    drift: 0, charge: 0, driftLv: 0, hopT: 0, prevDrift: false, gliding: false, glideT: 0, pitch: 0, trickOk: 0, trickT: 0, tricked: false,
    boostT: 0, boostMul: 1, boostKind: null, slipT: 0, antigrav: false,
    spinT: 0, spinKind: null, invT: 0, squashT: 0, wallT: 0,
    starT: 0, shrinkT: 0, bulletT: 0, inkT: 0, ghostT: 0, plantT: 0, pepperT: 0,
    crateT: 0, crateN: 0, shieldT: 0, cloudT: 0, veilT: 0,
    pow: 0, // segni degli effetti potenziati in corso (items/power.js)
    coins: 0, items: [null, null], roulette: [0, 0], held: null, orbit: null,
    startCharge: 0, stallT: 0,
    seg: 0, s: 0, safeS: 0, lap: 0, prog: 0, cp: 0, sec: 0, lost: false, cutT: 0, wrongT: 0, outT: 0,
    rank: idx + 1, finished: false, finishTick: 0, lateTick: 0, lapStart: 0, lapTimes: [], wrongWay: false, respawnT: 0,
    balloons: 0, score: 0, out: false, outTick: 0, outRound: 0, quit: false, gone: false, awayT: 0, prevItem: false, ai: {},
  };
  initProgress(race.track, k);
  k.surf = surfOf(race.track, k.x, k.y);
  return k;
}

// --- Turbo, colpi, ricomparsa ---------------------------------------------------------------------------------------
/** Accende un turbo. `t`: durata in tick, se diversa da quella di tabella (mini-turbo per livello, partenza). */
export function applyBoost(race, k, kind, t = BOOSTS[kind].t) {
  if (k.spinT > 0 || k.respawnT > 0 || k.out) return;
  const { mul } = BOOSTS[kind];
  if (TRACK_BOOSTS.has(kind)) t = trackBoost(k, t);
  if (k.boostT <= 0 || mul >= k.boostMul) {
    k.boostT = k.boostT > 0 && mul === k.boostMul ? Math.max(t, k.boostT) : t;
    k.boostMul = mul;
    k.boostKind = kind;
  } else {
    // Un turbo più debole non spegne quello in corso: lo allunga in proporzione alla sua forza.
    k.boostT += Math.round((t * (mul - 1) / (k.boostMul - 1)) * 0.5);
  }
  race.emit('boost', { k: k.idx, kind });
}

function endGlide(race, k) {
  if (!k.gliding) return;
  k.gliding = false; k.pitch = 0; k.glideT = 0;
  race.emit('glideEnd', { k: k.idx });
}
function stopDrift(k) { k.drift = 0; k.charge = 0; k.driftLv = 0; }

function loseCoins(race, k, n) {
  const lost = k.finished ? 0 : Math.min(k.coins, n);   // al traguardo il conto è chiuso
  if (lost > 0) { k.coins -= lost; race.emit('coinsLost', { k: k.idx, n: lost }); }
}

const CLOUD_SLOW = 0.84;      // nuvola dell'ampolla: si sente, ma col turbo ci si difende ancora
const SHIELD_INV = 45;        // tick di respiro dopo che la bolla ha parato: chi l'ha rotta è ancora addosso

/** La bolla scudo si prende il colpo al posto del kart. Da chiamare dopo aver escluso chi è già invulnerabile. */
export function absorbHit(race, k, by = -1, item = null) {
  if (!(k.shieldT > 0)) return false;
  k.shieldT = 0;
  k.invT = Math.max(k.invT, SHIELD_INV);
  race.emit('shieldPop', { k: k.idx, by, item });
  return true;
}

export const HITS = {
  spin:   { stun: 58, keep: 0.45, coins: 3 },
  tumble: { stun: 84, keep: 0.12, coins: 3, vz: 175 },
  squash: { stun: 32, keep: 0.1,  coins: 3, flat: 150 },
  zap:    { stun: 40, keep: 0.4,  coins: 1 },
};
/** Colpisce un kart. false se era immune o se il colpo è di un compagno. `by`: indice di chi colpisce (−1 nessuno), `item`: causa, `long`: quante volte lo stordimento normale, `coins`: monete che perde, se non quelle solite, `touch`: chi colpisce lo fa addosso, col kart o con ciò che porta, e se era invisibile si scopre. */
export function hitKart(race, k, kind, { by = -1, item = null, long = 1, coins, touch = false } = {}) {
  if (isUntouchable(k) || spares(race, by, k) || absorbHit(race, k, by, item)) return false;
  const h = HITS[kind] || HITS.spin;
  k.spinT = Math.round(h.stun * stunScale(k) * long);
  setPow(k, POW.botta, long > 1);
  k.spinKind = kind === 'zap' ? 'spin' : kind in HITS ? kind : 'spin';
  // A tu per tu e in battaglia il fulmine lascia vulnerabili quasi subito: da piccoli si può essere schiacciati.
  k.invT = k.spinT + (kind === 'zap' && !crowded(race) ? 8 : truceTicks(race));
  k.vx *= h.keep; k.vy *= h.keep;
  if (h.vz) { k.vz = Math.max(k.vz, h.vz); k.onGround = false; }
  if (h.flat) k.squashT = h.flat;
  k.crateT = 0; k.crateN = 0; // un colpo fa volare via anche la cassa: una punizione per volta
  reveal(k);                  // e chi era invisibile riappare
  if (touch && by >= 0) attackFromVeil(race.karts[by]);
  if (kind === 'zap') k.shrinkT = clamp(500 - 28 * k.rank, 170, 480); // chi è davanti resta piccolo più a lungo
  stopDrift(k);
  endGlide(race, k);
  k.boostT = 0; k.boostMul = 1; k.boostKind = null; k.slipT = 0; k.hopT = 0; k.trickOk = 0; k.tricked = false; k.trickT = 0;
  k.speed = k.vx * Math.cos(k.ang) + k.vy * Math.sin(k.ang);
  race.emit('itemHit', { k: k.idx, by, item, kind });
  loseCoins(race, k, coins ?? h.coins);
  battleHit(race, k, by, item);
  return true;
}

/** Oltre metà di un vuoto (colpiti in planata, per esempio) si riparte dall'altra parte: rifare tutto il salto sarebbe una doppia pena. */
const pastHalfGap = (track, s) => (track.gaps || []).some((g) => {
  const d = (((s - g.s0) % track.length) + track.length) % track.length;
  return !g.bypass && d > g.len / 2 && d < g.len;
});

/** Toglie ciò che si ha addosso: chi cade, arriva o è eliminato non se lo porta dietro. */
export function clearBurden(k) { k.crateT = 0; k.crateN = 0; k.shieldT = 0; k.cloudT = 0; k.veilT = 0; }

/** Fa cadere (o ritira, con `lift`) il kart: in circa 1,5 s torna su un punto sicuro. `free`: la pista gli è cambiata sotto, non è colpa sua. */
export function dropRespawn(race, k, { lift = false, free = false } = {}) {
  if (k.respawnT > 0 || k.out) return;
  k.respawnT = lift ? CARRY_TICKS + 1 : FALL_TICKS;
  if (!lift && !k.lost && pastHalfGap(race.track, k.s)) k.safeS = k.s;
  stopDrift(k);
  k.gliding = false; k.pitch = 0; k.glideT = 0; k.antigrav = false;
  k.boostT = 0; k.boostMul = 1; k.boostKind = null; k.slipT = 0; k.hopT = 0; k.trickOk = 0; k.tricked = false; k.trickT = 0;
  clearBurden(k);
  k.spinT = 0; k.squashT = 0; k.stallT = 0; k.starT = 0; k.wrongWay = false; k.wrongT = 0; k.steer = 0;
  k.onGround = false;
  if (free) return;
  race.emit('fall', { k: k.idx, surf: k.surf });
  if (!(race.tick - race.stateTick < GRACE)) loseCoins(race, k, FALL_COINS);
}

/** La pista è cambiata mentre lo si stava calando in pista: se il posto non va più bene si ricomincia da quello nuovo. */
export function carriedDown(track, k) {
  if (k.respawnT > CARRY_TICKS) return;
  const s = surfOf(track, k.x, k.y);
  if (deadly(s) || s === SURF.WALL || (!track.arena && !(track.edge[Math.floor(k.y / CELL) * GRID + Math.floor(k.x / CELL)] > 0))) k.respawnT = CARRY_TICKS + 1;
}


function stepRespawn(race, k) {
  k.respawnT--;
  if (k.respawnT > CARRY_TICKS) {
    k.vx *= 0.95; k.vy *= 0.95; k.vz = Math.max(-260, k.vz - GRAVITY * DT);
    k.x = clamp(k.x + k.vx * DT, 1, WORLD - 1); k.y = clamp(k.y + k.vy * DT, 1, WORLD - 1); k.z += k.vz * DT;
    return;
  }
  if (k.respawnT === CARRY_TICKS) {
    const p = race.track.respawnAt(k.safeS, k.x, k.y, k.idx, isFast(race.config.cc)); // nelle arene conta la posizione, non l'ascissa
    k.x = p.x; k.y = p.y; k.ang = wrapAngle(p.ang);
    k.vx = k.vy = k.vz = k.speed = 0;
    relocate(race.track, k);
    k.surf = surfOf(race.track, k.x, k.y);
  }
  const t = k.respawnT / CARRY_TICKS;
  k.z = CARRY_Z * t * t;
  if (k.respawnT === 0) {
    k.z = 0; k.onGround = true; k.invT = 80; k.cutT = 0;
    race.emit('respawn', { k: k.idx });
  }
}

// --- Superfici, muri, oggetti solidi --------------------------------------------------------------------------------
export function surfOf(track, x, y) {
  return x < 0 || y < 0 || x >= WORLD || y >= WORLD ? SURF.VOID : track.surf[Math.floor(y / CELL) * GRID + Math.floor(x / CELL)];
}
const deadly = (s) => s === SURF.VOID || s === SURF.WATER;

const BUCKET = 128, BUCKETS = WORLD / BUCKET, NONE = [];
const solidsOf = new WeakMap();
function solidsNear(track, x, y) {
  let grid = solidsOf.get(track);
  if (!grid) {
    grid = new Map();
    for (const o of track.scenery || []) {
      if (!o.solid) continue;
      const R = o.r + KART_R + 2, c = (v) => clamp(Math.floor(v / BUCKET), 0, BUCKETS - 1);
      for (let by = c(o.y - R); by <= c(o.y + R); by++) for (let bx = c(o.x - R); bx <= c(o.x + R); bx++) {
        const key = by * BUCKETS + bx;
        if (!grid.has(key)) grid.set(key, []);
        grid.get(key).push(o);
      }
    }
    solidsOf.set(track, grid);
  }
  return grid.get(Math.floor(y / BUCKET) * BUCKETS + Math.floor(x / BUCKET)) || NONE;
}

const hit = { depth: 0, nx: 0, ny: 0, round: false }; // `round`: albero, roccia o altro oggetto tondo, non un muro
/**
 * Contatto del cerchio (x,y,R) con le celle WALL e gli oggetti solidi: riempie `hit`, true se si toccano.
 * La normale è la media pesata di tutte le celle toccate: sui muri diagonali la scalettatura della griglia non si sente.
 */
function contact(track, x, y, z, R) {
  const { surf } = track, R2 = R * R;
  const c0 = Math.max(0, Math.floor((x - R) / CELL)), c1 = Math.min(GRID - 1, Math.floor((x + R) / CELL));
  const r0 = Math.max(0, Math.floor((y - R) / CELL)), r1 = Math.min(GRID - 1, Math.floor((y + R) / CELL));
  let near = R, nx = 0, ny = 0;
  for (let r = r0; r <= r1; r++) {
    const top = r * CELL, dy = y < top ? y - top : y > top + CELL ? y - top - CELL : 0;
    for (let c = c0, i = r * GRID + c0; c <= c1; c++, i++) {
      if (surf[i] !== SURF.WALL) continue;
      const left = c * CELL, dx = x < left ? x - left : x > left + CELL ? x - left - CELL : 0;
      const d2 = dx * dx + dy * dy;
      if (d2 >= R2) continue;
      const d = Math.sqrt(d2), w = (R - d) ** 2;
      const mx = x - left - CELL / 2, my = y - top - CELL / 2, m = Math.hypot(mx, my) || 1;
      nx += (mx / m) * w; ny += (my / m) * w;
      if (d < near) near = d;
    }
  }
  hit.depth = R - near; hit.round = false;
  const l = Math.hypot(nx, ny);
  hit.nx = l > 1e-6 ? nx / l : 0; hit.ny = l > 1e-6 ? ny / l : 0;
  if (z < 40) {
    for (const o of solidsNear(track, x, y)) {
      const dx = x - o.x, dy = y - o.y, d = Math.hypot(dx, dy), depth = o.r + R - d;
      if (depth > hit.depth) { hit.depth = depth; hit.round = true; hit.nx = d > 1e-6 ? dx / d : 1; hit.ny = d > 1e-6 ? dy / d : 0; }
    }
  }
  return hit.depth > 0;
}

/** Quanto un kart in (x,y) è dentro muri e oggetti solidi, in unità. */
export const sunkAt = (track, x, y) => (contact(track, x, y, 0, KART_R) ? hit.depth : 0);
/** Calcola prima del via ciò che altrimenti si preparerebbe al primo contatto. */
export function prepareTrack(track) { solidsNear(track, 0, 0); prepareProgress(track); }

/** Vero se dal contatto in corso (`hit`, che resta com'era) il kart può scostarsi verso (tx,ty): tra due tronchi vicini si incastrerebbe. */
function freeBeside(track, k, tx, ty) {
  const { depth, nx, ny } = hit, out = depth + 0.5;
  const free = !contact(track, k.x + nx * out + tx * ROLL_ROOM, k.y + ny * out + ty * ROLL_ROOM, k.z, kartRadius(k));
  Object.assign(hit, { depth, nx, ny });
  return free;
}

function bounce(race, k, nx, ny, round = false) {
  const vn = k.vx * nx + k.vy * ny;
  if (vn >= 0) return;
  const v = Math.hypot(k.vx, k.vy), head = v > 1 ? -vn / v : 0; // 0 = di striscio, 1 = in pieno
  const tx = -ny, ty = nx, slow = v < NOSE_V && k.speed > -5;
  let vt = (k.vx * tx + k.vy * ty) * (1 - 0.5 * head * head);
  // Contro un albero o una roccia, da fermi, si scivola di lato: chi tiene il gas verso la strada ci gira attorno da solo.
  if (round && slow && Math.abs(vt) < ROLL_V) {
    const dir = sign(vt || k.steer || 1);
    if (freeBeside(race.track, k, tx * dir, ty * dir)) vt = dir * ROLL_V;
  }
  const out = -vn * (head > 0.5 ? 0.42 : 0.2);
  k.vx = tx * vt + nx * out; k.vy = ty * vt + ny * out;
  // Di striscio il muso si raddrizza lungo il muro: senza, si resterebbe a grattare.
  if (head < 0.8 && v > 30 && k.speed > 0) {
    const along = Math.atan2(ty * sign(vt || 1), tx * sign(vt || 1));
    k.ang = wrapAngle(k.ang + angleDiff(along, k.ang) * 0.3);
  }
  // Fermi col muso contro il muro lo sterzo deve bastare a uscirne: nessuno dovrebbe aver bisogno della retromarcia.
  else if (slow) k.ang = wrapAngle(k.ang + k.steer * (1 - v / NOSE_V) * NOSE_YAW * DT);
  if (head > 0.55 && -vn > 90) { stopDrift(k); k.boostT = 0; k.boostMul = 1; k.boostKind = null; }
  if (-vn > 38 && k.wallT === 0) { k.wallT = 12; race.emit('wall', { k: k.idx, pow: Math.min(1, -vn / 320) }); }
}

/** Sposta il kart di (dx,dy) a sottopassi senza mai lasciarlo dentro un muro. Con `rebound` la velocità rimbalza. */
export function sweepKart(race, k, dx, dy, rebound) {
  const { track } = race, R = kartRadius(k), n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / MAX_STEP));
  let sx = dx / n, sy = dy / n;
  for (let i = 0; i < n; i++) {
    const px = k.x, py = k.y;
    k.x += sx; k.y += sy;
    if (!contact(track, k.x, k.y, k.z, R)) continue;
    let nx = hit.nx, ny = hit.ny;
    if (rebound) { bounce(race, k, nx, ny, hit.round); sx = (k.vx * DT) / n; sy = (k.vy * DT) / n; }
    for (let j = 0; j < 5; j++) {
      k.x += hit.nx * (hit.depth + 0.01); k.y += hit.ny * (hit.depth + 0.01);
      if (!contact(track, k.x, k.y, k.z, R)) break;
      // In un angolo la seconda parete ferma anche la velocità lungo la prima.
      if (rebound && hit.nx * nx + hit.ny * ny < 0.8) { nx = hit.nx; ny = hit.ny; bounce(race, k, nx, ny); sx = (k.vx * DT) / n; sy = (k.vy * DT) / n; }
    }
    const deep = hit.depth;
    if (deep > PLAY || Math.hypot(k.x - px, k.y - py) > MAX_STEP + 2 * R) {
      // Fessura più stretta del kart: si torna dov'era libero. Se neanche lì lo era, si tiene la posizione meno sepolta.
      contact(track, px, py, k.z, R);
      if (hit.depth <= deep) { k.x = px; k.y = py; }
      if (rebound) { k.vx *= -0.3; k.vy *= -0.3; }
      return;
    }
  }
}

// --- Passo ----------------------------------------------------------------------------------------------------------
const TIMERS = ['boostT', 'spinT', 'invT', 'squashT', 'shrinkT', 'stallT', 'trickOk', 'trickT', 'hopT', 'wallT'];

export function stepKart(race, k, input) {
  if (k.out) return;
  const pressed = input.drift && !k.prevDrift;
  k.prevDrift = !!input.drift;
  if (k.respawnT > 0) { stepRespawn(race, k); return; }
  for (const t of TIMERS) if (k[t] > 0) k[t]--;
  if (k.boostT === 0) { k.boostMul = 1; k.boostKind = null; }
  if (k.spinT === 0) k.spinKind = null;
  if (k.bulletT > 0 && !race.track.arena) { stepBullet(race, k); return; }

  const stunned = k.spinT > 0, ctl = stunned ? NO_INPUT : input;
  const want = clamp(ctl.steer, -1, 1);
  k.steer = approach(k.steer, want, (Math.abs(want) < Math.abs(k.steer) || want * k.steer < 0 ? 10 : 7) * DT);

  stepDrift(race, k, ctl, want, pressed && !stunned);
  steerKart(race, k, ctl);
  drive(race, k, ctl, stunned);
  sweepKart(race, k, k.vx * DT, k.vy * DT, true);
  stepVertical(race, k, ctl);
  k.speed = k.vx * Math.cos(k.ang) + k.vy * Math.sin(k.ang);
  locate(race.track, k);
  tidy(k);
}

// JSON scrive −0 come 0: si normalizza qui, così un'istantanea ripristinata prosegue identica.
function tidy(k) {
  k.vx += 0; k.vy += 0; k.vz += 0; k.z += 0; k.ang += 0; k.steer += 0; k.speed += 0; k.pitch += 0;
}

function stepDrift(race, k, input, want, pressed) {
  const cruise = cruiseSpeed(race, k);
  if (pressed && k.onGround) {
    k.vz = HOP_V; k.onGround = false; k.hopT = HOP_TICKS;
    race.emit('hop', { k: k.idx });
  } else if (pressed && k.trickOk > 0 && !k.tricked) doTrick(race, k);

  if (k.drift === 0) {
    if (input.drift && k.onGround && Math.abs(want) >= DRIFT_STEER && k.speed > cruise * 0.38) {
      k.drift = sign(want); k.charge = 0; k.driftLv = 0;
      race.emit('driftStart', { k: k.idx });
    }
    return;
  }
  if (!input.drift) {
    const lv = k.driftLv;
    stopDrift(k);
    if (lv > 0) {
      race.emit('miniTurbo', { k: k.idx, lv });
      applyBoost(race, k, 'mini', Math.round(DRIFT_LEVELS[lv - 1].boost * (1 + WORTH.mini * statsOf(k).accel)));
    }
    return;
  }
  if (k.speed < cruise * 0.26 || k.gliding) { stopDrift(k); return; }
  if (!k.onGround) return;
  const into = k.steer * k.drift; // 1 = stringe, −1 = allarga
  // In proporzione a quanto si gira: una curva da 50 gradi dà il primo livello, un tornante il terzo.
  let rate = (1.1 + 0.7 * into) * PACE * (1 + WORTH.spark * statsOf(k).handling); // quasi dritti si carica poco: serpeggiare sui rettilinei non deve convenire
  if ((k.surf === SURF.OFFROAD || k.surf === SURF.MUD) && k.boostT === 0) rate *= 0.5;
  k.charge = Math.min(DRIFT_LEVELS[2].charge, k.charge + rate);
  if (k.driftLv < 3 && k.charge >= DRIFT_LEVELS[k.driftLv].charge) {
    k.driftLv++;
    race.emit('driftLevel', { k: k.idx, lv: k.driftLv });
  }
}

function doTrick(race, k) {
  k.tricked = true; k.trickT = 34;
  race.emit('trick', { k: k.idx });
}

function steerKart(race, k, input) {
  const cruise = cruiseSpeed(race, k), v = Math.abs(k.speed);
  const hand = handlingOf(race, k);
  let w;
  if (input.accel && input.brake && v < 45 && k.onGround) w = k.steer * 3.1; // accel + freno da fermo: giravolta sul posto
  else if (k.gliding) w = k.steer * 0.95 * hand;
  else if (k.drift !== 0) {
    w = (DRIFT_YAW.base * k.drift + DRIFT_YAW.span * k.steer) * hand * Math.min(1, v / (cruise * 0.45));
    if (!k.onGround && k.hopT === 0) w *= 0.4;
  } else {
    w = k.steer * hand * (2.35 - 0.8 * Math.min(1, v / cruise)) * Math.min(1, v / 70) * (k.speed < -1 ? -1 : 1);
    if (!k.onGround) w *= k.hopT > 0 ? 1.15 : 0.45;
  }
  if (k.surf === SURF.ICE && k.onGround) w *= 0.86;
  k.ang = wrapAngle(k.ang + w * DT);
}

function drive(race, k, input, stunned) {
  const { accel } = statsOf(k);
  const cs = Math.cos(k.ang), sn = Math.sin(k.ang), cruise = cruiseSpeed(race, k), max = kartMaxSpeed(race, k);
  let vf = k.vx * cs + k.vy * sn, vl = -k.vx * sn + k.vy * cs;
  const rushing = k.boostT > 0 || k.starT > 0, rolling = k.onGround || k.hopT > 0;
  const soft = !rushing && rolling && (k.surf === SURF.OFFROAD || k.surf === SURF.MUD);
  const total = Math.hypot(vf, vl);
  const slow = (dec) => { const f = total > 0 ? Math.max(0, total - dec * DT) / total : 0; vf *= f; vl *= f; };

  if (stunned) slow(rolling ? 1.7 * total + 70 : 0.6 * total);
  else if (!rolling && !k.gliding) { if (total > max) slow((total - max) * 0.3); }
  else if (input.brake && !k.gliding && !(k.boostT > 0 && input.accel)) {
    if (input.accel && (total < 45 || vf <= 4)) slow(420); // giravolta sul posto
    else if (vf > 4) vf = Math.max(0, vf - (k.drift ? 330 : 640) * PACE * DT);
    else if (vf > -cruise * 0.32) vf = Math.max(vf - 280 * DT, -cruise * 0.32); // da fermo: retromarcia
  } else {
    // Sterzando senza derapare si perde qualcosa: è il motivo per cui sui curvoni conviene derapare.
    const target = max * (k.drift || rushing || k.gliding ? 1 : 1 - 0.07 * (1 - WORTH.scrub * statsOf(k).handling) * Math.abs(k.steer));
    const push = (input.accel || k.boostT > 0 || k.gliding) && k.stallT === 0;
    if (total > target && vf > 0) slow((total - target) * (soft ? 3.6 : 1.3) + (soft ? 80 : 16));
    else if (push) {
      const a = k.boostT > 0 ? 1200 : Math.min(235 * PACE * ccSpeed(race) * (1 + WORTH.push * accel), 1.15 * (1 + 0.3 * accel) * (1.05 * target - total));
      vf += Math.min(a * DT, vf < 0 ? Infinity : Math.max(0, target - total));
    } else slow(0.5 * total + 48);
  }

  let grip = rolling ? groundGrip(k, k.drift !== 0) : AIR_GRIP;
  if (k.gliding) grip = 3.2;
  const slid = vl;
  vl *= Math.exp(-grip * DT);
  // Con lo scivolamento contenuto la trazione gira la velocità invece di mangiarla: chi derapa non rallenta.
  if (vf > 60 && Math.abs(slid) < vf * 1.2) vf = Math.sqrt(vf * vf + (slid * slid - vl * vl) * (k.drift ? 0.97 : 0.9));
  k.vx = vf * cs - vl * sn;
  k.vy = vf * sn + vl * cs;
}

function rampAt(track, x, y) {
  for (const r of track.ramps || []) {
    const c = Math.cos(r.ang), s = Math.sin(r.ang), dx = x - r.x, dy = y - r.y;
    if (Math.abs(dx * c + dy * s) <= r.l / 2 + CELL * 2 && Math.abs(dy * c - dx * s) <= r.w / 2 + CELL * 2) return r;
  }
  return null;
}

function launch(race, k) {
  const r = rampAt(race.track, k.x, k.y);
  if (!r) return;
  const c = Math.cos(r.ang), s = Math.sin(r.ang), v = Math.hypot(k.vx, k.vy);
  if (v < 25 || (k.vx * c + k.vy * s) / v < 0.25) return; // di traverso o contromano è solo una lastra
  if ((k.x - r.x) * c + (k.y - r.y) * s < 0) return;       // si stacca oltre metà rampa, non appena la tocca
  // Spinta minima: il salto deve portare di là anche chi arriva piano, per esempio dopo una ricomparsa.
  const glide = r.kind === 'glide', least = cruiseSpeed(race, k) * (glide ? 1 : 0.92);
  if (v < least) { k.vx *= least / v; k.vy *= least / v; }
  k.vz = glide ? r.power || 300 : (r.power || 190) / PACE; // più svelti ma più bassi: il salto resta lungo come la pista lo prevede
  k.onGround = false;
  k.trickOk = TRICK_WINDOW; k.tricked = false;
  if (glide) { k.gliding = true; k.glideT = 0; stopDrift(k); race.emit('glideStart', { k: k.idx }); }
  if (k.hopT > 0) doTrick(race, k); // saltello appena prima del bordo: vale come acrobazia
  k.hopT = 0;
}

function stepVertical(race, k, input) {
  const { track } = race;
  k.surf = surfOf(track, k.x, k.y);
  if (k.onGround && k.z <= 0) { k.z = 0; k.vz = 0; }
  if ((k.surf === SURF.RAMP || k.surf === SURF.GLIDE) && k.z < 14 && k.trickOk === 0 && !k.gliding) launch(race, k);

  if (!k.onGround) {
    if (k.gliding && k.vz <= 0) glide(track, k, input);
    else k.vz -= GRAVITY * DT;
    if (k.gliding) k.glideT++;
    k.z += k.vz * DT;
  }
  if (k.z > 0) return;
  if (deadly(k.surf)) { dropRespawn(race, k); return; }
  if (!k.onGround) land(race, k);
  k.antigrav = k.surf === SURF.ANTIGRAV;
  if (k.surf === SURF.BOOST && !(k.boostKind === 'pad' && k.boostT > trackBoost(k, BOOSTS.pad.t) - 14)) applyBoost(race, k, 'pad');
}

function glide(track, k, input) {
  // Avanti = giù in picchiata; indietro o freno = muso in su.
  const want = input.aim ? -input.aim : input.brake ? 1 : 0;
  k.pitch = approach(k.pitch, want, 3 * DT);
  let sink = GLIDE_SINK - (k.pitch >= 0 ? 20 : 110) * k.pitch;
  // Sul vuoto l'aria sostiene chi non è in picchiata: una planata sulla traiettoria arriva sempre dall'altra parte. Fuori dal corridoio
  // invece si cade: altrimenti si planerebbe per secondi verso il nulla, dietro un muro o su un altro tratto di strada, saltandone un pezzo.
  if (deadly(k.surf)) {
    if (!inTube(track, k.x, k.y)) sink = Math.max(sink, STRAY_SINK);
    else if (k.pitch > -0.3 && k.glideT < MAX_GLIDE_ASSIST) sink *= clamp((k.z - 8) / 50, 0, 1);
  }
  k.vz = approach(k.vz, -sink, 420 * DT);
}

function land(race, k) {
  const fell = k.vz;
  k.z = 0; k.vz = 0; k.onGround = true; k.hopT = 0; k.trickOk = 0;
  endGlide(race, k);
  if (k.tricked) { k.tricked = false; applyBoost(race, k, 'trick'); }
  if (fell < -110) race.emit('land', { k: k.idx });
}

// Razzo pilota: segue la traiettoria ideale volando basso sopra tutto, muri compresi.
function stepBullet(race, k) {
  const { track } = race, n = track.line.length, v = kartMaxSpeed(race, k);
  stopDrift(k);
  k.gliding = false; k.pitch = 0; k.glideT = 0; k.trickOk = 0; k.hopT = 0; k.spinT = 0;
  const p = track.line[(k.seg + 7) % n];
  const turn = angleDiff(Math.atan2(p.y - k.y, p.x - k.x), k.ang);
  k.steer = clamp(turn * 2, -1, 1);
  k.ang = wrapAngle(k.ang + turn * 0.2);
  k.vx = Math.cos(k.ang) * v; k.vy = Math.sin(k.ang) * v; k.speed = v;
  k.x = clamp(k.x + k.vx * DT, 1, WORLD - 1); k.y = clamp(k.y + k.vy * DT, 1, WORLD - 1);
  k.z = approach(k.z, 10, 90 * DT); k.vz = 0; k.onGround = false;
  k.surf = surfOf(track, k.x, k.y);
  // Non scade sopra il vuoto o addosso a un muro: prosegue fino a un punto dove si può atterrare.
  if (k.bulletT < 3 && (deadly(k.surf) || contact(track, k.x, k.y, 0, KART_R))) k.bulletT = 3;
  locate(track, k);
  tidy(k);
}
