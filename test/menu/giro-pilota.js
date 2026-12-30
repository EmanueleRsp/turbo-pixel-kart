// Il guidatore automatico del Grande Giro, dentro la pagina: guida nelle terre e in gara mandando comandi come una persona, senza toccare
// kart, regole o salvataggio. Lo usa test/menu/prova-giro.mjs; tasti e menu restano a chi prova.
import { CELL, GRID, NO_INPUT, PHASE, SURF, TICK } from '/shared/constants.js';
import { createDriver } from '/tools/drivers.mjs';

const STEP = 1000 / TICK, Q = 2, N = GRID / Q, U = CELL * Q;       // la mappa della strada è a celle doppie
const SOLID = new Set([SURF.VOID, SURF.WATER, SURF.WALL]);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Distanza da percorrere fino a (x, y) da ogni punto di una terra, stando larghi da bordi, muri e varchi. */
export function field(track, x, y) {
  const free = new Uint8Array(N * N), room = new Uint8Array(N * N), dist = new Float32Array(N * N).fill(Infinity);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const c = j * Q * GRID + i * Q; free[j * N + i] = track.inside[c] && !SOLID.has(track.surf[c]) ? 1 : 0; }
  // Alberi, casse e staccionate fermano il kart anche se il fondo è strada.
  for (const o of track.scenery) if (o.solid) {
    const r = o.r + 16, i0 = Math.floor((o.x - r) / U), j0 = Math.floor((o.y - r) / U);
    for (let j = j0; j <= (o.y + r) / U; j++) for (let i = i0; i <= (o.x + r) / U; i++) if (i >= 0 && j >= 0 && i < N && j < N && Math.hypot(i * U + U / 2 - o.x, j * U + U / 2 - o.y) < r) free[j * N + i] = 0;
  }
  let ring = free;
  for (let r = 1; r <= 5; r++) {
    const next = new Uint8Array(N * N);
    for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const c = j * N + i; if (ring[c] && ring[c - 1] && ring[c + 1] && ring[c - N] && ring[c + N]) { next[c] = 1; room[c] = r; } }
    ring = next;
  }
  // Una coda per distanza basta: i passi costano poco e quasi uguale.
  const start = Math.floor(y / U) * N + Math.floor(x / U), buckets = [[start]];
  dist[start] = 0;
  for (let d = 0; d < buckets.length; d++) for (const c of buckets[d] || []) {
    if (dist[c] < d) continue;
    for (const [s, w] of [[-1, 1], [1, 1], [-N, 1], [N, 1], [-N - 1, 1.42], [-N + 1, 1.42], [N - 1, 1.42], [N + 1, 1.42]]) {
      const e = c + s;
      if (!free[e] || e < 0 || e >= N * N) continue;
      const far = dist[c] + w * (1 + (5 - room[e]) ** 2 * 0.5);
      if (far + 1e-3 < dist[e]) { dist[e] = far; const b = Math.floor(far); if (b <= d) buckets[d].push(e); else (buckets[b] ??= []).push(e); }
    }
  }
  return dist;
}

/** Guida il primo giocatore fino al varco `gate` della terra aperta. Ritorna i secondi impiegati, o −1 se non ci arriva. */
export function driveTo(gate, limit = 90) {
  const s = tpk.current.session, { race } = s, k = race.karts[0], index = race.track.gates.findIndex((g) => (g.id ?? g.to) === gate), g = race.track.gates[index];
  const map = field(race.track, g.stand.x, g.stand.y);
  let t = performance.now(), stuck = 0, back = 0;
  s.update(t);
  for (let i = 0; i < limit * TICK; i++) {
    if (race.rule.near[0] === index && Math.hypot(k.vx, k.vy) < 60) { s.setInput(0, { ...NO_INPUT }); s.update(performance.now()); return i / TICK; }
    let c = Math.floor(k.y / U) * N + Math.floor(k.x / U);
    for (let n = 0; n < 9; n++) { let best = c; for (const d of [-1, 1, -N, N, -N - 1, -N + 1, N - 1, N + 1]) if (map[c + d] < map[best]) best = c + d; c = best; }
    const near = Math.hypot(g.x - k.x, g.y - k.y), tx = near < 150 ? g.x : (c % N) * U + U / 2, ty = near < 150 ? g.y : Math.floor(c / N) * U + U / 2;
    const off = wrap(Math.atan2(ty - k.y, tx - k.x) - k.ang), v = Math.hypot(k.vx, k.vy), slow = race.rule.near[0] === index;
    stuck = v < 12 && !slow ? stuck + 1 : Math.max(0, stuck - 2);
    if (stuck > 45 && !back) { back = 50; stuck = 0; }     // contro qualcosa: un po' indietro sterzando al contrario
    if (back) back--;
    s.setInput(0, { ...NO_INPUT, steer: Math.max(-1, Math.min(1, (back ? -off : off) * 2.6)), accel: !back && !slow && (v < 90 || Math.abs(off) < 0.5), brake: back || slow || (v > 130 && Math.abs(off) > 0.9) });
    t += STEP; s.update(t);
  }
  s.update(performance.now());
  return -1;
}

/** Il varco `gate` è spento per il primo giocatore: ci è tornato davanti e non se n'è ancora allontanato, quindi si entra solo col tasto. */
export function asleep(gate) {
  const { track, rule } = tpk.current.session.race;
  return rule.spent[0][track.gates.findIndex((g) => (g.id ?? g.to) === gate)];
}
/** Il portale ha preso qualcuno: si sta partendo, si sceglie o si è già altrove. */
export const taken = () => tpk.screen !== 'land' || tpk.current.state !== 'run' || !!tpk.current.leaving || tpk.current.menu.open;

/** Porta in fondo la gara aperta guidando tutti i giocatori di questo schermo. `level`: tools/drivers.mjs. Reliquie e cristalli sono identici a
 *  ogni tentativo: `attempt` fa guidare in modo un po' diverso, come succede a una persona. */
export function driveRace(level = 'medio', attempt = 1, limit = 420) {
  const s = tpk.current.session, { race } = s, pilots = s.localIdxs.map((idx, n) => createDriver(level, race, idx, attempt * 7 + n));
  let t = performance.now();
  s.update(t);
  for (let i = 0; i < limit * TICK && race.phase !== PHASE.FINISHED && !race.isOver?.(); i++) {
    pilots.forEach((drive, n) => { const idx = s.localIdxs[n]; if (!race.karts[idx].finished) { drive(); s.setInput(n, { ...race.inputs[idx] }); } });
    t += STEP + 1e-6; s.update(t);
  }
  s.update(performance.now());
  return race.standings().indexOf(s.localIdxs[0]) + 1;
}
