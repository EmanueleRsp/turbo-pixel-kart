// Effetti che durano: stella, razzo pilota, acchiappamosche, salto con la molla, rotazione dell'orbita.
import { BATTLE, CELL, GRID, KART_R, SURF, TICK } from '../../constants.js';
import { TAU, angleDiff } from '../../math.js';
import { applyBoost, cruiseSpeed, dropRespawn, hitKart, isUntouchable } from '../kart.js';
import { BITE_ENTITY, BITE_KART, COOLDOWN, MOLLA, ORBIT_SPIN, STAR_REACH, T, cruise } from './tuning.js';
import { advance, isHole, pathAt, surfOf } from './world.js';
import { isBattle, isSolid, kartState } from './state.js';
import { kill } from './spawn.js';
import { mates } from '../teams.js';
import { inTruce } from '../truce.js';
import { carryS, locate, onShortcut, sDelta } from '../progress.js';
import { stepBurden } from './burden.js';

const EDIBLE = new Set(['buccia', 'disco', 'cacciatore', 'fuoco', 'boomerang', 'bomba', 'cassa', 'ampolla']);
const ROCKET_EDGE = 22;       // distanza minima dal bordo strada per restituire i comandi
const ROCKET_CLEAR = 300;     // strada senza vuoti richiesta davanti
const ROCKET_HOLD = 4;        // stepKart non lascia scendere sotto 3 sopra un vuoto: ci si ferma prima
const ROCKET_PATIENCE = 6 * TICK;

function eachNear(race, k, reach, fn) {
  for (const o of race.karts) {
    if (o === k || mates(o, k) || !isSolid(o)) continue;
    const dx = o.x - k.x, dy = o.y - k.y;
    if (dx * dx + dy * dy < reach * reach) fn(o, dx, dy);
  }
}

/** Stella e razzo travolgono chi toccano. */
function trample(race, k) {
  const item = k.bulletT > 0 ? 'razzo' : 'stella';
  eachNear(race, k, STAR_REACH, (o) => {
    if (Math.abs(o.z - k.z) < 30 && !isUntouchable(o)) hitKart(race, o, 'tumble', { by: k.idx, item, touch: true });
  });
}

/** Si può lasciare il volante: kart dentro la strada, dritto, e nessun vuoto nel tratto che segue. */
function canLandRocket(track, k) {
  const cell = Math.floor(k.y / CELL) * GRID + Math.floor(k.x / CELL);
  if (!(track.edge[cell] >= ROCKET_EDGE) || surfOf(track, k.x, k.y) === SURF.WALL) return false;
  if (Math.abs(angleDiff(track.path[k.seg].ang, k.ang)) > 0.4) return false;
  for (let d = 0; d <= ROCKET_CLEAR; d += 16) {
    const c = pathAt(track, advance(track, k.seg, d));
    if (isHole(surfOf(track, c.x, c.y))) return false;
  }
  return true;
}

/**
 * La guida la fa stepKart, che gira anche nella previsione in rete; qui si decide quando finisce.
 * Si esce solo con strada buona sotto e davanti: anche sulle piste senza bordi non si finisce di sotto.
 */
function stepRocket(race, k, ks) {
  const t = ++ks.rocket.t;
  if (k.rank === 1 && t > T.razzoPrimo) k.bulletT = Math.min(k.bulletT, TICK / 2);
  if (k.bulletT > ROCKET_HOLD) return;
  if (!canLandRocket(race.track, k) && t < T.razzoMax + ROCKET_PATIENCE) { k.bulletT = ROCKET_HOLD; return; }
  const v = cruise(race) * 1.1;
  ks.rocket = null;
  k.bulletT = 0;
  k.speed = v; k.vx = Math.cos(k.ang) * v; k.vy = Math.sin(k.ang) * v; k.vz = 0;
  applyBoost(race, k, 'mini');
  race.emit('bulletEnd', { k: k.idx });
}

function chomp(race, k, ks) {
  if (ks.biteT > 0) ks.biteT--;
  if (--ks.dashT <= 0) {
    // La pianta tira in avanti a intervalli regolari, anche senza prede.
    ks.dashT = COOLDOWN.dash;
    applyBoost(race, k, 'plant');
  }
  let bitten = false;
  for (const e of race.entities) {
    if (e.dead || !EDIBLE.has(e.type) || (e.owner === k.idx && e.t < 20 && e.type !== 'buccia')) continue;
    if ((e.x - k.x) ** 2 + (e.y - k.y) ** 2 > BITE_ENTITY ** 2 || Math.abs(e.z - k.z) > 40) continue;
    kill(race, e);
    bitten = true;
  }
  if (!ks.biteT) {
    const fx = Math.cos(k.ang), fy = Math.sin(k.ang);
    eachNear(race, k, BITE_KART, (o, dx, dy) => {
      if (dx * fx + dy * fy < -KART_R || Math.abs(o.z - k.z) > 30 || isUntouchable(o)) return;
      if (hitKart(race, o, 'spin', { by: k.idx, item: 'pianta', touch: true })) bitten = true;
    });
  }
  if (!bitten) return;
  ks.biteT = COOLDOWN.morso;
  ks.dashT = COOLDOWN.dash;
  applyBoost(race, k, 'plant');
  race.emit('plantBite', { k: k.idx });
}

/** La velocità in avanti di un balzo: la spinta della molla, o quella che si ha già se è maggiore. */
export const leapSpeed = (race, k) => Math.max(Math.hypot(k.vx, k.vy), cruiseSpeed(race, k) * MOLLA.push);

/** Comincia un volo con la molla. Chi ne usa un'altra mentre il volo di prima è ancora sotto esame resta sotto esame da lì. */
export function startLeap(race, k) {
  const ks = kartState(race, k), { leap } = ks;
  ks.leap = leap?.hole ? { ...leap, t: 0, down: false } : { t: 0, down: false, hole: false, state: race.trackState, x: k.x, y: k.y, far: 0, s: k.s, prog: k.prog, safeS: k.safeS, last: k.s, seg: k.seg };
}

/** La pista è cambiata sotto a un volo: ciò che si era guadagnato fin lì si misura sulla pista di prima, poi si riparte da dove si è adesso. */
function moveLeap(race, k, leap) {
  const old = race.states[leap.state - 1], was = { ...k, s: leap.last, seg: leap.seg, onGround: true };
  locate(old, was);
  leap.far = -Math.max(0, sDelta(old, was.s, leap.s) - leap.far); leap.s = k.s;
  leap.safeS = carryS(old, race.track, leap.safeS); leap.state = race.trackState;
}

/**
 * Chi con la molla ha scavalcato un vuoto non può saltare un pezzo di giro: se fino a poco dopo l'atterraggio l'ascissa è cresciuta molto
 * più della strada fatta viene riportato dov'era, come per ogni taglio. Ciò che accorcia una scorciatoia vera non conta.
 */
function watchLeap(race, k, ks) {
  const { leap } = ks, { track } = race;
  if (leap.state !== race.trackState) {
    if (leap.down) { ks.leap = null; return; }   // era già sceso, e il tratto su cui era sceso andava bene
    moveLeap(race, k, leap);
  }
  leap.far += Math.hypot(k.x - leap.x, k.y - leap.y); leap.x = k.x; leap.y = k.y; leap.last = k.s; leap.seg = k.seg;
  if (!leap.down) return;
  const onRoad = track.edge[Math.floor(k.y / CELL) * GRID + Math.floor(k.x / CELL)] > 0;
  if (onRoad) leap.t += 2;   // con la strada sotto le ruote si sa prima
  if (!leap.hole || leap.t > MOLLA.watch) {
    ks.leap = null;
    return;
  }
  locate(track, k);   // in volo un altro tratto di strada non conta: si sa solo da terra su quale è sceso
  if (sDelta(track, k.s, leap.s) - leap.far > MOLLA.skip) {
    ks.leap = null;
    dropRespawn(race, k, { lift: true });
    k.prog = leap.prog; k.safeS = leap.safeS;
  } else if (k.bulletT > 0 && onRoad) ks.leap = null;   // dalla strada in poi guida il razzo, che le curve le taglia da sé
  else if (onShortcut(track, k)) { leap.s = k.s; leap.far = 0; }
}

/**
 * In volo con la molla. In gara schiaccia chi atterra addosso a qualcuno; in battaglia basta passargli sopra, e gli si porta via un
 * palloncino.
 */
function stepLeap(race, k, ks) {
  const { leap } = ks, battle = isBattle(race);
  const rocket = k.bulletT > 0;
  leap.t++;
  if (k.respawnT > 0 || k.finished || k.out || (!leap.hole && (k.gliding || rocket))) {
    // Caduto nel vuoto che voleva scavalcare: la strada che da lassù sembrava già fatta non vale.
    if (k.respawnT > 0 && leap.hole) k.prog = leap.prog;
    ks.leap = null;
    return;
  }
  // Il razzo riparte dal tratto che ha sotto: è come esserci già scesi. Una planata invece allunga il volo.
  if (!leap.down && (rocket || (leap.t > 3 && (k.onGround || k.z <= 0)))) { leap.down = true; leap.t = 0; }
  if (!race.track.arena) watchLeap(race, k, ks); else if (leap.down) ks.leap = null;
  if (leap.down || k.gliding) return;
  if (isHole(surfOf(race.track, k.x, k.y))) leap.hole = true;
  if (battle ? k.z < 12 : k.vz > 0 || k.z > MOLLA.low || inTruce(race, k)) return;
  eachNear(race, k, KART_R * 2 + 6, (o) => {
    if (k.z - o.z < (battle ? 10 : 1) || isUntouchable(o)) return;
    const mine = k.balloons;
    if (!hitKart(race, o, 'squash', { by: k.idx, item: 'molla', touch: true }) || !battle) return;
    if (k.balloons === mine && mine < BATTLE.balloons) {
      k.balloons++;
      race.emit('balloonStolen', { k: k.idx, from: o.idx });
    }
  });
}

export function stepEffects(race, k) {
  const ks = kartState(race, k);
  if (ks.rocket) {
    if (k.bulletT > 0) stepRocket(race, k, ks);
    else { ks.rocket = null; race.emit('bulletEnd', { k: k.idx }); }
  }
  if (!k.out && !(k.respawnT > 0)) {
    if (k.starT > 0 || k.bulletT > 0) trample(race, k);
    if (k.plantT > 0) chomp(race, k, ks);
  }
  stepBurden(race, k);
  if (ks.leap) stepLeap(race, k, ks);
  if (k.orbit) k.orbit.phase = (k.orbit.phase + ORBIT_SPIN) % TAU;
}
