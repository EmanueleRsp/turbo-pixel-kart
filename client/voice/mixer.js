// Le voci alle casse: volume e lato di ciascuno, e chi sta parlando. Contratto: docs/CONTRATTI.md, sezione 30.
// L'AudioContext è suo e non quello del gioco, che si ferma cambiando scheda. Nasce quando c'è una voce da far sentire e dopo un gesto, se no il browser non lo fa suonare.
const RAMP = 0.06;                          // secondi: niente scatti
const TALK_ON = 0.02, TALK_OFF = 0.01, HOLD_MS = 300, FULL = 0.35;   // picchi: sopra il primo si sta parlando, sotto il secondo si è smesso
const FAINT = 0.02;                         // sotto questo volume non si sente davvero nulla
const LIFT = 2.4;
const FRESH_MS = 30, WAKE_MS = 1000;
const BEND = 0.08, JUMP = 0.04, HUSH = 0.012;   // il doppler: quanto è morbido, che salto di posizione non è un movimento, e in quanto si zittisce per saltare
// La voce di chi è rimpicciolito: quanto più acuta, i pezzi in cui la si taglia, in secondi, e che parte di un pezzo dura il passaggio all'altro.
// Nel passaggio le due copie in parte si cancellano: con pezzi corti e passaggi brevi il volume oscilla di 1 dB, con 0.1 e 0.5 di 3.
const HIGH = 1.5, GRAIN = 0.06, SWAP = 0.2;
const DEAD = 3e-5;                          // un microfono vivo ha sempre un po' di fruscio: sotto questo picco non arriva niente

export function createMixer({ AudioCtx, makeAudio, now }) {
  let ctx = null, master = null, vol = 1, touched = false, own = null, last = -FRESH_MS, woke = 0, talking = [], self = 0;
  const voices = new Map(), spots = new Map();      // id → voce; id → {vol, pan}, anche di chi non si sente ancora

  /** Una voce esce molto più piano della musica: `LIFT` la porta davanti, e ai picchi pensa il limitatore. */
  const loud = () => vol ** 2 * LIFT;
  function build() {
    if (ctx || !touched || !AudioCtx || !(voices.size || own)) return;
    ctx = new AudioCtx({ latencyHint: 'interactive' });
    master = ctx.createGain();
    master.gain.value = loud();
    const limit = ctx.createDynamicsCompressor();   // più voci insieme non devono distorcere
    Object.entries({ threshold: -6, knee: 6, ratio: 12, attack: 0.003, release: 0.1 }).forEach(([k, v]) => { limit[k].value = v; });
    master.connect(limit).connect(ctx.destination);
    for (const v of voices.values()) plug(v);
    if (own) listen(own);
    wake();
  }
  const start = (el) => { el.play()?.catch?.(() => {}); };
  /** Un AudioContext appena nato, o fermato dal sistema, può restare sospeso, e il browser può non voler avviare un <audio>: si insiste finché non suonano. */
  const wake = () => { woke = now(); if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {}); for (const v of voices.values()) if (v.el.paused) start(v.el); };
  function listen(v) {
    v.source = ctx.createMediaStreamSource(v.stream);
    v.meter = ctx.createAnalyser(); v.meter.fftSize = 1024; v.buf = new Float32Array(1024);
    v.source.connect(v.meter);
  }
  function plug(v) {
    listen(v);
    // Via i rimbombi sotto alla voce, poi tutti allo stesso livello: un microfono debole sparirebbe sotto alla musica. Il compressore recupera volume da solo.
    v.low = ctx.createBiquadFilter(); v.low.type = 'highpass'; v.low.frequency.value = 90;
    v.even = ctx.createDynamicsCompressor();
    Object.entries({ threshold: -40, knee: 16, ratio: 2.5, attack: 0.012, release: 0.3 }).forEach(([k, n]) => { v.even[k].value = n; });
    v.dry = ctx.createGain();
    v.gain = ctx.createGain(); v.gain.gain.value = 0;
    v.late = ctx.createDelay(0.5); v.late.delayTime.value = 0;
    v.late.channelCount = 1; v.late.channelCountMode = 'explicit';     // con due canali Chrome sporca di scatti un ritardo che si muove
    v.pan = ctx.createStereoPanner?.() ?? null;     // vecchi Safari: resta al centro
    v.source.connect(v.low).connect(v.even).connect(v.dry).connect(v.late).connect(v.gain);      // il volume dopo il ritardo: chi si zittisce tace subito, e un salto non si sente
    (v.pan ? v.gain.connect(v.pan) : v.gain).connect(master);
    v.set = {};
    place(v);
  }
  /**
   * La voce acuta: un ritardo che cala legge più in fretta, e quindi più in alto. Non può calare per sempre: se ne alternano due sfasati di mezzo pezzo,
   * ciascuno muto quando ricomincia. Niente AudioWorklet: fuori da una pagina protetta non c'è.
   */
  function squeak(v) {
    const n = Math.round(GRAIN * ctx.sampleRate), t = ctx.currentTime;
    const loop = (shape) => { const b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = shape(i / n); return b; };
    const slide = loop((x) => (1 - x) * (HIGH - 1) * GRAIN), fade = loop((x) => Math.sin(Math.PI / 2 * Math.max(0, Math.min(1, (Math.min(x, 1 - x) - 0.25) / SWAP + 0.5))) ** 2);
    v.wet = ctx.createGain(); v.wet.gain.value = 0; v.wet.connect(v.late); v.heads = [];
    for (const from of [0, GRAIN / 2]) {
      const late = ctx.createDelay(GRAIN), gain = ctx.createGain(); late.channelCount = 1; late.channelCountMode = 'explicit'; late.delayTime.value = 0; gain.gain.value = 0;
      v.even.connect(late).connect(gain).connect(v.wet);
      for (const [buffer, to] of [[slide, late.delayTime], [fade, gain.gain]]) { const s = ctx.createBufferSource(); s.buffer = buffer; s.loop = true; s.connect(to); s.start(t, from); v.heads.push(s); }
      v.heads.push(late, gain);
    }
  }
  function place(v) {
    const { vol: to, pan, late = 0, high = false } = spots.get(v.id) ?? { vol: 0, pan: 0 }, t = ctx.currentTime, d = v.late.delayTime;
    const from = Math.max(t, v.jumpT ?? 0);       // ciò che cambia durante un salto si applica appena finito
    if (v.set.late !== late) {
      // Un kart riportato in pista, o la gara che finisce: si tace un attimo e si salta. Seguito come un movimento farebbe un fischio.
      if (Math.abs(late - (v.set.late ?? late)) > JUMP) { v.gain.gain.cancelScheduledValues(t); v.gain.gain.setTargetAtTime(0, t, HUSH); d.cancelScheduledValues(t); d.setValueAtTime(late, t + HUSH * 5); v.gain.gain.setTargetAtTime(to, t + HUSH * 6, HUSH); v.set.vol = to; v.jumpT = t + HUSH * 8; }
      else if (v.set.late === undefined) d.setValueAtTime(late, t);
      else d.setTargetAtTime(late, from, BEND);
      v.set.late = late;
    }
    if (v.set.vol !== to && to === 0 && from > t) { v.set.vol = 0; v.gain.gain.cancelScheduledValues(t); v.gain.gain.setTargetAtTime(0, t, HUSH); }     // chi si silenzia durante un salto non deve tornare a sentirsi
    if (v.set.vol !== to) { v.set.vol = to; v.gain.gain.setTargetAtTime(to, from, RAMP); }
    if (high !== (v.set.high ?? false)) { v.set.high = high; if (high && !v.wet) squeak(v); v.dry.gain.setTargetAtTime(high ? 0 : 1, t, RAMP / 2); v.wet.gain.setTargetAtTime(high ? 1 : 0, t, RAMP / 2); }
    if (v.pan && v.set.pan !== pan) { v.set.pan = pan; v.pan.pan.setTargetAtTime(pan, ctx.currentTime, RAMP); }
  }
  function unplug(v) { for (const n of v.heads ?? []) { n.stop?.(); n.disconnect(); } v.heads = null; for (const k of ['source', 'low', 'even', 'dry', 'wet', 'gain', 'late', 'pan', 'meter']) { v[k]?.disconnect(); v[k] = null; } }
  /** Il picco di adesso, e se si sta parlando. */
  function read(v, t) {
    v.meter.getFloatTimeDomainData(v.buf);
    let peak = 0;
    for (const s of v.buf) if (Math.abs(s) > peak) peak = Math.abs(s);
    v.top = Math.max(v.top ?? 0, peak); v.reads = (v.reads ?? 0) + (ctx.state === 'running' ? 1 : 0);
    if (peak >= (v.talks ? TALK_OFF : TALK_ON)) { v.talks = true; v.loudAt = t; } else if (v.talks && t - v.loudAt > HOLD_MS) v.talks = false;
    v.level = Math.max(Math.min(1, peak / FULL), (v.level ?? 0) * 0.8);
    return v.talks;
  }
  function measure() {
    const t = now();
    if (!ctx || t - last < FRESH_MS) return;
    last = t;
    if (t - woke > WAKE_MS) wake();
    talking = [...voices.values()].filter((v) => read(v, t) && (spots.get(v.id)?.vol ?? 0) > FAINT).map((v) => ({ id: v.id, level: v.level })).sort((a, b) => b.level - a.level);
    self = own && read(own, t) ? own.level : 0;
  }

  const mixer = {
    add(id, stream) {
      mixer.remove(id);
      // Senza un <audio> che la consumi, anche muto, Chrome non fa passare da Web Audio una voce che arriva dalla rete.
      const el = makeAudio(), v = { id, stream, el };
      el.muted = true; el.srcObject = stream; start(el);
      voices.set(id, v);
      if (ctx) plug(v); else build();
    },
    remove(id) { const v = voices.get(id); if (!v) return; voices.delete(id); talking = talking.filter((e) => e.id !== id); unplug(v); v.el.srcObject = null; },
    /** Il proprio microfono: se ne guarda il livello, non lo si ascolta. */
    setOwn(stream) { if (own) unplug(own); own = stream && { stream }; self = 0; if (own) { if (ctx) listen(own); else build(); } },
    setSpot(id, spot) { spots.set(id, spot); const v = voices.get(id); if (v?.gain) place(v); },
    setVolume(v) { vol = v; if (master) master.gain.setTargetAtTime(loud(), ctx.currentTime, RAMP); },
    /** A ogni gesto: il browser può aver fermato il suono, o non averlo ancora concesso. */
    unlock() { touched = true; build(); wake(); },
    get talking() { measure(); return talking; },
    get self() { measure(); return self; },
    /** Quanto arriva la voce di qualcuno, anche se adesso tace: 0..1, 0 se è troppo piano per sentirla. */
    volume(id) { const { vol: v = 0 } = spots.get(id) ?? {}; return v > FAINT ? v : 0; },
    /** Il proprio microfono non ha mai dato nulla, nemmeno il fruscio; null se lo si è ascoltato troppo poco per dirlo. */
    get dead() { return !own || !(own.reads > 60) ? null : own.top < DEAD; },
    reset() { for (const id of [...voices.keys()]) mixer.remove(id); mixer.setOwn(null); spots.clear(); talking = []; ctx?.close().catch(() => {}); ctx = master = null; },
  };
  return mixer;
}
