// Dove disegnare i kart e gli oggetti che arrivano dal server.
//  - tra due istantanee si interpola;
//  - oltre l'ultima si prolunga il moto per poco: chi guida vede gli altri nello stesso istante in cui è lui, così sorpassi e
//    sportellate avvengono dove li decide il server. L'errore, quando arriva l'istantanea vera, si riassorbe piano.
import { TICK, DT, GRAVITY } from '/shared/constants.js';
import { lerp, lerpAngle, wrapAngle, angleDiff } from '/shared/math.js';

const MAX_AHEAD = 16;       // tick di prolungamento al massimo: copre una rete da 100 ms di andata e ritorno
const TELEPORT = 110;       // in un'istantanea nessuno fa tanta strada: è una ricomparsa
const KEEP = 90;            // istantanee conservate
const DECAY = 9;            // al secondo

const far = (a, b) => Math.abs(a.x - b.x) > TELEPORT || Math.abs(a.y - b.y) > TELEPORT;

/** Prolunga `b` di `n` tick. `turn`: velocità angolare osservata, rad/tick. */
function extend(out, b, n, turn) {
  const t = n * DT, half = turn * n * 0.5, c = Math.cos(half), s = Math.sin(half);
  const vx = b.vx || 0, vy = b.vy || 0;
  out.x = b.x + (vx * c - vy * s) * t;
  out.y = b.y + (vx * s + vy * c) * t;
  out.ang = wrapAngle(b.ang + turn * n);
  const air = b.onGround === false && !b.gliding && !(b.bulletT > 0);
  out.z = b.onGround === false ? Math.max(0, b.z + (b.vz || 0) * t - (air ? 0.5 * GRAVITY * t * t : 0)) : b.z;
}

export function createRemote() {
  const frames = [];
  const offsets = new Map();   // chiave → {x,y,z,ang}
  const pose = { x: 0, y: 0, z: 0, ang: 0 };

  function around(tick) {
    let i = frames.length - 1;
    while (i > 0 && frames[i].tick > tick) i--;
    return i;
  }
  function kartPose(idx, tick, out) {
    const i = around(tick), a = frames[i], b = frames[i + 1], ka = a.karts[idx];
    if (b) {
      const kb = b.karts[idx], f = Math.max(0, Math.min(1, (tick - a.tick) / (b.tick - a.tick)));
      if (far(ka, kb)) { const k = f < 0.5 ? ka : kb; out.x = k.x; out.y = k.y; out.z = k.z; out.ang = k.ang; return ka; }
      out.x = lerp(ka.x, kb.x, f); out.y = lerp(ka.y, kb.y, f); out.z = lerp(ka.z, kb.z, f); out.ang = lerpAngle(ka.ang, kb.ang, f);
      return ka;
    }
    const p = frames[i - 1], n = Math.max(0, Math.min(MAX_AHEAD, tick - a.tick));
    const still = ka.spinT > 0 || ka.respawnT > 0;
    const turn = p && !still ? angleDiff(ka.ang, p.karts[idx].ang) / (a.tick - p.tick) : 0;
    if (ka.respawnT > 0) { out.x = ka.x; out.y = ka.y; out.z = ka.z; out.ang = ka.ang; } else extend(out, ka, n, turn);
    return ka;
  }
  function entityPose(eid, tick, out) {
    const i = around(tick), a = frames[i], b = frames[i + 1], ea = a.byId.get(eid);
    if (!ea) return null;
    const eb = b && b.byId.get(eid);
    if (eb && !far(ea, eb)) {
      const f = Math.max(0, Math.min(1, (tick - a.tick) / (b.tick - a.tick)));
      out.x = lerp(ea.x, eb.x, f); out.y = lerp(ea.y, eb.y, f); out.z = lerp(ea.z, eb.z, f); out.ang = lerpAngle(ea.ang, eb.ang, f);
    } else {
      const t = Math.max(0, Math.min(MAX_AHEAD, tick - a.tick)) / TICK;
      out.x = ea.x + (ea.vx || 0) * t; out.y = ea.y + (ea.vy || 0) * t; out.z = Math.max(0, ea.z + (ea.vz || 0) * t); out.ang = ea.ang;
    }
    return ea;
  }

  const add = (key, dx, dy, dz, da) => {
    if (Math.abs(dx) + Math.abs(dy) > TELEPORT) { offsets.delete(key); return; }
    if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) + Math.abs(da) < 0.02) return;
    const o = offsets.get(key) || { x: 0, y: 0, z: 0, ang: 0 };
    o.x += dx; o.y += dy; o.z += dz; o.ang = wrapAngle(o.ang + da);
    offsets.set(key, o);
  };

  const remote = {
    frames,
    get latest() { return frames[frames.length - 1] || null; },
    /** Aggiunge un'istantanea; `tick`: tick mostrato adesso, per assorbire lo scarto tra prolungato e vero. */
    push(frame, tick) {
      frame.byId = new Map(frame.entities.map((e) => [e.eid, e]));
      const smooth = frames.length && tick !== null && tick > remote.latest.tick;
      const before = smooth ? frame.karts.map((_, i) => { kartPose(i, tick, pose); return { ...pose }; }) : null;
      const ents = smooth ? frame.entities.map((e) => (entityPose(e.eid, tick, pose) ? { eid: e.eid, ...pose } : null)) : null;
      frames.push(frame);
      if (frames.length > KEEP) frames.shift();
      if (!smooth) return;
      before.forEach((p, i) => { kartPose(i, tick, pose); add(i, p.x - pose.x, p.y - pose.y, p.z - pose.z, angleDiff(p.ang, pose.ang)); });
      for (const p of ents) if (p && entityPose(p.eid, tick, pose)) add(`e${p.eid}`, p.x - pose.x, p.y - pose.y, p.z - pose.z, angleDiff(p.ang, pose.ang));
    },
    /** Da qui in poi `idx` va disegnato partendo da `shown` (passaggio dalla previsione alla visione). */
    adopt(idx, tick, shown) {
      offsets.delete(idx);
      if (!frames.length) return;
      kartPose(idx, tick, pose);
      add(idx, shown.x - pose.x, shown.y - pose.y, shown.z - pose.z, angleDiff(shown.ang, pose.ang));
    },
    decay(dt) {
      const f = Math.exp(-DECAY * dt);
      for (const [key, o] of offsets) {
        o.x *= f; o.y *= f; o.z *= f; o.ang *= f;
        if (Math.abs(o.x) + Math.abs(o.y) + Math.abs(o.z) + Math.abs(o.ang) < 0.05) offsets.delete(key);
      }
    },
    /** Scrive la posa in `out` e restituisce lo stato (campi discreti) da cui viene. */
    kart(idx, tick, out) {
      const k = kartPose(idx, tick, out), o = offsets.get(idx);
      if (o) { out.x += o.x; out.y += o.y; out.z = Math.max(0, out.z + o.z); out.ang = wrapAngle(out.ang + o.ang); }
      return k;
    },
    /** Dov'era davvero, senza ciò che si sta ancora riassorbendo a video: per i conti della previsione. */
    truth(idx, tick, out) { kartPose(idx, tick, out); return out; },
    entities(tick) {
      const a = frames[around(tick)];
      if (!a) return [];
      return a.entities.map((e) => {
        entityPose(e.eid, tick, pose);
        const o = offsets.get(`e${e.eid}`);
        return o ? { ...e, x: pose.x + o.x, y: pose.y + o.y, z: Math.max(0, pose.z + o.z), ang: pose.ang + o.ang } : { ...e, ...pose };
      });
    },
    clear() { frames.length = 0; offsets.clear(); },
  };
  return remote;
}
