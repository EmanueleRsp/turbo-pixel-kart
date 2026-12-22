// Ingresso del modulo piste. Contratto: docs/CONTRATTI.md, sezione 1.
import { ARENAS, CELL, GRID, SURF, TRACKS, WORLD } from '../constants.js';
import { buildTrack, respawnFrom } from './builder.js';
import { arenaOutline, arenaRespawn, buildArena } from './arena.js';
import { buildPath } from './spline.js';
import { mirrorTrack } from './props.js';
import { ARENA_DEFS, TRACK_DEFS } from './defs/index.js';

export { hazardState } from './hazards.js';

const cache = new Map(), previews = new Map();

function attach(track, meta) {
  const t = { ...track, name: meta.name, theme: meta.theme, laps: meta.laps ?? 0 };
  // Il secondo e terzo argomento contano solo nelle arene, dove l'ascissa non esiste: si rientra vicino a (x,y).
  t.respawnAt = t.arena ? (s, x, y) => arenaRespawn(t, s, x, y) : (s) => respawnFrom(t, s);
  return t;
}

/** Pista o arena per id; costruita una volta e tenuta in cache. */
export function getTrack(id, { mirror = false } = {}) {
  const key = id + (mirror ? '~' : '');
  if (cache.has(key)) return cache.get(key);
  const meta = TRACKS.find((t) => t.id === id) ?? ARENAS.find((t) => t.id === id);
  if (!meta) throw new Error(`Pista sconosciuta: ${id}`);
  const def = TRACK_DEFS[id] ?? ARENA_DEFS[id];
  const base = mirror ? mirrorTrack(getTrack(id)) : TRACK_DEFS[id] ? buildTrack({ ...def, id }) : buildArena({ ...def, id });
  const track = attach(base, meta);
  cache.set(key, track);
  return track;
}

/** Superficie in (x,y); fuori dal mondo è VOID. */
export function surfAt(track, x, y) {
  if (!(x >= 0 && y >= 0 && x < WORLD && y < WORLD)) return SURF.VOID;
  return track.surf[((y / CELL) | 0) * GRID + ((x / CELL) | 0)];
}

/** Sagoma per i menu, in 0..1 con le proporzioni conservate e centrata. */
export function trackPreview(id) {
  if (previews.has(id)) return previews.get(id);
  const def = TRACK_DEFS[id];
  if (!def && !ARENA_DEFS[id]) throw new Error(`Pista sconosciuta: ${id}`);
  const raw = def ? buildPath(def.points, def.hw).path.filter((_, i) => i % 4 === 0).map((p) => [p.x, p.y]) : arenaOutline(ARENA_DEFS[id]);
  const xs = raw.map((p) => p[0]), ys = raw.map((p) => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys);
  const w = Math.max(...xs) - x0, h = Math.max(...ys) - y0, k = 1 / Math.max(w, h), ox = (1 - w * k) / 2, oy = (1 - h * k) / 2;
  const out = { pts: raw.map(([x, y]) => [Math.round((ox + (x - x0) * k) * 1e4) / 1e4, Math.round((oy + (y - y0) * k) * 1e4) / 1e4]) };
  previews.set(id, out);
  return out;
}
