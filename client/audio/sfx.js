// Esecuzione degli effetti: memoria dei suoni resi, limite di voci, intervalli minimi, volume e lato.
import { SFX, SFX_ALIAS } from './sfx-defs.js';
import { renderSound } from './dsp.js';
import { panner, toBuffer } from './synth.js';

export const MAX_VOICES = 22;

export class SfxPlayer {
  constructor(ctx, out) {
    this.ctx = ctx; this.out = out;
    this.buffers = new Map();
    this.last = new Map();
    this.voices = [];
    this.#warm(Object.keys(SFX));
  }

  /** Rende i suoni un po' per volta, così il primo colpo della gara non costa un fotogramma. */
  #warm(names) {
    const next = () => {
      const name = names.shift();
      if (!name || this.dead) return;
      this.buffer(name);
      this.timer = setTimeout(next, 12);
    };
    this.timer = setTimeout(next, 60);
  }

  buffer(name) {
    let b = this.buffers.get(name);
    if (!b) this.buffers.set(name, (b = toBuffer(this.ctx, renderSound(SFX[name], this.ctx.sampleRate))));
    return b;
  }

  play(rawName, { vol = 1, pan = 0, rate = 1, when = 0 } = {}) {
    const name = SFX[rawName] ? rawName : SFX_ALIAS[rawName];
    if (!name || !(vol > 0.015)) return false;
    const { ctx } = this, def = SFX[name], now = ctx.currentTime, t = now + when, level = vol * def.g;
    const last = this.last.get(name);
    // Stesso suono troppo ravvicinato: passa solo se è nettamente più forte (è quello vicino al giocatore).
    if (last && t - last.t < (def.gap ?? 0.03) && level < last.level * 1.5) return false;
    if (this.voices.length >= MAX_VOICES) {
      const quiet = this.voices.reduce((a, b) => (b.level < a.level ? b : a));
      if (quiet.level > level) return false;
      this.#kill(quiet, now);
    }
    this.last.set(name, { t, level });
    const src = ctx.createBufferSource(), g = ctx.createGain(), p = panner(ctx, Math.max(-1, Math.min(1, pan)));
    src.buffer = this.buffer(name);
    src.playbackRate.value = rate;
    g.gain.value = level * 0.6;
    src.connect(g); g.connect(p); p.connect(this.out);
    const voice = { src, g, level };
    src.onended = () => {
      p.disconnect();
      const i = this.voices.indexOf(voice);
      if (i >= 0) this.voices.splice(i, 1);
    };
    this.voices.push(voice);
    src.start(t);
    return true;
  }

  #kill(voice, now) {
    voice.g.gain.setValueAtTime(voice.g.gain.value, now);
    voice.g.gain.linearRampToValueAtTime(0, now + 0.015);
    voice.src.stop(now + 0.02);
    this.voices.splice(this.voices.indexOf(voice), 1);
  }

  destroy() { this.dead = true; clearTimeout(this.timer); }
}
