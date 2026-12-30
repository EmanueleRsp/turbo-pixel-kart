// Motori dei kart: suono continuo per i giocatori locali e per i tre avversari più vicini.
import { BASE_SPEED, SURF, PHASE } from '/shared/constants.js';
import { getWave, panner, toBuffer } from './synth.js';
import { spatial } from './spatial.js';
import { Rng } from '/shared/math.js';
import { seenHere } from '../game/veil.js';

export const RIVALS = 3;
const TAU_FAST = 0.035, TAU_SLOW = 0.09;
const ROUGH = { [SURF.OFFROAD]: 1, [SURF.MUD]: 1.1, [SURF.SHALLOW]: 0.8, [SURF.ICE]: 0.25 };

const noiseCache = new WeakMap();
function noiseBuffer(ctx) {
  let b = noiseCache.get(ctx);
  if (!b) {
    const n = Math.round(ctx.sampleRate * 1.7), d = new Float32Array(n), rng = new Rng(99), F = 2000;
    for (let i = 0; i < n; i++) d[i] = rng.next() * 2 - 1;
    // Coda sfumata nella testa: il giro del rumore non si sente.
    for (let i = 0; i < F; i++) { const p = i / F; d[i] = d[i] * Math.sqrt(p) + d[n - F + i] * Math.sqrt(1 - p); }
    noiseCache.set(ctx, (b = toBuffer(ctx, d.slice(0, n - F))));
  }
  return b;
}

/** Stato del motore di un kart → numeri del suono. Puro, provabile in Node. */
export function engineState(k, phase) {
  const r = Math.min(1.9, Math.abs(k.speed || 0) / BASE_SPEED);
  const airborne = k.onGround === false, boost = k.boostT > 0, stalled = k.stallT > 0;
  // Tre marce appena accennate: il tono sale, ricade un poco e riparte.
  const gears = [0, 0.42, 0.8, 2.2];
  let g = 0;
  while (g < 2 && r >= gears[g + 1]) g++;
  const inGear = (r - gears[g]) / (gears[g + 1] - gears[g]);
  let f = 46 + 62 * r + (g === 2 ? 26 * inGear * 1.4 : 13 * inGear);
  if (phase === PHASE.COUNTDOWN) f = 44 + 46 * Math.min(1, (k.startCharge || 0) / 40);
  if (boost) f *= 1.12;
  if (airborne) f *= 1.1;
  if (k.starT > 0) f *= 1.19;
  if (k.shrinkT > 0) f *= 1.5;
  const idle = r < 0.05;
  const load = stalled ? 0.15 : idle ? 0.35 : Math.min(1, 0.55 + 0.35 * r + (boost ? 0.3 : 0));
  const out = k.out || k.respawnT > 0 || k.spinT > 0;
  return {
    f: stalled ? 34 : f, load: out ? 0.25 : load,
    cutoff: 320 + 1500 * r + (boost ? 1200 : 0) + (k.drift ? 250 : 0),
    chug: stalled ? 0.8 : Math.max(0.12, 0.55 - 0.5 * r),
    rough: k.onGround === false ? 0 : (ROUGH[k.surf] || 0) * Math.min(1, r * 1.6),
    skid: k.drift && k.onGround !== false && !(k.bulletT > 0) ? Math.min(1, 0.45 + r * 0.5) : k.spinT > 0 ? 0.5 : 0,
    skidTone: 900 + 260 * (k.driftLv || 0) + 120 * Math.abs(k.steer || 0),
    wind: k.gliding ? 0.9 : k.bulletT > 0 ? 1.2 : boost ? 0.35 : 0,
  };
}

class Motor {
  constructor(ctx, out, full) {
    this.ctx = ctx; this.full = full; this.nodes = [];
    const G = (v = 0) => { const g = ctx.createGain(); g.gain.value = v; return g; };
    this.pan = panner(ctx, 0);
    this.gain = G();
    this.gain.connect(this.pan); this.pan.connect(out);
    this.lp = ctx.createBiquadFilter();
    this.lp.type = 'lowpass'; this.lp.frequency.value = 500; this.lp.Q.value = 1.2;
    this.am = G(0.75);
    this.lp.connect(this.am); this.am.connect(this.gain);
    const osc = (wave, vol) => {
      const o = ctx.createOscillator(), g = G(vol);
      o.setPeriodicWave(getWave(ctx, wave)); o.frequency.value = 50;
      o.connect(g); g.connect(this.lp); o.start(); this.nodes.push(o);
      return o;
    };
    this.o1 = osc('p25', 0.5); this.o2 = osc('p50', 0.4);
    // Lo scoppiettio: un'onda lenta che apre e chiude il volume, alla frequenza dei cilindri.
    this.chug = ctx.createOscillator(); this.chugG = G();
    this.chug.setPeriodicWave(getWave(ctx, 'p50soft'));
    this.chug.connect(this.chugG); this.chugG.connect(this.am.gain); this.chug.start(); this.nodes.push(this.chug);
    if (full) {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer(ctx); src.loop = true; src.start(); this.nodes.push(src);
      const band = (type, f, q) => {
        const b = ctx.createBiquadFilter(), g = G();
        b.type = type; b.frequency.value = f; b.Q.value = q;
        src.connect(b); b.connect(g); g.connect(this.pan);
        return { b, g };
      };
      this.rough = band('bandpass', 260, 0.8);
      this.skid = band('bandpass', 1500, 5);
      this.wind = band('bandpass', 900, 0.7);
      this.squeal = ctx.createOscillator(); this.squealG = G();
      this.squeal.setPeriodicWave(getWave(ctx, 'hollow'));
      this.squeal.connect(this.squealG); this.squealG.connect(this.pan); this.squeal.start(); this.nodes.push(this.squeal);
    }
  }

  set(k, phase, vol, pan) {
    const t = this.ctx.currentTime, s = engineState(k, phase), to = (p, v, tau = TAU_FAST) => p.setTargetAtTime(v, t, tau);
    to(this.o1.frequency, s.f); to(this.o2.frequency, s.f * 0.502);
    to(this.chug.frequency, s.f / 5); to(this.chugG.gain, s.chug * 0.4);
    to(this.lp.frequency, s.cutoff, TAU_SLOW);
    to(this.gain.gain, vol * s.load * (this.full ? 0.2 : 0.15), TAU_SLOW);
    if (this.pan.pan) to(this.pan.pan, pan, TAU_SLOW);
    if (!this.full) return;
    to(this.rough.g.gain, s.rough * 0.42 * vol); to(this.rough.b.frequency, 180 + s.f * 1.6);
    to(this.skid.g.gain, s.skid * 0.2 * vol); to(this.skid.b.frequency, s.skidTone * 1.7);
    // Lo stridio trema un poco, altrimenti è un fischio.
    const wob = 1 + 0.035 * Math.sin(t * 41) + 0.02 * Math.sin(t * 67);
    to(this.squeal.frequency, s.skidTone * wob, 0.02); to(this.squealG.gain, s.skid * 0.028 * vol);
    to(this.wind.g.gain, s.wind * 0.3 * vol, TAU_SLOW); to(this.wind.b.frequency, 700 + s.f * 5);
  }

  mute() {
    const t = this.ctx.currentTime;
    for (const g of [this.gain, this.rough?.g, this.skid?.g, this.wind?.g, this.squealG]) g?.gain.setTargetAtTime(0, t, 0.05);
  }

  destroy() {
    this.mute();
    const t = this.ctx.currentTime + 0.35;
    for (const n of this.nodes) n.stop(t);
    this.nodes[0].onended = () => this.pan.disconnect();
  }
}

export class Motors {
  constructor(ctx, out) { this.ctx = ctx; this.out = out; this.local = new Map(); this.rivals = []; this.lastAt = -1; }

  update(frame, localIdxs, seats = localIdxs) {
    const { karts, phase } = frame;
    this.lastAt = this.ctx.currentTime;
    const ears = localIdxs.map((i) => karts[i]).filter(Boolean), share = 1 / Math.sqrt(Math.max(1, ears.length));
    for (const [i, m] of this.local) if (!localIdxs.includes(i)) { m.destroy(); this.local.delete(i); }
    // In tre e quattro il lato è quello del quadrante: dispari a sinistra, pari a destra.
    localIdxs.forEach((i, n) => {
      if (!karts[i]) return;
      if (!this.local.has(i)) this.local.set(i, new Motor(this.ctx, this.out, true));
      this.local.get(i).set(karts[i], phase, share, ears.length > 1 ? (n % 2 ? 0.4 : -0.4) : 0);
    });
    const near = karts.filter((k) => !localIdxs.includes(k.idx) && !k.out && !k.isGhost && seenHere(karts, seats, k))
      .map((k) => ({ k, s: spatial(k.x, k.y, ears) })).filter((r) => r.s.vol > 0.02)
      .sort((a, b) => b.s.vol - a.s.vol).slice(0, RIVALS);
    // Ogni voce resta sul suo kart finché è tra i vicini: cambiarla di colpo si sentirebbe.
    const wanted = new Map(near.map((r) => [r.k.idx, r]));
    for (const v of this.rivals) if (v.idx >= 0 && !wanted.has(v.idx)) { v.motor.mute(); v.idx = -1; }
    for (const r of near) {
      let v = this.rivals.find((o) => o.idx === r.k.idx) || this.rivals.find((o) => o.idx < 0);
      if (!v) { if (this.rivals.length >= RIVALS) continue; this.rivals.push((v = { motor: new Motor(this.ctx, this.out, false) })); }
      v.idx = r.k.idx;
      v.motor.set(r.k, phase, r.s.vol, r.s.pan);
    }
  }

  /** Se nessuno aggiorna più (pausa, cambio schermata) i motori tacciono da soli. */
  watchdog() {
    if (this.lastAt >= 0 && this.ctx.currentTime - this.lastAt > 0.4) {
      for (const m of this.local.values()) m.mute();
      for (const v of this.rivals) { v.motor.mute(); v.idx = -1; }
      this.lastAt = -1;
    }
  }

  stop() {
    for (const m of this.local.values()) m.destroy();
    for (const v of this.rivals) v.motor.destroy();
    this.local.clear(); this.rivals = []; this.lastAt = -1;
  }
}
