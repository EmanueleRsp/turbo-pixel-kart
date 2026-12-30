// Regole di disegno delle piste, controllate senza correre: le usano le prove e tools/track-lab.mjs.
import { IO } from '../test/own.js';
import { CAM, CELL, GRID, MODE, PHASE, SURF, WORLD } from '../shared/constants.js';
import { angleDiff } from '../shared/math.js';
import { createRace } from '../shared/sim/race.js';
import { dropRespawn } from '../shared/sim/kart.js';
import { surfAt } from '../shared/track/index.js';

export const MARK_KINDS = ['crollo', 'marea', 'lava', 'cancello', 'passaggio', 'notte'];
const FIXED_HEAD = 0.06, FIXED_TAIL = 0.05, CALM = 0.5;   // frazioni di giro: inizio e fine che non cambiano, e limite dei cambi di norma
const BLOCKED = new Set([SURF.WALL, SURF.VOID, SURF.WATER]);
const cell = (x, y) => Math.floor(y / CELL) * GRID + Math.floor(x / CELL);
const pct = (f) => `${Math.round(f * 100)}%`;

/** Difetti di una pista in uno stato: testi, vuoto se va bene. */
export function geometryProblems(t) {
  const out = [], n = t.path.length, say = (m) => { if (out.length < 12 && !out.includes(m)) out.push(m); }, who = `stato ${t.state}`;
  const inJump = (s) => t.gaps.some((g) => (((s - g.s0 + 16) % t.length) + t.length) % t.length <= g.len + 32);
  t.path.forEach((p, i) => {
    const q = t.path[(i + 1) % n], at = pct(i / n);
    if (Math.abs(angleDiff(q.ang, p.ang)) >= 0.16) say(`${who}: curva troppo secca al ${at}`);
    if (p.hw < 75 || p.hw > 170) say(`${who}: strada larga ${Math.round(p.hw * 2)} al ${at} (tra 150 e 340)`);
    if (p.x - p.hw < 60 || p.y - p.hw < 60 || p.x + p.hw > WORLD - 60 || p.y + p.hw > WORLD - 60) say(`${who}: esce dal mondo al ${at}`);
    if (!inJump(p.s) && BLOCKED.has(surfAt(t, p.x, p.y))) say(`${who}: mezzeria interrotta al ${at}`);
  });
  for (let i = 0; i < n; i += 2) for (let j = i + 40; j < n + i - 40 && j < n; j += 2) {
    const a = t.path[i], b = t.path[j];
    if (Math.hypot(a.x - b.x, a.y - b.y) - a.hw - b.hw <= 40) { say(`${who}: il tratto al ${pct(i / n)} tocca quello al ${pct(j / n)}`); break; }
  }
  for (const [name, list] of [['scatola', t.boxes], ['moneta', t.coins]]) list.forEach((b, i) => {
    if (!b.off && (BLOCKED.has(surfAt(t, b.x, b.y)) || !(t.edge[cell(b.x, b.y)] > 0 || t.along[cell(b.x, b.y)] > 0))) say(`${who}: ${name} ${i} non raggiungibile in ${Math.round(b.x)},${Math.round(b.y)}: spegnila con off`);
  });
  t.shortcuts.forEach((c, i) => { for (const [x, y] of c.pts) if (BLOCKED.has(surfAt(t, x, y)) || t.scenery.some((o) => o.solid && Math.hypot(o.x - x, o.y - y) <= o.r + 16)) { say(`${who}: scorciatoia ${i} chiusa in ${Math.round(x)},${Math.round(y)}`); break; } });
  return out;
}

/** Tratti di giro in cui la strada o le scorciatoie sono diverse tra due stati: frazioni [0,1) sulla pista `a`. */
export function changedSpan(a, b) {
  const hit = new Uint8Array(200), spots = [];
  for (let k = 0; k < a.surf.length; k++) {
    const road = a.edge[k] > 0 || b.edge[k] > 0 || a.along[k] > 0 || b.along[k] > 0;
    if (!road || a.surf[k] === b.surf[k]) continue;
    const f = a.edge[k] > 0 || a.along[k] > 0 ? a.along[k] / a.length : b.along[k] / b.length;
    hit[Math.min(199, Math.floor(f * 200))] = 1;
    if (k % 7 === 0) spots.push([(k % GRID) * CELL, Math.floor(k / GRID) * CELL]);
  }
  const on = [...hit.keys()].filter((i) => hit[i]);
  return { from: on.length ? on[0] / 200 : null, to: on.length ? (on[on.length - 1] + 1) / 200 : null, spots };
}

const READ = 760, BEFORE = [250, 900], CONE = 0.75, SLACK = 1 / 200;   // da quanto lontano si legge un segnale; tra quanto prima del cambio va visto; mezzo campo visivo; la grana con cui si misura dove comincia il cambio
/** Segnali che ingannano o danno fastidio: transenne senza un muro sotto, cartelli piantati dove si guida. */
export function detourProblems(t) {
  const out = [], who = `stato ${t.state}`, near = (x, y) => [[0, 0], [12, 0], [-12, 0], [0, 12], [0, -12]].some(([dx, dy]) => surfAt(t, x + dx, y + dy) === SURF.WALL);
  t.detour.barriers.forEach(({ pts }, i) => {
    let n = 0, hit = 0;
    pts.slice(1).forEach(([bx, by], j) => { const [ax, ay] = pts[j], m = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 16)); for (let k = 0; k <= m; k++) { n++; if (near(ax + ((bx - ax) * k) / m, ay + ((by - ay) * k) / m)) hit++; } });
    if (!n || hit < n * 0.8) out.push(`${who}: la transenna ${i} non ha un muro (${hit} punti su ${n}): si attraverserebbe`);
  });
  t.detour.arrows.forEach((a, i) => { for (const [x, y] of a.panels) if (t.edge[cell(x, y)] > 0 || t.shortcuts.some((c) => c.pts.some(([px, py]) => Math.hypot(px - x, py - y) < c.hw))) out.push(`${who}: il cartello della freccia ${i} sta sulla strada, in ${Math.round(x)},${Math.round(y)}`); });
  return out;
}
/** Dal punto `s` del giro, con la telecamera alle spalle del kart, un segnale sta nello schermo ed è abbastanza vicino da leggerlo. */
function seenFrom(t, s) {
  const n = t.path.length, p = t.path[((Math.round((s / t.length) * n) % n) + n) % n], ex = p.x - Math.cos(p.ang) * CAM.dist, ey = p.y - Math.sin(p.ang) * CAM.dist;
  return [...t.detour.arrows.flatMap((a) => a.panels), ...t.detour.barriers.flatMap((b) => b.pts)].some(([x, y]) => Math.hypot(x - ex, y - ey) < READ && Math.abs(angleDiff(Math.atan2(y - ey, x - ex), p.ang)) < CONE);
}
/** Cambi che nessun segnale, cartello o transenna, annuncia prima: il primo punto cambiato e ogni buco nuovo. */
export function detourGaps(states) {
  return states.slice(1).flatMap((t, i) => {
    const { from } = t === states[i] ? { from: null } : changedSpan(states[i], t);
    if (from === null) return [];
    const holes = t.gaps.filter((g) => g.bypass && !states[0].gaps.some((o) => Math.abs(o.s0 - g.s0) < 8)).map((g) => [g.s0, 'buco']);
    return [[(from + SLACK) * t.length, 'cambio'], ...holes].filter(([s]) => { for (let d = BEFORE[0]; d <= BEFORE[1]; d += 50) if (seenFrom(t, s - d)) return false; return true; }).map(([s, what]) => `stato ${i + 2}: nessun segnale prima del ${what} al ${pct(s / t.length)} del giro (detour)`);
  });
}

/** Regole che i tre stati devono rispettare insieme. */
export function stateProblems(states) {
  const [a] = states, out = detourGaps(states);
  for (const t of new Set(states)) out.push(...geometryProblems(t), ...detourProblems(t));
  if (states.some((t) => t.surf.includes(SURF.VOID)) && states.some((t) => t.surf.includes(SURF.WATER))) out.push('vuoto e acqua nella stessa pista: si disegnano allo stesso modo, se ne sceglie uno');
  states.slice(1).forEach((t, i) => {
    const before = states[i], who = `stato ${i + 2}`;
    if (t === before) return;
    const same = (p, q) => Math.hypot(p.x - q.x, p.y - q.y) < 2;
    if (!same(a.finish, t.finish) || a.starts.some((s, j) => !same(s, t.starts[j]))) out.push(`${who}: traguardo o griglia di partenza spostati`);
    if (a.boxes.length !== t.boxes.length || a.coins.length !== t.coins.length) out.push(`${who}: scatole o monete in numero diverso`);
    const wrong = (from, to) => { // la strada di traverso, campione per campione
      for (let s = from; s < to; s += 16) {
        const p = a.path[Math.floor((s / a.length) * a.path.length) % a.path.length];
        for (const d of [-0.8, -0.4, 0, 0.4, 0.8]) { const x = p.x - Math.sin(p.ang) * d * p.hw, y = p.y + Math.cos(p.ang) * d * p.hw; if (surfAt(a, x, y) !== surfAt(t, x, y)) return true; }
      }
      return false;
    };
    if (wrong(0, a.length * FIXED_HEAD) || wrong(a.length * (1 - FIXED_TAIL), a.length - 1)) out.push(`${who}: cambia la strada attorno alla partenza (primo ${pct(FIXED_HEAD)} e ultimo ${pct(FIXED_TAIL)} del giro)`);
    if (!before.marks.length) out.push(`${who}: manca il segno che lo annuncia (marks)`);
    for (const m of before.marks) if (!MARK_KINDS.includes(m.kind)) out.push(`${who}: tipo di segno sconosciuto «${m.kind}»`);
  });
  return out;
}

/** Osservazioni che non bloccano: da guardare, non per forza da correggere. */
export function stateNotes(states) {
  const out = [];
  if (new Set(states).size === 1) out.push('non cambia mai');
  states.slice(1).forEach((t, i) => {
    const before = states[i];
    if (t === before) { if (new Set(states).size > 1) out.push(`stato ${i + 2}: uguale al precedente`); return; }
    const { from, to, spots } = changedSpan(before, t);
    if (from === null) { out.push(`stato ${i + 2}: la strada non cambia, solo il contorno`); return; }
    out.push(`stato ${i + 2}: cambia tra il ${pct(from)} e il ${pct(to)} del giro${to > CALM ? ' (oltre metà giro: qualcuno può trovarcisi)' : ''}`);
    const far = spots.filter(([x, y]) => !before.marks.some((m) => Math.hypot(m.x - x, m.y - y) < m.r + 260)).length;
    if (far > spots.length * 0.15) out.push(`stato ${i + 2}: ${pct(far / spots.length)} di ciò che cambia è lontano dai segni`);
    for (const a of t.detour.arrows) if (a.d !== null && t.gaps.some((g) => g.bypass && g.sRamp > a.s - 60 && g.sRamp - a.s < 600 && a.d >= g.d0 && a.d <= g.d1)) out.push(`stato ${i + 2}: la freccia al ${pct(a.s / t.length)} porta sul salto invece che di lato`);
  });
  return out;
}

const NO = { steer: 0, accel: false, brake: false, drift: false, item: false, look: false, aim: 0 }, GAS = { ...NO, accel: true };
/** Chi ricompare davanti a un salto e tiene solo l'acceleratore deve passarlo: ogni posto di rientro, ogni cilindrata. */
export function respawnProblems(track, { ccs = [50, 100, 150, 200] } = {}) {
  const out = [], bare = { ...track, hazards: [] }, gaps = track.gaps.filter((g) => !g.bypass), L = track.length;
  for (const cc of gaps.length ? ccs : []) {
    const race = createRace({ trackId: track.id, mode: MODE.RACE, cc, seed: 7, items: false, players: Array.from({ length: 12 }, (_, i) => ({ id: `p${i}`, char: IO, body: 'classico' })) }, { track: bare });
    while (race.phase === PHASE.COUNTDOWN) race.step();
    for (const g of gaps) for (const k of race.karts) {
      for (const o of race.karts) o.out = o !== k;
      const go = (input) => { race.setInput(k.idx, input); race.step(); return race.events.some((e) => e.type === 'fall'); }, past = () => (((k.s - g.s1) % L) + L) % L < 1500;
      k.safeS = g.sRamp - 100; dropRespawn(race, k);
      while (k.respawnT > 0) go(NO);
      let fell = false;
      for (let n = 0; n < 300 && !fell && !(past() && k.onGround); n++) fell = go(GAS);
      if (fell || !past()) out.push(`stato ${track.state}: dopo il rientro il posto ${k.idx} ${fell ? 'ricade' : 'non passa'} al salto al ${pct(g.sRamp / L)} (${cc}cc)`);
    }
  }
  return out;
}
