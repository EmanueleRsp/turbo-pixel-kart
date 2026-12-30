// Le inquadrature della moviola: davanti, di lato, dall'alto. Ogni scena si monta una volta sola, scegliendo punti da cui
// nessuna parete copre i kart. Le scene vengono da client/game/replay.js; qui si decide solo dove sta la telecamera.
import { CELL, GRID, SURF, WORLD } from '/shared/constants.js';
import { clamp, lerp } from '/shared/math.js';

const wallAt = (track, x, y) => { const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL); return x >= 0 && y >= 0 && x < WORLD && y < WORLD && track.surf[cy * GRID + cx] === SURF.WALL; };
/** Tra i due punti non c'è un muro. */
export function clear(track, ax, ay, bx, by) {
  const n = Math.ceil(Math.hypot(bx - ax, by - ay) / 5);
  for (let i = 0; i <= n; i++) if (wallAt(track, ax + ((bx - ax) * i) / n, ay + ((by - ay) * i) / n)) return false;
  return true;
}

/** Direzione della strada in un punto; dove non c'è strada (arena) vale quella di chi ci passa. */
function heading(track, p) {
  let best = null, bd = 260 * 260;
  for (const q of track.arena ? [] : track.path) { const d = (q.x - p.x) ** 2 + (q.y - p.y) ** 2; if (d < bd) { bd = d; best = q; } }
  return best ? best.ang : p.ang;
}

const TRIES = [[1, 1], [1, -1], [0.75, 1], [0.75, -1], [0.55, 1], [0.55, -1], [0.4, 1], [0.4, -1], [-0.9, 1], [-0.9, -1], [-0.6, 1]];   // i negativi stanno dall'altra parte: in arena davanti può esserci un muro
/** Prima tra le posizioni proposte da cui si vede il soggetto per tutta la ripresa. `at(k, side, t)` → {x, y}. */
function choose(track, scene, t0, t1, at) {
  let best = TRIES[TRIES.length - 1], most = -1;
  for (const [k, side] of TRIES) {
    let seen = 0;
    for (let i = 0; i <= 5; i++) { const t = lerp(t0, t1, i / 5), p = scene.spot(scene.focus[0], t), c = at(k, side, t); if (clear(track, c.x, c.y, p.x, p.y)) seen++; }
    if (seen > most) { most = seen; best = [k, side]; }
    if (seen === 6) break;
  }
  return (t) => at(best[0], best[1], t);
}
const off = (p, a, fwd, right) => ({ x: p.x + Math.cos(a) * fwd - Math.sin(a) * right, y: p.y + Math.sin(a) * fwd + Math.cos(a) * right });

/** Punto da guardare: il protagonista, spostato verso l'altro quando è lì vicino. */
function subject(scene, t, pull = 0.35, who = 0) {
  const p = scene.spot(scene.focus[who], t);
  if (who || scene.focus[1] === null) return p;
  const q = scene.spot(scene.focus[1], t), d = Math.hypot(q.x - p.x, q.y - p.y), w = pull * clamp((230 - d) / 110, 0, 1);
  return { x: lerp(p.x, q.x, w), y: lerp(p.y, q.y, w), z: Math.max(0, lerp(p.z, q.z, w)), ang: p.ang };
}

/** Dall'alto a 45 gradi, da dietro: la telecamera segue i kart e gira piano. `wide` la allontana, per tenerne dentro due. */
function above(scene, dir, t0, who = 0, wide = 1) {
  return (t) => {
    const p = subject(scene, t, 0.5, who), a = dir + (t - t0) * 0.9, c = off(p, a, -178 * wide, 0);
    return { ...c, z: 186 * wide + Math.max(0, p.z), tx: p.x, ty: p.y, tz: p.z + 8, row: 0.56, focal: 1.3, steep: true };
  };
}

/** Sorpasso: di lato correndo insieme a loro, tanto più larga quanto più sono distanti; poi dall'alto. Dove di lato non ci si sta, o uno dei due resterebbe fuori, tutto dall'alto. */
function shootPass(track, scene) {
  const [me, foe] = scene.focus, b = scene.peak + 0.1, near = scene.peak - 0.2, top = above(scene, heading(track, scene.spot(me, scene.peak)), b, 0, 1.3);
  const place = (k, side, t) => {
    const p = subject(scene, t, 0.5), u = scene.spot(me, t), v = scene.spot(foe, t), d = Math.min(150, Math.hypot(u.x - v.x, u.y - v.y));
    return { ...off(p, heading(track, p), 40 * k, (90 + d * 0.6) * side * Math.abs(k)), p };
  };
  // Senza muri di mezzo, e nel momento che conta tutti e due nell'inquadratura e non addosso alla telecamera.
  const good = (k, side) => {
    for (let i = 0; i <= 40; i++) {
      const t = (b * i) / 40, c = place(k, side, t), look = Math.atan2(c.p.y - c.y, c.p.x - c.x);
      for (const w of t < near ? [me] : [me, foe]) {
        const q = scene.spot(w, t);
        if (!clear(track, c.x, c.y, q.x, q.y)) return false;
        if (t >= near && (Math.hypot(q.x - c.x, q.y - c.y) < 62 || Math.cos(Math.atan2(q.y - c.y, q.x - c.x) - look) < 0.86)) return false;
      }
    }
    return true;
  };
  const pick = TRIES.find(([k, side]) => good(k, side));
  return [
    ...(pick ? [{ name: 'lato', to: b, view: (t) => { const { p, x, y } = place(...pick, t); return { x, y, z: 44 + p.z, tx: p.x, ty: p.y, tz: p.z + 12, row: 0.6, focal: 1 }; } }] : []),
    { name: 'alto', to: 1, view: top },
  ];
}

function shootHit(track, scene) {
  const me = scene.focus[0], hit = scene.spot(me, scene.peak), a = scene.peak + 0.035, b = a + 0.24;
  // Davanti: la telecamera corre con chi sta per essere colpito e guarda indietro, così il colpo si vede arrivare.
  const front = choose(track, scene, 0, a, (k, side, t) => { const p = scene.spot(me, t); return off(p, heading(track, p), 104 * k, 30 * side * k); });
  const dir = heading(track, hit);
  const side = choose(track, scene, a, b, (k, s) => off(hit, dir, 34, 128 * s * k));
  return [
    { name: 'davanti', to: a, view: (t) => { const p = subject(scene, t, 0.12); return { ...front(t), z: 30 + Math.max(0, p.z), tx: p.x, ty: p.y, tz: p.z + 14, row: 0.62, focal: 1 }; } },
    { name: 'lato', to: b, view: (t) => { const p = scene.spot(me, t); return { ...side(t), z: 24 + Math.max(0, p.z) * 0.5, tx: p.x, ty: p.y, tz: p.z + 12, row: 0.64, focal: 1 }; } },
    // Di un eliminato non resta nulla da guardare: si passa a chi l'ha colpito.
    { name: 'alto', to: 1, view: scene.hit.out && scene.focus[1] !== null ? above(scene, heading(track, scene.spot(scene.focus[1], b)), b, 1) : above(scene, dir, b) },
  ];
}

function shootFinish(track, scene) {
  const me = scene.focus[0], line = track.finish, at = scene.spot(me, scene.peak), sn = Math.sin(line.ang), cs = Math.cos(line.ang);
  const lat = (p) => -(p.x - line.x) * sn + (p.y - line.y) * cs, mine = lat(at), hw = line.hw - 6;
  const a = scene.peak - (scene.photo ? 0.13 : 0.17), b = Math.min(0.9, scene.peak + (scene.photo ? 0.27 : 0.2));
  // Davanti: ferma appena oltre il traguardo, bassa, dalla parte libera della strada.
  const door = clamp(mine > 0 ? mine - 46 : mine + 46, -hw, hw), front = off(line, line.ang, 64, door);
  // Di lato: esattamente sulla linea, che così è una riga dritta al centro dello schermo.
  const far = [mine > 0 ? -1 : 1, mine > 0 ? 1 : -1].map((s) => [s, Math.abs(s * hw - mine)]).sort((p, q) => q[1] - p[1])[0], c = off(line, line.ang, 0, mine + far[0] * Math.min(far[1] + 24, 132));
  const eye = clear(track, c.x, c.y, at.x, at.y) ? c : off(line, line.ang, 0, far[0] * hw), span = Math.abs(lat(eye) - mine);
  // Col sorpasso negli ultimi metri si comincia dall'alto, dove si vede chi passa chi: la telecamera del traguardo è ancora lontana.
  const u = scene.run ? Math.min(a, Math.max(scene.run, 1 / scene.seconds)) : 0;
  return [
    ...(scene.run * scene.seconds > 0.5 ? [{ name: 'sorpasso', to: u, view: above(scene, heading(track, scene.spot(me, u / 2)), u / 2, 0, 1.3) }] : []),
    { name: 'davanti', to: a, view: (t) => { const p = subject(scene, t, 0.3); return { ...front, z: 26, tx: p.x, ty: p.y, tz: p.z + 14, row: 0.6, focal: 1.15 }; } },
    { name: 'lato', to: b, view: (t) => {
      // Passata la linea la telecamera si gira col vincitore, o resterebbe a guardare la strada vuota; nella foto no, conta la riga.
      const p = scene.spot(me, t), gone = scene.photo ? 0 : Math.max(0, (p.x - line.x) * cs + (p.y - line.y) * sn) * 0.75;
      return { ...eye, z: 24, tx: line.x - sn * mine + cs * gone, ty: line.y + cs * mine + sn * gone, tz: 12, row: 0.6, focal: clamp(span / 118, 0.7, 1.15) };
    } },
    { name: 'alto', to: 1, view: above(scene, line.ang, b) },
  ];
}

const plans = new WeakMap();
/** Montaggio della scena: [{name, to, view(t) → {x, y, z, tx, ty, tz, row, focal, steep}}]. */
export function shotsOf(track, scene) {
  let list = plans.get(scene);
  if (!list) plans.set(scene, (list = ({ arrivo: shootFinish, sorpasso: shootPass }[scene.kind] || shootHit)(track, scene)));
  return list;
}
export const shotAt = (track, scene, t) => { const list = shotsOf(track, scene); return list.find((s) => t < s.to) || list[list.length - 1]; };
