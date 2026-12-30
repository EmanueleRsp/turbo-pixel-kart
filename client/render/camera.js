// Telecamera: inseguimento a molla, vista indietro, orbita all'arrivo, sorvolo della pista e podio.
import { CAM, RUSH, SCREEN } from '/shared/constants.js';
import { TAU, clamp, lerp, wrapAngle } from '/shared/math.js';
import { shotAt, clear } from './shots.js';

const ease = (t) => t * t * (3 - 2 * t);
const damp = (rate, dt) => 1 - Math.exp(-rate * dt);

/** Ottica della vista: in quelle basse e larghe (schermo diviso) si accorcia la focale per tenere kart e strada. */
function optics(view) {
  const split = view.h < view.w * 0.4;
  const k = view.h / SCREEN.H;
  return {
    hy: view.h * (split ? 0.33 : CAM.horizon),
    focal: split ? CAM.focal * 0.78 : CAM.focal * Math.min(1.2, Math.max(0.6, Math.max(k, view.w / SCREEN.W))),
    dist: split ? 106 : CAM.dist, height: split ? 38 : CAM.height,
  };
}

export function createCamera() {
  const cam = { x: 0, y: 0, z: CAM.height, ang: 0, turn: 0, hy: SCREEN.H * CAM.horizon, focal: CAM.focal, dist: 0 };
  let calm = false;
  const st = { ready: false, ang: 0, dist: 0, h: 0, zk: 0, push: 0, rush: 0, swing: 0, air: 0, x: 0, y: 0, near: 1, around: 0, way: 1, turned: 0, shake: 0, shakeT: 0, clock: 0, mode: '' };

  const setAngle = (a) => { cam.turn += wrapAngle(a - cam.turn); cam.ang = wrapAngle(a); };

  function chase(k, view, dt) {
    const o = optics(view);
    const jump = Math.hypot(k.x - st.x, k.y - st.y) > 260;
    st.x = k.x; st.y = k.y;
    if (!st.ready || jump || k.cut) { Object.assign(st, { ready: true, ang: k.ang, dist: o.dist, h: o.height, zk: k.z, push: 0, rush: 0, swing: 0, air: 0 }); }
    // In derapata il muso guarda dentro la curva: la telecamera resta indietro e lascia vedere il fianco.
    const spinning = k.spinT > 0 || k.respawnT > 0;
    st.swing += ((k.drift && !spinning ? -k.drift * 0.2 : 0) - st.swing) * damp(5, dt);
    const lag = wrapAngle(k.ang + st.swing - st.ang);
    st.ang += lag * damp(spinning ? 2 : k.drift ? 6.5 : 9, dt);
    const boost = k.boostT > 0 || k.bulletT > 0 ? 1 : 0;
    st.push += (boost - st.push) * damp(boost ? 9 : 3, dt);
    const rush = calm ? 0 : clamp((Math.abs(k.speed || 0) - RUSH.from) / (RUSH.full - RUSH.from), 0, 1);
    st.rush += (rush - st.rush) * damp(3, dt);
    const air = k.gliding ? 1 : 0, small = k.shrinkT > 0 ? 1 : 0;
    st.dist += (o.dist + air * 34 - small * 16 + clamp(Math.abs(k.speed || 0) / 300, 0, 1.4) * 5 - st.dist) * damp(4, dt);
    st.h += (o.height + air * 20 - small * 6 - st.h) * damp(4, dt);
    st.zk += (Math.max(0, k.z) - st.zk) * damp(k.gliding ? 9 : 7, dt);
    // L'orizzonte sale in planata e segue la picchiata: anche lui a molla, o la visuale salterebbe al decollo e all'atterraggio.
    st.air += ((k.gliding ? clamp(k.pitch || 0, -1, 1) * 5 - view.h * 0.05 : 0) - st.air) * damp(6, dt);
    cam.focal = o.focal * (1 - st.push * RUSH.boostFov - st.rush * RUSH.fov);
    const dist = st.dist + st.push * 8, back = view.lookBack ? Math.PI : 0;
    const a = st.ang + back;
    setAngle(a);
    cam.x = k.x - Math.cos(a) * dist; cam.y = k.y - Math.sin(a) * dist;
    cam.z = st.h + st.zk * 0.72;
    cam.hy = o.hy + st.air;
    cam.dist = dist;
  }

  /** Guarda un punto tenendolo alla riga `row` (frazione dell'altezza). */
  function lookAt(x, y, z, tx, ty, tz, view, row, focal) {
    cam.x = x; cam.y = y; cam.z = z; cam.focal = focal;
    setAngle(Math.atan2(ty - y, tx - x));
    cam.dist = Math.hypot(tx - x, ty - y);
    cam.hy = clamp(view.h * row - ((z - tz) * focal) / Math.max(20, cam.dist), view.h * 0.1, view.h * 0.62);
  }

  /** Gira attorno al kart; dove c'è un muro torna indietro, e se non basta si avvicina e si alza: non si guardano pietre. */
  function orbit(k, view, track, t, dt) {
    const o = optics(view), far = lerp(o.dist, o.dist * 0.92, 0.5 + 0.5 * Math.sin(t * 0.7));
    const away = (a, n) => clear(track, k.x, k.y, k.x + Math.cos(a) * (n + 8), k.y + Math.sin(a) * (n + 8));
    if (!st.ready) Object.assign(st, { around: Math.PI * ([0.8, -0.8, 0.5, -0.5, 0.25, -0.25, 1, 0].find((f) => away(k.ang + Math.PI * f, far)) ?? 0.8), way: 1, turned: 0 });
    if (t - st.turned > 0.8 && away(k.ang + st.around, far) && !away(k.ang + st.around + st.way * 0.15, far)) { st.way = -st.way; st.turned = t; }
    st.around += st.way * 0.55 * dt;
    const a = k.ang + st.around, free = [1, 0.85, 0.7].find((f) => away(a, far * f)) ?? 0.55;
    st.near = st.ready ? st.near + (free - st.near) * damp(free < st.near ? 12 : 2, dt) : free; st.ready = true;
    const d = far * st.near;
    st.zk += (Math.max(0, k.z) - st.zk) * damp(6, dt);
    lookAt(k.x + Math.cos(a) * d, k.y + Math.sin(a) * d, 38 + 10 * Math.sin(t * 0.45) + (1 - st.near) * 45 + st.zk, k.x, k.y, st.zk + 12, view, 0.76, o.focal);   // in basso: sopra c'è il cartello d'arrivo
    if (st.near < 0.99) cam.hy = view.h * 0.76 - ((cam.z - st.zk - 12) * o.focal) / d;   // da vicino si guarda in giù: l'orizzonte può uscire
  }

  /** t in 0..1: tre riprese lungo la pista, l'ultima scende dietro la griglia. */
  function flyover(track, view, t) {
    const o = optics(view), p = track.path, n = p?.length || 0;
    if (n < 8) {
      const a = t * TAU * 0.5, c = 2048, r = 900;
      return lookAt(c + Math.cos(a) * r, c + Math.sin(a) * r, 260, c, c, 0, view, 0.55, o.focal);
    }
    const at = (s, off, z) => {
      let x = 0, y = 0;                                  // media su più campioni: niente scatti nelle curve
      const i = Math.floor(s * n), fr = s * n - i, m = 14;
      for (let k = -m; k <= m; k++) { const q = p[(((i + k) % n) + n) % n], r = p[(((i + k + 1) % n) + n) % n]; x += q.x + (r.x - q.x) * fr; y += q.y + (r.y - q.y) * fr; }
      x /= 2 * m + 1; y /= 2 * m + 1;
      const q = p[((i % n) + n) % n];
      return [x - Math.sin(q.ang) * off, y + Math.cos(q.ang) * off, z];
    };
    const shots = [[0.3, 0.42, 0, 150, 105], [0.68, 0.8, 0, 90, 150], [0.955, 0.985, 0, 170, 58]];
    const k = Math.min(2, Math.floor(clamp(t, 0, 0.9999) * 3)), u = ease(clamp(t * 3 - k, 0, 1)), s = shots[k];
    const pos = lerp(s[0], s[1], u), A = at(pos, s[2], lerp(s[3], s[4], u)), B = at(pos + 24 / n, s[2] * 0.3, 0);
    lookAt(A[0], A[1], A[2], B[0], B[1], 0, view, 0.62, o.focal * 0.92);
  }

  /** Moviola: la telecamera sta dove dice il montaggio della scena. Dall'alto l'orizzonte esce dallo schermo. */
  function replay(track, view) {
    const s = shotAt(track, view.scene, view.t).view(view.t), o = optics(view);
    lookAt(s.x, s.y, s.z, s.tx, s.ty, s.tz, view, s.row, o.focal * s.focal);
    if (s.steep) cam.hy = view.h * s.row - ((s.z - s.tz) * cam.focal) / Math.max(20, cam.dist);
  }

  function podium(spot, view, t) {
    const o = optics(view), a = spot.ang + Math.PI + Math.sin(t * 0.35) * 0.3, d = 168 - 34 * ease(clamp(t / 3, 0, 1));
    lookAt(spot.x + Math.cos(a) * d, spot.y + Math.sin(a) * d, 40, spot.x, spot.y, 22, view, 0.6, o.focal);
  }

  return {
    cam,
    /** Meno movimento: la visuale non si apre con la velocità. */
    setCalm(on) { calm = !!on; },
    /** Scossa: `power` circa in pixel. */
    kick(power) { st.shake = Math.min(12, Math.max(st.shake, power)); },
    reset() { st.ready = false; st.shake = 0; st.clock = 0; },
    update(view, kart, track, spot, dt) {
      const mode = view.mode || 'chase';
      if (mode !== st.mode) { st.mode = mode; st.clock = 0; st.ready = false; }
      st.clock += dt;
      if (mode === 'flyover') flyover(track, view, view.t ?? (st.clock / 7) % 1);
      else if (mode === 'podium') podium(spot, view, view.t ?? st.clock);
      else if (mode === 'scene') replay(track, view);
      else if (!kart) flyover(track, view, (st.clock / 20) % 1);
      else if (mode === 'orbit') orbit(kart, view, track, view.t ?? st.clock, dt);
      else chase(kart, view, dt);
      if (st.shake > 0.3) {
        st.shakeT += dt * 60;
        cam.hy += Math.sin(st.shakeT * 1.9) * st.shake * 0.8;
        cam.x += -Math.sin(cam.ang) * Math.sin(st.shakeT * 1.3) * st.shake * 0.5;
        cam.y += Math.cos(cam.ang) * Math.sin(st.shakeT * 1.3) * st.shake * 0.5;
        st.shake *= Math.exp(-dt * 7);
      }
      return cam;
    },
  };
}
