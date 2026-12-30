// Interazioni del kart con gli altri kart (urti, scia) e con gli ostacoli mobili della pista.
import { KART_R, MODE } from '../constants.js';
import { hazardState } from '../track/index.js';
import { inTruce, passThrough, shoveOf } from './truce.js';
import { mates } from './teams.js';
import { absorbHit, applyBoost, hitKart, isUntouchable, kartMass, kartMaxSpeed, kartRadius, sweepKart } from './kart.js';

const present = (k) => !k.out && k.respawnT === 0;
const tangible = (k) => present(k) && k.ghostT === 0;

// --- Kart contro kart -----------------------------------------------------------------------------------------------
export function collideKarts(race) {
  const ks = race.karts;
  for (let i = 0; i < ks.length; i++) {
    const a = ks[i];
    if (!tangible(a)) continue;
    for (let j = i + 1; j < ks.length; j++) {
      const b = ks[j];
      if (!tangible(b)) continue;
      const dx = b.x - a.x, dy = b.y - a.y, R = kartRadius(a) + kartRadius(b), d2 = dx * dx + dy * dy;
      if (d2 >= R * R || Math.abs(a.z - b.z) > 18) continue;
      const d = Math.sqrt(d2);
      // Coincidenti (due ricomparse nello stesso punto): si separano di lato, sempre nello stesso verso.
      const nx = d > 1e-6 ? dx / d : -Math.sin(a.ang), ny = d > 1e-6 ? dy / d : Math.cos(a.ang);
      if (!mates(a, b)) touch(race, a, b);
      if (passThrough(race, a, b)) drift(race, a, b, nx, ny, R - d);
      else push(race, a, b, nx, ny, R - d);
    }
  }
}

const PART = 1.2; // unità per tick
/** In tregua ci si attraversa: solo uno scostamento lento, perché alla fine non ci si ritrovi uno dentro l'altro. */
function drift(race, a, b, nx, ny, depth) {
  const d = Math.min(PART, depth / 2);
  sweepKart(race, a, -nx * d, -ny * d, false);
  sweepKart(race, b, nx * d, ny * d, false);
}

/**
 * Lo stesso scostamento per il solo `k`: serve in rete a chi prevede il proprio kart, o a ogni istantanea si troverebbe spostato di lato.
 * `poseOf(o)`: dov'è l'altro in quel tick.
 */
export function driftAside(race, k, poseOf) {
  if (!tangible(k)) return;
  for (const o of race.karts) {
    if (o === k || !tangible(o) || !passThrough(race, k, o)) continue;
    const p = poseOf(o), dx = p.x - k.x, dy = p.y - k.y, R = kartRadius(k) + kartRadius(o), d = Math.hypot(dx, dy);
    if (d >= R || d < 1e-6 || Math.abs(k.z - p.z) > 18) continue;
    const m = Math.min(PART, (R - d) / 2);
    sweepKart(race, k, (-dx / d) * m, (-dy / d) * m, false);
  }
}

function push(race, a, b, nx, ny, depth) {
  const ia = 1 / kartMass(a), ib = 1 / kartMass(b), sum = ia + ib;
  const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (rel < 0) {
    // Una spintarella fissa oltre all'urto elastico: anche una sportellata lenta si deve sentire.
    const soft = shoveOf(race), j = (soft * (-rel * 1.55 + 34)) / sum;
    a.vx -= nx * j * ia; a.vy -= ny * j * ia;
    b.vx += nx * j * ib; b.vy += ny * j * ib;
    if (-rel > 18) race.emit('bump', { k: a.idx, k2: b.idx, pow: Math.min(1, (soft * -rel) / 260) });
    if (a.antigrav && b.antigrav && -rel > 8) antigravSpin(race, a, b);
  }
  sweepKart(race, a, -nx * depth * (ia / sum), -ny * depth * (ia / sum), false);
  sweepKart(race, b, nx * depth * (ib / sum), ny * depth * (ib / sum), false);
}

function antigravSpin(race, a, b) {
  const fresh = (k) => !(k.boostKind === 'spin' && k.boostT > 12) && k.spinT === 0;
  if (!fresh(a) && !fresh(b)) return;
  race.emit('antigravBoost', { k: a.idx, k2: b.idx });
  if (fresh(a)) applyBoost(race, a, 'spin');
  if (fresh(b)) applyBoost(race, b, 'spin');
}

/** Contatti che fanno danno: grande contro piccolo, la bolla scudo e, in battaglia, il peperoncino addosso. */
function touch(race, a, b) {
  for (const [k, foe] of [[a, b], [b, a]]) {
    if (k.spinT > 0 || k.finished || inTruce(race, k)) continue;
    if (foe.shrinkT > 0 && k.shrinkT === 0) hitKart(race, foe, 'squash', { by: k.idx, touch: true });
    else if (race.config.mode === MODE.BATTLE && k.boostKind === 'pepper' && k.boostT > 0) hitKart(race, foe, 'spin', { by: k.idx, item: 'peperone', touch: true });
    if (k.shieldT > 0 && !isUntouchable(foe) && !(k.starT > 0 || k.bulletT > 0)) { // con stella e razzo la bolla non si spreca
      hitKart(race, foe, 'spin', { by: k.idx, item: 'scudo', touch: true });
      absorbHit(race, k, foe.idx);
    }
  }
}

// --- Scia -----------------------------------------------------------------------------------------------------------
const SLIP_DIST = 170, SLIP_NEAR = 26;
export const SLIP_TICKS = 72;

export function stepSlipstream(race) {
  if (race.config.mode === MODE.BATTLE) return;
  for (const k of race.karts) {
    const fast = present(k) && !k.finished && k.spinT === 0 && k.bulletT === 0 && k.speed > 0.7 * Math.min(300, kartMaxSpeed(race, k));
    if (fast && race.karts.some((o) => o !== k && drafts(k, o))) {
      if (++k.slipT < SLIP_TICKS) continue;
      race.emit('slipstream', { k: k.idx });
      applyBoost(race, k, 'slip');
      k.slipT = 0;
    } else k.slipT = Math.max(0, k.slipT - 3);
  }
}

function drafts(k, o) {
  if (!present(o) || o.speed < 120) return false;
  const dx = o.x - k.x, dy = o.y - k.y;
  if (dx * dx + dy * dy > SLIP_DIST * SLIP_DIST) return false;
  const c = Math.cos(k.ang), s = Math.sin(k.ang), ahead = dx * c + dy * s;
  return ahead > SLIP_NEAR && Math.abs(dy * c - dx * s) < 9 + ahead * 0.15 && Math.cos(o.ang - k.ang) > 0.86;
}

// --- Ostacoli mobili ------------------------------------------------------------------------------------------------
export function collideHazards(race) {
  const { track, karts, hazardTick } = race;
  for (const h of track.hazards || []) {
    const st = hazardState(h, hazardTick);
    if (!st.active) continue;
    const r = h.r * (st.scale ?? 1);
    // La pressa schiaccia solo mentre scende: posata a terra è un blocco solido, in risalita ci si passa sotto.
    let harms = h.hit !== 'bump';
    if (h.hit === 'squash') harms = hazardState(h, hazardTick - 1).z > st.z + 0.01;
    for (const k of karts) {
      if (!tangible(k)) continue;
      const dx = k.x - st.x, dy = k.y - st.y, R = r + KART_R * 0.8, d2 = dx * dx + dy * dy;
      if (d2 >= R * R || st.z > k.z + 20 || k.z > st.z + r * 1.3) continue;
      if (harms) { if (!isUntouchable(k)) hitKart(race, k, h.hit, { item: h.kind }); continue; }
      if (k.bulletT > 0) continue;
      const d = Math.sqrt(d2) || 1, nx = dx / d, ny = dy / d, vn = k.vx * nx + k.vy * ny;
      if (vn < 0) {
        k.vx -= 1.5 * vn * nx; k.vy -= 1.5 * vn * ny;
        if (vn < -18) race.emit('bump', { k: k.idx, k2: -1, pow: Math.min(1, -vn / 260) });
      }
      sweepKart(race, k, nx * (R - d), ny * (R - d), false);
    }
  }
}
