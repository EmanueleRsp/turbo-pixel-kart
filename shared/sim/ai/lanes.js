// Scelta della corsia: ogni pochi tick il bot confronta alcune corsie parallele alla traiettoria e tiene la meno cara
// tra ostacoli da evitare, kart, scie, scatole, monete e frecce.
import { KART_R, MAX_COINS, MODE, PHASE, isFast } from '../../constants.js';
import { angleDiff, clamp } from '../../math.js';
import { hazardState } from '../../track/index.js';
import { bareHanded } from '../duel/index.js';
import { ENTITIES } from '../duel/entities.js';
import { powerOn } from '../items/power.js';
import { along, lateral, projectOn } from './course.js';
import { tooFar } from './fast.js';
import { pilotOf } from './persona.js';

const OFFS = [-165, -150, -135, -120, -105, -90, -75, -60, -45, -30, -15, 0, 15, 30, 45, 60, 75, 90, 105, 120, 135, 150, 165], N = OFFS.length; // da un bordo all'altro anche delle strade più larghe
const cost = new Float64Array(N);
const AHEAD = 520, BESIDE = 38;

/** Corsia laterale effettiva sul campione `i` per uno scostamento `o` dalla traiettoria. */
export const laneAt = (r, i, o) => clamp(r.dl[i] + o, r.lo[i], r.hi[i]);

const railIndex = (r, i) => (r.closed ? ((i % r.n) + r.n) % r.n : clamp(i, 0, r.n - 1));

/** Aggiunge a ogni corsia il costo di un oggetto a `ds` unità, in posizione laterale `d`, largo `half`. */
function weigh(r, ai, o0, reach, i, ds, d, half, soft, w) {
  const t = clamp(ds / reach, 0, 1), u = t * t * (3 - 2 * t);
  for (let c = 0; c < N; c++) {
    const lat = laneAt(r, i, o0 + (OFFS[c] - o0) * u), gap = Math.abs(lat - d) - half;
    if (gap < soft) cost[c] += w * (gap <= 0 ? 1 : 1 - gap / soft);
  }
}

/** Imprecisione stabile: lo stesso bot, davanti allo stesso oggetto, lo vede o non lo vede sempre allo stesso modo. */
const notices = (ai, k, eid) => {
  const h = Math.imul((eid + 1) * 2654435761 + k.idx * 40503, 1597334677) >>> 0;
  return h / 4294967296 < 0.62 + 0.38 * clamp(k.skill ?? 0.6, 0, 1);
};

export function chooseLane(race, k, course) {
  const ai = k.ai, r = course.rails[ai.rail], p = pilotOf(k), v = Math.max(140, k.speed), i0 = ai.i, d0 = lateral(r, i0, k.x, k.y), o0 = clamp(d0 - r.dl[i0], -130, 130);
  const reach = v * 0.62, immune = k.starT > 0 || k.bulletT > 0, small = k.shrinkT > 0;
  // In curva scostarsi dalla traiettoria costa di più.
  const bends = (i) => Math.abs(r.arc[i]) > 0.5;
  const stiff = 0.0026 + (bends(i0) || (isFast(race.config.cc) && bends(railIndex(r, i0 + Math.round((v * 0.7) / r.step)))) ? 0.003 : 0);
  for (let c = 0; c < N; c++) cost[c] = stiff * (OFFS[c] - ai.bias) ** 2 + 0.06 * Math.abs(OFFS[c] - ai.want);

  // Imbocco della scorciatoia decisa: ci si mette dalla sua parte.
  if (ai.cut > 0 && ai.rail === 0) {
    const cr = course.rails[ai.cut], ds = along(r, i0, cr.inI);
    if (ds > 0 && ds < 700) weigh2(r, cr.inI, cr.inD, 0.012);
  }
  pickups(race, k, r, o0, reach, p);
  if (!immune) {
    movers(race, r, ai, o0, reach, v, i0);
    entities(race, k, r, o0, reach, v);
  }
  karts(race, k, r, o0, reach, v, p, immune, small);

  let best = 0;
  for (let c = 1; c < N; c++) if (cost[c] < cost[best]) best = c;
  return OFFS[best];
}

/** Attrazione quadratica verso una posizione laterale. */
function weigh2(r, i, d, w) {
  for (let c = 0; c < N; c++) cost[c] += w * (laneAt(r, i, OFFS[c]) - d) ** 2;
}

function pickups(race, k, r, o0, reach, p) {
  const ai = k.ai, wantsBox = (!k.items[0] || !k.items[1]) && !bareHanded(k) && race.config.items && race.config.mode !== MODE.TRIAL && !k.finished;
  const coin = (k.coins >= MAX_COINS ? 0 : k.items[0] && k.coins > 5 && powerOn(race.config) ? 6 : 3.5) * (0.4 + p.greed), skill = k.skill ?? 0.6;
  for (const o of r.pickups) {
    const ds = along(r, ai.i, o.i);
    if (ds < 12 || ds > AHEAD) continue;
    if (o.kind === 'solid') weigh(r, ai, o0, reach, o.i, ds, o.d, o.half + KART_R + 4, 24, 70);
    else if (o.kind === 'box') { if (wantsBox && race.boxes[o.id] === 0) weigh(r, ai, o0, reach, o.i, ds, o.d, 14, 16, -(k.items[0] ? 11 : 26) * (0.6 + 0.6 * p.greed)); }
    else if (o.kind === 'coin') { if (coin && race.coinsT[o.id] === 0) weigh(r, ai, o0, reach, o.i, ds, o.d, 12, 14, -coin); }
    else if (o.kind === 'pad') weigh(r, ai, o0, reach, o.i, ds, o.d, o.half - 8, 12, -(12 + 16 * skill));
    else if (tooFar(race, k, o)) weigh(r, ai, o0, reach, o.i, ds, o.d, o.half + 10, 14, 60);
    else if (o.half < 60) weigh(r, ai, o0, reach, o.i, ds, o.d, o.half - 12, 12, -(4 + 12 * skill));
  }
}

function movers(race, r, ai, o0, reach, v, i0) {
  for (const m of r.movers) {
    const ds = along(r, i0, m.i);
    if (ds + m.to < -30 || ds + m.from > AHEAD) continue;
    // Dove sarà quando ci arrivo: si guarda la posizione adesso per stimare il tempo, poi quella futura.
    let st = hazardState(m.h, race.hazardTick), eta = 0;
    for (let q = 0; q < 2; q++) {
      const j = projectOn(r, st.x, st.y, i0, 8, 40);
      eta = Math.max(0, along(r, i0, j)) / v;
      st = hazardState(m.h, race.hazardTick + Math.round(eta * 60));
    }
    if (!st.active) { // fiammata spenta o auto fuori scena: conta se si accende mentre passo
      const soon = hazardState(m.h, race.hazardTick + Math.round(eta * 60) + 14);
      if (!soon.active) continue;
      st = soon;
    }
    if (m.h.hit === 'squash' && st.z > 60 && hazardState(m.h, race.hazardTick + Math.round(eta * 60) + 16).z > 60) continue;
    const i = projectOn(r, st.x, st.y, i0, 8, 40), ds2 = along(r, i0, i);
    if (ds2 < 0 || ds2 > AHEAD) continue;
    weigh(r, ai, o0, reach, i, ds2, lateral(r, i, st.x, st.y), m.h.r + KART_R * 0.8 + 4, 20, 90);
  }
}

const DANGER = { buccia: 90, bomba: 80, disco: 45, fuoco: 40, boomerang: 40, esplosione: 60, moneta: -4, cassa: 90, ampolla: 85 };

function entities(race, k, r, o0, reach, v) {
  const ai = k.ai, tx = r.ny[ai.i], ty = -r.nx[ai.i]; // verso di marcia
  for (const e of race.entities) {
    const w = DANGER[e.type] ?? ENTITIES[e.type]?.danger;
    if (!w || e.dead || (ENTITIES[e.type] && e.owner === k.idx)) continue;
    if (w < 0 && (k.coins >= MAX_COINS || e.owner === k.idx)) continue; // le monete che ha perso lui non le può riprendere
    const dx = e.x - k.x, dy = e.y - k.y, d2 = dx * dx + dy * dy;
    if (d2 > AHEAD * AHEAD || (e.owner === k.idx && e.type === 'boomerang')) continue;
    const ev = e.vx * tx + e.vy * ty, ds0 = dx * tx + dy * ty, closing = v - ev;
    if (ds0 < -60 && closing > 0) continue;
    if (!notices(ai, k, e.eid)) continue;
    // Punto d'incontro: gli oggetti in corsa si valutano dove saranno, non dove sono.
    const t = e.vx || e.vy ? clamp(ds0 / (Math.abs(closing) > 40 ? closing : 40), 0, 1.2) : 0;
    const ex = e.x + e.vx * t, ey = e.y + e.vy * t, i = projectOn(r, ex, ey, ai.i, 6, 36), ds = along(r, ai.i, i);
    if (ds < -10 || ds > AHEAD) continue;
    const near = Math.hypot(ex - r.x[i], ey - r.y[i]);
    if (near > 190) continue;
    weigh(r, ai, o0, reach, i, Math.max(20, ds), lateral(r, i, ex, ey), e.type === 'esplosione' ? e.r : e.r + KART_R + 2, 14, e.pow ? w * 1.3 : w);
  }
}

function karts(race, k, r, o0, reach, v, p, immune, small) {
  const ai = k.ai, tx = r.ny[ai.i], ty = -r.nx[ai.i], skill = k.skill ?? 0.6, racing = race.phase === PHASE.RACING;
  for (const o of race.karts) {
    if (o === k || o.out || o.respawnT > 0 || o.ghostT > 0) continue;
    const dx = o.x - k.x, dy = o.y - k.y;
    if (dx * dx + dy * dy > 300 * 300) continue;
    const ds = dx * tx + dy * ty, i = railIndex(r, ai.i + Math.round(ds / r.step)), d = lateral(r, i, o.x, o.y);
    const ov = o.vx * tx + o.vy * ty, closing = v - ov, mad = o.starT > 0 || o.bulletT > 0;
    if (mad && !immune) { if (ds > -260 && ds < 200) weigh(r, ai, o0, 90, i, Math.max(30, Math.abs(ds)), d, 40, 24, 60); continue; }
    // Bolla scudo: chi ce l'ha addosso va incontro agli altri, gli altri si scansano; e si sta alla larga da una cassa che sta per scoppiare.
    if (!immune && racing && (o.shieldT > 0 && !(k.shieldT > 0) || o.crateN > 0 && o.crateT < 70)) { if (ds > -120 && ds < 130) weigh(r, ai, o0, 80, i, Math.max(30, Math.abs(ds)), d, 34, 20, 40); continue; }
    if (k.shieldT > 0 && racing && !(o.starT > 0 || o.bulletT > 0)) { if (ds > 0 && ds < 130) weigh(r, ai, o0, reach * 0.6, i, ds, d, 20, 18, -14 * p.aggr); continue; }
    if (immune && racing) { if (ds > 0 && ds < 240) weigh(r, ai, o0, reach * 0.6, i, ds, d, 26, 20, -22); continue; }
    if (small && o.shrinkT === 0) { if (Math.abs(ds) < 120) weigh(r, ai, o0, 60, i, Math.max(20, Math.abs(ds)), d, 26, 18, 50); continue; }
    if (Math.abs(ds) < BESIDE) {
      // Fianco a fianco: chi è aggressivo si appoggia, gli altri si scansano.
      weigh(r, ai, o0, 60, i, 40, d, 22, 16, 16 * (1.1 - p.aggr));
    } else if (ds > 0) {
      const stopped = ov < 90 || o.spinT > 0;
      if (stopped || (closing > 25 && ds < 40 + closing * 1.3)) weigh(r, ai, o0, reach * 0.7, i, ds, d, 26, 16, stopped ? 45 : 24);
      else if (ds > 45 && ds < 190 && Math.abs(angleDiff(o.ang, k.ang)) < 0.4 && !(o.held || o.orbit)) weigh(r, ai, o0, reach, i, ds, d, 6, 14, -7 * skill);
      if (o.held && ds < 170) weigh(r, ai, o0, reach, i, ds, d, 14, 14, 8 * skill);
    }
  }
}
