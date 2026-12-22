// Effetti che durano: stella, razzo pilota, acchiappamosche, salto con la molla, rotazione dell'orbita.
import { BATTLE, CELL, GRID, KART_R, SURF, TICK } from '../../constants.js';
import { TAU, angleDiff } from '../../math.js';
import { applyBoost, hitKart, isUntouchable } from '../kart.js';
import { BITE_ENTITY, BITE_KART, COOLDOWN, ORBIT_SPIN, STAR_REACH, T, cruise } from './tuning.js';
import { advance, isHole, pathAt, surfOf } from './world.js';
import { isBattle, isSolid, kartState } from './state.js';
import { kill } from './spawn.js';

const EDIBLE = new Set(['buccia', 'disco', 'cacciatore', 'fuoco', 'boomerang', 'bomba']);
const ROCKET_EDGE = 22;       // distanza minima dal bordo strada per restituire i comandi
const ROCKET_CLEAR = 300;     // strada senza vuoti richiesta davanti
const ROCKET_HOLD = 4;        // stepKart non lascia scendere sotto 3 sopra un vuoto: ci si ferma prima
const ROCKET_PATIENCE = 6 * TICK;

function eachNear(race, k, reach, fn) {
  for (const o of race.karts) {
    if (o === k || !isSolid(o)) continue;
    const dx = o.x - k.x, dy = o.y - k.y;
    if (dx * dx + dy * dy < reach * reach) fn(o, dx, dy);
  }
}

/** Stella e razzo travolgono chi toccano. */
function trample(race, k) {
  const item = k.bulletT > 0 ? 'razzo' : 'stella';
  eachNear(race, k, STAR_REACH, (o) => {
    if (Math.abs(o.z - k.z) < 30 && !isUntouchable(o)) hitKart(race, o, 'tumble', { by: k.idx, item });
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
      if (hitKart(race, o, 'spin', { by: k.idx, item: 'pianta' })) bitten = true;
    });
  }
  if (!bitten) return;
  ks.biteT = COOLDOWN.morso;
  ks.dashT = COOLDOWN.dash;
  applyBoost(race, k, 'plant');
  race.emit('plantBite', { k: k.idx });
}

/** In battaglia chi salta con la molla schiaccia chi ha sotto e gli porta via un palloncino. */
function pounce(race, k, ks) {
  ks.jump++;
  if (ks.jump > 3 && (k.onGround || k.z <= 0 || k.respawnT > 0)) { ks.jump = 0; return; }
  if (!isBattle(race) || k.z < 12) return;
  eachNear(race, k, KART_R * 2 + 6, (o) => {
    if (k.z - o.z < 10 || isUntouchable(o)) return;
    const mine = k.balloons;
    if (!hitKart(race, o, 'squash', { by: k.idx, item: 'molla' })) return;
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
  if (ks.jump) pounce(race, k, ks);
  if (k.orbit) k.orbit.phase = (k.orbit.phase + ORBIT_SPIN) % TAU;
}
