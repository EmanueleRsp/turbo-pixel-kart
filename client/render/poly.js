// Poligoni convessi piani nello spazio, con texture in prospettiva corretta e prova di profondità.
// Servono per pareti, creste, rampe, arco del traguardo e podio.
const NEAR = 5;
const MAXV = 12;
const inV = new Float32Array(MAXV * 5), clipV = new Float32Array(MAXV * 5);
const X = new Float32Array(MAXV), Y = new Float32Array(MAXV), IZ = new Float32Array(MAXV), UZ = new Float32Array(MAXV), VZ = new Float32Array(MAXV);

let cs = 1, sn = 0, cam = null, view = null, tgt = null, hx = 0, hy = 0, hr2 = 0;
/** Oblò attorno al kart seguito: dentro, le pareti in primo piano lasciano vedere. */
export function setPorthole(x, y, r) { hx = x; hy = y; hr2 = r * r; }
export function beginPolys(target, v, c) { tgt = target; view = v; cam = c; cs = Math.cos(c.ang); sn = Math.sin(c.ang); }

/** Distanza in avanti e scostamento laterale di un punto del mondo. */
export const forward = (x, y) => (x - cam.x) * cs + (y - cam.y) * sn;
export const lateral = (x, y) => -(x - cam.x) * sn + (y - cam.y) * cs;

/**
 * verts: [x,y,z,u,v ...] nel mondo. tex: {w,h,px} oppure null con `color` piatto.
 * see: 0 pieno · 1 a retino solo nell'oblò attorno al kart · 2 tutto a retino (parete tra telecamera e kart).
 */
export function drawPoly(verts, n, tex, color, see = 0) {
  // spazio telecamera: f (avanti), r (destra), z, u, v
  let any = false, all = true;
  for (let i = 0; i < n; i++) {
    const o = i * 5, x = verts[o] - cam.x, y = verts[o + 1] - cam.y, f = x * cs + y * sn;
    inV[o] = f; inV[o + 1] = -x * sn + y * cs; inV[o + 2] = verts[o + 2]; inV[o + 3] = verts[o + 3]; inV[o + 4] = verts[o + 4];
    if (f > NEAR) any = true; else all = false;
  }
  if (!any) return;
  let src = inV, m = n;
  if (!all) {
    m = 0;
    for (let i = 0; i < n; i++) {
      const a = i * 5, b = ((i + 1) % n) * 5, fa = inV[a], fb = inV[b];
      if (fa > NEAR) { for (let k = 0; k < 5; k++) clipV[m * 5 + k] = inV[a + k]; m++; }
      if ((fa > NEAR) !== (fb > NEAR)) {
        const t = (NEAR - fa) / (fb - fa);
        for (let k = 0; k < 5; k++) clipV[m * 5 + k] = inV[a + k] + (inV[b + k] - inV[a + k]) * t;
        m++;
      }
    }
    if (m < 3) return;
    src = clipV;
  }
  const x0 = view.x, x1 = view.x + view.w, y0 = view.y, y1 = view.y + view.h, mx = view.x + view.w / 2, my = view.y + cam.hy;
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  for (let i = 0; i < m; i++) {
    const o = i * 5, iz = 1 / src[o], k = cam.focal * iz;
    X[i] = mx + src[o + 1] * k; Y[i] = my + (cam.z - src[o + 2]) * k;
    IZ[i] = iz; UZ[i] = src[o + 3] * iz; VZ[i] = src[o + 4] * iz;
    if (X[i] < minX) minX = X[i]; if (X[i] > maxX) maxX = X[i]; if (Y[i] < minY) minY = Y[i]; if (Y[i] > maxY) maxY = Y[i];
  }
  if (maxX <= x0 || minX >= x1 || maxY <= y0 || minY >= y1) return;

  // Gradienti nello spazio schermo dal triangolo di area maggiore a partire dal vertice 0.
  let bi = 1, bA = 0;
  for (let i = 1; i < m - 1; i++) {
    const A = (X[i] - X[0]) * (Y[i + 1] - Y[0]) - (X[i + 1] - X[0]) * (Y[i] - Y[0]);
    if (Math.abs(A) > Math.abs(bA)) { bA = A; bi = i; }
  }
  if (Math.abs(bA) < 0.05) return;
  const ax = X[bi] - X[0], ay = Y[bi] - Y[0], bx = X[bi + 1] - X[0], by = Y[bi + 1] - Y[0], inv = 1 / bA;
  const grad = (P) => {
    const p = P[bi] - P[0], q = P[bi + 1] - P[0];
    return [(p * by - q * ay) * inv, (q * ax - p * bx) * inv];
  };
  const [izx, izy] = grad(IZ), [uzx, uzy] = grad(UZ), [vzx, vzy] = grad(VZ);
  const { px, depth, stride } = tgt;
  const tw = tex ? tex.w : 0, th = tex ? tex.h : 0, tp = tex ? tex.px : null;

  const ya = Math.max(y0, Math.ceil(minY - 0.5)), yb = Math.min(y1 - 1, Math.floor(maxY - 0.5 + 1e-6));
  for (let y = ya; y <= yb; y++) {
    const yc = y + 0.5;
    let xl = 1e9, xr = -1e9;
    for (let i = 0; i < m; i++) {
      const j = i + 1 === m ? 0 : i + 1;
      if ((Y[i] <= yc) === (Y[j] <= yc)) continue;
      const xx = X[i] + ((X[j] - X[i]) * (yc - Y[i])) / (Y[j] - Y[i]);
      if (xx < xl) xl = xx; if (xx > xr) xr = xx;
    }
    const xa = Math.max(x0, Math.ceil(xl - 0.5)), xb = Math.min(x1, Math.ceil(xr - 0.5));
    if (xa >= xb) continue;
    const ddx = xa + 0.5 - X[0], ddy = yc - Y[0];
    let iz = IZ[0] + izx * ddx + izy * ddy, uz = UZ[0] + uzx * ddx + uzy * ddy, vz = VZ[0] + vzx * ddx + vzy * ddy;
    for (let x = xa, p = y * stride + xa; x < xb; x++, p++, iz += izx, uz += uzx, vz += vzx) {
      if (iz <= depth[p] || (see && ((x + y) & 1 || (x & 1 && y & 1)) && (see === 2 || (x - hx) * (x - hx) + (y - hy) * (y - hy) < hr2))) continue;
      let c = color;
      if (tp) {
        const z = 1 / iz;
        let v = (vz * z) | 0;
        if (v < 0) v = 0; else if (v >= th) v = th - 1;
        c = tp[v * tw + (((uz * z) | 0) % tw + tw) % tw];
        if (c === 0) continue;
      }
      px[p] = c; depth[p] = iz;
    }
  }
}
