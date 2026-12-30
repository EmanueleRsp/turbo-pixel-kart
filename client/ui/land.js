// Una terra del Grande Giro: si guida libera, ci si ferma davanti a un portale e lui porta via, alla prova o in un'altra terra. Contratto: docs/CONTRATTI.md, sezione 15.
import { MODE, TICK } from '/shared/constants.js';
import { hush, toyFlight } from '/shared/sim/rules/roam.js';
import { getTrack, trackPreview } from '/shared/track/index.js';
import { LAND_DEFS } from '/shared/track/defs/lands.js';
import { createLocalSession } from '../game/local-session.js';
import { DOOR_COLORS, landName } from '../game/land-guide.js';
import { C, W, H, rect, chip, board, kerb, ease } from './kit.js';
import { createLandHud } from './land-hud.js';
import { createLandMenu } from './land-menu.js';
import { themeOf } from './track-art.js';

const OUT_S = 0.45;                  // il cerchio che si chiude
const PULL_S = 0.62, PULL_IRIS = 0.42;   // il risucchio, e quando comincia a chiudersi il cerchio
const TURNS = 2, SMALL = 0.06, BACK = 1.9;   // giravolte; quanto si rimpicciolisce; oltre quest'angolo il portale è alle spalle e la visuale stacca
const GLOW = { todo: 0.42, part: 0.28, done: 0.2 };
/** Per tipo di varco: centro e raggio dell'anello, e a che altezza si viene tirati dentro. */
const MOUTH = { pista: { z: 50, r: 50, to: 32 }, porta: { z: 58, r: 60, to: 36 }, rivale: { z: 46, r: 44, to: 12 }, cristalli: { z: 48, r: 48, to: 32 }, gemma: { z: 62, r: 30, to: 52 }, finale: { z: 48, r: 46, to: 24 } };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Colore '#rrggbb' in ABGR, attenuato: per aloni e chiazze di luce. */
const light = (hex, k) => { const n = parseInt(hex.slice(1), 16), c = (s) => Math.round(((n >> s) & 255) * k); return ((255 << 24) | (c(0) << 16) | (c(8) << 8) | c(16)) >>> 0; };

/**
 * params di `enter`: {
 *   land, at?: {x, y, ang},                         terra e punto da cui si riparte
 *   rider: { id, name, char, body, …aspetto }       chi guida
 *   guide: () => createGuide(…)                     si richiama a ogni ingresso e quando cambia qualcosa
 *   start(id), remember({land, x, y, ang}), setCc(cc), change(), exit()     `change`: cambiare pilota e kart
 * }
 */
export function createLandScreen(app) {
  const { art, input, audio, renderer } = app;
  const hud = createLandHud(app), menu = createLandMenu(app);
  let job = null, session = null, track = null, guide = null, state = 'load', t = 0, token = 0, land = '', leaving = null, gates = [], gone = [], shown = '', spin = [];

  /** In una terra c'è un kart solo: il varco che ha vicino, o null. */
  const near = () => gates[session.race.rule.near[0]] ?? null;
  /** Che cosa fa il varco vicino: quanto è pieno l'anello, e se è spento finché non ci si allontana. */
  const pull = () => { const { ring: [k], near: [i], spent: [spent] } = session.race.rule; return { k, spent: i >= 0 && spent[i] }; };

  /** Ciò che si disegna di ogni varco, ricavato una volta dalla guida: cambia solo quando cambia lei. */
  function readGuide() {
    guide = job.guide();
    gates = track.gates.map((g) => {
      const at = { x: g.x, y: g.y, ang: g.ang, r: g.r, stand: g.stand };
      if (g.to) { const d = guide.door(g.to); return { ...at, door: d, name: d.title, open: d.open, color: d.color, spec: { kind: 'porta', id: g.to, color: d.color, open: d.open } }; }
      const s = guide.gate(g), [first] = s.events, color = g.kind === 'pista' ? themeOf(g.track).accent : first.color;
      return { ...at, gate: s, name: first.title, open: s.open, state: s.state, won: s.won, color, events: s.events,
        spec: { kind: g.kind, id: g.id, theme: g.track, color, open: s.open, state: s.state, won: s.won, keys: guide.keys, shape: g.track && trackPreview(g.track).pts } };
    });
  }

  async function load(at) {
    const my = ++token;
    state = 'load'; t = 0;
    await app.nextFrame(); await app.nextFrame();
    if (my !== token) return;
    const t0 = performance.now();
    try {
      track = getTrack(land);
      readGuide();
      const shut = gates.flatMap((g, i) => (g.open ? [] : [i]));      // un varco chiuso non tira
      const config = { trackId: land, mode: MODE.ROAM, items: false, cc: 100, seed: 1, rules: { roam: { land, at: at && { x: at.x, y: at.y, ang: at.ang }, shut } }, players: [job.rider] };
      session?.destroy();
      session = createLocalSession(config, [0]);
      spin = gates.map(() => 0);
      await renderer.loadTrack(track, art);
      if (my !== token) return;
      renderer.warm?.([job.rider]); await app.nextFrame();
      for (const g of gates) { if (my !== token) return; art.gate(g.spec); await app.nextFrame(); }   // il primo portale incontrato non deve far perdere fotogrammi
      for (const kind of new Set(track.toys.map((o) => o.kind))) art.scenery(kind);
    } catch (e) {
      console.error('Mondo non avviato:', e);
      if (my === token) { app.toast('Impossibile caricare questo mondo'); job.exit(); }
      return;
    }
    const wait = 700 - (performance.now() - t0);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    if (my !== token) return;
    hud.reset(track, guide, land, { first: shown !== land });
    shown = land;
    input.flush();
    state = 'run'; t = 0; leaving = null;
    input.setTouchGame(true);
    audio.music(land);
    session.update(performance.now());
    if (document.hidden) openMenu();
  }

  /** Posto da ricordare: davanti a un varco, o dove si è adesso se ci si sta in piedi. */
  const here = () => { const k = session.race.karts[0]; return { land, x: Math.round(k.x), y: Math.round(k.y), ang: k.ang }; };

  /** Via attraverso `gate`, che tira dentro il kart, o senza, dalla pausa; poi `go`. */
  function leaveBy(gate, color, go) {
    leaving = { t: 0, color, go, gate, pulled: null, eye: null, wait: 0 };
    if (!gate || app.save.options.calm) { audio.sfx('menuOk'); return; }
    const { x, y, z, ang } = session.race.karts[0], d = Math.hypot(x - gate.x, y - gate.y);
    // Si guarda il portale, da qualunque lato si arrivi; da dentro la bocca il verso non conta più e si guarda dritto oltre.
    const look = d > 24 ? Math.atan2(gate.y - y, gate.x - x) : gate.ang + Math.PI;
    leaving.pulled = { x, y, z, ang, look };
    leaving.eye = { x, y, z, ang: look, cut: Math.abs(wrap(look - ang)) > BACK };
    leaving.wait = PULL_IRIS; audio.stopEngines(); audio.sfx('risucchio');
  }

  /** Il kart risucchiato nel fotogramma: a spirale verso il centro del varco, girando e rimpicciolendo. */
  function suck(frame) {
    const { gate, pulled: o, eye, t: at } = leaving, p = Math.min(1, at / PULL_S), e = p * p, to = MOUTH[gate.spec.kind];
    const c = Math.cos(o.look), s = Math.sin(o.look), swing = Math.sin(p * Math.PI) * 13, go = 0.25 * e;
    const x = o.x + (gate.x - c * 14 - o.x) * e - s * swing, y = o.y + (gate.y - s * 14 - o.y) * e + c * swing;
    Object.assign(frame.karts[0], { x, y, z: o.z + (to.to - o.z) * e + Math.sin(p * Math.PI) * 9, ang: o.ang + p ** 1.6 * TURNS * Math.PI * 2, size: 1 - (1 - SMALL) * p ** 2.2, speed: 0, steer: 0, drift: 0, boostT: 0, onGround: false });
    eye.x = o.x + (gate.x - o.x) * go; eye.y = o.y + (gate.y - o.y) * go; eye.z = 0;
  }

  function start(id, gate) {
    if (leaving) return;
    menu.hide(); session.setPaused(false);
    input.setTouchGame(false);
    // Chi parte dal menu si ritrova poi davanti al portale di quella prova, se è in questa terra.
    const from = gate ?? gates.find((g) => g.events?.some((e) => e.id === id));
    if (from) job.remember({ land, ...from.stand }); else job.remember(here());
    leaveBy(gate, from?.color ?? C.yellow, () => job.start(id));
  }
  function travel(to, gate) {
    if (leaving) return;
    const back = track.id;
    input.setTouchGame(false);
    leaveBy(gate, DOOR_COLORS[to], () => {
      land = to;
      const door = LAND_DEFS[to].doors.find((d) => d.to === back), [x, y, ang] = door?.at ?? LAND_DEFS[to].spawn, step = door ? 92 : 0;
      const at = { land: to, x: x + Math.cos(ang) * step, y: y + Math.sin(ang) * step, ang };
      job.remember(at);
      audio.stopEngines(); audio.music(null);
      load(at);
    });
  }

  /** Anello pieno o tasto davanti a un varco: si parte, si sceglie, oppure si dice perché è chiuso. */
  function enterGate(g) {
    if (leaving || menu.open) return;
    if (!g.open) { hud.refuse(); audio.sfx('menuBack'); } else if (g.door) travel(g.door.id, g);
    else if (g.gate.best) start(g.gate.best.id, g);
    else openMenu({ gate: g });
  }

  function openMenu({ gate = null } = {}) {
    if (state !== 'run' || leaving) return;
    menu.show({ guide, land, gate });
    session.setPaused(true); input.setTouchGame(false);
    audio.stopEngines(); audio.sfx('pausa');
  }
  /** Si torna a guidare. Il varco lì davanti resta spento: chi si è fermato per la pausa non deve ritrovarsi preso mentre riparte. */
  function closeMenu() { hush(session.race); gone = input.missing; menu.hide(); session.setPaused(false); input.flush(); input.setTouchGame(true); }

  function act(a) {
    if (!a) return;
    if (a.type === 'resume') closeMenu();
    else if (a.type === 'start') start(a.id, menu.gate);
    else if (a.type === 'cc') { job.setCc(a.id); readGuide(); menu.refresh(guide); hud.guide = guide; }
    else if (a.type === 'quit' || a.type === 'rider') { job.remember(here()); job[a.type === 'quit' ? 'exit' : 'change'](); }
  }

  /** Portali, porte e cose da travolgere come cartelloni per il renderer. */
  function props(time, dt) {
    const out = [], sunk = Math.min(1, (leaving?.t ?? 0) / PULL_S);
    gates.forEach((g, i) => {
      // Mentre l'anello si carica il vortice accelera e la luce cresce, a scatti: ogni colore di luce è uno sprite tenuto da parte.
      const pulling = !!leaving?.pulled && g === leaving.gate, ring = pulling ? 1 : g === near() ? pull().k : 0, k = (GLOW[g.state] ?? GLOW.todo) * (1 + Math.round(ring * 4) * 0.22), m = MOUTH[g.spec.kind];
      spin[i] += dt * (pulling ? 5 : ring * 2.5);
      // Il vortice di un portale già fatto sta fermo finché non lo si carica.
      out.push({ sp: art.gate(g.spec, (g.state === 'done' ? 0 : time) + spin[i]), x: g.x, y: g.y, ...(g.open && { pool: light(g.color, Math.min(0.9, k * 0.5)), poolR: 78, glow: light(g.color, Math.min(1, k)), glowZ: 50, glowR: 2.6 }),
        ...(ring > 0.04 && sunk < 0.9 && { ring: { k: ring, z: m.z + (m.to + 8 - m.z) * sunk, r: m.r * (pulling ? 1 - sunk * 0.85 : 1), color: light(g.color, 1) } }) });
    });
    const { rule, tick } = session.race;
    track.toys.forEach((o, i) => {
      const f = rule.toys[i], p = f ? toyFlight(o, f, (tick - f.t) / TICK) : o;
      if (p) out.push({ sp: art.scenery(o.kind), x: p.x, y: p.y, z: p.z ?? 0, scale: o.scale * (p.scale ?? 1), shadow: o.r * (p.scale ?? 1) });
    });
    return out;
  }

  return {
    get session() { return session; }, get state() { return state; }, get land() { return land; }, get gates() { return gates; }, get leaving() { return leaving; }, get menu() { return menu; },
    enter(params) {
      job = params; land = params.land; leaving = null; gone = input.missing;
      menu.hide(); audio.music(null);
      load(params.at);
    },
    leave() { token++; input.setTouchGame(false); audio.stopEngines(); session?.destroy(); session = null; state = 'load'; },
    onBlur() { openMenu(); },

    update(dt) {
      t += dt;
      if (state === 'load') return;
      if (menu.open) { act(menu.update(dt)); return; }
      if (leaving) {
        leaving.t += dt;
        if (leaving.t > leaving.wait + OUT_S) { const { go } = leaving; state = 'load'; t = 0; go(); }
        return;
      }
      const m = input.menu(), lost = input.missing.some((n) => !gone.includes(n));
      gone = input.missing;
      if (m.pause || lost) { openMenu(); return; }
      session.setInput(0, input.read(0, { flick: false }));
      session.update(performance.now());
      const events = session.drainEvents(), frame = session.frame();
      renderer.handleEvents(events);
      audio.handleEvents(events, session, frame);
      audio.updateEngines(frame, [0]);
      for (const e of events) {
        const base = e.type === 'portal' ? 0 : e.type === 'door' ? track.portals.length : -1;
        if (base >= 0) enterGate(gates[base + e.n]);
      }
    },

    draw(ctx, dt) {
      if (state === 'load' || !session) return drawLoading(ctx);
      const frame = session.frame(), still = menu.open || leaving, time = performance.now() / 1000;
      frame.props = props(time, still && !leaving ? 0 : dt);
      if (leaving?.pulled) suck(frame);
      renderer.render(frame, [{ kartIdx: 0, x: 0, y: 0, w: W, h: H, mode: 'chase', ...(leaving?.eye && { eye: leaving.eye }) }], still && !leaving ? 0 : dt);
      if (leaving?.eye) leaving.eye.cut = false;
      if (!still) hud.draw(ctx, { frame, gates, mine: near(), pull: pull(), time, dt, land });
      if (!still && input.device === 'touch') { app.touch.draw(session.race.karts[0]); if (near()) app.touch.mark('item', Math.floor(time * 3) % 2 === 0); }
      if (menu.open) menu.draw(ctx);
      if (leaving) drawLeaving(ctx);
    },
  };

  /** Cerchio che si chiude col colore del portale: attorno alla sua bocca, se è in vista; se no a metà schermo. */
  function drawLeaving(ctx) {
    const k = ease.out((leaving.t - leaving.wait) / OUT_S);
    if (k <= 0) return;
    let cx = W / 2, cy = H / 2 - 10;
    if (leaving.gate) {
      const g = leaving.gate, p = renderer.project(0, g.x, g.y, MOUTH[g.spec.kind].to + 6);
      if (leaving.pulled ? p.dist > 8 : p.visible) { cx = Math.round(Math.max(40, Math.min(W - 40, p.sx))); cy = Math.round(Math.max(30, Math.min(H - 30, p.sy))); }
    }
    const r = Math.round(Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy)) * (1 - k));
    for (let y = 0; y < H; y += 2) {
      const d = Math.abs(y - cy), hw = d < r ? Math.sqrt(r * r - d * d) : 0, ring = d < r + 10 ? Math.sqrt((r + 10) ** 2 - d * d) : 0;
      rect(ctx, 0, y, cx - ring, 2, C.ink); rect(ctx, cx + ring, y, W - cx - ring, 2, C.ink);
      rect(ctx, cx - ring, y, ring - hw, 2, leaving.color); rect(ctx, cx + hw, y, ring - hw, 2, leaving.color);
    }
  }

  function drawLoading(ctx) {
    const inn = ease.out(t / 0.3), accent = DOOR_COLORS[land] ?? C.yellow, name = land ? landName(land) : '';
    rect(ctx, 0, 0, W, H, C.ink);
    if (!name) return;
    board(ctx, 0, 92, Math.round(W * inn), 76, { alpha: 1 });
    kerb(ctx, 0, 86, W, 6, t * 50, accent, C.ink); kerb(ctx, 0, 168, W, 6, -t * 50, accent, C.ink);
    art.text(ctx, 'Avventura', W / 2, 104, { color: accent, shadow: null, align: 'center', font: 'small' });
    art.text(ctx, name, W / 2, 122, { color: C.white, shadow: C.plum, align: 'center', font: 'big', scale: 2 });
    const n = Math.floor(t * 6) % 4;
    for (let i = 0; i < 3; i++) chip(ctx, W / 2 - 17 + i * 13, 200 - (n === i ? 3 : 0), 8, 8, n === i ? accent : C.violet, 2);
  }
}
