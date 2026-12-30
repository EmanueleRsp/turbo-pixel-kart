// Dalle condizioni dei kart e dagli eventi di gara a particelle, sgommate, scosse e lampi.
import { SURF, DRIFT_LEVELS, STATE_WARN, TICK } from '/shared/constants.js';
import { TAU } from '/shared/math.js';
import { DOT, SPRITE, GLOW } from './particles.js';
import { parseColor, pack, mix, RAINBOW, shade } from './color.js';
import { surfaceAt } from './walls.js';
import { RIVAL_FX } from './rival-fx.js';
import { auraLevel, dustTones, isStill } from './aura.js';
import { POW, hasPow } from '/shared/sim/items/power.js';
import { isHushed } from '../game/veil.js';

const WHITE = 0xffffffff, GOLD = pack(255, 214, 72), FIRE = [pack(255, 240, 150), pack(255, 176, 48), pack(240, 84, 32), pack(120, 40, 48)];
const VIOLET = pack(160, 84, 230), MIST = [WHITE, pack(196, 236, 255), pack(150, 206, 240), pack(214, 200, 255)], SOAP = [WHITE, pack(120, 226, 255), pack(226, 156, 255), pack(150, 240, 216)];
const LEVEL = DRIFT_LEVELS.map((l) => parseColor(l.color));
const LEVEL_GLOW = LEVEL.map((c) => shade(c, 0.8));
const rnd = (a, b) => a + (b - a) * Math.random();
const pick = (a) => a[(Math.random() * a.length) | 0];

export function createEffects(parts) {
  let fx = {}, track = null, baked = null, colors = {}, last = [], flash = 0, golden = false, bolts = [], party = null, parties = {};
  const cheers = new Map();           // chi sta festeggiando → secondi che restano
  const cams = [];

  /** Sventagliata di puntini da un punto. */
  function burst(x, y, z, n, o) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, s = rnd(o.v0 ?? 20, o.v1 ?? 90);
      parts.spawn({
        x, y, z, vx: Math.cos(a) * s + (o.vx || 0), vy: Math.sin(a) * s + (o.vy || 0), vz: rnd(o.up0 ?? 20, o.up1 ?? 110), g: o.g ?? 320, drag: o.drag,
        life: rnd(0.6, 1) * (o.life || 0.5), color: Array.isArray(o.color) || o.color instanceof Uint32Array ? pick(o.color) : o.color, size: rnd(0.7, 1.2) * (o.size || 1.6), bounce: o.bounce,
      });
    }
  }
  const puffFrames = (frames, x, y, z, o = {}) => parts.spawn({ kind: SPRITE, frames, x, y, z, life: 0.45, size: 1, ...o });
  const puff = (name, x, y, z, o) => puffFrames(fx[name], x, y, z, o);
  /** `k`: il kart che lo porta con sé; un alone fermo sulla pista finirebbe subito addosso alla telecamera. */
  const glow = (x, y, z, color, size, life = 0.25, k = null) => parts.spawn({ kind: GLOW, x, y, z, color, size, life, vx: k?.vx, vy: k?.vy });

  /** Cerchio che si allarga; con `k` resta attorno al kart in corsa, altrimenti sul posto. */
  function ring(x, y, z, n, color, speed, size = 2, k = null) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU, own = k ? 0.75 : 1;
      parts.spawn({ x, y, z, vx: Math.cos(a) * speed * own + (k?.vx || 0), vy: Math.sin(a) * speed * own + (k?.vy || 0), life: 0.4, color, size, drag: k ? 0.3 : 2 });
    }
  }
  /**
   * Festa d'arrivo scelta nel garage: per qualche secondo i pezzi piovono attorno a chi ha tagliato il traguardo. Partono davanti a
   * lui e con la sua velocità, perché il kart continua a correre e li lascerebbe tutti dietro alla telecamera.
   */
  function throwParty(k, n) {
    const bits = (parties[k.party] ||= (party?.(k.party) || []).map((f) => [...f, ...f, ...f, ...f]));
    for (; n > 0 && bits.length; n--) {
      if (Math.random() > n) break;
      const f = rnd(-20, 170), side = rnd(-90, 90), c = Math.cos(k.ang), s = Math.sin(k.ang);
      puffFrames(pick(bits), k.x + c * f - s * side, k.y + s * f + c * side, k.z + rnd(30, 100), { vx: k.vx * 0.9 + rnd(-24, 24), vy: k.vy * 0.9 + rnd(-24, 24), vz: rnd(10, 60), g: 70, life: rnd(1.4, 2.2), size: rnd(0.9, 1.3) });
    }
  }
  const kick = (kart, power) => { for (const c of cams) if (c.idx === kart) c.camera.kick(power); };
  const kickNear = (x, y, power, reach) => {
    for (const c of cams) { const d = Math.hypot(c.camera.cam.x - x, c.camera.cam.y - y); if (d < reach) c.camera.kick(power * (1 - d / reach)); }
  };

  /** Traccia di gomma tra la posizione precedente e l'attuale di una ruota. */
  function skid(st, key, x, y) {
    const px = st[key + 'x'], py = st[key + 'y'];
    if (px !== undefined) {
      const d = Math.hypot(x - px, y - py);
      if (d < 40) for (let t = 0; t < d; t += 1.4) baked.skids.stamp(px + ((x - px) * t) / d, py + ((y - py) * t) / d, 1.7);
    }
    st[key + 'x'] = x; st[key + 'y'] = y;
  }

  function kartEffects(k, dt) {
    const st = (last[k.idx] ||= { acc: 0 });
    if (k.out || k.respawnT > 0) { st.lx = st.rx = undefined; return; }
    const c = Math.cos(k.ang), s = Math.sin(k.ang), sz = k.shrinkT > 0 ? 0.55 : 1;
    const at = (f, r) => [k.x + (c * f - s * r) * sz, k.y + (s * f + c * r) * sz];
    if (k.duel) RIVAL_FX[k.duel.id]?.live?.(tools, k, dt);
    const v = Math.abs(k.speed || 0), L = at(-10, -11), R = at(-10, 11), ground = k.z < 2;
    const surf = surfaceAt(track, k.x, k.y), paved = surf === SURF.ROAD || surf === SURF.ANTIGRAV || surf === SURF.BOOST;
    const sliding = (k.drift && ground) || (k.spinT > 0 && ground && v > 40 && k.spinKind === 'spin');
    if (sliding && paved && !(k.veilT > 0)) { skid(st, 'l', L[0], L[1]); skid(st, 'r', R[0], R[1]); } else st.lx = st.rx = undefined;

    const dusty = k.rarity === 4 && ground && v > 120 && auraLevel(k) === 1 && !isStill();
    st.acc += dt;
    const ticks = Math.min(3, Math.floor(st.acc * 60));   // emissioni riferite a 60 al secondo, a qualunque frequenza
    st.acc -= ticks / 60;
    if (st.acc > 0.1) st.acc = 0;
    for (let i = 0; i < ticks; i++) {
      if (k.bulletT > 0) {
        const p = at(-24, rnd(-6, 6));
        if (Math.random() < 0.5) puff('fumo', p[0], p[1], 12 + rnd(-3, 3), { vz: 20, life: 0.5, size: rnd(0.7, 1.2), grow: 1.2 });
        if (Math.random() < 0.7) parts.spawn({ x: p[0], y: p[1], z: 13, vx: -c * 80 + rnd(-30, 30), vy: -s * 80 + rnd(-30, 30), vz: rnd(-10, 40), life: 0.3, color: pick(FIRE), size: 2.4 });
        continue;
      }
      if (k.drift && ground) {
        const lv = k.driftLv | 0;
        for (const w of [L, R]) {
          if (lv > 0) {
            const col = LEVEL[lv - 1];
            parts.spawn({ x: w[0], y: w[1], z: 1.5, vx: -c * rnd(30, 120) - s * -k.drift * rnd(10, 70) + k.vx * 0.55, vy: -s * rnd(30, 120) + c * -k.drift * rnd(10, 70) + k.vy * 0.55, vz: rnd(40, 130), g: 420, life: rnd(0.16, 0.34), color: Math.random() < 0.35 ? WHITE : col, size: rnd(1, 1.7) + lv * 0.2 });
            if (Math.random() < 0.28) puff('scintilla' + lv, w[0], w[1], 3, { vx: k.vx * 0.8, vy: k.vy * 0.8, vz: 20, life: 0.18, size: 0.8 + lv * 0.12 });
          } else if (Math.random() < 0.3) puff('polvere', w[0], w[1], 2, { vx: k.vx * 0.3, vy: k.vy * 0.3, vz: 16, life: 0.32, size: 0.55, grow: 1.2 });
        }
      }
      if (ground && v > 70) {
        const w = Math.random() < 0.5 ? L : R, chance = Math.min(1, v / 320);
        if ((surf === SURF.OFFROAD || surf === SURF.MUD) && Math.random() < chance) {
          parts.spawn({ x: w[0], y: w[1], z: 1, vx: k.vx * 0.3 + rnd(-25, 25), vy: k.vy * 0.3 + rnd(-25, 25), vz: rnd(50, 120), g: 380, life: 0.5, color: pick(surf === SURF.MUD ? colors.mud : colors.off), size: rnd(1.2, 2.3) });
          if (Math.random() < 0.35) puff('polvere', w[0], w[1], 2, { vx: k.vx * 0.2, vy: k.vy * 0.2, vz: 18, life: 0.5, size: 0.8, grow: 1.4 });
        } else if (surf === SURF.SHALLOW && Math.random() < chance) {
          parts.spawn({ x: w[0], y: w[1], z: 1, vx: k.vx * 0.4 + rnd(-40, 40), vy: k.vy * 0.4 + rnd(-40, 40), vz: rnd(60, 140), g: 420, life: 0.5, color: pick(splashColors()), size: rnd(1, 2) });
          if (Math.random() < 0.25) puff(splash(), w[0], w[1], 0, { vx: k.vx * 0.3, vy: k.vy * 0.3, life: 0.3, size: 0.8 });
        } else if (surf === SURF.ICE && Math.random() < chance * 0.6) {
          parts.spawn({ x: w[0], y: w[1], z: 1, vx: k.vx * 0.5 + rnd(-20, 20), vy: k.vy * 0.5 + rnd(-20, 20), vz: rnd(20, 70), g: 260, life: 0.4, color: Math.random() < 0.5 ? WHITE : pack(190, 232, 250), size: rnd(0.8, 1.6) });
        }
      }
      if (k.boostT > 0 && Math.random() < 0.55) {
        const p = at(-19, Math.random() < 0.5 ? -5 : 5);
        parts.spawn({ x: p[0], y: p[1], z: k.z + 7, vx: k.vx * 0.45 + rnd(-18, 18), vy: k.vy * 0.45 + rnd(-18, 18), vz: rnd(4, 46), life: rnd(0.15, 0.34), color: pick(FIRE), size: rnd(1.2, 2.4) });
      }
      if (k.stallT > 0 && Math.random() < 0.5) { const p = at(-14, rnd(-6, 6)); puff('fumo', p[0], p[1], 10, { vz: 38, life: 0.7, size: 0.8, grow: 1.4 }); }
      if (k.starT > 0 && Math.random() < 0.7) {
        const p = at(rnd(-16, 10), rnd(-15, 15));
        if (Math.random() < 0.25) puff('stella', p[0], p[1], k.z + rnd(4, 24), { vx: k.vx * 0.4, vy: k.vy * 0.4, vz: 24, life: 0.4, size: 0.8 });
        else parts.spawn({ x: p[0], y: p[1], z: k.z + rnd(4, 26), vx: k.vx * 0.4, vy: k.vy * 0.4, vz: rnd(5, 40), life: 0.4, color: pick(RAINBOW), size: rnd(1.2, 2) });
      }
      // Effetti potenziati in corso: scaglie d'oro su chi li ha, scariche su chi è rimpicciolito da un fulmine potente.
      if (k.pow && Math.random() < 0.4 && ((k.starT > 0 && hasPow(k, POW.stella)) || (k.shieldT > 0 && hasPow(k, POW.scudo)) || (k.boostT > 0 && hasPow(k, POW.scatto)) || (k.pepperT > 0 && hasPow(k, POW.peperoneoro)) || (k.shrinkT > 0 && hasPow(k, POW.fulmine)))) {
        const p = at(rnd(-20, 14), rnd(-16, 16));
        parts.spawn({ x: p[0], y: p[1], z: k.z + rnd(4, 28), vx: k.vx * 0.6, vy: k.vy * 0.6, vz: rnd(20, 60), life: 0.4, color: Math.random() < 0.3 ? WHITE : GOLD, size: rnd(1.6, 2.6) });
      }
      // Due fili d'oro che si intrecciano al centro, bassi e corti: le ruote restano alle scintille di derapata e chi insegue vede la strada.
      if (dusty) {
        const n = (st.dust = (st.dust | 0) + 1), a = n * 0.24, late = (ticks - 1 - i) / 60, gold = dustTones();   // `late`: con pochi fotogrammi al secondo i fili restano continui
        for (const r of [Math.sin(a) * 5, -Math.sin(a) * 5]) {
          const p = at(-18 - 95 * late, r);
          parts.spawn({ x: p[0], y: p[1], z: 4 + Math.cos(a) * Math.sign(r) * 1.5, vx: k.vx - c * 95 + s * r * 1.6, vy: k.vy - s * 95 - c * r * 1.6, vz: -6, life: rnd(0.26, 0.34) - late, color: gold[n % 6 === 0 ? 0 : 1 + ((n >> 1) & 1)], size: 1.4 });
        }
        if (n % 5 === 0) { const p = at(-20, rnd(-7, 7)); parts.spawn({ x: p[0], y: p[1], z: 5, vx: k.vx - c * 70, vy: k.vy - s * 70, vz: 26, life: 0.4, color: gold[0], size: 1 }); }
      }
      if (k.gliding && Math.random() < 0.16) { const p = at(rnd(-8, 8), rnd(-22, 22)); puff('vento', p[0], p[1], k.z + rnd(12, 34), { life: 0.3, size: 0.8 }); }
      if (k.slipT > 24 && Math.random() < 0.35) { const p = at(rnd(6, 26), rnd(-18, 18)); parts.spawn({ x: p[0], y: p[1], z: k.z + rnd(4, 24), vx: -k.vx * 0.2, vy: -k.vy * 0.2, life: 0.24, color: pack(214, 240, 255), size: 1.2 }); }
      if (k.antigrav && ground && Math.random() < 0.3) { const w = Math.random() < 0.5 ? L : R; parts.spawn({ x: w[0], y: w[1], z: 1, vx: k.vx * 0.6, vy: k.vy * 0.6, vz: rnd(6, 30), life: 0.3, color: pack(150, 120, 255), size: 1.5 }); }
    }
  }

  const splashColors = () => (baked.lava ? FIRE : colors.splash);
  const splash = () => (baked.lava ? 'fumo' : 'schizzo');      // lo spruzzo disegnato è d'acqua: nella lava sale fumo
  const HANDLERS = {
    miniTurbo(e, k) { const col = LEVEL[(e.lv || 1) - 1]; burst(k.x, k.y, 3, 12, { color: [col, WHITE, col], v0: 40, v1: 120, vx: k.vx * 0.5, vy: k.vy * 0.5, life: 0.35 }); },
    driftLevel(e, k) { const c = LEVEL_GLOW[(e.lv || 1) - 1]; glow(k.x, k.y, 3, c, 26, 0.18, k); },
    boost(e, k) { glow(k.x - Math.cos(k.ang) * 16, k.y - Math.sin(k.ang) * 16, 8, pack(230, 130, 40), 30, 0.2, k); },
    rocketStart(e, k) { burst(k.x, k.y, 4, 16, { color: FIRE, vx: k.vx * 0.3, vy: k.vy * 0.3 }); for (let i = 0; i < 4; i++) puff('fumo', k.x + rnd(-12, 12), k.y + rnd(-12, 12), 5, { vz: 20, size: 1, grow: 1.5, life: 0.6 }); },
    stall(e, k) { for (let i = 0; i < 6; i++) puff('fumo', k.x + rnd(-10, 10), k.y + rnd(-10, 10), 12, { vz: 30, size: 0.9, grow: 1.6, life: 0.8 }); },
    trick(e, k) { ring(k.x, k.y, k.z + 12, 14, GOLD, 90, 1.8, k); for (let i = 0; i < 4; i++) puff('stella', k.x + rnd(-14, 14), k.y + rnd(-14, 14), k.z + rnd(6, 28), { vx: k.vx * 0.7, vy: k.vy * 0.7, vz: 30, life: 0.45 }); },
    land(e, k) { for (let i = 0; i < 5; i++) puff('polvere', k.x + rnd(-14, 14), k.y + rnd(-14, 14), 1, { vx: k.vx * 0.3 + rnd(-30, 30), vy: k.vy * 0.3 + rnd(-30, 30), vz: 14, life: 0.4, size: 0.8, grow: 1.3 }); kick(e.k, 1.6); },
    toy(e, k) { burst(e.x, e.y, 9, 9, { color: [WHITE, GOLD, FIRE[1]], v1: 120, vx: k.vx * 0.4, vy: k.vy * 0.4, life: 0.4 }); for (let i = 0; i < 2; i++) puff('polvere', e.x + rnd(-6, 6), e.y + rnd(-6, 6), 3, { vz: 20, life: 0.4, size: 0.8, grow: 1.3 }); kick(e.k, 1.4 * (e.pow ?? 0.5)); },
    /** Le scintille viaggiano coi due kart, altrimenti restano indietro e l'urto non si vede; un colpo forte ne fa di più, con uno sbuffo di stelle. */
    bump(e, k) {
      const o = karts[e.k2], x = o ? (k.x + o.x) / 2 : k.x, y = o ? (k.y + o.y) / 2 : k.y, pow = e.pow ?? 0.5, vx = k.vx * 0.8, vy = k.vy * 0.8;
      burst(x, y, 10, 5 + Math.round(pow * 11), { color: [WHITE, GOLD, FIRE[1]], v1: 80 + 70 * pow, vx, vy, life: 0.3 + 0.15 * pow, size: 1.6 + pow * 0.8 });
      if (pow > 0.35) for (let i = 0; i < 2; i++) puff('stella', x + rnd(-6, 6), y + rnd(-6, 6), 16 + rnd(0, 10), { vx, vy, vz: 40, life: 0.35, size: 0.9 });
      kick(e.k, 2.4 * pow); if (o) kick(e.k2, 2.4 * pow);
    },
    wall(e, k) { burst(e.x ?? k.x, e.y ?? k.y, 7, 10, { color: [GOLD, WHITE, FIRE[1]], v1: 130, vx: k.vx * 0.3, vy: k.vy * 0.3, life: 0.35 }); kick(e.k, 4.5 * (e.pow ?? 0.5) + 1); },
    fall(e, k) {
      const s = surfaceAt(track, k.x, k.y);
      if (s !== SURF.WATER) return;
      burst(k.x, k.y, 1, 26, { color: splashColors(), v1: 90, up0: 80, up1: 220, life: 0.8, size: 2.4 });
      for (let i = 0; i < 4; i++) puff(splash(), k.x + rnd(-10, 10), k.y + rnd(-10, 10), 1, { vz: 20, life: 0.5, size: 1.3 });
    },
    respawn(e, k) { ring(k.x, k.y, 2, 14, WHITE, 70, 1.8); },
    slipstream(e, k) { ring(k.x, k.y, 12, 12, pack(190, 232, 255), 80, 1.8, k); },
    glideStart(e, k) { for (let i = 0; i < 4; i++) puff('vento', k.x + rnd(-16, 16), k.y + rnd(-16, 16), k.z + 24, { life: 0.35 }); },
    antigravBoost(e, k) { ring(k.x, k.y, 6, 16, pack(190, 130, 255), 110, 2, k); glow(k.x, k.y, 8, pack(120, 80, 220), 34, 0.25, k); },
    boxHit(e) {
      const b = track.boxes[e.box] || (e.gift >= 0 ? e : karts[e.k]); if (!b) return;
      burst(b.x, b.y, 14, 18, { color: RAINBOW, v1: 120, up0: 30, up1: 150, life: 0.6, size: 2.2 });
      burst(b.x, b.y, 14, 6, { color: WHITE, v1: 60, life: 0.4, size: 1.6 });
    },
    coin(e, k) { for (let i = 0; i < 6; i++) parts.spawn({ x: k.x + rnd(-9, 9), y: k.y + rnd(-9, 9), z: k.z + rnd(8, 20), vx: k.vx * 0.85, vy: k.vy * 0.85, vz: rnd(20, 70), life: 0.35, color: i & 1 ? GOLD : pack(255, 250, 200), size: 1.6 }); },
    letter(e, k) { burst(k.x, k.y, 16, 18, { color: [GOLD, WHITE], v1: 110, up0: 60, up1: 190, life: 0.7, size: 2.2 }); ring(k.x, k.y, 10, 18, GOLD, 90, 2, k); },
    crate(e) {
      burst(e.x, e.y, 10, 18, { color: [pack(201, 138, 72), pack(138, 84, 40), pack(255, 230, 170)], v1: 130, up0: 40, up1: 200, life: 0.7, size: 3 });
      ring(e.x, e.y, 4, 16, pack(150, 230, 255), 110, 2);
    },
    crystal(e) { burst(e.x, e.y, 12 + (track.crystals?.[e.crystal]?.z || 0), 14, { color: [pack(176, 92, 255), pack(230, 196, 255), WHITE], v1: 100, up0: 40, up1: 160, life: 0.55, size: 2.2 }); },
    coinsLost(e, k) { for (let i = 0; i < Math.min(6, (e.n || 1) * 2); i++) { const a = k.ang + Math.PI + rnd(-1.4, 1.4), v = rnd(30, 110); parts.spawn({ x: k.x, y: k.y, z: 12, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: rnd(90, 170), g: 420, bounce: 0.5, life: 0.9, color: GOLD, size: 3 }); } },
    rivalCue(e, k) { ring(k.x, k.y, 20, 18, pack(255, 96, 80), 120, 2.2, k); RIVAL_FX[e.id]?.cue?.(tools, k, e); },
    rivalMove(e, k) { RIVAL_FX[e.id]?.move?.(tools, k, e); },
    rivalHit(e, k) { RIVAL_FX[karts[e.by]?.duel?.id]?.hit?.(tools, k, e); kick(e.k, 7); },
    itemHit(e, k) { burst(k.x, k.y, 12, 14, { color: [WHITE, GOLD, FIRE[1]], v1: 130, life: 0.45, size: 2 }); glow(k.x, k.y, 12, pack(200, 170, 90), 40, 0.16, k); kick(e.k, 7); },
    blocked(e, k) { burst(k.x - Math.cos(k.ang) * 20, k.y - Math.sin(k.ang) * 20, 8, 12, { color: [WHITE, pack(120, 220, 255)], v1: 110, life: 0.35 }); },
    explosion(e) {
      const x = e.x, y = e.y, royal = e.item === 'corona', cols = royal ? [WHITE, pack(255, 206, 80), pack(150, 80, 230)] : e.item === 'instabile' ? [WHITE, pack(255, 96, 130), pack(216, 32, 74), FIRE[1]] : FIRE;
      burst(x, y, 10, 34, { color: cols, v0: 60, v1: 210, up0: 40, up1: 240, life: 0.8, size: 3 });
      for (let i = 0; i < 9; i++) puff('fumo', x + rnd(-30, 30), y + rnd(-30, 30), rnd(6, 30), { vz: rnd(20, 50), life: rnd(0.7, 1.2), size: rnd(1.2, 1.9), grow: 1.5 });
      ring(x, y, 3, 26, royal ? pack(255, 214, 110) : FIRE[0], 230, 2.6);
      if (e.pow) { ring(x, y, 5, 34, GOLD, 310, 3.2); burst(x, y, 10, 18, { color: [GOLD, WHITE], v0: 120, v1: 260, up0: 40, up1: 200, life: 0.7, size: 2.6 }); }
      glow(x, y, 16, royal ? pack(150, 80, 230) : pack(255, 170, 70), 120, 0.28);
      for (let r = 34; r > 0; r -= 5) baked.skids.stamp(x + rnd(-3, 3), y + rnd(-3, 3), r, 1.15 - r / 40);
      kickNear(x, y, 11, 620);
    },
    shellBounce(e) { burst(e.x, e.y, 7, 7, { color: [WHITE, pack(150, 240, 150)], v1: 90, life: 0.3 }); },
    entityGone(e) {
      if (e.x === undefined || e.etype === 'esplosione' || e.etype === 'moneta') return;
      const col = { buccia: pack(248, 214, 72), disco: pack(70, 214, 200), cacciatore: pack(236, 80, 170), fuoco: FIRE[1], boomerang: pack(90, 180, 255), cassa: pack(48, 176, 164), instabile: pack(216, 32, 74), ampolla: VIOLET }[e.etype] || WHITE;
      burst(e.x, e.y, (e.z || 0) + 6, 10, { color: [col, shade(col, 0.6), WHITE], v1: 100, life: 0.45, size: 2 });
    },
    lightning(e) {
      flash = 1; golden = !!e.pow;
      bolts = karts.filter((k) => k.shrinkT > 0).map((k) => ({ k: k.idx, t: 0.35 }));
      for (const c of cams) c.camera.kick(6);
    },
    ink(e, k) { for (let i = 0; i < 6; i++) puff('inchiostro', k.x + rnd(-10, 10), k.y + rnd(-10, 10), k.z + rnd(14, 34), { vx: k.vx * 0.8, vy: k.vy * 0.8, vz: -10, life: 0.5, size: 0.9 }); },
    powerUp(e, k) {
      ring(k.x, k.y, k.z + 8, 22, GOLD, 100, 2.2, k);
      for (let i = 0; i < 5; i++) puff('stella', k.x + rnd(-14, 14), k.y + rnd(-14, 14), k.z + rnd(8, 30), { vx: k.vx * 0.9, vy: k.vy * 0.9, vz: 34, life: 0.5, size: 0.8 });
    },
    starStart(e, k) { ring(k.x, k.y, 10, 24, GOLD, 120, 2.4, k); },
    bulletStart(e, k) { for (let i = 0; i < 9; i++) puff('fumo', k.x + rnd(-16, 16), k.y + rnd(-16, 16), rnd(4, 20), { vz: 24, life: 0.6, size: 1.2, grow: 1.4 }); },
    bulletEnd(e, k) { for (let i = 0; i < 9; i++) puff('fumo', k.x + rnd(-16, 16), k.y + rnd(-16, 16), rnd(4, 20), { vz: 24, life: 0.6, size: 1.2, grow: 1.4 }); },
    horn(e, k) { for (let j = 0; j < 3; j++) ring(k.x, k.y, 6 + j * 7, e.pow ? 40 : 30, e.pow ? [WHITE, GOLD, GOLD][j] : [WHITE, pack(120, 220, 255), pack(255, 230, 120)][j], (200 + j * 70) * (e.pow ? 1.35 : 1), e.pow ? 3.2 : 2.6, k); kickNear(k.x, k.y, 6, 420); },
    honk(e, k) { for (let i = 0; i < 2; i++) puff('nota', k.x + rnd(-8, 8), k.y + rnd(-8, 8), k.z + 30 + i * 6, { vx: k.vx * 0.9, vy: k.vy * 0.9, vz: 26, life: 0.6, size: 0.9 }); },
    crateOn(e, k) { ring(k.x, k.y, k.z + 34, 14, pack(255, 154, 60), 70, 2, k); kick(e.k, 3); },
    crateTick(e, k) { glow(k.x, k.y, k.z + 38, pack(255, 80, 60), 30, 0.16, k); },
    crateShake(e, k) { burst(k.x, k.y, k.z + 38, 7, { color: [GOLD, pack(48, 176, 164), WHITE], v1: 70, vx: k.vx * 0.8, vy: k.vy * 0.8, life: 0.35, size: 1.6 }); },
    crateOff(e, k) { burst(k.x, k.y, k.z + 40, 22, { color: [pack(48, 176, 164), pack(255, 154, 60), pack(255, 246, 223), GOLD], v0: 40, v1: 130, up0: 60, up1: 190, vx: k.vx * 0.5, vy: k.vy * 0.5, life: 0.7, size: 2.6 }); },
    shieldOn(e, k) { ring(k.x, k.y, k.z + 14, 22, SOAP[1], 90, 2, k); },
    shieldPop(e, k) { burst(k.x, k.y, k.z + 16, 30, { color: SOAP, v0: 70, v1: 170, up0: 10, up1: 170, vx: k.vx * 0.6, vy: k.vy * 0.6, life: 0.5, size: 2 }); ring(k.x, k.y, k.z + 14, 26, WHITE, 150, 2.2, k); kick(e.k, 3); },
    shieldEnd(e, k) { ring(k.x, k.y, k.z + 16, 14, SOAP[1], 60, 1.6, k); },
    cloudOn(e, k) {
      burst(k.x, k.y, k.z + 10, 16, { color: [VIOLET, pack(230, 168, 255), WHITE], v1: 110, vx: k.vx * 0.6, vy: k.vy * 0.6, life: 0.5, size: 2 });
      for (let i = 0; i < 5; i++) puff('fumo', k.x + rnd(-14, 14), k.y + rnd(-14, 14), k.z + rnd(18, 38), { vx: k.vx * 0.8, vy: k.vy * 0.8, vz: 16, life: 0.5, size: 0.8, grow: 1.4 });
    },
    /** Un anello che si chiude su di lui e una nuvoletta: dentro, non c'è più nessuno. */
    veilOn(e, k) {
      for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU, r = 40; parts.spawn({ x: k.x + Math.cos(a) * r, y: k.y + Math.sin(a) * r, z: k.z + 6 + (i % 3) * 9, vx: -Math.cos(a) * 95 + k.vx, vy: -Math.sin(a) * 95 + k.vy, life: 0.38, color: e.pow && i & 1 ? GOLD : MIST[i & 3], size: 2 }); }
      for (let i = 0; i < 6; i++) puff('fumo', k.x + rnd(-14, 14), k.y + rnd(-14, 14), k.z + rnd(4, 26), { vx: k.vx * 0.5, vy: k.vy * 0.5, vz: 22, life: 0.45, size: 0.9, grow: 1.5 });
    },
    veilOff(e, k) { ring(k.x, k.y, k.z + 12, 20, MIST[1], 80, 1.9, k); burst(k.x, k.y, k.z + 8, 12, { color: MIST, v0: 20, v1: 80, vx: k.vx * 0.8, vy: k.vy * 0.8, life: 0.4, size: 1.8 }); },
    plantBite(e, k) { burst(k.x + Math.cos(k.ang) * 30, k.y + Math.sin(k.ang) * 30, 12, 9, { color: [WHITE, pack(120, 220, 90)], v1: 80, life: 0.3 }); },
    steal(e, k) { for (let i = 0; i < 8; i++) parts.spawn({ x: k.x + rnd(-14, 14), y: k.y + rnd(-14, 14), z: rnd(4, 28), vz: 40, vx: k.vx * 0.8, vy: k.vy * 0.8, life: 0.5, color: pack(214, 206, 255), size: 2 }); },
    balloonLost(e, k) { burst(k.x, k.y, 40, 18, { color: [parseColor(k.color, pack(236, 74, 64)), WHITE], v1: 110, up0: -10, up1: 90, life: 0.5, size: 2.2 }); },
    balloonStolen(e, k) { ring(k.x, k.y, 34, 14, GOLD, 80, 2, k); },
    eliminated(e, k) { for (let i = 0; i < 12; i++) puff('fumo', k.x + rnd(-18, 18), k.y + rnd(-18, 18), rnd(3, 26), { vz: 26, life: 0.9, size: 1.3, grow: 1.4 }); },
    finish(e, k) {
      if (k.party) { cheers.set(e.k, 3.2); throwParty(k, 24); return; }
      if (e.rank <= 3) burst(k.x, k.y, 50, 60, { color: RAINBOW, v1: 130, up0: 20, up1: 170, g: 120, drag: 1.5, life: 2.2, size: 2.4, vx: k.vx * 0.6, vy: k.vy * 0.6 });
    },
  };
  let karts = [];
  /** Ciò che serve agli effetti dei rivali (rival-fx.js). */
  const tools = { parts, burst, puff, glow, ring, kick, kickNear, rnd, pick, WHITE, GOLD, FIRE, get karts() { return karts; } };

  /** Dove la pista sta per cambiare: crepe, polvere, spruzzi o faville, sempre più fitti man mano che il cambio si avvicina. */
  function markEffects(frame, dt) {
    const left = frame.stateWarn / STATE_WARN, rate = dt * (6 + 26 * (1 - left));
    for (const m of track.marks || []) {
      for (let n = rate; n > 0; n--) {
        if (Math.random() > n) continue;
        const a = Math.random() * TAU, q = Math.sqrt(Math.random()) * m.r, x = m.x + Math.cos(a) * q, y = m.y + Math.sin(a) * q;
        if (m.kind === 'crollo') {
          puff('polvere', x, y, 1, { vz: rnd(16, 40), life: rnd(0.5, 0.9), size: rnd(0.9, 1.5), grow: 1.5 });
          if (Math.random() < 0.4) parts.spawn({ x, y, z: 2, vx: rnd(-30, 30), vy: rnd(-30, 30), vz: rnd(60, 150), g: 380, bounce: 0.3, life: 0.6, color: pick(colors.off), size: rnd(1.4, 2.6) });
          if (Math.random() < 0.25) crack(x, y, m.r * rnd(0.2, 0.45));
        } else if (m.kind === 'lava') {
          parts.spawn({ x, y, z: 2, vx: rnd(-20, 20), vy: rnd(-20, 20), vz: rnd(60, 170), g: 240, life: 0.8, color: pick(FIRE), size: rnd(1.6, 3) });
          if (Math.random() < 0.3) puff('fumo', x, y, 4, { vz: 40, life: 0.8, size: 1, grow: 1.6 });
        } else if (m.kind === 'marea') {
          parts.spawn({ x, y, z: 1, vx: rnd(-20, 20), vy: rnd(-20, 20), vz: rnd(50, 130), g: 300, life: 0.7, color: pick(colors.splash), size: rnd(1.4, 2.4) });
        } else if (m.kind === 'cancello' || m.kind === 'passaggio') {
          parts.spawn({ x, y, z: 2, vz: rnd(30, 90), life: 0.7, color: Math.random() < 0.4 ? WHITE : GOLD, size: rnd(1.3, 2.2) });
        }
      }
    }
    if (left < 0.35 && Math.random() < dt * 4) for (const m of track.marks || []) if (m.kind === 'crollo' || m.kind === 'lava') kickNear(m.x, m.y, 1.6, 420);
  }
  /** Da un buco nuovo salgono spruzzi, o polvere se sotto c'è il vuoto: la sua rampa lo copre, e da lontano si vede solo ciò che sale. */
  function holeEffects(dt) {
    for (const { edges: [l, r] } of track.detour.holes) {
      if (!cams.some(({ camera: { cam } }) => cam && Math.hypot(cam.x - l[0][0], cam.y - l[0][1]) < 900)) continue;
      const wet = baked.hasWater && !baked.hasVoid;
      for (let n = dt * (wet ? 60 : 20); n > 0; n--) {
        if (Math.random() > n) continue;
        const i = Math.floor(rnd(0, l.length)), q = rnd(0.12, 0.88), x = l[i][0] + (r[i][0] - l[i][0]) * q, y = l[i][1] + (r[i][1] - l[i][1]) * q;
        if (wet) parts.spawn({ x, y, z: 2, vx: rnd(-14, 14), vy: rnd(-14, 14), vz: rnd(130, 220), g: 320, life: 1.3, color: pick(colors.splash), size: rnd(3.5, 6) });
        else puff('fumo', x, y, 4, { vz: rnd(36, 64), life: rnd(0.8, 1.2), size: rnd(1, 1.6), grow: 1.4 });
      }
    }
  }
  /** Una crepa a zig-zag, scritta nel suolo come le sgommate: sparisce da sé quando il suolo cambia. */
  function crack(x, y, len) {
    let a = Math.random() * TAU;
    for (let d = 0; d < len; d += 1.4) { if (Math.random() < 0.12) a += rnd(-0.9, 0.9); x += Math.cos(a) * 1.4; y += Math.sin(a) * 1.4; baked.skids.stamp(x, y, 1.2); }
  }

  return {
    get flash() { return flash; },
    /** Il lampo è di un fulmine potenziato. */
    get golden() { return golden; },
    get bolts() { return bolts; },
    setTrack(t, art, b, ground) {
      track = t; baked = b; last = []; flash = 0; bolts = [];
      fx = {}; party = art.party; parties = {}; cheers.clear();
      for (const n of ['scintilla1', 'scintilla2', 'scintilla3', 'polvere', 'fumo', 'fiamma', 'stella', 'schizzo', 'esplosione', 'fulmine', 'vento', 'nota', 'inchiostro']) fx[n] = art.fx(n) || [];
      const three = (px, dflt) => { const s = px ? [px[5], px[777], px[2100], px[3300]] : [parseColor(dflt)]; return s.map((c) => mix(c, WHITE, 26)); };
      colors = { off: three(ground.mats?.[SURF.OFFROAD], '#6a9a40'), mud: three(ground.mats?.[SURF.MUD], '#7a5a34'), splash: [WHITE, mix(b.pitAvg, WHITE, 170), mix(b.pitAvg, WHITE, 90)] };
      if (b.hasVoid && !b.hasWater) colors.splash = [WHITE, pack(150, 220, 240), pack(96, 184, 220)];
    },
    /** La pista del giro in corso: stesso tema, stessi colori. */
    useTrack(t) { track = t; for (const st of last) if (st) st.lx = st.rx = undefined; },
    /** Il cambio è appena avvenuto: polverone dove la pista di prima (`was`) lo annunciava. */
    changed(was) {
      for (const m of was.marks || []) {
        if (m.kind === 'notte') continue;
        const cols = { lava: FIRE, marea: colors.splash, crollo: colors.off }[m.kind] || [WHITE, GOLD, pack(120, 240, 130)];
        burst(m.x, m.y, 4, 40, { color: cols, v0: 40, v1: 60 + m.r * 1.4, up0: 60, up1: 240, life: 1, size: 3 });
        for (let i = 0; i < 12; i++) puff(m.kind === 'marea' ? splash() : 'fumo', m.x + rnd(-m.r, m.r), m.y + rnd(-m.r, m.r), rnd(2, 16), { vz: rnd(20, 50), life: rnd(0.8, 1.3), size: rnd(1.4, 2.2), grow: 1.5 });
        ring(m.x, m.y, 3, 28, WHITE, 200, 2.4);
        kickNear(m.x, m.y, 7, 700);
      }
    },
    fx: () => fx,
    /** Stacco della moviola: di ciò che si vedeva prima non resta nulla. */
    cut() { last = []; flash = 0; bolts = []; cheers.clear(); },
    /** Le telecamere attive, per le scosse: [{idx, camera}]. */
    setCameras(list) { cams.length = 0; cams.push(...list); },
    update(frame, dt) {
      karts = frame.karts;
      if (frame.phase === 'countdown') for (const k of karts) { if (k.startCharge > 0 && Math.random() < dt * 14) puff('fumo', k.x - Math.cos(k.ang) * 18, k.y - Math.sin(k.ang) * 18, 6, { vx: -Math.cos(k.ang) * 30, vy: -Math.sin(k.ang) * 30, vz: 16, life: 0.4, size: 0.6, grow: 1.4 }); }
      for (const k of karts) { parts.by = k.veilT > 0 ? k.idx : -1; kartEffects(k, dt); }
      parts.by = -1;
      for (const e of frame.entities || []) {
        if (e.pow && e.type !== 'esplosione' && Math.hypot(e.vx || 0, e.vy || 0) > 20 && Math.random() < dt * 36) parts.spawn({ x: e.x, y: e.y, z: (e.z || 0) + rnd(4, 12), vz: 18, life: 0.4, color: Math.random() < 0.3 ? WHITE : GOLD, size: 2.2 });
        if (e.type === 'fuoco' && Math.random() < dt * 40) parts.spawn({ x: e.x, y: e.y, z: (e.z || 0) + 6, vz: 24, life: 0.3, color: pick(FIRE), size: 2.2 });
        else if (e.type === 'corona' && Math.random() < dt * 45) parts.spawn({ x: e.x, y: e.y, z: (e.z || 0) + 8, vz: 8, life: 0.4, color: Math.random() < 0.5 ? pack(255, 206, 80) : pack(170, 110, 240), size: 2.4 });
        else if (e.type === 'cacciatore' && Math.random() < dt * 24) parts.spawn({ x: e.x, y: e.y, z: 5, vz: 14, life: 0.3, color: pack(255, 120, 100), size: 1.8 });
        else if (RIVAL_FX.entities?.[e.type]) RIVAL_FX.entities[e.type](tools, e, dt);
        else if (e.type === 'bomba' && Math.random() < dt * 24) parts.spawn({ x: e.x, y: e.y, z: (e.z || 0) + 20, vx: rnd(-20, 20), vy: rnd(-20, 20), vz: 40, g: 120, life: 0.3, color: pick(FIRE), size: 1.5 });
      }
      if (frame.stateWarn > 0) markEffects(frame, dt);
      if (track.detour?.holes.length) holeEffects(dt);
      for (const [idx, left] of cheers) { if (left <= 0 || !karts[idx]) cheers.delete(idx); else { cheers.set(idx, left - dt); throwParty(karts[idx], dt * 30); } }
      flash = Math.max(0, flash - dt * 4.5);
      for (const b of bolts) b.t -= dt;
      if (bolts.length && bolts[0].t <= 0) bolts = [];
    },
    confetti(x, y, dt) {
      if (Math.random() < dt * 40) parts.spawn({ x: x + rnd(-110, 110), y: y + rnd(-110, 110), z: rnd(110, 150), vx: rnd(-14, 14), vy: rnd(-14, 14), vz: -rnd(26, 46), life: 3.2, color: pick(RAINBOW), size: rnd(1.6, 2.6) });
    },
    handle(events) {
      for (const e of events) {
        const h = HANDLERS[e.type], k = karts[e.k];
        if (!h || (!k && h.length >= 2)) continue;
        parts.by = k?.veilT > 0 && isHushed(e) ? k.idx : -1;
        h(e, k);
      }
      parts.by = -1;
    },
  };
}
