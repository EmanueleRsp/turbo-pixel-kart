// Previsione del proprio kart: lo stesso stepKart del server, subito, coi comandi appena dati. Quando arriva lo stato vero
// di un tick passato si riparte da lì e si rieseguono i comandi successivi; ciò che cambia a video si riassorbe piano.
import { NO_INPUT, PHASE } from '/shared/constants.js';
import { angleDiff, lerp, lerpAngle, wrapAngle } from '/shared/math.js';
import { wireInput } from '/shared/net/protocol.js';
import { stepKart } from '/shared/sim/kart.js';
import { driftAside } from '/shared/sim/collisions.js';
import { POW, hasPow } from '/shared/sim/items/power.js';
import { INK_WASH } from '/shared/sim/items/state.js';

const RING = 256;
const SNAP = 130;            // oltre questo scarto (ricomparsa, teletrasporto) non si addolcisce nulla
const DECAY = 11;            // al secondo
const MATCH = 40;            // tick entro cui un evento del server è lo stesso già previsto
// stepKart non li scala: sul server lo fanno gli oggetti.
const ITEM_TIMERS = ['starT', 'bulletT', 'inkT', 'ghostT', 'plantT', 'pepperT', 'crateT', 'shieldT', 'cloudT', 'veilT'];
/** Eventi che nascono in stepKart: per il proprio kart si sentono subito, e quelli uguali del server si scartano. */
const LOCAL = new Set(['hop', 'driftStart', 'driftLevel', 'miniTurbo', 'boost', 'trick', 'land', 'wall', 'fall', 'respawn', 'glideStart', 'glideEnd']);

const keyOf = (e) => (e.type === 'boost' ? `boost:${e.kind}` : e.type);

/** `near(i, tick)`: dov'è un altro kart in quel tick, per scostarsene come fa il server quando ci si attraversa. */
export function createPredictor(race, idx, { step = stepKart, near = null } = {}) {
  const kart = race.karts[idx];
  const hist = Array.from({ length: RING }, () => ({ tick: -1, packed: [0, 0], input: NO_INPUT, x: 0, y: 0, z: 0, ang: 0 }));
  const prev = { x: kart.x, y: kart.y, z: kart.z, ang: kart.ang };
  const err = { x: 0, y: 0, z: 0, ang: 0 };
  const heard = [];           // eventi già previsti: {key, tick}
  let tick = null, goAt = Infinity;
  const stats = { n: 0, sum: 0, max: 0, last: 0, over2: 0 };

  const remember = () => { prev.x = kart.x; prev.y = kart.y; prev.z = kart.z; prev.ang = kart.ang; };

  function run(t, input) {
    race.tick = t;
    if (t >= goAt) {
      const before = {};
      for (const f of ITEM_TIMERS) before[f] = kart[f];
      step(race, kart, input);
      if (near) driftAside(race, kart, (o) => near(o.idx, t));
      for (const f of ITEM_TIMERS) if (before[f] > 0 && kart[f] === before[f] && !(f === 'shieldT' && hasPow(kart, POW.scudo))) kart[f]--;
      if (kart.inkT > 0 && kart.boostT > 0) kart.inkT = Math.max(0, kart.inkT - INK_WASH); // l'inchiostro potenziato toglie tenuta: deve finire insieme al server
    }
    const h = hist[t & (RING - 1)];
    h.x = kart.x; h.y = kart.y; h.z = kart.z; h.ang = kart.ang;
  }

  return {
    kart, err, stats,
    get tick() { return tick; },
    get active() { return tick !== null; },

    /** Un tick nuovo. Restituisce gli eventi da far sentire subito. */
    advance(input) {
      tick++;
      const w = wireInput(input), h = hist[tick & (RING - 1)];
      h.tick = tick; h.packed = w.packed; h.input = w.input;
      remember();
      race.events = [];
      run(tick, w.input);
      const out = [];
      for (const e of race.events) {
        if (e.k !== idx || !LOCAL.has(e.type)) continue;
        e.tick = tick;
        // Una correzione può far accadere due volte la stessa cosa: la seconda resta muta.
        if (heard.some((o) => o.key === keyOf(e) && !o.used && tick - o.tick < 6)) continue;
        heard.push({ key: keyOf(e), tick, used: false });
        out.push(e);
      }
      while (heard.length && heard[0].tick < tick - 240) heard.shift();
      race.events = [];
      return out;
    },

    /** Stato vero del tick `t`. `go`: primo tick in cui i kart si muovono. */
    reconcile(t, state, go) {
      goAt = go;
      const was = tick === null ? null : { x: kart.x, y: kart.y, z: kart.z, ang: kart.ang };
      const old = hist[t & (RING - 1)];
      if (was && old.tick === t) {
        const d = Math.hypot(old.x - state.x, old.y - state.y);
        stats.n++; stats.sum += d; stats.last = d; stats.max = Math.max(stats.max, d);
        if (d > 2) stats.over2++;
      }
      Object.assign(kart, state);
      if (was === null || t >= tick) { tick = t; remember(); } else {
        const mute = race.events;
        for (let n = t + 1; n <= tick; n++) {
          const h = hist[n & (RING - 1)];
          remember();
          race.events = [];
          run(n, h.tick === n ? h.input : NO_INPUT);
        }
        race.events = mute;
      }
      if (!was) return;
      const dx = was.x - kart.x, dy = was.y - kart.y;
      if (Math.hypot(dx + err.x, dy + err.y) > SNAP) { err.x = err.y = err.z = err.ang = 0; return; }
      err.x += dx; err.y += dy; err.z += was.z - kart.z; err.ang = wrapAngle(err.ang + angleDiff(was.ang, kart.ang));
    },

    /** L'evento del server è già stato sentito? */
    isEcho(e) {
      if (!LOCAL.has(e.type)) return false;
      const key = keyOf(e), h = heard.find((o) => o.key === key && !o.used && Math.abs(o.tick - e.tick) < MATCH);
      if (h) h.used = true;
      return !!h;
    },

    decay(dt) { const f = Math.exp(-DECAY * dt); err.x *= f; err.y *= f; err.z *= f; err.ang *= f; },
    pose(frac, out) {
      const jump = Math.hypot(kart.x - prev.x, kart.y - prev.y) > SNAP;
      out.x = (jump ? kart.x : lerp(prev.x, kart.x, frac)) + err.x;
      out.y = (jump ? kart.y : lerp(prev.y, kart.y, frac)) + err.y;
      out.z = Math.max(0, lerp(prev.z, kart.z, frac) + err.z);
      out.ang = wrapAngle((jump ? kart.ang : lerpAngle(prev.ang, kart.ang, frac)) + err.ang);
    },
    /** Ultimi `n` comandi impacchettati, dal più vecchio. */
    recent(n) {
      const out = [];
      for (let t = tick - n + 1; t <= tick; t++) { const h = hist[((t % RING) + RING) % RING]; if (h.tick === t) out.push(h.packed); }
      return out;
    },
    restart(t) { tick = t; remember(); err.x = err.y = err.z = err.ang = 0; heard.length = 0; },
    stop() { tick = null; err.x = err.y = err.z = err.ang = 0; },
  };
}
