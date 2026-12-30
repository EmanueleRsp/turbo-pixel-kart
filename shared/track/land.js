// Una terra: un'arena senza gara, fatta di zone con il suolo di temi diversi, strade, varchi verso le prove e porte verso le altre terre.
//
// Alla definizione di un'arena aggiunge:
//   name, theme, sky?, pit?                                            tema del cielo e del vuoto, se non sono quelli della terra
//   moods?:  [luce…]                                                    luci che si danno il cambio, per una terra che non sta ferma
//   roads:   [{ pts: [[x, y]…], hw, closed? } | { circle: [x, y, r] }]     strade e piazze, dipinte sopra al terreno
//   over:    come `terrain`, ma dipinto dopo le strade (guadi, laghetti, ponti)
//   regions: [{ id, theme, mood?, poly | circle }]                        suolo e luce di un altro tema; l'ultima copre
//   portals: [{ id, kind, at: [x, y, ang], r?, nook? }]                   `ang`: verso in cui il varco guarda, cioè da dove si arriva
//   doors:   [{ to, at: [x, y, ang], r?, nook? }]                         `nook`: parete ad abside che chiude il varco alle spalle
//   spawn:   [x, y, ang]
//   rim:     recinto lungo `outline`; senza, attorno c'è ciò che dice `base`
//   toys:    [{ kind, at: [[x, y]…], r?, scale? }]                        cose da travolgere
//   groves:  come `scatter`, ma dentro la terra: { …, region?: id }
import { CELL, GRID, SURF } from '../constants.js';
import { TAU, wrapAngle } from '../math.js';
import { buildArena, clearanceMap, arenaOutline } from './arena.js';
import { eachInPolygon } from './raster.js';
import { circlePts, smoothPolyline } from './spline.js';
import { hashId, paintTerrain } from './builder.js';
import { scatter } from './props.js';

const { ROAD, OFFROAD, WALL, VOID, WATER, BOOST, RAMP, GLIDE, ANTIGRAV, SHALLOW, ICE, MUD } = SURF;
const BLOCKING = new Set([VOID, WATER]);
const GATE_R = 104, NOOK_R = 96, NOOK_ARC = 1.15, STAND = 92;
/** Dove si può rientrare: larghi abbastanza e con la strada libera davanti. */
const SPOT_CLEAR = 64, SPOT_GAP = 260, LOOK = 420;
const cellOf = (x, y) => Math.floor(y / CELL) * GRID + Math.floor(x / CELL);

/** Parete ad arco alle spalle di un varco. */
function nook([x, y, ang], tex, h = 40) {
  const pts = Array.from({ length: 13 }, (_, i) => { const a = ang + Math.PI + (i / 6 - 1) * NOOK_ARC; return [x + Math.cos(a) * NOOK_R, y + Math.sin(a) * NOOK_R]; });
  return { pts, tex, h };
}

/** Recinto lungo il contorno. Dove il contorno passa sull'acqua non serve: lì ci pensa lei. */
function fence(def) {
  if (!def.rim) return [];
  const pts = arenaOutline(def), wet = new Uint8Array(GRID * GRID), runs = [[]];
  paintTerrain(wet, [...(def.terrain ?? []), ...(def.over ?? [])].filter((t) => BLOCKING.has(t.surf)));
  const from = Math.max(0, pts.findIndex((p) => wet[cellOf(...p)]));      // si comincia da un taglio, così il giro si chiude da sé
  for (let i = 0; i <= pts.length; i++) { const p = pts[(from + i) % pts.length]; if (wet[cellOf(...p)]) runs.push([]); else runs.at(-1).push(p); }
  return runs.filter((r) => r.length > 1).map((r) => ({ pts: r, tex: def.rim.tex, h: def.rim.h }));
}

/** Strade e piazze come segmenti con la loro mezza larghezza: chi disegna ne ricava il bordo esatto. Un cerchio è un segmento di lunghezza zero. */
const stripsOf = (def, gates) => [
  ...def.roads.map((r) => (r.circle ? { pts: [[r.circle[0], r.circle[1]]], hw: r.circle[2] } : { pts: smoothPolyline(r.pts, !!r.closed, 10).concat(r.closed ? [r.pts[0]] : []), hw: r.hw })),
  ...gates.map(({ at: [x, y] }) => ({ pts: [[x, y]], hw: NOOK_R - 10 })),
];

const gate = ({ at: [x, y, ang], r = GATE_R, nook: _, ...rest }) => {
  const d = Math.min(STAND, r - 12);   // chi torna da una prova deve ritrovarsi già davanti alla sua scheda
  return { ...rest, x, y, ang, r, stand: { x: x + Math.cos(ang) * d, y: y + Math.sin(ang) * d, ang } };
};

export function buildLand(def) {
  const gates = [...def.portals, ...def.doors], [sx, sy, sa] = def.spawn, strips = stripsOf(def, gates);
  const t = buildArena({
    floor: OFFROAD, ...def, startR: 400, starts: [def.spawn], boxes: [], coins: [], pads: def.pads ?? [],
    terrain: [...(def.terrain ?? []), { strips, surf: ROAD }, ...(def.over ?? [])],
    rim: null,
    walls: [...fence(def), ...(def.walls ?? []), ...gates.filter((g) => g.nook).map((g) => nook(g.at, g.nook))],
  });
  const { surf } = t, inside = new Uint8Array(GRID * GRID), region = new Uint8Array(GRID * GRID);
  eachInPolygon(arenaOutline(def), (k) => { inside[k] = 1; });
  const regions = def.regions.map(({ id, theme, mood = null }) => ({ id, theme, mood }));
  def.regions.forEach((g, i) => eachInPolygon(g.circle ? smoothPolyline(circlePts(...g.circle, 36, 0.08, i), true, 4) : smoothPolyline(g.poly, true), (k) => { region[k] = i + 1; }));

  // La riga di bordo corre lungo le strade, non lungo i muri: `edge` è la distanza da dove l'asfalto finisce.
  const offPath = clearanceMap(surf, new Set([OFFROAD, WALL, VOID, WATER, SHALLOW, ICE, MUD]));
  for (let k = 0; k < surf.length; k++) t.edge[k] = Math.min(255, offPath[k]);

  const loose = plant(def, t, inside, region, regions, gates);
  t.scenery.push(...loose);
  const toys = (def.toys ?? []).flatMap((o) => o.at.map(([x, y]) => ({ kind: o.kind, x, y, r: o.r ?? 9, scale: o.scale ?? 1 })));
  const portals = def.portals.map(gate), doors = def.doors.map(gate);
  return { ...t, land: true, strips, mood: def.mood ?? null, moods: def.moods ?? null, sky: def.sky ?? null, pit: def.pit ?? null, inside, region, regions, spawn: { x: sx, y: sy, ang: sa }, starts: restarts(t, portals, doors), portals, doors, gates: [...portals, ...doors], toys, nodes: [] };
}

/** Alberi, sassi e fiori dentro la terra: mai sulle strade, mai in modo da chiudere un passaggio. */
function plant(def, t, inside, region, regions, gates) {
  const free = clearanceMap(t.surf, new Set([ROAD, WALL, VOID, WATER, BOOST, RAMP, GLIDE, ANTIGRAV, SHALLOW, ICE, MUD]));
  const taken = [...t.scenery.map((o) => ({ x: o.x, y: o.y, gap: 40 + 50 * o.scale })), ...gates.map(({ at: [x, y] }) => ({ x, y, gap: 170 })), ...(def.toys ?? []).flatMap((o) => o.at.map(([x, y]) => ({ x, y, gap: 60 })))];
  const out = [];
  (def.groves ?? []).forEach((g, n) => {
    const only = g.region === undefined ? -1 : g.region === '' ? 0 : regions.findIndex((r) => r.id === g.region) + 1;
    const surf = t.surf.map((v, k) => (inside[k] && (only < 0 || region[k] === only) ? v : WALL));
    out.push(...scatter({ path: [], surf, clearance: (x, y) => free[cellOf(x, y)] ?? 0, nearCut: () => false, keepOut: [...taken, ...out.map((o) => ({ x: o.x, y: o.y, gap: 60 }))] }, [{ min: 22, max: 1e9, ...g }], hashId(`${def.id}${n}`)));
  });
  return out;
}

/** Punti di rientro: sparsi sulle strade, ognuno rivolto dove la vista è più lunga. */
function restarts(t, portals, doors) {
  const clear = clearanceMap(t.surf, new Set([WALL, VOID, WATER, RAMP, GLIDE, BOOST])), solids = t.scenery.filter((o) => o.solid), out = [];
  const open = (x, y) => (clear[cellOf(x, y)] ?? 0) > 30 && solids.every((o) => Math.hypot(o.x - x, o.y - y) > o.r + 34);
  for (let y = 60; y < GRID * CELL; y += 40) for (let x = 60; x < GRID * CELL; x += 40) {
    if (t.surf[cellOf(x, y)] !== ROAD || clear[cellOf(x, y)] < SPOT_CLEAR || !open(x, y)) continue;
    if ([...portals, ...doors].some((g) => Math.hypot(g.x - x, g.y - y) < 150) || out.some((o) => Math.hypot(o.x - x, o.y - y) < SPOT_GAP)) continue;
    let best = 0, ang = 0;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU;
      let d = 0;
      while (d < LOOK && open(x + Math.cos(a) * d, y + Math.sin(a) * d) && t.surf[cellOf(x + Math.cos(a) * d, y + Math.sin(a) * d)] === ROAD) d += 20;
      if (d > best) { best = d; ang = a; }
    }
    if (best >= 120) out.push({ x, y, ang: wrapAngle(ang) });
  }
  return out;
}
