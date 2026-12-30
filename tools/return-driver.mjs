// Fuori pista: quanto ci mette a tornare in strada, guidando solo in avanti, chi esce in un punto qualsiasi del bordo.
// uso: node tools/return-driver.mjs [id ...] [--passo=64]   Tempi in secondi; `oltre` = rientri sopra i cinque secondi, coi punti.
// Un kart parte dal bordo con un angolo verso l'esterno, tira dritto per un po' (largo in curva, spinto, colpito), poi punta la strada
// davanti a sé senza mai frenare; scansa gli alberi, e fermo contro qualcosa sterza finché non se ne stacca. Cadere vale come rientro: si è riportati in pista subito.
import { CELL, GRID, TICK, TRACKS, PLAIN_CHAR } from '../shared/constants.js';
import { angleDiff, clamp } from '../shared/math.js';
import { trackStates } from '../shared/track/index.js';
import { distToPolyline } from '../shared/track/spline.js';
import { createKart, hitKart, sunkAt, stepKart } from '../shared/sim/kart.js';
import { nearestSeg, relocate, sectorOf, updateLap } from '../shared/sim/progress.js';

export const RETURN_S = 5;
const LIMIT = 12 * TICK, AHEAD = 9;   // rinuncia; campioni di strada davanti a sé verso cui si guarda
const WAYS = [{ out: 0.35, blind: 20 }, { out: 0.35, blind: 60 }, { out: 0.8, blind: 35 }, { out: 1.2, blind: 50 }, { out: 0.6, blind: 45, boost: true }, { out: 0.7, blind: 10, hit: 'spin' }, { out: 0.5, blind: 5, hit: 'tumble' }];

const inCut = (t, k) => t.shortcuts.some((c) => distToPolyline(c.pts, k.x, k.y) < c.hw + 34); // anche il margine: da lì si va avanti comunque
const cell = (k) => Math.floor(k.y / CELL) * GRID + Math.floor(k.x / CELL);
export const onWay = (t, k) => t.edge[cell(k)] > 0 || t.along[cell(k)] > 0 || inCut(t, k);

/** Da che parte scansare un ostacolo davanti al muso: -1, 1 oppure 0 se la via è libera. */
function around(track, k) {
  const c = Math.cos(k.ang), s = Math.sin(k.ang);
  let near = 100, turn = 0;
  for (const o of track.scenery) if (o.solid) {
    const dx = o.x - k.x, dy = o.y - k.y, ahead = dx * c + dy * s, side = dy * c - dx * s;
    if (ahead > 0 && ahead < near && Math.abs(side) < o.r + 20) { near = ahead; turn = side > 0 ? -1 : 1; }
  }
  return turn;
}

/** Una uscita di strada: rende i tick fuori dopo aver ripreso il controllo (0 = non è mai uscito) e se è servita la rete di sicurezza. */
export function strayOnce(track, i, side, { out, blind, boost = false, hit = null }, { cc = 100, net = false } = {}) {
  let fell = false;
  const race = { config: { cc, mode: 'race' }, track, karts: [], finishOrder: [], tick: 0, emit(e) { if (e === 'fall') fell = true; } };
  const k = createKart({ id: 'x', name: 'x', bot: false, char: PLAIN_CHAR, body: 'classico' }, 0, race), n = track.path.length, p = track.path[i];
  race.karts.push(k);
  k.x = p.x - Math.sin(p.ang) * side * (p.hw - 16); k.y = p.y + Math.cos(p.ang) * side * (p.hw - 16); k.ang = p.ang + out * side;
  const v = 300; k.vx = Math.cos(k.ang) * v; k.vy = Math.sin(k.ang) * v; k.speed = v; k.lap = 1;
  relocate(track, k); k.cp = sectorOf(track, k.s);
  if (sunkAt(track, k.x, k.y) > 0) return { t: 0 };
  if (boost) { k.boostT = 60; k.boostMul = 1.35; k.boostKind = 'pepper'; }
  if (hit) hitKart(race, k, hit);
  const go = (steer) => stepKart(race, k, { steer, accel: true, brake: false, drift: false, item: false, look: false, aim: 0 });
  for (let t = 0; t < blind || k.spinT > 0; t++) { go(0); if (fell) return { t: 0, fell }; }
  const x = Math.round(k.x), y = Math.round(k.y);
  for (let t = 0, tick = 0, slow = 0, dodge = 0, tries = 0; tick < LIMIT; tick++, t += k.onGround ? 1 : 0) { // in volo sopra un salto non si è fuori strada
    if (k.onGround && onWay(track, k)) return { t, x, y, ex: Math.round(k.x), ey: Math.round(k.y) };
    const a = track.path[(nearestSeg(track, k.x, k.y) + AHEAD) % n];
    slow = Math.hypot(k.vx, k.vy) < 45 ? slow + 1 : 0;
    if (slow > 35 && dodge === 0) { slow = 0; dodge = 28 + 14 * (tries++ % 4); }
    go(dodge > 0 ? (dodge--, tries % 4 < 2 ? 1 : -1) : around(track, k) || clamp(angleDiff(Math.atan2(a.y - k.y, a.x - k.x), k.ang) * 3, -1, 1));
    if (fell) return { t, x, y, fell };
    if (net && updateLap(race, k) === 'astray') return { t, x, y, net: true };
  }
  return { t: LIMIT, x, y, ex: Math.round(k.x), ey: Math.round(k.y) };
}

/** Tutto il bordo, da entrambi i lati e in tutti i modi. `step`: unità tra una uscita e l'altra. */
export function strayAround(track, { step = 64, ...opt } = {}) {
  const all = [], n = track.path.length, by = Math.max(1, Math.round(step / (track.length / n)));
  for (let i = 0; i < n; i += by) for (const side of [-1, 1]) for (const way of WAYS) { const r = strayOnce(track, i, side, way, opt); if (r.t > 0) all.push({ ...r, i, side, way }); }
  return all;
}

if (process.argv[1]?.endsWith('return-driver.mjs')) {
  const args = process.argv.slice(2), ids = args.filter((a) => !a.startsWith('--')), step = Number(args.find((a) => a.startsWith('--passo='))?.slice(8)) || 64, sum = [];
  for (const id of ids.length ? ids : TRACKS.map((t) => t.id)) for (const track of new Set(trackStates(id))) {
    const all = strayAround(track, { step }), ts = all.map((r) => r.t / TICK).sort((a, b) => a - b), late = all.filter((r) => r.t > RETURN_S * TICK).sort((a, b) => b.t - a.t);
    sum.push(...ts);
    const near = (ts.filter((t) => t <= 3).length / (ts.length || 1) * 100).toFixed(0), q = (f) => (ts[Math.floor(f * (ts.length - 1))] ?? 0).toFixed(2), spots = late.filter((r, i) => late.findIndex((o) => Math.hypot(o.x - r.x, o.y - r.y) < 200) === i);
    console.log(id.padEnd(10), track.state, `uscite ${all.length}  mediana ${q(0.5)}  95% ${q(0.95)}  entro 3 s ${near}%  massimo ${q(1)}  oltre ${late.length}`, spots.slice(0, 5).map((r) => `(${r.x},${r.y}) ${(r.t / TICK).toFixed(1)}`).join(' '));
  }
  sum.sort((a, b) => a - b);
  console.log(`in tutto ${sum.length} uscite: mediana ${sum[sum.length >> 1].toFixed(2)}, 95% ${sum[Math.floor(sum.length * 0.95)].toFixed(2)}, massimo ${sum.at(-1).toFixed(2)}, oltre ${RETURN_S} s ${(100 * sum.filter((t) => t > RETURN_S).length / sum.length).toFixed(1)}%`);
}
