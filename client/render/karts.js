// Kart e tutto ciò che portano addosso: scelta del fotogramma, pose, aliante, fiamme, oggetti, palloncini.
import { ENTITY_TYPES, KART_ANGLES, CHARACTERS, MAX_COINS } from '/shared/constants.js';
import { TAU, clamp } from '/shared/math.js';
import { stunScale } from '/shared/sim/kart.js';
import { POW, POWERED, hasPow, powerOn } from '/shared/sim/items/power.js';
import { POWER } from '/shared/sim/items/tuning.js';
import { buildRocket } from './rocket.js';
import { auraLevel, auraNow, haloOf } from './aura.js';
import { groundEllipse } from './ground.js';
import { surfaceAt } from './walls.js';
import { isPit } from './bake.js';
import { pack } from './color.js';
import { GLASS, HAZE, veilLevel } from '../game/veil.js';
import { dyeNow } from '../art/cangiante.js';

const STEP = TAU / KART_ANGLES;
const HELD_DIST = 25, ORBIT_R = 31, ORBIT_R_LIST = 36, CARRY_TICKS = 58;
const SHIELD_FADE = 90, CLOUD_FADE = 60;
const SPIN_TICKS = 58, TUMBLE_TICKS = 84, TRICK_TICKS = 34;
const TRUCE_FULL = 240, TRUCE_END = 48, TRUCE_LIGHT = 0x6e6028;
const inTruce = (k) => k.invT > 0 && !(k.spinT > 0) && !(k.starT > 0) && !(k.bulletT > 0) && !(k.respawnT > 0) && !k.finished;
const HOT = pack(255, 60, 48), BLAZE = pack(255, 250, 190);
/** Oro che pulsa: il segno degli oggetti potenziati, uguale su ciò che si porta, su ciò che si lancia e sugli effetti in corso. */
export function gild(e, time, amount = 200) {
  if (!e || (e.fx && e.fx !== 2)) return;
  e.fx = 6; e.amount = Math.round(amount + 40 * Math.sin(time * 10));
}
/** Fiamme quasi bianche dietro a chi ha uno scatto potenziato. */
function whiteHot(e) { if (e) { e.fx = 3; e.color = BLAZE; e.amount = 170; } }
const single = (id) => id.replace(/3$/, '');
export const frameOf = (rel) => ((Math.round(rel / STEP) % KART_ANGLES) + KART_ANGLES) % KART_ANGLES;

export function createKartPainter() {
  let art = null, rocket = null, power = false;
  const sheets = new Map(), gliders = new Map(), vis = [];

  const sheet = (k) => {
    const key = `${k.char}|${k.body}|${k.color || ''}|${k.hat || ''}|${k.eyes || ''}|${k.paint || ''}|${k.livery || ''}|${k.charm || ''}|${k.rarity || 0}|${k.shiny ? 1 : 0}`;
    let s = sheets.get(key);
    if (!s) sheets.set(key, (s = art.kart(k.char, k.body, k.color || undefined, k)));
    return s;
  };
  const glider = (char) => {
    let g = gliders.get(char);
    if (!g) gliders.set(char, (g = art.glider(char)));
    return g;
  };
  /** Sprite di un oggetto addosso al kart: prima quello dedicato, poi quello dell'entità. */
  const carried = (id, time) => {
    const base = single(id);
    return safe(() => art.entity(`orbita_${base}`, time)) || (ENTITY_TYPES.includes(base) ? art.entity(base, time) : null);
  };
  const safe = (fn) => { try { return fn() || null; } catch { return null; } };

  /** Stato puramente visivo, ammorbidito: una volta per fotogramma, non per vista. */
  function advance(karts, dt, race) {
    power = !!race?.config && powerOn(race.config);
    for (const k of karts) {
      const v = (vis[k.idx] ||= { scale: 1, flat: 0, slip: 0, roll: 0, wing: 0, z: 0, bump: 0, turn: 0, side: 0, glow: 1 });
      const e = (rate) => 1 - Math.exp(-rate * dt);
      v.scale += ((k.shrinkT > 0 ? 0.55 : 1) * (k.duel?.size ?? 1) - v.scale) * e(9);
      if (k.size !== undefined) v.scale = k.size;        // lo decide la schermata, fotogramma per fotogramma (risucchiato da un portale)
      v.flat += ((k.squashT > 0 ? 1 : 0) - v.flat) * e(k.squashT > 0 ? 22 : 8);
      v.slip += ((k.spinT > 0 ? 0 : (k.drift || 0) * (0.2 + 0.1 * Math.max(0, (k.steer || 0) * k.drift))) - v.slip) * e(10);
      v.roll += ((k.gliding ? (k.steer || 0) * 0.3 : 0) - v.roll) * e(6);
      v.wing += ((k.gliding ? 1 : 0) - v.wing) * e(k.gliding ? 9 : 14);
      // Il pilota si piega a sterzata avviata e si raddrizza più tardi: a cavallo di una soglia sola tremerebbe.
      v.turn += ((k.steer || 0) - v.turn) * e(14);
      if (Math.abs(v.turn) > 0.38) v.side = Math.sign(v.turn); else if (v.turn * v.side < 0.2) v.side = 0;
      // Schiacciamento all'atterraggio, molla che si smorza.
      if (v.z > 3 && k.z <= 0.5) v.bump = 1;
      v.bump *= Math.exp(-9 * dt);
      v.z = k.z;
      const glow = auraLevel(k);
      v.glow = glow ? v.glow + (glow - v.glow) * e(glow < v.glow ? 16 : 5) : 0;
    }
  }

  /** Tregua dopo un colpo: un anello di luce a terra che si stringe sul kart e lampeggia quando sta per finire. */
  function truceRing(tgt, view, cam, k) {
    if (k.invT < TRUCE_END && (k.invT >> 2) & 1) return;
    const r = 20 + 9 * clamp(k.invT / TRUCE_FULL, 0, 1);
    groundEllipse(tgt, view, cam, k.x, k.y, r, r, 'light', TRUCE_LIGHT, false, 1 - 4 / r);
  }

  /** `eyes`: i kart con i cui occhi si guarda questa vista (nessuno: da fuori). Chi per lui è invisibile non ha ombra. */
  function shadows(tgt, view, cam, karts, track, skip, eyes = []) {
    for (const k of karts) {
      if (k.out || k.idx === skip || (k.respawnT > CARRY_TICKS) || isPit(surfaceAt(track, k.x, k.y))) continue;
      const level = veilLevel(eyes, k);
      if (level < GLASS) continue;
      const v = vis[k.idx], h = Math.max(0, k.z), s = (v ? v.scale : 1) * clamp(1 - h / 260, 0.45, 1);
      const far = Math.hypot(k.x - cam.x, k.y - cam.y);
      if (far > 900) continue;
      groundEllipse(tgt, view, cam, k.x, k.y, 17 * s, 15 * s, 'dark', 0, h > 46 || level === GLASS);
      if (k.antigrav && far < 500) groundEllipse(tgt, view, cam, k.x, k.y, 21, 18, 'light', 0x603020, true);
      if (inTruce(k) && far < 700) truceRing(tgt, view, cam, k);
    }
  }

  function queue(q, k, cam, time, floor, near = 0, eyes = []) {
    const level = k.out ? 0 : veilLevel(eyes, k), from = q.count;
    if (!level) return;
    paint(q, k, cam, time, floor, near, level === HAZE);
    if (level === GLASS) q.glass(from);
  }
  /** `haze`: ne resta solo la sagoma che fa tremare lo sfondo. */
  function paint(q, k, cam, time, floor, near, haze) {
    const v = vis[k.idx] || { scale: 1, flat: 0, slip: 0, roll: 0, wing: 0, bump: 0, side: 0 };
    const cs = Math.cos(k.ang), sn = Math.sin(k.ang), bearing = Math.atan2(k.y - cam.y, k.x - cam.x);
    const carry = k.respawnT > 0 && k.respawnT <= CARRY_TICKS;
    const still = k.onGround !== false && k.z < 1;
    const idle = still && !k.finished ? ((Math.floor(time * (Math.abs(k.speed || 0) > 30 ? 16 : 24)) + k.idx) & 1) * 0.42 : 0;
    const z = Math.max(k.z, k.z > -1 ? floor(k.x, k.y) : k.z) + idle + (k.antigrav && still ? 3 + Math.sin(time * 5 + k.idx) * 0.8 : 0);
    let yaw = k.ang + v.slip - bearing, rot = v.roll, fx = 0;

    if (k.bulletT > 0) {
      const list = safe(() => art.rocket?.(k.char, k)) || (rocket ||= buildRocket());
      const e = q.add(list[frameOf(k.ang - bearing)], k.x, k.y, z + 1.5 + Math.sin(time * 26) * 0.7, v.scale);
      if (e) { e.ref = k; if (k.starT > 0) e.fx = 2; if (hasPow(k, POW.razzo)) gild(e, time); if (haze) e.fx = 7; }
      if (haze) return;
      flames(q, k, cs, sn, z + 6, 1.5, time, 1);
      return;
    }
    if (k.spinT > 0) {
      const tumble = k.spinKind === 'tumble', t = 1 - Math.min(1, k.spinT / ((tumble ? TUMBLE_TICKS : SPIN_TICKS) * stunScale(k) * (hasPow(k, POW.botta) ? POWER.buccia : 1)));
      if (tumble) { yaw += t * TAU; rot = t * TAU * 2 * (k.idx & 1 ? 1 : -1); } else if (k.spinKind !== 'squash') yaw += t ** 0.7 * TAU * (hasPow(k, POW.botta) ? 3 : 2);
    }
    if (k.trickT > 0) { const t = 1 - k.trickT / TRICK_TICKS; yaw += t * TAU * (k.steer < 0 ? -1 : 1); rot = Math.sin(t * Math.PI) * 0.35 * (k.steer < 0 ? 1 : -1); }
    if (k.starT > 0) fx = k.starT < 70 && (k.starT >> 2) & 1 ? 0 : 2;
    else if (k.ghostT > 0) fx = 1;
    else if ((k.invT > 0 && !(k.spinT > 0) && (k.invT < TRUCE_END ? (k.invT >> 2) & 1 : k.invT % 24 < 5)) || (k.respawnT > CARRY_TICKS && k.z < -60)) fx = 5;

    const S = sheet(k), i = frameOf(yaw), leaning = k.spinT > 0 ? 0 : k.drift || v.side;
    const frames = leaning < 0 ? S.lean.l : leaning > 0 ? S.lean.r : S.frames;
    const e = q.add(frames[i], k.x, k.y, z, v.scale);
    if (!e) return;
    if (e.sp.dye) dyeNow(e.sp);
    // Chi sta incollato alla telecamera, dietro al kart seguito, si vede in trasparenza.
    const veiled = e.d < (k.gliding ? near * 1.35 : near);
    if (!fx && veiled) fx = 5;
    e.ref = k; e.fx = fx; if (fx === 2 && hasPow(k, POW.stella)) gild(e, time);
    e.rot = Math.abs(rot) > 0.03 ? rot : 0;
    // Schiacciato: basso e largo. All'atterraggio un accenno dello stesso movimento.
    const flat = Math.max(v.flat * 0.62, v.bump * 0.16);
    if (flat > 0.02) { e.h *= 1 - flat; e.w *= 1 + flat * 0.42; }
    if (haze) { e.fx = 7; return; }
    if (S.frames[i].aura && fx !== 5 && !e.below) e.aura = auraNow(S.frames[i].aura, time + k.idx * 0.7, { glow: v.glow, show: k.show });
    if (k.plantT > 0) {
      const chomp = Math.sin(time * 14) * 2, p = q.add(carried('pianta', time), k.x + cs * 20, k.y + sn * 20, z + 9 + chomp, 1);
      if (p) p.bias = 1.001;
    }
    if (v.wing > 0.08) {
      const g = glider(k.char)?.[i], w = g && q.add(g, k.x, k.y, z, v.scale * (0.4 + 0.6 * v.wing));
      if (w) { w.d = e.d - 0.01; w.rot = e.rot; w.fx = fx === 5 && !veiled ? 0 : fx; }
    }
    if (k.boostT > 0 && !(k.spinT > 0)) flames(q, k, cs, sn, z + 5, (k.boostMul > 1.35 ? 1.15 : 0.85) * (blaze(k) ? 1.3 : 1), time, v.scale);
    const rich = power && k.coins >= MAX_COINS;     // ciò che gira attorno o si tiene dietro è d'oro finché si hanno le monete
    if (k.held?.id) { const h = q.add(carried(k.held.id, time), k.x - cs * HELD_DIST, k.y - sn * HELD_DIST, k.z, v.scale); if (rich && POWERED.has(k.held.id)) gild(h, time); }
    if (k.orbit?.n > 0) {
      const o = k.orbit, R = o.list ? ORBIT_R_LIST : ORBIT_R;
      for (let j = 0; j < o.n; j++) {
        const a = k.ang + (o.phase || 0) + (j * TAU) / o.n;
        const p = q.add(carried(o.list ? o.list[j] : o.id, time + j * 0.13), k.x + Math.cos(a) * R, k.y + Math.sin(a) * R, k.z + 1 + Math.sin(time * 6 + j * 2) * 1.2, 1);
        if (rich && POWERED.has(o.list ? o.list[j] : o.id)) gild(p, time);
      }
    }
    burden(q, k, e, time, v.scale, near ? 0.7 : 1);
    if (carry) lift(q, k, e, time);
    const lit = k.rarity === 4 && v.glow > 0.75;        // con un effetto di guida in corso l'oro si fa da parte
    if ((lit || k.shiny) && fx !== 5 && !k.ghostT && e.d < 420) twinkles(q, k, z, time, lit);
    if (k.duel?.cueT > 0) sign(q, 'allarme', 8, k, z + 44 * v.scale + Math.abs(Math.sin(time * 9)) * 5, time, 20);
    else if (k.duel?.weak) sign(q, 'sudore', 12, k, z + 35 * v.scale, time, 24);
    if (k.balloons > 0) balloons(q, k, cs, sn, time, e.d, near ? 0.92 : 0.66);
  }

  /**
   * Un rivale si legge guardando lui: il punto esclamativo gli balza sopra la testa finché la mossa non parte, i goccioloni durano quanto il punto
   * debole. Da lontano il segno non scende sotto `least` pixel e cresce verso l'alto, per non coprire chi lo porta.
   */
  function sign(q, name, fps, k, z, time, least) {
    const list = art.fx(name), e = q.add(list[Math.floor(time * fps) % list.length], k.x, k.y, z, 1);
    if (!e) return;
    const grow = Math.max(1, least / e.h);
    e.sy -= (e.h * (grow - 1)) / 2; e.w *= grow; e.h *= grow; e.fog = -1; e.bias = 1.001;
  }

  /** Scatto potenziato: fiamme più lunghe e quasi bianche. */
  const blaze = (k) => (k.boostT > 0 && hasPow(k, POW.scatto)) || (k.pepperT > 0 && hasPow(k, POW.peperoneoro));

  function flames(q, k, cs, sn, z, size, time, scale) {
    const list = art.fx('fiamma');
    if (!list?.length) return;
    for (const r of k.bulletT > 0 ? [0] : [-6, 6]) {
      const sp = list[(Math.floor(time * 22) + (r > 0 ? 1 : 0)) % list.length];
      const e = q.add(sp, k.x - (cs * 19 + sn * r) * scale, k.y - (sn * 19 - cs * r) * scale, z, size * scale * (0.9 + 0.2 * Math.sin(time * 47 + r)));
      if (!e) continue;
      e.fog = -1;
      if (blaze(k) || (k.bulletT > 0 && hasPow(k, POW.razzo))) whiteHot(e);
    }
  }

  /** Mantello d'oro e pilota shiny luccicano: ogni tanto una scintilla in un punto diverso attorno al pilota. Oro e azzurro si alternano se ci sono tutti e due. */
  const v0 = (k) => vis[k.idx]?.scale ?? 1;
  function twinkles(q, k, z, time, gold) {
    for (let j = 0; j < 2; j++) {
      const p = time / 0.8 + j * 0.5 + k.idx * 0.37, n = Math.floor(p), f = (p - n) / 0.6;
      if (f >= 1) continue;
      const list = art.fx(k.shiny && (!gold || (n + j) & 1) ? 'brillio' : 'luccichio'), a = n * 2.4 + j * 2 + k.idx;
      q.add(list[Math.floor(f * list.length)], k.x + Math.cos(a) * 15, k.y + Math.sin(a) * 15, z + 12 + ((n * 7.3 + j * 11) % 22) * v0(k), 0.9);
    }
  }

  /** Ciò che si ha addosso: cassa sulla testa, nuvola, bolla tutt'attorno. `own`: sul kart seguito sono più piccole, per vedere la strada. */
  function burden(q, k, body, time, scale, own) {
    let top = 29 * scale;
    if (k.crateN > 0) {
      // Verso la fine lampeggia sempre più in fretta e si gonfia: chi è vicino deve capire che sta per scoppiare.
      const left = k.crateT / 60, beat = left < 1 ? 11 : left < 2 ? 6 : 3, hot = Math.sin(time * beat * Math.PI) > 0.2;
      const c = q.add(art.entity('cassa', time), k.x, k.y, k.z + top + Math.sin(time * 9 + k.idx) * 0.8, 0.86 * own * (left < 1 ? 1 + (1 - left) * 0.22 : 1));
      if (c) { c.d = body.d - 0.02; c.rot = Math.sin(time * 11) * 0.09; if (hot) { c.fx = 3; c.color = HOT; c.amount = left < 1 ? 150 : 70; } }
      top += 19 * own;
    }
    if (k.cloudT > 0 && (k.cloudT > CLOUD_FADE || (k.cloudT >> 2) & 1)) {
      const list = art.fx('nuvola'), c = q.add(list[Math.floor(time * 10 + k.idx) % list.length], k.x, k.y, k.z + top + Math.sin(time * 4) * 1.2, scale * own);
      if (c) { c.d = body.d - 0.03; if (hasPow(k, POW.nuvola)) gild(c, time); }
    }
    if (k.shieldT > 0 && (k.shieldT > SHIELD_FADE || (k.shieldT >> 3) & 1)) {
      const list = art.fx('bolla'), b = q.add(list[Math.floor(time * 12) % list.length], k.x, k.y, k.z + 15 * scale, scale * (1 + Math.sin(time * 7) * 0.02));
      if (b) { b.d = body.d - 0.04; if (hasPow(k, POW.scudo)) gild(b, time); }
    }
  }

  /** Tre palloncini riportano in pista chi è caduto. */
  function lift(q, k, body, time) {
    const cols = ['#e84a4a', '#ffd23e', '#4aa8ff'];
    for (let i = 0; i < 3; i++) {
      const e = q.add(art.balloon(cols[i]), k.x, k.y, k.z + 25 + (i === 1 ? 7 : 0), 1.15);
      if (e) { e.sx += (i - 1) * e.w * 0.62 + Math.sin(time * 3 + i) * 1.4; e.d = body.d + 0.02 - i * 0.01; }
    }
  }

  /** Quelli del kart seguito sono più piccoli: a grandezza piena coprirebbero gli avversari proprio davanti. */
  function balloons(q, k, cs, sn, time, d, size) {
    const n = Math.min(5, k.balloons), color = k.color || CHARACTERS.find((c) => c.id === k.char)?.colors[0] || '#e84a4a', sp = art.balloon(color, k.team === 1);
    const drag = clamp((k.speed || 0) / 300, 0, 1.3) * 9;
    for (let i = 0; i < n; i++) {
      const s = i - (n - 1) / 2;
      const e = q.add(sp, k.x - cs * (8 + drag), k.y - sn * (8 + drag), k.z + 27 + (i & 1 ? 9 : 0) - Math.abs(s) * 2 + Math.sin(time * 3.1 + i * 1.3 + k.idx) * 1.4, size);
      if (e) { e.sx += s * e.w * 0.6; e.d = d + 0.05 + i * 0.01; }
    }
  }

  return {
    setArt(a) { if (a !== art) { art = a; sheets.clear(); gliders.clear(); rocket = null; } vis.length = 0; },
    /** Prepara gli sprite dei kart in gara, per non bloccare il primo fotogramma. */
    warm(list) { for (const p of list || []) { const S = sheet(p); if (S.frames[0].aura) for (const sp of [...S.frames, ...S.lean.l, ...S.lean.r]) haloOf(sp); glider(p.char); safe(() => art.rocket?.(p.char, p)); } },
    advance, shadows, queue,
  };
}
