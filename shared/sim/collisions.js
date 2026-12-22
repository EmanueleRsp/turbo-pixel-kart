// Interazioni del kart con gli altri kart (urti, scia) e con gli ostacoli mobili della pista.
import { KART_R, MODE } from '../constants.js';
import { hazardState } from '../track/index.js';
import { applyBoost, hitKart, isUntouchable, kartMass, kartMaxSpeed, kartRadius, sweepKart } from './kart.js';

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
      touch(race, a, b);
      push(race, a, b, nx, ny, R - d);
    }
  }
}

function push(race, a, b, nx, ny, depth) {
  const ia = 1 / kartMass(a), ib = 1 / kartMass(b), sum = ia + ib;
  const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (rel < 0) {
    // Una spintarella fissa oltre all'urto elastico: anche una sportellata lenta si deve sentire.
    const j = (-rel * 1.55 + 34) / sum;
    a.vx -= nx * j * ia; a.vy -= ny * j * ia;
    b.vx += nx * j * ib; b.vy += ny * j * ib;
    if (-rel > 18) race.emit('bump', { k: a.idx, k2: b.idx, pow: Math.min(1, -rel / 260) });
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

/** Contatti che fanno danno: grande contro piccolo e, in battaglia, il peperoncino addosso. */
function touch(race, a, b) {
  for (const [k, foe] of [[a, b], [b, a]]) {
    if (k.spinT > 0 || k.finished) continue;
    if (foe.shrinkT > 0 && k.shrinkT === 0) hitKart(race, foe, 'squash', { by: k.idx });
    else if (race.config.mode === MODE.BATTLE && k.boostKind === 'pepper' && k.boostT > 0) hitKart(race, foe, 'spin', { by: k.idx, item: 'peperone' });
  }
}

// --- Scia -----------------------------------------------------------------------------------------------------------
const SLIP_DIST = 170, SLIP_NEAR = 26, SLIP_TICKS = 72;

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
