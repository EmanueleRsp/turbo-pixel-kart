// Oggetti attaccati al kart (tenuti dietro o in orbita): fanno da scudo e colpiscono chi li tocca.
import { ITEMS } from '../../constants.js';
import { TAU } from '../../math.js';
import { HELD_DIST, ORBIT_R, ORBIT_R_OTTO, RADIUS } from './tuning.js';
import { isSolid } from './state.js';
import { dropFirst } from './slots.js';

const SHIELDING = new Set(['buccia', 'disco', 'cacciatore', 'bomba', 'cassa', 'ampolla']);
const single = (id) => id.replace(/3$/, '');

/** Oggetto semplice portato dal pezzo i dell'orbita. */
export const orbId = (orbit, i) => (orbit.list ? orbit.list[i] : single(orbit.id));

export function startOrbit(k, id, n, list) {
  k.orbit = { id, n, phase: 0 };
  if (list) k.orbit.list = [...list];
}
export const orbitRadius = (orbit) => (orbit.list ? ORBIT_R_OTTO : ORBIT_R);

/** Indice del pezzo che in questo momento passa davanti al kart. */
export function frontOrb(orbit) {
  let best = 0, top = -2;
  for (let i = 0; i < orbit.n; i++) {
    const c = Math.cos(orbit.phase + (i * TAU) / orbit.n);
    if (c > top) { top = c; best = i; }
  }
  return best;
}

/** Toglie un pezzo dall'orbita (o l'oggetto tenuto, i = -1) e aggiorna lo slot. */
export function takeGuard(race, k, i) {
  if (i < 0 || !k.orbit) { dropFirst(race, k); return; }
  const o = k.orbit;
  if (o.list) o.list.splice(i, 1);
  o.n--;
  if (o.n <= 0) dropFirst(race, k);
  else if (k.items[0]) k.items[0].charges = o.n;
}

/** Scudi attivi di tutti i kart con la loro posizione. La fase dell'orbita è relativa al muso del kart. */
export function collectGuards(race) {
  const out = [];
  for (const k of race.karts) {
    if (!(k.held || k.orbit) || !isSolid(k)) continue;
    if (k.held && ITEMS[k.held.id].hold) {
      out.push({
        k, i: -1, id: k.held.id, r: RADIUS[k.held.id] + 1, broken: false,
        x: k.x - Math.cos(k.ang) * HELD_DIST, y: k.y - Math.sin(k.ang) * HELD_DIST, z: k.z,
      });
    }
    for (let i = 0; k.orbit && i < k.orbit.n; i++) {
      const id = orbId(k.orbit, i);
      if (!SHIELDING.has(id)) continue;
      const a = k.ang + k.orbit.phase + (i * TAU) / k.orbit.n, r = orbitRadius(k.orbit);
      out.push({ k, i, id, r: RADIUS[id] + 1, broken: false, x: k.x + Math.cos(a) * r, y: k.y + Math.sin(a) * r, z: k.z });
    }
  }
  return out;
}
