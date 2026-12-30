// Renderer software 480×270: suolo Mode 7, pareti e cartelloni con profondità, effetti. Vedi docs/CONTRATTI.md §4.
import { CELL, ENTITY_TYPES, GRID, SCREEN, SURF, TICK, WORLD } from '/shared/constants.js';
import { hazardState } from '/shared/track/index.js';
import { bakeStates, createSwitch, isPit } from './bake.js';
import { createMood, underLight } from './mood.js';
import { drawGround, groundEllipse, fogLevel } from './ground.js';
import { drawBackdrop } from './backdrop.js';
import { beginPolys, setPorthole } from './poly.js';
import { prepareWalls, prepareRamps, linkWalls, wallShift, drawWalls, drawRamps, drawPanel, drawStep, drawRims, rampFloor, surfaceAt } from './walls.js';
import { createCamera } from './camera.js';
import { createParticles, SPRITE, GLOW } from './particles.js';
import { createEffects } from './effects.js';
import { createKartPainter, gild } from './karts.js';
import { createQueue, nearFade } from './queue.js';
import { trialGifts, trialProps, trialSprites } from './trials.js';
import { drawAmbient } from './ambient.js';
import { dot, blit, glowSprite } from './blit.js';
import { mix, pack } from './color.js';
import { auraLight, stillAura } from './aura.js';
import { eyesOf, seenBy, stillVeil } from '../game/veil.js';
import { drawVoiceMark, VOICE_MARK } from '../net/ui-parts.js';
import { chip } from '../ui/kit.js';

const POWER_POOL = pack(120, 88, 0), SKY_POOL = pack(70, 56, 110), WAVE = pack(120, 112, 96);
const FLOATING = new Set(['pianeta', 'stellina', 'satellite', 'anello', 'isolotto']);
const FLAT_SHADOW = { mucca: 22, granchio: 16, pressa: 36, pipistrello: 12, palladineve: 24, auto: 26, asteroide: 24, fiammata: 0, masso: 28, medusa: 14, carrellino: 24, slitta: 20 };
/** Luci dello scenario: alone all'altezza della lampada (x: scarto laterale nello sprite) e chiazza a terra. */
const LIGHTS = {
  lampione: { z: 97, x: 24, color: pack(120, 110, 70), pool: pack(34, 30, 16), r: 46 }, lanterna: { z: 44, x: 14, color: pack(130, 84, 34), pool: pack(38, 22, 8), r: 40 },
  insegna: { z: 60, color: pack(96, 40, 110), pool: pack(26, 8, 32), r: 44 }, cristalloneon: { z: 28, color: pack(40, 90, 120), pool: pack(6, 22, 32), r: 38 },
  geyser: { z: 8, color: pack(120, 60, 20), pool: pack(36, 14, 2), r: 36 }, zucca: { z: 12, color: pack(96, 50, 10), pool: pack(28, 13, 2), r: 26 },
  braciere: { z: 50, color: pack(150, 78, 20), pool: pack(40, 20, 4), r: 38 }, lampara: { z: 50, x: 17, color: pack(140, 96, 40), pool: pack(44, 28, 10), r: 46 },
  faro: { z: 165, color: pack(150, 130, 60), pool: pack(30, 26, 12), r: 70 }, boa: { z: 46, color: pack(120, 56, 16), pool: pack(24, 10, 2), r: 24 }, relitto: { z: 94, color: pack(130, 90, 36), pool: pack(40, 26, 10), r: 54 },
  segnale: { z: 66, color: pack(70, 60, 30), pool: pack(16, 14, 8), r: 26 },
  // Segnali della strada cambiata: cartello al neon, lampada di una transenna, paletto di un buco.
  svolta: { z: 48, size: 2.4, color: pack(16, 66, 84), pool: pack(4, 20, 26), r: 50 }, lampeggiante: { z: 6, size: 0.9, color: pack(170, 96, 10) }, paletto: { z: 37, size: 0.9, color: pack(170, 96, 10) },
};
/** Nebbia per tema: inizio e fine in unità di mondo. */
const FOG = {
  prato: [520, 2500], spiaggia: [560, 2600], fabbrica: [340, 1700], bosco: [220, 1250], ghiaccio: [380, 1900],
  vulcano: [340, 1800], neon: [320, 1700], stelle: [460, 2300],
  rovine: [520, 2500], laguna: [440, 2200], scalo: [380, 2000], crinale: [560, 2700],
};
const MOOD_S = 75;           // quanto resta ogni luce in una terra in cui si danno il cambio
const LAMP_STEP = 56, SIGN_REACH = 760, PANEL_FOOT = 25;   // una lampada ogni tante unità di transenna; da più lontano un segnale non si mostra (non deve smentire quello prima); sotto questa altezza il cartello è solo gambe
const SIGN_FOOT = 14;        // quanto le gambe del cartello scendono dietro il bordo della parete
const pause = () => new Promise((r) => setTimeout(r, 0));
const EMPTY = [];
const FLOW = 220;            // tessere di suolo sostituite a ogni fotogramma quando la pista cambia
/** Colore della luce che lampeggia dove la pista sta per cambiare: rosso ciò che crolla, ambra ciò che si apre, come le lampade delle transenne. */
const MARK_LIGHT = { crollo: pack(150, 40, 10), lava: pack(170, 60, 0), marea: pack(20, 80, 150), cancello: pack(150, 110, 0), passaggio: pack(150, 110, 0) };

export function createRenderer(ctx) {
  const W = SCREEN.W, H = SCREEN.H, img = ctx.createImageData(W, H);
  const tgt = { px: new Uint32Array(img.data.buffer), depth: new Float32Array(W * H), solid: new Uint8Array(W * H), stride: W, height: H };
  const parts = createParticles(), fx = createEffects(parts), painter = createKartPainter(), queue = createQueue();
  const cameras = [], seen = [];
  let playing = null;                  // scena della moviola in corso
  let art = null, track = null, scenes = null, ground = null, baked = null, walls = EMPTY, ramps = EMPTY, bd = null, fog = { start: 400, end: 2000 }, scenery = EMPTY, clock = 0, spot = null, loading = 0, calm = false;
  const mood = createMood();
  const stats = { ms: 0, avg: 0, sprites: 0, particles: 0 };

  /** Genera in anticipo gli sprite pigri che la gara userà: altrimenti il primo incontro farebbe perdere fotogrammi. */
  async function warmSprites(list, a, rules) {
    const jobs = trialSprites(rules).map((id) => () => a.entity(id, 0));
    for (const type of list[0].land ? EMPTY : ['scatola', 'monetapista', ...ENTITY_TYPES]) jobs.push(() => a.entity(type, 0));
    for (const id of list[0].land ? EMPTY : ['buccia', 'disco', 'cacciatore', 'bomba', 'pianta', 'moneta', 'peperone', 'inchiostro', 'stella', 'cassa', 'ampolla']) jobs.push(() => a.entity(`orbita_${id}`, 0));
    if (!list[0].land) for (const name of ['bolla', 'nuvola']) jobs.push(() => a.fx(name));
    for (const kind of new Set(list.flatMap((t) => (t.hazards || []).map((h) => h.kind)))) for (let i = 0; i < 16; i++) jobs.push(() => a.hazard(kind, 0, (i / 16) * Math.PI * 2));
    let from = performance.now();
    for (const job of jobs) {
      job();
      if (performance.now() - from > 12) { await pause(); from = performance.now(); }
    }
  }

  /** Pareti, rampe e scenario di una versione della pista. */
  function prepareScene(t, a) {
    const w = prepareWalls(t, a), r = prepareRamps(t);
    const sc = (t.scenery || []).map((s, i) => ({ ...s, i, sp: a.scenery(s.kind), light: LIGHTS[s.kind] || null, lift: FLOATING.has(s.kind) ? 10 : 0 })).filter((s) => s.sp);
    const signs = t.detour ? detourSigns(t, a) : EMPTY;
    linkWalls(w, sc.concat(signs));
    // I cartelli di curva a ridosso di una parete ci stanno montati sopra: a terra resterebbero nascosti proprio dove servono.
    for (const s of sc) if (s.kind === 'freccia' && s.beside) s.rise = Math.max(0, ...s.beside.near.map((q) => q.h)) - SIGN_FOOT;
    // Un cartello dietro a un muro alto sale quanto basta perché la freccia resti tutta sopra.
    for (const s of signs) if (s.kind === 'svolta' && s.beside) s.rise = Math.max(0, ...s.beside.near.map((q) => q.h - PANEL_FOOT));
    sc.push(...signs);
    return { walls: w, ramps: r, scenery: sc };
  }
  /** Cartelli con la freccia, lampade delle transenne e paletti dei buchi, da disegnare con lo scenario. */
  function detourSigns(t, a) {
    const D = a.detour(t.theme), out = [], paint = (sp) => (t.mood ? { ...sp, px: sp.px.map((c) => c && underLight(t.mood, c)) } : sp);   // i fari accendono la vernice: di notte la freccia si legge come di giorno
    const [turn, ahead, back] = [D.turn, D.ahead, D.back].map(paint);
    for (const { ang, dir, panels } of t.detour.arrows) for (const [x, y] of panels) out.push({ kind: 'svolta', x, y, ang, dir, sp: dir ? turn : ahead, back, light: D.lit ? LIGHTS.svolta : null });
    for (const { edges } of t.detour.holes) for (const e of edges) for (const [x, y] of e) out.push({ kind: 'paletto', x, y, frames: D.post, sp: D.post[1], light: LIGHTS.paletto });
    for (const w of t.walls) {
      if (w.tex !== 'roadblock') continue;
      let left = 10;                       // la prima quasi in cima, poi a passo regolare
      for (let i = 1; i < w.pts.length; i++) {
        const [ax, ay] = w.pts[i - 1], [bx, by] = w.pts[i], len = Math.hypot(bx - ax, by - ay);
        for (; left < len; left += LAMP_STEP) out.push({ kind: 'lampeggiante', x: ax + ((bx - ax) * left) / len, y: ay + ((by - ay) * left) / len, rise: w.h, frames: D.lamp, sp: D.lamp[1], light: LIGHTS.lampeggiante });
        left -= len;
      }
    }
    return out.map((s, i) => ({ ...s, i, scale: 1, lift: 0 }));
  }
  /** Che cosa mostra adesso un segnale, visto da questa telecamera. Col meno movimento le lampade restano accese. */
  function signNow(s, cam, time) {
    if (s.frames) { const on = calm || Math.floor(time * 3 + (s.i & 1)) % 2 === 1; return { sp: s.frames[+on], lit: on, flip: false }; }
    if (Math.cos(s.ang - cam.ang) < -0.1) return { sp: s.back, lit: false, flip: false };   // da dietro è vuoto: chi va contromano non riceve ordini al rovescio
    return { sp: s.sp, lit: true, flip: s.dir < 0 };
  }

  /** Mostra una delle versioni già pronte. `now`: tutta subito (inizio gara); altrimenti il suolo arriva in pochi fotogrammi. */
  function show(t, now) {
    ({ walls, ramps, scenery } = scenes.get(t));
    track = t;
    baked.flow.to(t, cameras.map((c) => c.cam).filter(Boolean));
    if (now) baked.flow.step();
    mood.set(t.mood, now);
    fx.useTrack(t);
  }

  /** `states`: le versioni della pista nei tre giri. Si prepara tutto qui: in gara il cambio non deve costare fotogrammi. */
  async function loadTrack(t, a, { states = [t], rules = null } = {}) {
    if (a === art && scenes?.has(t) && states.every((s) => scenes.has(s))) {
      const mine = ++loading;
      if (rules) { await warmSprites([t], a, rules); if (mine !== loading) return; }
      baked.skids.clear(); parts.clear(); painter.setArt(a); fx.setTrack(t, a, baked, ground);
      show(t, true);
      for (const c of cameras) c.reset();
      return;
    }
    const mine = ++loading, own = a.ground(t.theme), g = t.pit ? { ...own, matsVoid: a.ground(t.pit).matsVoid } : own, all = [...new Set([...states, t])];
    await pause();
    const b = await bakeStates(all, g, pause, (t.regions ?? EMPTY).map((z) => a.ground(z.theme)));
    await pause();
    const made = new Map(all.map((s) => [s, prepareScene(s, a)])), back = a.backdrop(t.sky ?? t.theme);
    await warmSprites(all, a, rules);
    if (mine !== loading) return;            // nel frattempo è stata chiesta un'altra pista
    // Da qui tutto insieme: finché il caricamento è in corso si continua a disegnare la pista precedente.
    const [start, end] = FOG[t.theme] || FOG.prato, f = t.finish || { x: 2048, y: 2048, ang: 0 };
    art = a; painter.setArt(a);
    fog = { start, end }; bd = back; scenes = made; baked = b; ground = g;
    baked.flow = createSwitch(b);
    spot = { x: f.x - Math.cos(f.ang) * 130, y: f.y - Math.sin(f.ang) * 130, ang: f.ang };
    parts.clear(); fx.setTrack(t, a, b, g);
    show(t, true);
    for (const c of cameras) c.reset();
  }

  /** Kart disposti sui gradini, girati verso il pubblico; il quarto e il quinto, se ci sono, applaudono da terra ai lati. */
  function podiumCast(karts, time) {
    const rx = -Math.sin(spot.ang), ry = Math.cos(spot.ang), side = [0, -1, 1, -1.95, 1.95], step = [30, 20, 12, 0, 0];
    return karts.filter((k) => k.rank >= 1 && k.rank <= step.length).map((k) => {
      const i = k.rank - 1, hop = Math.max(0, Math.sin(time * (5 - i * 0.6) + i)) * Math.max(3, 7 - i * 2);
      return { ...k, show: true, x: spot.x + rx * side[i] * 48, y: spot.y + ry * side[i] * 48, z: step[i] + hop, ang: spot.ang + Math.PI, steer: Math.sin(time * 2 + i) * 0.6, speed: 0,
        drift: 0, spinT: 0, trickT: 0, respawnT: 0, squashT: 0, shrinkT: 0, starT: 0, bulletT: 0, ghostT: 0, invT: 0, boostT: 0, plantT: 0, gliding: false, antigrav: false, held: null, orbit: null, balloons: 0, out: false, onGround: false };
    });
  }
  function drawPodium() {
    const rx = -Math.sin(spot.ang), ry = Math.cos(spot.ang);
    const cols = [[pack(255, 226, 110), pack(214, 156, 40), pack(150, 100, 28)], [pack(226, 234, 244), pack(160, 172, 192), pack(108, 118, 142)], [pack(236, 168, 110), pack(178, 104, 58), pack(118, 66, 40)]];
    [[0, 30], [-1, 20], [1, 12]].forEach(([s, h], i) => drawStep(i + 1, spot.x + rx * s * 48, spot.y + ry * s * 48, spot.ang, 47, 50, h, cols[i]));
  }

  const particle = (cam, view) => (p, f) => {
    const k = cam.focal / f, r = queue.lat(p.x, p.y), sx = view.x + view.w / 2 + r * k, sy = view.y + cam.hy + (cam.z - p.z) * k, age = 1 - p.life / p.max;
    if (p.kind === SPRITE) {
      const sp = p.frames[Math.min(p.frames.length - 1, Math.floor(age * p.frames.length))], s = (k * p.size * (1 + p.grow * age * 0.5)) / sp.ppu, how = age > 0.72 ? FADE : SOLID;
      how.fade = nearFade(f, 64);
      blit(tgt, view, sp, sx, sy, sp.w * s, sp.h * s, sp.ax / sp.w, sp.ay / sp.h, 1 / f, how);
    } else if (p.kind === GLOW) {
      const s = p.size * 2 * k * (0.7 + age * 0.5);
      if (s < 300) blit(tgt, view, glowSprite(p.color), sx, sy, s, s, 0.5, 0.5, 1 / (f - 12), ADD);
    } else dot(tgt, view, sx, sy, Math.min(7, p.size * k * (age > 0.6 ? 0.7 : 1) * 0.8), 1 / f, p.color, false);
  };
  /** Anello di luce: gocce che si accendono dal basso, lungo i due lati, e si chiudono in cima. Sta nel mondo, quindi il kart gli passa davanti. */
  const RING_EDGE = pack(26, 18, 44), RING_OFF = pack(112, 100, 150), RING_HEAD = pack(255, 255, 255);
  const ringPaint = (cam, view, time) => (o, f) => {
    const { k: full, r, z, color } = o.ring, k = cam.focal / f, cx = view.x + view.w / 2 + queue.lat(o.x, o.y) * k, cy = view.y + cam.hy + (cam.z - z) * k;
    const half = Math.max(4, Math.min(22, Math.round((Math.PI * r) / 7))), size = Math.max(2, 6 * k), lamp = mix(color, RING_HEAD, 110);
    const each = (fn) => { for (let i = 0; i <= half; i++) for (const s of i && i < half ? [-1, 1] : [1]) { const a = (i / half) * Math.PI; fn(i, cx + Math.sin(a) * s * r * k, cy + Math.cos(a) * r * k); } };
    each((i, x, y) => dot(tgt, view, x, y, size + 2, 1 / f, RING_EDGE, false));
    each((i, x, y) => {
      const lit = full * (half + 1) - i, on = lit > 0, head = on && (full >= 1 ? Math.sin(time * 24 + i) > 0.3 : lit <= 1.5);
      dot(tgt, view, x, y, on ? size : size * 0.6, 1 / f, head ? RING_HEAD : on ? lamp : RING_OFF, false);
    });
  };
  /** Zona di una terra in un punto, o undefined. */
  const zoneOf = (x, y) => track.regions?.[(track.region[Math.floor(clampTo(y, 0, WORLD - 1) / CELL) * GRID + Math.floor(clampTo(x, 0, WORLD - 1) / CELL)]) - 1];
  const floor = (x, y) => rampFloor(ramps, x, y);
  const SOLID = { fx: 0, fade: 0 }, FADE = { fx: 5, fade: 0 }, ADD = { fx: 4 };

  function drawView(frame, view, n, dt, time) {
    const mode = view.mode || 'chase', podium = mode === 'podium';
    const cast = podium ? podiumCast(frame.karts, time) : frame.karts;
    const own = frame.karts[view.kartIdx] || null, eyes = eyesOf(frame.karts, view);   // con che occhi si guarda; nessuno: da fuori
    const camera = (cameras[n] ||= createCamera());
    camera.setCalm(calm);
    const cam = camera.update(view, view.eye ?? own, track, spot, dt), pal = baked.pal;
    seen[n] = { view, cam };

    drawBackdrop(tgt, view, cam, bd, time);
    drawGround(tgt, view, cam, baked, fog, time);
    beginPolys(tgt, view, cam);
    queue.begin(tgt, view, cam, fog, pal, time);
    const kd = own && (mode === 'chase' || mode === 'scene') ? queue.fwd(own.x, own.y) : 0;
    drawRamps(ramps, cam, view.w, fog, pal);
    if (track.detour?.holes.length) drawRims(track.detour.holes, art.detour(track.theme).rim, cam, view.w, fog, pal);
    if (kd > 0) { const p = project(n, own.x, own.y, own.z + 12); setPorthole(p.sx, p.sy, 40 * p.scale / 2.36 + 6); }
    drawWalls(walls, cam, view.w, fog, pal, own, kd);
    if (podium) drawPodium();

    // luci a terra, ombre
    for (const s of scenery) {
      if (!s.light?.pool) continue;
      const f = queue.fwd(s.x, s.y);
      if (f > 30 && f < 620 && Math.abs(queue.lat(s.x, s.y)) < f + 80) groundEllipse(tgt, view, cam, s.x, s.y, s.light.r, s.light.r, 'light', s.light.pool);
    }
    if (frame.stateWarn > 0 && !podium) for (const m of track.marks || EMPTY) {
      const light = MARK_LIGHT[m.kind], f = queue.fwd(m.x, m.y), beat = Math.sin(time * (frame.stateWarn < 180 ? 16 : 8));
      if (light && beat > -0.2 && f > 20 && f < fog.end) groundEllipse(tgt, view, cam, m.x, m.y, m.r * (0.75 + 0.2 * beat), m.r * (0.75 + 0.2 * beat), 'light', light);
    }
    painter.shadows(tgt, view, cam, podium ? EMPTY : cast, track, -1, eyes);

    // scenario
    for (const s of scenery) {
      if (s.kind === 'arco') { if (mode === 'scene' && cam.z > 120) continue; drawPanel(art.scenery('arco'), s.x, s.y, track.finish?.ang ?? 0, s.scale || 1, cam, fog, pal); continue; }
      const z = s.lift ? s.lift + Math.sin(time * 1.3 + s.i) * 5 : s.rise || 0, now = s.frames || s.back ? signNow(s, cam, time) : null, e = now ? queue.add(now.sp, s.x, s.y, z, 1, Math.min(fog.end, SIGN_REACH)) : queue.add(s.sp, s.x, s.y, z, s.scale || 1);
      if (!e) continue;
      if (now) { e.flip = now.flip; e.fog *= 0.45; } else if (s.dir < 0) e.flip = true;   // lampade e cartelli bucano la nebbia: un segnale che non si legge non serve
      if (s.beside) e.bias = e.d / Math.max(14, e.d + wallShift(s, cam));
      // Tra la telecamera e il kart si dirada fino a sparire: un arco attraversato in planata riempirebbe lo schermo.
      if (e.d < kd - 12 && Math.abs(e.sx - view.x - view.w / 2) < e.w / 2 + 30) e.fade = Math.min(16, Math.max(e.fade, Math.round(16 - (10 * (e.d - 40)) / (kd - 52))));
      if (s.light && e.d < 900 && (!now || now.lit)) {
        const flick = s.kind === 'lanterna' || s.kind === 'zucca' ? 1 + Math.sin(time * 9 + s.i) * 0.06 : 1;
        const g = queue.add(glowSprite(s.light.color), s.x, s.y, s.light.z * (s.scale || 1) + (now ? z : 0), (s.light.size ?? 1.5) * flick * (s.scale || 1));
        if (g) { g.fx = 4; g.bias = e.bias; g.d -= 0.5; g.sx += ((s.light.x || 0) * (s.scale || 1) * cam.focal) / e.d; }
      }
    }

    // ostacoli mobili
    const race = frame.race, htick = race?.hazardTick !== undefined && frame.tick !== undefined ? race.hazardTick + (frame.tick - race.tick || 0) : frame.tick || 0;
    for (const h of podium ? EMPTY : track.hazards || EMPTY) {
      const s = hazardState(h, htick);
      if (s.visible === false || (s.visible === undefined && !s.active) || s.scale <= 0.02) continue;
      const f = queue.fwd(s.x, s.y);
      if (f < 14 || f > fog.end) continue;
      const r = (FLAT_SHADOW[h.kind] ?? h.r) * (s.scale || 1);
      if (r && f < 900 && !isPit(surfaceAt(track, s.x, s.y))) groundEllipse(tgt, view, cam, s.x, s.y, r, r * 0.8, 'dark', 0, s.z > 40);
      if (h.kind === 'fiammata' && s.active) groundEllipse(tgt, view, cam, s.x, s.y, 52, 46, 'light', pack(60, 26, 4));
      const rel = s.ang - Math.atan2(s.y - cam.y, s.x - cam.x), e = queue.add(art.hazard(h.kind, time, rel), s.x, s.y, s.z || 0, s.scale || 1);
      if (e && h.kind === 'fiammata') e.fog = Math.min(e.fog, 300);
    }

    // scatole, monete, entità
    if (!podium) {
      // Nella moviola una scatola tra la telecamera e il protagonista lo coprirebbe tutto: lì non si disegna.
      const near = Math.min(fog.end, 1500), hides = (o) => mode === 'scene' && queue.fwd(o.x, o.y) < kd - 8 && Math.abs(queue.lat(o.x, o.y)) < 60;
      // Il valore è il tick del ritorno: negli ultimi istanti scatole e monete ricrescono, invece di ricomparire di colpo.
      const regrow = (at) => (at > 0 ? Math.max(0, at - (frame.tick || 0)) : at);
      (track.boxes || EMPTY).forEach((b, i) => {
        const back = regrow(frame.boxes?.[i] || 0);
        if (back < 0 || back > 14 || hides(b)) return;
        if (queue.fwd(b.x, b.y) < 620) groundEllipse(tgt, view, cam, b.x, b.y, 9, 8, 'dark', 0, true);
        queue.add(art.entity('scatola', time + i * 0.21), b.x, b.y, 5 + Math.sin(time * 2.6 + i) * 2.4, 1 - back / 16, near);
      });
      (track.coins || EMPTY).forEach((c, i) => {
        const back = regrow(frame.coinsT?.[i] || 0);
        if (back < 0 || back > 14 || hides(c)) return;
        const f = queue.fwd(c.x, c.y);
        if (f < 14 || f > near) return;
        if (f < 520) groundEllipse(tgt, view, cam, c.x, c.y, 6, 5, 'dark');
        queue.add(art.entity('monetapista', time + (i & 7) * 0.05), c.x, c.y, 4, 1 - back / 16, near);
      });
      drawTrials(frame, view, cam, time, near);
      for (const e of frame.entities || EMPTY) {
        if (e.dead || (mode === 'scene' && queue.fwd(e.x, e.y) < 56)) continue;
        if (e.type === 'onda') { groundEllipse(tgt, view, cam, e.x, e.y, e.r, e.r, 'light', WAVE, false, Math.max(0, 1 - 16 / e.r)); continue; }
        const boom = e.type === 'esplosione', sp = art.entity(e.type, boom ? (e.t || 0) / TICK : time + (e.eid % 7) * 0.09, e);
        if (!boom && (e.z || 0) < 90 && !isPit(surfaceAt(track, e.x, e.y))) {
          // Una pozza d'oro sotto ai potenziati: la buccia è già gialla, e da lontano la tinta da sola non basta.
          if (e.pow && queue.fwd(e.x, e.y) < near) { const r = 21 + 3 * Math.sin(time * 7 + e.eid); groundEllipse(tgt, view, cam, e.x, e.y, r, r, 'light', POWER_POOL); }
          groundEllipse(tgt, view, cam, e.x, e.y, 9, 8, 'dark');
        }
        const s = queue.add(sp, e.x, e.y, (e.z || 0) + (boom ? 0 : 0.5), boom && sp ? ((e.r || 60) * 2.1) / (sp.w / sp.ppu) : 1);
        if (s && boom) { s.fog = -1; s.d = Math.max(16, s.d - 10); }
        if (e.pow) gild(s, time, boom ? 120 : 200);
      }
    }

    // cose messe dalla schermata: { sp, x, y, z?, scale?, shadow?: raggio, glow?: colore, glowZ?, glowR?, pool?: colore, flat?: girato di quanto (0..1),
    //   ring?: { k: quanto è pieno (0..1), z: altezza del centro, r, color } }     anello di luce che si carica, girato verso chi guarda
    for (const o of podium ? EMPTY : frame.props || EMPTY) {
      const f = queue.fwd(o.x, o.y);
      if (f < 14 || f > fog.end) continue;
      if (o.pool && f < 900) groundEllipse(tgt, view, cam, o.x, o.y, o.poolR ?? 60, o.poolR ?? 60, 'light', o.pool);
      if (o.shadow && f < 700) groundEllipse(tgt, view, cam, o.x, o.y, o.shadow, o.shadow * 0.8, 'dark', 0, true);
      const e = queue.add(o.sp, o.x, o.y, o.z ?? 0, o.scale ?? 1);
      if (!e) continue;
      if (o.flat !== undefined) { e.w *= Math.abs(o.flat); e.flip = o.flat < 0; }
      if (e.d < kd - 12 && Math.abs(e.sx - view.x - view.w / 2) < e.w / 2 + 30) e.fade = Math.min(16, Math.max(e.fade, Math.round(16 - (10 * (e.d - 40)) / (kd - 52))));
      const g = o.glow && f < 900 ? queue.add(glowSprite(o.glow), o.x, o.y, o.glowZ ?? 30, o.glowR ?? 2) : null;
      if (g) { g.fx = 4; g.d -= 0.5; }
      if (o.ring && f < 1100 && f > kd - 12) queue.addCustom(f - 1, ringPaint(cam, view, time), o);
    }

    for (const k of cast) painter.queue(queue, k, cam, time, floor, k === own ? 0 : kd * 0.62, eyes);

    // fulmini che colpiscono i kart rimpiccioliti
    const bolt = fx.fx().fulmine;
    if (bolt?.length) {
      for (const b of fx.bolts) {
        const k = frame.karts[b.k];
        const e = k && seenBy(eyes, k) && queue.add(bolt[Math.floor(b.t * 24) % bolt.length], k.x, k.y, k.z, 1.5);
        if (e) { e.fog = -1; e.d -= 2; }
      }
    }
    const paint = particle(cam, view), halfTan = view.w / 2 / cam.focal;
    for (const p of parts.all) {
      if (!p.on || (p.by >= 0 && frame.karts[p.by] && !seenBy(eyes, frame.karts[p.by]))) continue;
      const f = queue.fwd(p.x, p.y);
      if (f > 22 && f < 900 && Math.abs(queue.lat(p.x, p.y)) < f * halfTan + 30) queue.addCustom(f, paint, p);
    }
    queue.flush();
    drawAmbient(tgt, view, cam, (own && track.land && zoneOf(own.x, own.y)?.theme) || track.theme, time);
    mood.apply(tgt, view);
    if (fx.flash > 0 && !calm) whiten(view, fx.flash, fx.golden ? 0xff70e0ff : 0xffffffff);
    stats.sprites = queue.count;
  }

  /** Lettere, casse e cristalli ancora da prendere, quando la gara è una prova. */
  function drawTrials(frame, view, cam, time, near) {
    for (const p of trialProps(frame.race, track)) {
      const f = queue.fwd(p.x, p.y);
      if (f < 14 || f > near) continue;
      if (f < 700) groundEllipse(tgt, view, cam, p.x, p.y, p.r, p.r * 0.85, 'dark');
      const bob = Math.sin(time * 2.4 + p.i) * 2;
      const e = queue.add(art.entity(p.sprite, time + p.i * 0.17), p.x, p.y, p.z ? p.z + bob : p.float ? 5 + bob : 0, p.z ? 1.25 : 1, near);
      if (e && p.z) e.fade = Math.max(e.fade, nearFade(f, 96));   // a chi ci passa sotto da terra non deve coprire la vista
      // Chi sta in aria si riconosce anche da lontano: sotto ha un cerchio di luce, e una fila di puntini lo lega alla sua rampa.
      if (!p.z || f > 900) continue;
      groundEllipse(tgt, view, cam, p.x, p.y, 20, 17, 'light', SKY_POOL);
      p.arc.forEach((q, i) => queue.add(art.entity('puntino', 0), q.x, q.y, q.z, 1.1 + 0.5 * Math.max(0, Math.sin(time * 5 - i * 0.9)), 620));
    }
    // Sulla scatola galleggia ciò che c'è dentro: turbo o bomba si scelgono da lontano.
    trialGifts(frame.race, track).forEach((g, i) => {
      if (g.back > 14) return;
      if (queue.fwd(g.x, g.y) < 620) groundEllipse(tgt, view, cam, g.x, g.y, 9, 8, 'dark', 0, true);
      const z = 3 + Math.sin(time * 2.6 + i) * 2, k = 1 - g.back / 16;
      queue.add(art.entity('scatola', time + i * 0.21), g.x, g.y, z, 0.85 * k, near);
      queue.add(art.entity(g.item, time), g.x, g.y, z + 24, 0.9 * k, near);
    });
  }

  function whiten(view, amount, color) {
    const f = Math.round((Math.ceil(amount * 4) / 4) * 200);
    for (let y = view.y; y < view.y + view.h; y++) for (let o = y * W + view.x, e = o + view.w; o < e; o++) tgt.px[o] = mix(tgt.px[o], color, f);
  }

  let voice = null;
  const NAME_FAR = 560, TALK_FAR = 1100;       // fin dove si legge un nome; chi sta parlando si cerca con gli occhi anche più lontano
  /** Nomi degli altri umani, col carattere bitmap, dopo la copia dei pixel. Dal più vicino: chi si accavalla si salta. */
  function nameTags(ctx, frame, view, n) {
    if (view.mode === 'podium' || view.mode === 'flyover' || view.mode === 'scene') return;
    const tags = [], eyes = eyesOf(frame.karts, view);
    for (const k of frame.karts) {
      if (k.bot || k.idx === view.kartIdx || k.out || k.ghostT > 0 || k.respawnT > 0 || !seenBy(eyes, k)) continue;
      const p = project(n, k.x, k.y, k.z + 42);
      const mark = voice?.mark(k.idx);
      if (!p.visible || p.dist < 60 || p.dist > (mark?.level > 0 ? TALK_FAR : NAME_FAR)) continue;
      const o = Math.round(clampTo(p.sy + 10, view.y, view.y + view.h - 1)) * W + Math.round(p.sx);
      if (tgt.depth[o] <= 1 / p.dist) tags.push({ p, mark, name: String(k.name || '').slice(0, 14) + (k.awayT > 0 ? ` ${Math.ceil(k.awayT / TICK)}` : '') });
    }
    if (!tags.length) return;
    tags.sort((a, b) => a.p.dist - b.p.dist);
    const placed = [];
    ctx.save();
    ctx.beginPath(); ctx.rect(view.x, view.y, view.w, view.h); ctx.clip();
    for (const { p, name, mark } of tags) {
      const w = art.measure(name, { font: 'small', scale: 1 }) + 4 + (mark ? VOICE_MARK.w + 5 : 0), x = Math.round(clampTo(p.sx, view.x + w / 2, view.x + view.w - w / 2)), y = Math.round(p.sy) - 9;
      if (placed.some((q) => Math.abs(q.x - x) < (q.w + w) / 2 && Math.abs(q.y - y) < 10)) continue;
      placed.push({ x, y, w });
      art.text(ctx, name, x - w / 2 + 2, y, { color: '#fff', shadow: '#1a1626', font: 'small' });
      if (!mark) continue;
      const mx = Math.round(x + w / 2) - VOICE_MARK.w - 1;
      chip(ctx, mx - 2, y - 2, VOICE_MARK.w + 4, VOICE_MARK.h + 4, 'rgba(21,15,43,.8)', 2);      // sugli alberi il verde sparirebbe
      drawVoiceMark(ctx, mx, y, mark);
    }
    ctx.restore();
  }
  const clampTo = (v, a, b) => (v < a ? a : v > b ? b : v);

  function project(n, x, y, z = 0) {
    const s = seen[n];
    if (!s) return { sx: 0, sy: 0, scale: 0, dist: 0, visible: false };
    const { view, cam } = s, cs = Math.cos(cam.ang), sn = Math.sin(cam.ang), dx = x - cam.x, dy = y - cam.y, f = dx * cs + dy * sn;
    if (f < 8) return { sx: 0, sy: 0, scale: 0, dist: f, visible: false };
    const k = cam.focal / f, sx = view.x + view.w / 2 + (-dx * sn + dy * cs) * k, sy = view.y + cam.hy + (cam.z - z) * k;
    return { sx, sy, scale: k, dist: f, visible: sx >= view.x && sx < view.x + view.w && sy >= view.y && sy < view.y + view.h };
  }

  return {
    loadTrack,
    /** La chat vocale, se c'è: accanto ai nomi si vede chi si può sentire. */
    setVoice(v) { voice = v; },
    /** `outs`: dove si disegna, uno per schermo; ogni vista va su quello che dice il suo `screen`. */
    render(frame, views, dtSec = 1 / 60, outs = [ctx]) {
      if (!track) return;
      const t0 = performance.now(), dt = Math.min(0.1, Math.max(0, dtSec));
      clock += dt;
      const want = frame.race?.track;        // il giro è cambiato: la versione nuova è già pronta
      const scene = views[0]?.scene ?? null;
      if (scene !== playing) {               // stacco: la moviola comincia, passa alla scena dopo o restituisce la gara
        playing = scene;
        parts.clear(); fx.cut(); painter.setArt(art);
        for (const c of cameras) c.reset();
        if (want !== track && scenes.has(want)) show(want, true);
      } else if (want !== track && scenes.has(want)) { const was = track; show(want, false); fx.changed(was); }
      while (cameras.length < views.length) cameras.push(createCamera());
      cameras.length = views.length; seen.length = views.length;
      fx.setCameras(calm || scene ? [] : views.map((v, i) => ({ idx: v.kartIdx, camera: cameras[i] }))); // agli effetti servono solo per le scosse, che al rallentatore non finirebbero mai
      painter.advance(frame.karts, dt, frame.race);
      fx.update(frame, dt);
      if (views.some((v) => v.mode === 'podium')) fx.confetti(spot.x, spot.y, dt);
      parts.update(dt);
      if (baked.flow.busy) baked.flow.step(FLOW);
      // Nelle terre ogni zona ha la sua luce.
      if (track.land) {
        const k = frame.karts[views[0].kartIdx];
        mood.set(zoneOf(k.x, k.y)?.mood ?? track.moods?.[Math.floor(clock / MOOD_S) % track.moods.length] ?? track.mood);
      }
      mood.update(dt); auraLight(mood.light);
      baked.pal.animate(clock);
      outs.forEach((out, s) => {
        const each = (fn) => views.forEach((v, i) => { if ((v.screen ?? 0) === s) fn(v, i); });
        tgt.depth.fill(0);
        each((v, i) => drawView(frame, v, i, dt, clock));
        each((v) => out.putImageData(img, 0, 0, v.x, v.y, v.w, v.h));
        each((v, i) => nameTags(out, frame, v, i));      // guarda la profondità: prima che lo schermo dopo ci scriva sopra
      });
      stats.ms = performance.now() - t0; stats.avg += (stats.ms - stats.avg) * 0.05; stats.particles = parts.live;
    },
    handleEvents(events) { if (track && events?.length) fx.handle(events); },
    project,
    /** Meno movimento: niente scosse della visuale né lampi a tutto schermo, aura ferma e senza scia (anche nei menu). */
    setCalm(on) { calm = !!on; stillAura(calm); stillVeil(calm); },
    /** Prepara gli sprite dei kart ({char, body, color, ...aspetto}) durante il caricamento. */
    warm: (players) => painter.warm(players),
    stats,
  };
}
export { fogLevel, SURF };
