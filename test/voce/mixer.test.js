// Livelli, doppler e salti delle voci, con un Web Audio finto che segna ciò che gli si chiede. Contratto: docs/CONTRATTI.md, sezione 30.
import '../net/browser-paths.js';
import test from 'node:test';
import assert from 'node:assert/strict';

const { createMixer } = await import('../../client/voice/mixer.js');
const { createVoice, MUTE, BLOCKED } = await import('../../client/voice/index.js');
const { measure } = await import('../../client/art/font.js');
const { createMic } = await import('../../client/voice/mic.js');
const { reach } = await import('../../shared/net/voice.js');
const { STAGE } = await import('../../shared/net/protocol.js');

/** Un parametro che tiene l'elenco di ciò che gli si programma: [che cosa, valore, istante]. */
const param = () => { const p = { value: 0, log: [] }; for (const k of ['setValueAtTime', 'setTargetAtTime']) p[k] = (v, t) => p.log.push([k, v, t]); p.cancelScheduledValues = (t) => { p.log = p.log.filter((e) => e[2] < t); }; return p; };
function rig({ samples = () => 0.1, state = 'running' } = {}) {
  let clock = 0, el = null; const made = {}, node = (kind) => { const n = { connect: (to) => to, disconnect() { n.off = true; } }; for (const k of ['gain', 'delayTime', 'pan', 'frequency', 'threshold', 'knee', 'ratio', 'attack', 'release']) n[k] = param(); (made[kind] ??= []).push(n); return n; };
  const ctx = { state, currentTime: 0, destination: {}, resume: async () => {}, close: async () => {}, createGain: () => node('gain'), createDelay: () => node('delay'), sampleRate: 1000, createBuffer: (c, n) => { const d = new Float32Array(n); return { getChannelData: () => d }; }, createBufferSource: () => { const s = node('head'); s.start = () => { s.runs = true; }; s.stop = () => { s.runs = false; }; return s; }, createStereoPanner: () => node('pan'), createBiquadFilter: () => node('low'), createDynamicsCompressor: () => node('comp'), createMediaStreamSource: () => node('source'), createAnalyser: () => ({ ...node('meter'), getFloatTimeDomainData: (b) => b.fill(samples()) }) };
  const mixer = createMixer({ AudioCtx: function AudioCtx() { return ctx; }, makeAudio: () => el ?? { play: async () => {}, pause() {} }, now: () => clock });
  mixer.unlock();
  const AudioCtx = function AudioCtx() { return ctx; };
  return { mixer, AudioCtx, now: () => clock, made, ctx, audio(e) { el = e; }, tick(ms) { clock += ms; ctx.currentTime += ms / 1000; } };
}
const last = (p) => p.log.at(-1);

test('doppler: il ritardo segue la distanza, e solo tra kart in prossimità', () => {
  const run = { seat: 0, out: false, done: false }, him = { seat: 1, out: false, done: false }, ears = [{ x: 0, y: 0, ang: 0 }], at = (x, voice = 'prossimita', stage = STAGE.RACE) => reach({ stage, settings: { voice } }, run, him, { ears, mouth: { x, y: 0 } });
  assert.ok(at(400).late > at(200).late && at(200).late > at(50).late); assert.ok(at(899).late <= 0.3, 'mai tanto da disturbare chi risponde');
  assert.equal(at(200, 'tutti').late, undefined); assert.equal(at(200, 'prossimita', STAGE.LOBBY).late, undefined);
});
test('doppler: un avvicinamento scorre, un salto di posizione si copre col silenzio', () => {
  const r = rig(); r.mixer.setSpot(2, { vol: 0.5, pan: 0, late: 0.2 }); r.mixer.add(2, {}); const late = r.made.delay[0].delayTime, gain = r.made.gain.at(-1).gain;
  assert.equal(r.made.delay[0].channelCountMode, 'explicit'); assert.equal(r.made.delay[0].channelCount, 1, 'con due canali Chrome fa sentire scatti');
  assert.deepEqual(last(late).slice(0, 2), ['setValueAtTime', 0.2]); r.tick(16); r.mixer.setSpot(2, { vol: 0.52, pan: 0, late: 0.195 }); assert.deepEqual(last(late).slice(0, 2), ['setTargetAtTime', 0.195]);
  r.tick(16); r.mixer.setSpot(2, { vol: 0.9, pan: 0, late: 0.02 }); assert.deepEqual(last(late).slice(0, 2), ['setValueAtTime', 0.02]);
  const [down, up] = gain.log.slice(-2); assert.equal(down[1], 0); assert.equal(up[1], 0.9); assert.ok(down[2] < last(late)[2] && last(late)[2] < up[2], 'tace, salta, torna');
});
test('doppler: un kart riportato in pista è un salto anche da vicino, il più veloce dei sorpassi no', () => {
  const late = (x) => reach({ stage: STAGE.RACE, settings: { voice: 'prossimita' } }, { seat: 0 }, { seat: 1 }, { ears: [{ x: 0, y: 0, ang: 0 }], mouth: { x, y: 0 } }).late, kinds = (from, to) => { const r = rig(); r.mixer.setSpot(2, { vol: 1, pan: 0, late: late(from) }); r.mixer.add(2, {}); r.tick(16); r.mixer.setSpot(2, { vol: 1, pan: 0, late: late(to) }); return last(r.made.delay[0].delayTime)[0]; };
  assert.equal(kinds(400, 200), 'setValueAtTime'); assert.equal(kinds(600, 400), 'setValueAtTime'); assert.equal(kinds(60, 0), 'setTargetAtTime', 'mille unità al secondo, a venti fotogrammi');
});
test('silenziare durante un salto di posizione vale lo stesso', () => {
  const r = rig(); r.mixer.setSpot(2, { vol: 0.5, pan: 0, late: 0.25 }); r.mixer.add(2, {}); r.tick(16); r.mixer.setSpot(2, { vol: 1, pan: 0 }); r.tick(16); r.mixer.setSpot(2, { vol: 0, pan: 0 });
  const log = r.made.gain.at(-1).gain.log, top = Math.max(...log.map((e) => e[2])); assert.ok(log.length > 2); assert.equal(last({ log })[1], 0); assert.equal(last({ log })[2], top, 'l\'ultimo a valere è il silenzio'); assert.ok(log.every((e) => e[1] === 0 || e[2] <= 0.001), 'la risalita già programmata non parte');
});
test('rimpicciolito: la voce passa dalla copia acuta, poi torna quella normale', () => {
  const r = rig(), spot = (high) => r.mixer.setSpot(2, { vol: 0.5, pan: 0, ...(high && { high }) }); spot(false); r.mixer.add(2, {}); assert.equal(r.made.head, undefined, 'chi non si è mai rimpicciolito non costa niente');
  const [, dry] = r.made.gain; spot(true); const wet = r.made.gain[3].gain; assert.equal(last(dry.gain)[1], 0); assert.equal(last(wet)[1], 1); assert.equal(r.made.head.length, 4); assert.ok(r.made.head.every((h) => h.runs && h.loop));
  // I due pezzi si danno il cambio: insieme fanno sempre il volume pieno, e ognuno tace quando il suo ritardo ricomincia.
  const [slide, fade] = r.made.head.map((h) => h.buffer.getChannelData(0)), half = fade.length / 2; assert.ok(slide[0] > slide[half] && slide[half] > slide.at(-1)); assert.ok(fade[0] < 1e-6); for (let i = 0; i < half; i++) assert.ok(Math.abs(fade[i] + fade[i + half] - 1) < 1e-6);
  spot(false); assert.equal(last(dry.gain)[1], 1); assert.equal(last(wet)[1], 0); spot(true); assert.equal(r.made.head.length, 4, 'la seconda volta la copia c\'è già');
  r.mixer.remove(2); assert.ok(r.made.head.every((h) => !h.runs && h.off));
});
test('una voce che il browser non ha voluto avviare si riprova', () => {
  const r = rig(), el = { paused: true, tries: 0, async play() { el.tries++; if (el.tries < 3) throw new Error('NotAllowedError'); el.paused = false; }, pause() {} };
  r.audio(el); r.mixer.add(2, {}); r.tick(1100); r.mixer.talking; r.tick(1100); r.mixer.talking; r.tick(1100); r.mixer.talking; assert.equal(el.tries, 3); assert.equal(el.paused, false);
});
test('chi esce non lascia nodi collegati', () => { const r = rig(); r.mixer.add(2, {}); r.mixer.remove(2); for (const k of ['delay', 'low', 'pan', 'source']) assert.ok(r.made[k][0].off, k); });
test('microfono muto: lo si dice solo se non arriva proprio niente', () => {
  const listen = (opts) => { const r = rig(opts); r.mixer.setOwn({}); for (let i = 0; i < 100; i++) { r.tick(40); r.mixer.self; } return r.mixer.dead; };
  assert.equal(listen({ samples: () => 0 }), true); assert.equal(listen({ samples: () => 3.5e-4 }), false, 'una stanza silenziosa'); assert.equal(listen({ samples: () => 0, state: 'suspended' }), null, 'il browser non ha ancora dato il suono');
});
test('ingresso scelto: si chiede quello, e cambiarlo rilascia il primo', async () => {
  const asked = [], tracks = [], track = () => { const t = new EventTarget(); t.stop = () => { t.stopped = true; }; tracks.push(t); return t; };
  const mic = createMic({ getMedia: async (c) => { asked.push(c.audio.deviceId); return { getAudioTracks: () => [track()] }; }, secure: () => true, say() {}, lost() {} });
  await mic.open(); mic.device = 'cuffie'; await mic.open(); assert.deepEqual(asked, [undefined, { ideal: 'cuffie' }]); assert.equal(tracks[0].stopped, true); assert.equal(tracks[1].stopped, undefined);
});
test('il gioco fa posto a chi parla: la musica sempre, gli effetti solo per le voci degli altri', async () => {
  const { createAudio } = await import('../../client/audio/index.js'), gains = [];
  const any = () => new Proxy(function f() {}, { get: (o, k) => (k === Symbol.toPrimitive ? () => 0 : k in o ? o[k] : (o[k] = any())), set: (o, k, v) => { o[k] = v; return true; }, apply: () => any() });
  const ctx = new Proxy({ state: 'running', currentTime: 0, sampleRate: 48000 }, { get: (o, k) => (k === 'createGain' ? () => { const g = any(); g.gain = param(); gains.push(g.gain); return g; } : k in o ? o[k] : (o[k] = any())) });
  const audio = createAudio({ makeContext: () => ctx }); audio.setVolumes({ music: 0.7, sfx: 0.8 }); audio.unlock();
  const [music, sfx] = gains, full = last(music)[1], fx = last(sfx)[1]; assert.ok(full > 0 && fx > 0);
  audio.duck(true); assert.ok(last(music)[1] < full * 0.25, 'la musica scende'); assert.equal(last(sfx)[1], fx, 'per la propria voce gli effetti no');
  audio.duck(true, true); assert.ok(last(sfx)[1] < fx * 0.5 && last(sfx)[1] > 0, 'per quella di un altro anche loro'); audio.setVolumes({ sfx: 0.8 }); assert.ok(last(sfx)[1] < fx * 0.5, 'toccare il volume non li rialza');
  audio.duck(true, false); assert.equal(last(sfx)[1], fx); assert.ok(last(music)[1] < full * 0.25, 'la musica resta giù');
  audio.setVolumes({ music: 0.7 }); assert.ok(last(music)[1] < full * 0.25, 'toccare il volume non la rialza'); audio.duck(false); assert.equal(last(music)[1], full); audio.destroy();
});
test('la musica non si abbassa per voci tenute a volume zero', () => {
  const r = rig(), pcs = [], hands = {}, conn = { me: 1, on(t, f) { hands[t] = f; }, send() {} }, Peer = class { constructor() { pcs.push(this); } addTransceiver() { return { sender: { async replaceTrack() {} } }; } async createOffer() { return {}; } async setLocalDescription() {} close() {} };
  const voice = createVoice({ conn, Peer, AudioCtx: r.AudioCtx, now: r.now, makeAudio: () => ({ play: async () => {}, pause() {} }), getMedia: null, delay: () => 0, cancelDelay() {} }); voice.unlock();
  hands.json({ t: 'room', stage: 'lobby', settings: { voice: 'prossimita' }, members: [{ id: 1, on: true, visit: 1, seat: -1 }, { id: 2, on: true, mic: true, visit: 1, seat: -1 }] });
  pcs[0].ontrack({ receiver: {}, streams: [{}] }); r.tick(100); assert.equal(voice.speaking, true); assert.equal(voice.hearing, true); voice.setVolume(0); r.tick(100); assert.equal(voice.speaking, false); assert.equal(voice.hearing, false); voice.setVolume(0.5); r.tick(100); assert.equal(voice.speaking, true);
});
test('gli avvisi della voce stanno su una riga dello schermo', () => { for (const text of [MUTE, BLOCKED('W'.repeat(12))]) assert.ok(measure(text, { font: 'small' }) + 22 <= 480, `${text}: ${measure(text, { font: 'small' })}`); });
