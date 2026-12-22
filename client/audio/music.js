// Regia della musica: brano di base, stella sopra al brano, stacchi che lo abbassano, sequencer con anticipo.
import { SONGS, JINGLES, JINGLE_ALIAS } from './songs/index.js';
import { compileSong } from './compile.js';
import { ScorePlayer } from './synth.js';

const AHEAD = 0.22, TICK_MS = 40, LEAD_IN = 0.06;
const cache = new Map();
/** Spartito compilato, in cache. */
export function scoreOf(key, final = false) {
  const id = key + (final ? '!' : '');
  if (!cache.has(id)) cache.set(id, compileSong(SONGS[key], { final }));
  return cache.get(id);
}
const jingleScores = new Map();
export function jingleScore(name) {
  const key = JINGLES[name] ? name : JINGLE_ALIAS[name];
  if (!key) return null;
  if (!jingleScores.has(key)) jingleScores.set(key, compileSong(JINGLES[key]));
  return jingleScores.get(key);
}

export class Music {
  constructor(ctx, out, onTick) {
    this.ctx = ctx; this.onTick = onTick;
    this.duck = ctx.createGain();       // si abbassa durante gli stacchi
    this.duck.connect(out);
    this.jingleBus = ctx.createGain();
    this.jingleBus.connect(out);
    this.base = null; this.star = false; this.player = null; this.playing = null; this.jingle = null;
    this.timer = setInterval(() => this.tick(), TICK_MS);
  }

  /** key null = silenzio. Richiamarla con lo stesso brano non lo fa ripartire. */
  set(key, final = false) {
    if (key && !SONGS[key]) return;
    this.base = key ? { key, final } : null;
    if (!key || key === 'menu' || key === 'lobby') { this.star = false; this.#endJingle(); }
    this.#sync();
  }
  setStar(on) { if (this.star !== on) { this.star = on; this.#sync(); } }

  #sync() {
    const want = this.star && this.base ? { key: 'stella', final: false } : this.base;
    if (want?.key === this.playing?.key && want?.final === this.playing?.final) return;
    const { currentTime: now } = this.ctx;
    this.player?.stop(want ? 0.09 : 0.35);
    this.player = null; this.playing = want;
    if (!want) return;
    // Durante uno stacco il brano nuovo aspetta che finisca, così entra sul battere e non sotto.
    const at = Math.max(now + LEAD_IN, this.jingle ? this.jingle.end : 0);
    this.player = new ScorePlayer(this.ctx, this.duck, scoreOf(want.key, want.final), { at });
    this.tick();
  }

  playJingle(name) {
    const score = jingleScore(name);
    if (!score || (this.jingle && this.jingle.score === score)) return false;
    this.#endJingle();
    const now = this.ctx.currentTime, at = now + LEAD_IN;
    const player = new ScorePlayer(this.ctx, this.jingleBus, score, { at, loop: false });
    player.advance(Infinity);
    this.jingle = { player, score, end: at + score.dur };
    const g = this.duck.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(0.0001, now + 0.08);
    g.setValueAtTime(0.0001, this.jingle.end - 0.02);
    g.linearRampToValueAtTime(1, this.jingle.end);
    return true;
  }
  #endJingle() {
    if (!this.jingle) return;
    const now = this.ctx.currentTime, g = this.duck.gain;
    this.jingle.player.stop(0.08);
    this.jingle = null;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(1, now + 0.08);
  }

  tick() {
    const now = this.ctx.currentTime;
    this.player?.advance(now + AHEAD, now - 0.01);
    if (this.jingle && now > this.jingle.end + 0.4) { this.jingle.player.stop(0.05); this.jingle = null; }
    this.onTick?.();
  }

  destroy() { clearInterval(this.timer); this.player?.stop(); this.jingle?.player.stop(); }
}
