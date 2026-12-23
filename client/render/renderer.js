// Renderer software 480×270: suolo Mode 7, pareti e cartelloni con profondità, effetti. Vedi docs/CONTRATTI.md §4.
import { ENTITY_TYPES, SCREEN, SURF, TICK } from '/shared/constants.js';
import { hazardState } from '/shared/track/index.js';
import { bakeGround, isPit } from './bake.js';
import { drawGround, groundEllipse, fogLevel } from './ground.js';
import { drawBackdrop } from './backdrop.js';
import { beginPolys, setPorthole } from './poly.js';
import { prepareWalls, prepareRamps, linkWalls, wallShift, drawWalls, drawRamps, drawPanel, drawStep, rampFloor, surfaceAt } from './walls.js';
import { createCamera } from './camera.js';
import { createParticles, SPRITE, GLOW } from './particles.js';
import { createEffects } from './effects.js';
import { createKartPainter } from './karts.js';
import { createQueue, nearFade } from './queue.js';
import { drawAmbient } from './ambient.js';
import { dot, blit, glowSprite } from './blit.js';
import { mix, pack } from './color.js';

const FLOATING = new Set(['pianeta', 'stellina', 'satellite', 'anello']);
const FLAT_SHADOW = { mucca: 22, granchio: 16, pressa: 36, pipistrello: 12, palladineve: 24, auto: 26, asteroide: 24, fiammata: 0 };
/** Luci dello scenario: alone all'altezza della lampada (x: scarto laterale nello sprite) e chiazza a terra. */
const LIGHTS = {
  lampione: { z: 97, x: 24, color: pack(120, 110, 70), pool: pack(34, 30, 16), r: 46 }, lanterna: { z: 44, x: 14, color: pack(130, 84, 34), pool: pack(38, 22, 8), r: 40 },
  insegna: { z: 60, color: pack(96, 40, 110), pool: pack(26, 8, 32), r: 44 }, cristalloneon: { z: 28, color: pack(40, 90, 120), pool: pack(6, 22, 32), r: 38 },
  geyser: { z: 8, color: pack(120, 60, 20), pool: pack(36, 14, 2), r: 36 }, zucca: { z: 12, color: pack(96, 50, 10), pool: pack(28, 13, 2), r: 26 },
};
/** Nebbia per tema: inizio e fine in unità di mondo. */
const FOG = {
  prato: [520, 2500], spiaggia: [560, 2600], fabbrica: [340, 1700], bosco: [220, 1250], ghiaccio: [380, 1900],
  vulcano: [340, 1800], neon: [320, 1700], stelle: [460, 2300],
};
const SIGN_FOOT = 14;        // quanto le gambe del cartello scendono dietro il bordo della parete
const pause = () => new Promise((r) => setTimeout(r, 0));
const EMPTY = [];

export function createRenderer(ctx) {
  const W = SCREEN.W, H = SCREEN.H, img = ctx.createImageData(W, H);
  const tgt = { px: new Uint32Array(img.data.buffer), depth: new Float32Array(W * H), solid: new Uint8Array(W * H), stride: W, height: H };
  const parts = createParticles(), fx = createEffects(parts), painter = createKartPainter(), queue = createQueue();
  const cameras = [], seen = [];
  let art = null, track = null, baked = null, walls = EMPTY, ramps = EMPTY, bd = null, fog = { start: 400, end: 2000 }, scenery = EMPTY, clock = 0, spot = null, loading = 0, calm = false;
  const stats = { ms: 0, avg: 0, sprites: 0, particles: 0 };

  /** Genera in anticipo gli sprite pigri che la gara userà: altrimenti il primo incontro farebbe perdere fotogrammi. */
  async function warmSprites(t, a) {
    const jobs = [];
    for (const type of ['scatola', 'monetapista', ...ENTITY_TYPES]) jobs.push(() => a.entity(type, 0));
    for (const id of ['buccia', 'disco', 'cacciatore', 'bomba', 'pianta', 'moneta', 'peperone', 'inchiostro', 'stella']) jobs.push(() => a.entity(`orbita_${id}`, 0));
    for (const kind of new Set((t.hazards || []).map((h) => h.kind))) for (let i = 0; i < 16; i++) jobs.push(() => a.hazard(kind, 0, (i / 16) * Math.PI * 2));
    let from = performance.now();
    for (const job of jobs) {
      job();
      if (performance.now() - from > 12) { await pause(); from = performance.now(); }
    }
  }

  async function loadTrack(t, a) {
    if (t === track && a === art) {
      loading++;
      baked.skids.clear(); parts.clear(); painter.setArt(a); fx.setTrack(t, a, baked, a.ground(t.theme));
      for (const c of cameras) c.reset();
      return;
    }
    const mine = ++loading, ground = a.ground(t.theme);
    await pause();
    const b = bakeGround(t, ground);
    await pause();
    const w = prepareWalls(t, a), r = prepareRamps(t), back = a.backdrop(t.theme);
    const sc = (t.scenery || []).map((s, i) => ({ ...s, i, sp: a.scenery(s.kind), light: LIGHTS[s.kind] || null, lift: FLOATING.has(s.kind) ? 10 : 0 })).filter((s) => s.sp);
    linkWalls(w, sc);
    // I cartelli di curva a ridosso di una parete ci stanno montati sopra: a terra resterebbero nascosti proprio dove servono.
    for (const s of sc) if (s.kind === 'freccia' && s.beside) s.rise = Math.max(0, ...s.beside.near.map((q) => q.h)) - SIGN_FOOT;
    await warmSprites(t, a);
    if (mine !== loading) return;            // nel frattempo è stata chiesta un'altra pista
    // Da qui tutto insieme: finché il caricamento è in corso si continua a disegnare la pista precedente.
    const [start, end] = FOG[t.theme] || FOG.prato, f = t.finish || { x: 2048, y: 2048, ang: 0 };
    art = a; painter.setArt(a);
    fog = { start, end }; walls = w; ramps = r; bd = back; scenery = sc; baked = b; track = t;
    spot = { x: f.x - Math.cos(f.ang) * 130, y: f.y - Math.sin(f.ang) * 130, ang: f.ang };
    parts.clear(); fx.setTrack(t, a, b, ground);
    for (const c of cameras) c.reset();
  }

  /** Kart disposti sui gradini, girati verso il pubblico. */
  function podiumCast(karts, time) {
    const rx = -Math.sin(spot.ang), ry = Math.cos(spot.ang), side = [0, -1, 1], step = [30, 20, 12];
    return karts.filter((k) => k.rank >= 1 && k.rank <= 3).map((k) => {
      const i = k.rank - 1, hop = Math.max(0, Math.sin(time * (5 - i * 0.6) + i)) * (7 - i * 2);
      return { ...k, x: spot.x + rx * side[i] * 48, y: spot.y + ry * side[i] * 48, z: step[i] + hop, ang: spot.ang + Math.PI, steer: Math.sin(time * 2 + i) * 0.6, speed: 0,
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
  const floor = (x, y) => rampFloor(ramps, x, y);
  const SOLID = { fx: 0, fade: 0 }, FADE = { fx: 5, fade: 0 }, ADD = { fx: 4 };

  function drawView(frame, view, n, dt, time) {
    const mode = view.mode || 'chase', podium = mode === 'podium';
    const cast = podium ? podiumCast(frame.karts, time) : frame.karts;
    const own = frame.karts[view.kartIdx] || null;
    const camera = (cameras[n] ||= createCamera());
    camera.setCalm(calm);
    const cam = camera.update(view, own, track, spot, dt), pal = baked.pal;
    seen[n] = { view, cam };

    drawBackdrop(tgt, view, cam, bd, time);
    drawGround(tgt, view, cam, baked, fog, time);
    beginPolys(tgt, view, cam);
    queue.begin(tgt, view, cam, fog, pal, time);
    const kd = own && mode === 'chase' ? queue.fwd(own.x, own.y) : 0;
    drawRamps(ramps, cam, view.w, fog, pal);
    if (kd > 0) { const p = project(n, own.x, own.y, own.z + 12); setPorthole(p.sx, p.sy, 40 * p.scale / 2.36 + 6); }
    drawWalls(walls, cam, view.w, fog, pal, own, kd);
    if (podium) drawPodium();

    // luci a terra, ombre
    for (const s of scenery) {
      if (!s.light) continue;
      const f = queue.fwd(s.x, s.y);
      if (f > 30 && f < 620 && Math.abs(queue.lat(s.x, s.y)) < f + 80) groundEllipse(tgt, view, cam, s.x, s.y, s.light.r, s.light.r, 'light', s.light.pool);
    }
    painter.shadows(tgt, view, cam, podium ? EMPTY : cast, track, -1);

    // scenario
    for (const s of scenery) {
      if (s.kind === 'arco') { drawPanel(s.sp, s.x, s.y, track.finish?.ang ?? 0, s.scale || 1, cam, fog, pal); continue; }
      const z = s.lift ? s.lift + Math.sin(time * 1.3 + s.i) * 5 : s.rise || 0, e = queue.add(s.sp, s.x, s.y, z, s.scale || 1);
      if (!e) continue;
      if (s.dir < 0) e.flip = true;
      if (s.beside) e.bias = e.d / Math.max(14, e.d + wallShift(s, cam));
      // Tra la telecamera e il kart si dirada fino a sparire: un arco attraversato in planata riempirebbe lo schermo.
      if (e.d < kd - 12 && Math.abs(e.sx - view.x - view.w / 2) < e.w / 2 + 30) e.fade = Math.min(16, Math.max(e.fade, Math.round(16 - (10 * (e.d - 40)) / (kd - 52))));
      if (s.light && e.d < 900) {
        const flick = s.kind === 'lanterna' || s.kind === 'zucca' ? 1 + Math.sin(time * 9 + s.i) * 0.06 : 1;
        const g = queue.add(glowSprite(s.light.color), s.x, s.y, s.light.z * (s.scale || 1), 1.5 * flick * (s.scale || 1));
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
      const near = Math.min(fog.end, 1500);
      // Il valore è il tick del ritorno: negli ultimi istanti scatole e monete ricrescono, invece di ricomparire di colpo.
      const regrow = (at) => (at > 0 ? Math.max(0, at - (frame.tick || 0)) : at);
      (track.boxes || EMPTY).forEach((b, i) => {
        const back = regrow(frame.boxes?.[i] || 0);
        if (back < 0 || back > 14) return;
        if (queue.fwd(b.x, b.y) < 620) groundEllipse(tgt, view, cam, b.x, b.y, 9, 8, 'dark', 0, true);
        queue.add(art.entity('scatola', time + i * 0.21), b.x, b.y, 5 + Math.sin(time * 2.6 + i) * 2.4, 1 - back / 16, near);
      });
      (track.coins || EMPTY).forEach((c, i) => {
        const back = regrow(frame.coinsT?.[i] || 0);
        if (back < 0 || back > 14) return;
        const f = queue.fwd(c.x, c.y);
        if (f < 14 || f > near) return;
        if (f < 520) groundEllipse(tgt, view, cam, c.x, c.y, 6, 5, 'dark');
        queue.add(art.entity('monetapista', time + (i & 7) * 0.05), c.x, c.y, 4, 1 - back / 16, near);
      });
      for (const e of frame.entities || EMPTY) {
        if (e.dead) continue;
        const boom = e.type === 'esplosione', sp = art.entity(e.type, boom ? (e.t || 0) / TICK : time + (e.eid % 7) * 0.09, e);
        if (!boom && (e.z || 0) < 90 && !isPit(surfaceAt(track, e.x, e.y))) groundEllipse(tgt, view, cam, e.x, e.y, 9, 8, 'dark');
        const s = queue.add(sp, e.x, e.y, (e.z || 0) + (boom ? 0 : 0.5), boom && sp ? ((e.r || 60) * 2.1) / (sp.w / sp.ppu) : 1);
        if (s && boom) { s.fog = -1; s.d = Math.max(16, s.d - 10); }
      }
    }

    for (const k of cast) painter.queue(queue, k, cam, time, floor, k === own ? 0 : kd * 0.62);

    // fulmini che colpiscono i kart rimpiccioliti
    const bolt = fx.fx().fulmine;
    if (bolt?.length) {
      for (const b of fx.bolts) {
        const k = frame.karts[b.k];
        const e = k && queue.add(bolt[Math.floor(b.t * 24) % bolt.length], k.x, k.y, k.z, 1.5);
        if (e) { e.fog = -1; e.d -= 2; }
      }
    }
    const paint = particle(cam, view), halfTan = view.w / 2 / cam.focal;
    for (const p of parts.all) {
      if (!p.on) continue;
      const f = queue.fwd(p.x, p.y);
      if (f > 22 && f < 900 && Math.abs(queue.lat(p.x, p.y)) < f * halfTan + 30) queue.addCustom(f, paint, p);
    }
    queue.flush();
    drawAmbient(tgt, view, cam, track.theme, time);
    if (fx.flash > 0 && !calm) whiten(view, fx.flash);
    stats.sprites = queue.count;
  }

  function whiten(view, amount) {
    const f = Math.round((Math.ceil(amount * 4) / 4) * 200);
    for (let y = view.y; y < view.y + view.h; y++) for (let o = y * W + view.x, e = o + view.w; o < e; o++) tgt.px[o] = mix(tgt.px[o], 0xffffffff, f);
  }

  /** Nomi degli altri umani, col carattere bitmap, dopo la copia dei pixel. Dal più vicino: chi si accavalla si salta. */
  function nameTags(frame, view, n) {
    if (view.mode === 'podium' || view.mode === 'flyover') return;
    const tags = [];
    for (const k of frame.karts) {
      if (k.bot || k.idx === view.kartIdx || k.out || k.ghostT > 0 || k.respawnT > 0) continue;
      const p = project(n, k.x, k.y, k.z + 42);
      if (!p.visible || p.dist < 60 || p.dist > 560) continue;
      const o = Math.round(clampTo(p.sy + 10, view.y, view.y + view.h - 1)) * W + Math.round(p.sx);
      if (tgt.depth[o] <= 1 / p.dist) tags.push({ p, name: String(k.name || '').slice(0, 14) });
    }
    if (!tags.length) return;
    tags.sort((a, b) => a.p.dist - b.p.dist);
    const placed = [];
    ctx.save();
    ctx.beginPath(); ctx.rect(view.x, view.y, view.w, view.h); ctx.clip();
    for (const { p, name } of tags) {
      const w = art.measure(name, { font: 'small', scale: 1 }) + 4, x = Math.round(clampTo(p.sx, view.x + w / 2, view.x + view.w - w / 2)), y = Math.round(p.sy) - 9;
      if (placed.some((q) => Math.abs(q.x - x) < (q.w + w) / 2 && Math.abs(q.y - y) < 10)) continue;
      placed.push({ x, y, w });
      art.text(ctx, name, x, y, { align: 'center', color: '#fff', shadow: '#1a1626', font: 'small' });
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
    render(frame, views, dtSec = 1 / 60) {
      if (!track) return;
      const t0 = performance.now(), dt = Math.min(0.1, Math.max(0, dtSec));
      clock += dt;
      while (cameras.length < views.length) cameras.push(createCamera());
      cameras.length = views.length; seen.length = views.length;
      fx.setCameras(calm ? [] : views.map((v, i) => ({ idx: v.kartIdx, camera: cameras[i] }))); // agli effetti servono solo per le scosse
      painter.advance(frame.karts, dt);
      fx.update(frame, dt);
      if (views.some((v) => v.mode === 'podium')) fx.confetti(spot.x, spot.y, dt);
      parts.update(dt);
      baked.pal.animate(clock);
      tgt.depth.fill(0);
      views.forEach((v, i) => drawView(frame, v, i, dt, clock));
      for (const v of views) ctx.putImageData(img, 0, 0, v.x, v.y, v.w, v.h);
      views.forEach((v, i) => nameTags(frame, v, i));
      stats.ms = performance.now() - t0; stats.avg += (stats.ms - stats.avg) * 0.05; stats.particles = parts.live;
    },
    handleEvents(events) { if (track && events?.length) fx.handle(events); },
    project,
    /** Meno movimento: niente scosse della visuale né lampi a tutto schermo. */
    setCalm(on) { calm = !!on; },
    /** Prepara gli sprite dei kart ({char, body, color}) durante il caricamento. */
    warm: (players) => painter.warm(players),
    stats,
  };
}
export { fogLevel, SURF };
