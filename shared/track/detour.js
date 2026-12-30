// Come la strada dice da sé che è cambiata: cartelli con la freccia prima del punto nuovo, transenne dove è chiusa.
// Si dichiarano in `detour` dentro il cambio (guida: docs/CONTRATTI.md, sezione 9). I cartelli si vedono soltanto; una transenna è un muro vero.

export const ROADBLOCK = 'roadblock';                  // la trama di muro delle transenne
const BLOCK_H = 30, PANEL_OFF = 34, STRAIGHT = 0.15;   // altezza del muro; cartelli dal bordo; sotto questa frazione si va dritti
const POSTS = 4, POST_IN = 6, QUIET = [150, 300];         // paletti per lato di un buco e quanto stanno dentro il bordo; attorno a una freccia, prima e dopo, dove un cartello di curva opposto tace

/** I muri delle transenne, da costruire con gli altri: {pts: [posizioni]} di traverso, o {side, off, from, to} lungo la strada. */
export const barrierWalls = (ctx, { barriers = [] } = {}) => barriers.map((b) => ({ h: BLOCK_H, ...b, ...(b.pts && { pts: b.pts.map((p) => { const q = ctx.loc(p); return [q.x, q.y]; }) }), tex: ROADBLOCK }));

/** Dove dovrebbe stare il muro di una transenna: serve ai controlli. */
function barrierLine(ctx, w) {
  if (w.pts) return w.pts;
  const { s0, len } = ctx.span(w), n = Math.max(2, Math.round(len / 24)), sides = w.side === 'both' ? [-1, 1] : [w.side === 'l' ? -1 : 1];
  return sides.flatMap((k) => Array.from({ length: n + 1 }, (_, i) => { const c = ctx.at(s0 + (len * i) / n), l = k * (c.hw + (w.off ?? 14)); return [c.x - Math.sin(c.ang) * l, c.y + Math.cos(c.ang) * l]; }));
}

/**
 * Una freccia {u, ds?, d}: `d` è dove passare (−1 bordo sinistro, 1 destro, 0 = dritti). Diventa due cartelli in piedi ai bordi, uno solo con `side: -1|1`.
 * {at: [x, y, ang], dir} è un cartello solo in un punto qualsiasi, per l'imbocco di una strada di lato. `s`: a che punto del giro sta, il più vicino se è fuori strada.
 */
function placeArrow(ctx, a) {
  const dir = a.dir ?? (Math.abs(a.d ?? 0) < STRAIGHT ? 0 : Math.sign(a.d));
  if (a.at) { const p = ctx.loc(a.at), far = (q) => Math.hypot(q.x - p.x, q.y - p.y); return { x: p.x, y: p.y, ang: p.ang ?? 0, s: p.s ?? ctx.path.reduce((b, q) => (far(q) < far(b) ? q : b)).s, d: null, dir, panels: [[p.x, p.y]] }; }
  const c = ctx.loc({ u: a.u, ds: a.ds });
  return { x: c.x, y: c.y, ang: c.ang, s: c.s, d: a.d ?? 0, dir, panels: (a.side ? [a.side] : [-1, 1]).map((side) => { const p = ctx.loc({ u: a.u, ds: a.ds, side, off: a.off ?? PANEL_OFF }); return [p.x, p.y]; }) };
}

/**
 * I buchi che si possono scansare e che al primo giro non c'erano: dietro la loro rampa da lontano non si vedrebbero, quindi hanno paletti ai due lati.
 * Si trovano da soli. `edges`: i due bordi lungo la strada, da chi arriva in poi, tenuti un po' dentro il vuoto: chi passa accanto non li tocca.
 */
const freshHoles = (ctx, jumps, first) => (first ? jumps : []).filter((j) => j.bypass && !first.ramps.some((r) => Math.hypot(r.x - j.ramp.x, r.y - j.ramp.y) < 8)).map((j) => ({
  edges: [[Math.max(-1, j.d0), 1], [Math.min(1, j.d1), -1]].map(([d, k]) => Array.from({ length: POSTS }, (_, i) => { const c = ctx.at(j.s0 + (j.len * i) / (POSTS - 1)), l = d * c.hw + k * POST_IN; return [c.x - Math.sin(c.ang) * l, c.y + Math.cos(c.ang) * l]; })),
}));

export const placeDetour = (ctx, { arrows = [] } = {}, blocks = [], jumps = [], first = null) => ({ arrows: arrows.map((a) => placeArrow(ctx, a)), barriers: blocks.map((w) => ({ pts: barrierLine(ctx, w) })), holes: freshHoles(ctx, jumps, first) });

/** Un cartello di curva accanto a una freccia che dice il contrario tace. `s`: dov'è lungo il giro. */
export const contradicts = ({ arrows }, length, s, dir) => arrows.some((a) => a.dir !== dir && (((s - a.s + QUIET[0]) % length) + length) % length < QUIET[0] + QUIET[1]);
