// Sintesi dei brani: canali monofonici come in un vecchio chip, ognuno un oscillatore che resta acceso
// e del quale si programmano altezza e inviluppo. Niente nodi per nota: poca spesa e nessuno scatto.
import { renderSound } from './dsp.js';
import { DRUMS } from './drums.js';

const waveCache = new WeakMap();
const HARM = 40;

function harmonics(name) {
  const re = new Float32Array(HARM), im = new Float32Array(HARM);
  const pulse = (duty, roll = 0) => {
    for (let n = 1; n < HARM; n++) {
      const k = 1 / (1 + (n * roll) ** 2);
      re[n] = (Math.sin(2 * Math.PI * n * duty) * k) / n;
      im[n] = ((1 - Math.cos(2 * Math.PI * n * duty)) * k) / n;
    }
  };
  if (name === 'p12') pulse(0.125);
  else if (name === 'p25') pulse(0.25);
  else if (name === 'p50') pulse(0.5);
  else if (name === 'p50soft') pulse(0.5, 0.35);
  else if (name === 'p25soft') pulse(0.25, 0.22);
  else if (name === 'saw') for (let n = 1; n < HARM; n++) im[n] = 1 / n;
  else if (name === 'sawsoft') for (let n = 1; n < HARM; n++) im[n] = 1 / (n * (1 + (n * 0.15) ** 2));
  // Triangolare a gradini: le armoniche alte la fanno sentire anche dalle casse di un portatile.
  else if (name === 'tri') for (let n = 1; n < HARM; n += 2) im[n] = ((n % 4 === 1 ? 1 : -1) / (n * n)) + (n > 1 ? 0.05 / n : 0);
  else if (name === 'glass') { im[1] = 1; im[2] = 0.12; im[3] = 0.3; im[5] = 0.12; im[7] = 0.1; }
  else if (name === 'hollow') { im[1] = 1; im[3] = 0.42; im[5] = 0.1; im[6] = 0.06; im[7] = 0.08; }
  return { re, im };
}
export function getWave(ctx, name) {
  let m = waveCache.get(ctx);
  if (!m) waveCache.set(ctx, (m = {}));
  if (!m[name]) { const h = harmonics(name); m[name] = ctx.createPeriodicWave(h.re, h.im); }
  return m[name];
}

// a attacco, d decadimento verso s (livello tenuto), r rilascio, gate = frazione della nota suonata, vib = [semitoni, Hz]
export const INSTRUMENTS = {
  pulse25: { w: 'p25', a: 0.004, d: 0.12, s: 0.62, r: 0.03, gate: 0.92, vib: [0.22, 5.6], g: 0.9 },
  pulse12: { w: 'p12', a: 0.004, d: 0.14, s: 0.6, r: 0.03, gate: 0.9, vib: [0.18, 5.2], g: 1 },
  pulse50: { w: 'p50', a: 0.004, d: 0.1, s: 0.55, r: 0.03, gate: 0.88, vib: [0.18, 5.4], g: 0.8 },
  lead50: { w: 'p50', a: 0.003, d: 0.09, s: 0.72, r: 0.02, gate: 0.94, vib: [0.35, 6.4], g: 0.85 },
  synth: { w: 'sawsoft', a: 0.01, d: 0.2, s: 0.7, r: 0.05, gate: 0.97, vib: [0.25, 5], g: 1.05 },
  brass: { w: 'p25soft', a: 0.014, d: 0.08, s: 0.75, r: 0.03, gate: 0.88, vib: [0.2, 5.4], g: 1.1 },
  soft: { w: 'p50soft', a: 0.008, d: 0.25, s: 0.5, r: 0.05, gate: 0.94, vib: [0.2, 4.8], g: 1.25 },
  hollow: { w: 'hollow', a: 0.02, d: 0.2, s: 0.8, r: 0.05, gate: 0.97, vib: [0.45, 5.8], g: 1.1 },
  glass: { w: 'glass', a: 0.003, d: 0.45, s: 0.25, r: 0.06, gate: 0.99, vib: [0.12, 4.6], g: 1.35 },
  marimba: { w: 'hollow', a: 0.002, d: 0.22, s: 0.14, r: 0.04, gate: 0.95, g: 1.5 },
  bell: { w: 'glass', a: 0.002, d: 0.2, s: 0.1, r: 0.03, gate: 0.98, g: 1.5 },
  pluck: { w: 'p25', a: 0.002, d: 0.09, s: 0.12, r: 0.02, gate: 0.9, g: 1 },
  organ: { w: 'p50soft', a: 0.006, d: 0.1, s: 0.7, r: 0.03, gate: 0.8, g: 1 },
  pad: { w: 'sawsoft', a: 0.05, d: 0.3, s: 0.75, r: 0.08, gate: 0.98, g: 0.8 },
  saw: { w: 'saw', a: 0.003, d: 0.07, s: 0.6, r: 0.02, gate: 0.75, g: 0.6 },
  triangle: { w: 'tri', a: 0.003, d: 0.2, s: 0.8, r: 0.02, gate: 0.95, g: 1.1 },
  pulseBass: { w: 'p25soft', a: 0.003, d: 0.12, s: 0.6, r: 0.02, gate: 0.85, g: 1 },
};
const CHANNELS = {
  lead: { vol: 0.2, pan: 0, echo: 1, def: 'pulse25' }, counter: { vol: 0.09, pan: -0.3, echo: 0.6, def: 'pulse12' },
  arp: { vol: 0.075, pan: 0.35, echo: 0.5, def: 'pluck' }, comp0: { vol: 0.05, pan: -0.45, echo: 0.2, def: 'organ' },
  comp1: { vol: 0.05, pan: 0.15, echo: 0.2, def: 'organ' }, comp2: { vol: 0.05, pan: 0.5, echo: 0.2, def: 'organ' },
  bass: { vol: 0.27, pan: 0, echo: 0, def: 'triangle' },
};
const DRUM_VOL = 0.42;

const hz = (m) => 440 * 2 ** ((m - 69) / 12);

export function panner(ctx, pan) {
  if (!ctx.createStereoPanner) return ctx.createGain(); // vecchi Safari: resta al centro
  const p = ctx.createStereoPanner();
  p.pan.value = pan;
  return p;
}

const drumCache = new WeakMap();
function drumBuffer(ctx, name) {
  let m = drumCache.get(ctx);
  if (!m) drumCache.set(ctx, (m = {}));
  return (m[name] ||= toBuffer(ctx, renderSound(DRUMS[name], ctx.sampleRate)));
}
export function toBuffer(ctx, data) {
  const b = ctx.createBuffer(1, data.length, ctx.sampleRate);
  b.getChannelData(0).set(data);
  return b;
}

/** Suona una sequenza compilata su `out`. `advance(finoA)` programma gli eventi in anticipo; la chiama il sequencer o la prova. */
export class ScorePlayer {
  constructor(ctx, out, score, { at, loop = true }) {
    this.ctx = ctx; this.score = score; this.t0 = at; this.loop = loop;
    this.i = 0; this.base = at; this.stopped = false;
    this.bus = ctx.createGain();
    this.bus.gain.value = score.gain;
    this.bus.connect(out);
    this.nodes = [];
    this.#echo();
    this.ch = {};
    for (const name of Object.keys(CHANNELS)) {
      if (score.events.some((e) => e.ch === name)) this.ch[name] = this.#channel(name);
    }
    this.drums = ctx.createGain();
    this.drums.gain.value = DRUM_VOL;
    this.drums.connect(this.bus);
  }

  get end() { return this.loop ? Infinity : this.t0 + this.score.dur; }

  #echo() {
    const { ctx, score } = this;
    this.send = ctx.createGain();
    this.send.gain.value = score.echo;
    const mk = (time, pan) => {
      const d = ctx.createDelay(1.5), p = panner(ctx, pan);
      d.delayTime.value = Math.min(1.4, time);
      d.connect(p); p.connect(this.bus);
      return d;
    };
    // Eco a ping-pong: croma puntata a sinistra, poi a destra con ritorno smorzato.
    const l = mk(score.beat * 0.75, -0.6), r = mk(score.beat * 0.75, 0.6);
    const lp = ctx.createBiquadFilter(), fb = ctx.createGain();
    lp.type = 'lowpass'; lp.frequency.value = 2600; fb.gain.value = 0.38;
    this.send.connect(lp); lp.connect(l); l.connect(r); r.connect(fb); fb.connect(lp);
  }

  #channel(name) {
    const { ctx } = this, c = CHANNELS[name];
    const inst = INSTRUMENTS[this.score.inst[name.replace(/\d$/, '')] || c.def];
    const osc = ctx.createOscillator(), env = ctx.createGain(), pan = panner(ctx, c.pan);
    osc.setPeriodicWave(getWave(ctx, inst.w));
    env.gain.value = 0;
    osc.connect(env); env.connect(pan); pan.connect(this.bus);
    if (c.echo) { const s = ctx.createGain(); s.gain.value = c.echo; env.connect(s); s.connect(this.send); }
    osc.start(this.t0);
    this.nodes.push(osc);
    let vib = null;
    if (inst.vib) {
      const lfo = ctx.createOscillator();
      vib = ctx.createGain();
      lfo.frequency.value = inst.vib[1]; vib.gain.value = 0;
      lfo.connect(vib); vib.connect(osc.detune); lfo.start(this.t0);
      this.nodes.push(lfo);
    }
    return { osc, env, vib, inst, vol: c.vol * inst.g };
  }

  #note(c, t, e) {
    const { a, d, s, r, gate, vib } = c.inst, g = c.env.gain, peak = c.vol * e.v;
    const off = t + Math.max(0.03, e.d * gate - 0.002);       // istante di silenzio, sempre prima della nota dopo
    const rel = Math.max(t + a + 0.004, off - r);
    c.osc.frequency.setValueAtTime(hz(e.m), t);
    g.setValueAtTime(0, t);
    g.linearRampToValueAtTime(peak, t + a);
    const dEnd = t + a + d, sus = peak * s;
    if (dEnd < rel) { g.linearRampToValueAtTime(sus, dEnd); g.setValueAtTime(sus, rel); }
    else g.linearRampToValueAtTime(peak + ((sus - peak) * (rel - t - a)) / d, rel);
    g.linearRampToValueAtTime(0, off);
    if (c.vib) {
      const v = c.vib.gain;
      v.setValueAtTime(0, t);
      if (e.d > 0.32) { v.setValueAtTime(0, t + 0.16); v.linearRampToValueAtTime(vib[0] * 100, t + 0.34); }
    }
  }

  #drum(t, e) {
    const src = this.ctx.createBufferSource(), g = this.ctx.createGain();
    src.buffer = drumBuffer(this.ctx, e.n);
    g.gain.value = e.v;
    src.connect(g); g.connect(this.drums);
    src.start(t);
    src.onended = () => g.disconnect();
  }

  /** Programma tutto ciò che cade prima di `until`. Ciò che è già nel passato (scheda rallentata) si salta senza accavallarlo. */
  advance(until, now = -Infinity) {
    if (this.stopped) return;
    const { events, dur } = this.score;
    for (;;) {
      if (this.i >= events.length) {
        if (!this.loop) return;
        this.i = 0; this.base += dur;
        if (this.base + dur < now) this.base += Math.floor((now - this.base) / dur) * dur;
      }
      const e = events[this.i], t = this.base + e.t;
      if (t >= until) return;
      this.i++;
      if (t < now) continue;
      if (e.ch === 'drum') this.#drum(t, e);
      else this.#note(this.ch[e.ch], t, e);
    }
  }

  stop(fade = 0.12) {
    if (this.stopped) return;
    this.stopped = true;
    const t = this.ctx.currentTime, g = this.bus.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(0, t + fade);
    for (const n of this.nodes) n.stop(t + fade + 0.05);
    const last = this.nodes[0];
    if (last) last.onended = () => this.bus.disconnect();
  }
}

/** Uscita comune: musica ed effetti → compressore → limitatore morbido → casse. */
export function createMaster(ctx) {
  const music = ctx.createGain(), sfx = ctx.createGain(), comp = ctx.createDynamicsCompressor(), clip = ctx.createWaveShaper(), out = ctx.createGain();
  comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.16;
  // Il compressore recupera volume da solo: la curva morbida garantisce che il picco non superi mai 0,97.
  const N = 2049, curve = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const x = (i / (N - 1)) * 2 - 1, a = Math.abs(x);
    curve[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.27 * Math.tanh((a - 0.7) / 0.27));
  }
  clip.curve = curve;
  music.connect(comp); sfx.connect(comp); comp.connect(clip); clip.connect(out); out.connect(ctx.destination);
  return { music, sfx, out };
}
