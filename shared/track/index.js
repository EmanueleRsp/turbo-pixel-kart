// Ingresso del modulo piste. Contratto: docs/CONTRATTI.md, sezione 1.
import { ARENAS, CELL, GRID, SURF, TRACKS, TRACK_STATES, WORLD } from '../constants.js';
import { buildTrack, respawnFrom } from './builder.js';
import { arenaOutline, arenaRespawn, buildArena } from './arena.js';
import { buildLand } from './land.js';
import { buildPath } from './spline.js';
import { mirrorTrack } from './props.js';
import { stateDef, stateKey } from './states.js';
import { ARENA_DEFS, SPARE_DEFS, TRACK_DEFS } from './defs/index.js';
import { LAND_DEFS } from './defs/lands.js';

export { hazardState } from './hazards.js';

const KEEP = 8;   // piste (id e specchio, coi loro tre stati) tenute pronte: ogni stato pesa circa 4 MB
const cache = new Map(), previews = new Map();

function attach(track, meta, first) {
  const t = { ...track, name: meta.name, theme: meta.theme, laps: meta.laps ?? 0 };
  // Il progresso si misura sul giro dello stato 1: così vale uguale prima e dopo un cambio.
  t.lapUnit = first ? first.lapUnit : t.length;
  // Con `slot` (l'indice del kart) ognuno ha il suo posto e due cadute vicine non finiscono una sull'altra.
  // Nelle arene l'ascissa non esiste: si rientra vicino a (x,y).
  t.respawnAt = t.arena ? (s, x, y, slot) => arenaRespawn(t, s, x, y, slot) : (s, x, y, slot, fast) => respawnFrom(t, s, slot, fast);
  return t;
}

const metaOf = (id) => TRACKS.find((t) => t.id === id) ?? ARENAS.find((t) => t.id === id) ?? SPARE_DEFS[id] ?? (LAND_DEFS[id] && { name: LAND_DEFS[id].name, theme: LAND_DEFS[id].theme });

/** Pista, arena, terra o pista fuori elenco per id, nello stato chiesto; costruita una volta e tenuta in cache. */
export function getTrack(id, { mirror = false, state = 1 } = {}) {
  const meta = metaOf(id);
  if (!meta) throw new Error(`Pista sconosciuta: ${id}`);
  const road = TRACK_DEFS[id] ?? SPARE_DEFS[id], def = road ?? ARENA_DEFS[id] ?? LAND_DEFS[id], race = !!road, n = race ? stateKey(def, state) : 1, key = id + (mirror ? '~' : '');
  let group = cache.get(key);
  if (group) cache.delete(key); else group = new Map();
  cache.set(key, group); // in coda: esce per prima la pista che non si usa da più tempo
  if (!group.has(n)) {
    const first = n > 1 ? getTrack(id, { mirror }) : null;
    const base = mirror ? mirrorTrack(getTrack(id, { state: n })) : race ? buildTrack({ ...stateDef(def, n), id }, first) : (LAND_DEFS[id] ? buildLand : buildArena)({ ...def, id });
    group.set(n, attach(base, meta, first));
  }
  while (cache.size > KEEP) cache.delete(cache.keys().next().value);
  return group.get(n);
}

/** Le piste dei tre giri: [primo, secondo, dal terzo in poi]. Dove non cambia nulla è la stessa pista. */
export const trackStates = (id, { mirror = false } = {}) => Array.from({ length: TRACK_STATES }, (_, i) => getTrack(id, { mirror, state: i + 1 }));

/** I tre stati di una definizione che non è (ancora) in elenco, senza cache: per prove e attrezzi. */
export function buildStates(def, meta = { name: def.id, theme: 'prato', laps: 3 }) {
  const made = new Map();
  return Array.from({ length: TRACK_STATES }, (_, i) => {
    const n = stateKey(def, i + 1);
    if (!made.has(n)) made.set(n, attach(buildTrack(stateDef(def, n), made.get(1)), meta, made.get(1)));
    return made.get(n);
  });
}

/** Superficie in (x,y); fuori dal mondo è VOID. */
export function surfAt(track, x, y) {
  if (!(x >= 0 && y >= 0 && x < WORLD && y < WORLD)) return SURF.VOID;
  return track.surf[((y / CELL) | 0) * GRID + ((x / CELL) | 0)];
}

/** Sagoma per i menu, in 0..1 con le proporzioni conservate e centrata. I tre giri hanno la stessa scala. */
export function trackPreview(id, { state = 1 } = {}) {
  const whole = TRACK_DEFS[id];
  if (!whole && !ARENA_DEFS[id]) throw new Error(`Pista sconosciuta: ${id}`);
  const n = whole ? stateKey(whole, state) : 1, key = `${id}:${n}`;
  if (previews.has(key)) return previews.get(key);
  const outline = (q) => { const d = stateDef(whole, q); return buildPath(d.points, d.hw).path.filter((_, i) => i % 4 === 0).map((p) => [p.x, p.y]); };
  const raw = whole ? outline(n) : arenaOutline(ARENA_DEFS[id]);
  const every = whole ? Array.from({ length: TRACK_STATES }, (_, i) => i + 1).filter((q) => q === n || stateKey(whole, q) === q).flatMap((q) => (q === n ? raw : outline(q))) : raw;
  const xs = every.map((p) => p[0]), ys = every.map((p) => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys);
  const w = Math.max(...xs) - x0, h = Math.max(...ys) - y0, k = 1 / Math.max(w, h), ox = (1 - w * k) / 2, oy = (1 - h * k) / 2;
  const out = { pts: raw.map(([x, y]) => [Math.round((ox + (x - x0) * k) * 1e4) / 1e4, Math.round((oy + (y - y0) * k) * 1e4) / 1e4]) };
  previews.set(key, out);
  return out;
}
