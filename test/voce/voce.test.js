// La chat vocale senza browser: due pagine finte coi moduli veri. Il suono vero lo misura prova-lobby-voce.mjs. Contratto: docs/CONTRATTI.md, sezione 30.
import '../net/browser-paths.js';
import test from 'node:test';
import assert from 'node:assert/strict';

const { createVoice } = await import('../../client/voice/index.js');
const tick = async (n = 12) => { for (let i = 0; i < n; i++) await new Promise((ok) => setImmediate(ok)); };

class Track extends EventTarget { constructor(name) { super(); this.name = name; this.readyState = 'live'; } stop() { this.readyState = 'ended'; } }
globalThis.MediaStream = class { constructor(tracks) { this.tracks = tracks; } getAudioTracks() { return this.tracks; } };

/** Quanto basta di WebRTC: un canale si sente solo se l'offerta e la risposta parlano dello stesso, come nei browser. */
function peers() {
  const all = [];
  return { all, Peer: class {
    constructor() { all.push(this); this.id = all.length; this.lines = []; this.signalingState = 'stable'; this.connectionState = 'new'; this.iceGatheringState = 'complete'; }
    addTransceiver(kind, { direction }) { const line = { direction, sender: { track: null, async replaceTrack(t) { this.track = t; }, getParameters: () => ({ encodings: [{}] }), async setParameters(p) { this.set = p; } } }; this.lines.push(line); return line; }
    getTransceivers() { return this.lines; }
    async createOffer() { return { type: 'offer', sdp: `offerta ${this.id}` }; }
    async createAnswer() { return { type: 'answer', sdp: `risposta ${this.id}` }; }
    async setLocalDescription(d) { this.localDescription = d; this.signalingState = d.type === 'offer' ? 'have-local-offer' : 'stable'; }
    async setRemoteDescription(d) { if (d.type === 'answer' && this.signalingState !== 'have-local-offer') throw new Error('fuori posto'); if (d.type === 'offer') this.addTransceiver('audio', { direction: 'recvonly' }); else this.signalingState = 'stable'; this.remote = d.sdp; }
    go(state) { this.connectionState = state; this.onconnectionstatechange?.(); }
    close() { this.connectionState = 'closed'; }
  } };
}
/** Una pagina: ciò che manda sta in `sent`, i timer in `timers`. */
function page(me, { getMedia = async () => new MediaStream([new Track('mia')]), secure = true, kept = () => {} } = {}) {
  const hands = {}, sent = [], said = [], timers = [], net = peers();
  const conn = { me, on(t, f) { hands[t] = f; }, send: (m) => sent.push(m) };
  const voice = createVoice({ conn, say: (x) => said.push(x), kept, Peer: net.Peer, getMedia, secure: () => secure, AudioCtx: null, makeAudio: () => ({ play: async () => {} }), now: () => 0, delay: (f, ms) => { const t = { f, ms, on: true }; timers.push(t); return t; }, cancelDelay: (t) => { if (t) t.on = false; } });
  return { conn, voice, sent, said, timers, pcs: net.all, get rtc() { return sent.filter((m) => m.t === 'rtc'); }, get mics() { return sent.filter((m) => m.t === 'mic').map((m) => m.v); }, get: (m) => hands.json(m), status: (s) => hands.status(s), fire(ms) { for (const t of timers.filter((x) => x.on && x.ms === ms)) { t.on = false; t.f(); } } };
}
const room = (members, more = {}) => ({ t: 'room', stage: 'lobby', settings: { voice: 'prossimita', ...more }, members: members.map((m) => ({ on: true, mic: false, visit: 1, seat: -1, ...m })) });

test('microfono: spento a ogni ingresso, si accende e si rilascia', async () => {
  const a = page(1); assert.equal(await a.voice.toggle(), '', 'senza lobby non fa niente'); assert.equal(a.voice.on, false);
  a.get(room([{ id: 1 }])); assert.equal(a.voice.on, true); assert.equal(a.voice.mic, 'spento'); a.voice.toggle(); assert.equal(a.voice.mic, 'chiedo'); await tick(); assert.equal(a.voice.mic, 'acceso'); assert.deepEqual(a.mics, [true]);
  a.voice.toggle(); assert.equal(a.voice.mic, 'spento'); assert.deepEqual(a.mics, [true, false]); a.voice.toggle(); await tick(); a.status('fermo'); assert.equal(a.voice.mic, 'spento'); assert.equal(a.voice.on, false);
});
test('microfono: il permesso dato in ritardo non lascia tracce accese', async () => {
  const track = new Track('tardi'); let give; const a = page(1, { getMedia: () => new Promise((ok) => { give = () => ok(new MediaStream([track])); }) }); a.get(room([{ id: 1 }]));
  a.voice.toggle(); a.voice.toggle(); assert.equal(a.voice.mic, 'spento'); give(); await tick(); assert.equal(track.readyState, 'ended'); assert.equal(a.voice.mic, 'spento'); assert.deepEqual(a.mics, []);
});
test('microfono: errori detti con parole, e pagina non protetta', async () => {
  for (const [name, word] of [['NotAllowedError', /bloccato/], ['NotFoundError', /Nessun microfono/], ['NotReadableError', /occupato/], ['Altro', /non è disponibile/]]) { const a = page(1, { getMedia: async () => { throw Object.assign(new Error('x'), { name }); } }); a.get(room([{ id: 1 }])); a.voice.toggle(); await tick(); assert.match(a.said[0], word); assert.equal(a.voice.mic, 'spento'); }
  const http = page(1, { secure: false }); http.get(room([{ id: 1 }])); assert.equal(http.voice.toggle(), 'pagina'); const none = page(1, { getMedia: null }); none.get(room([{ id: 1 }])); assert.equal(none.voice.toggle(), 'no');
});
test('microfono staccato: spento per tutti', async () => {
  const track = new Track('mia'), a = page(1, { getMedia: async () => new MediaStream([track]) }); a.get(room([{ id: 1 }])); a.voice.toggle(); await tick(); track.dispatchEvent(new Event('ended')); assert.equal(a.voice.mic, 'spento'); assert.deepEqual(a.mics, [true, false]); assert.match(a.said[0], /scollegato/);
});
test('simbolo accanto al nome: chi si può sentire, quanto forte, e chi è silenziato', async () => {
  const a = page(1), run = (other) => ({ ...room([{ id: 1, seat: 0 }, { id: 2, seat: 1, mic: true, ...other }]), stage: 'gara' }), see = (x) => a.voice.update({ karts: [{ x: 0, y: 0 }, { x, y: 0 }] }, [{ x: 0, y: 0, ang: 0 }]);
  a.get(run()); see(100); assert.deepEqual(a.voice.mark(1), { vol: 1, level: 0, off: false }); see(1000); assert.ok(a.voice.mark(1).vol < 0.7); see(5000); assert.equal(a.voice.mark(1), null, 'troppo lontano');
  a.voice.mute(2, true); assert.equal(a.voice.mark(1).off, true, 'silenziato si vede sempre'); a.voice.mute(2, false); see(100); assert.equal(a.voice.mark(0), null, 'non su di sé'); assert.equal(a.voice.mark(-1), null); assert.equal(a.voice.mark(5), null, 'un bot');
  a.get(run({ mic: false })); assert.equal(a.voice.mark(1), null, 'microfono spento'); a.get({ ...run(), settings: { voice: 'no' } }); assert.equal(a.voice.mark(1), null, 'chat tolta');
  const { voiceWaves } = await import('../../client/net/ui-parts.js'), { reach } = await import('../../shared/net/voice.js'), at = (x) => voiceWaves(reach(run(), { seat: 0 }, { seat: 1 }, { ears: [{ x: 0, y: 0, ang: 0 }], mouth: { x, y: 0 } }).vol); assert.deepEqual([100, 500, 900, 1200].map(at), [3, 2, 1, 0]);
});
test('collegamenti: offre l\'id più basso, e chi risponde parla sul canale dell\'offerta', async () => {
  const a = page(1), b = page(2), both = room([{ id: 1 }, { id: 2 }]); a.get(both); b.get(both); await tick(); assert.equal(a.pcs.length + b.pcs.length, 0, 'senza microfoni nessun collegamento');
  b.voice.toggle(); await tick(); const now = room([{ id: 1 }, { id: 2, mic: true }]); a.get(now); b.get(now); await tick(); assert.equal(a.rtc.length, 1); assert.equal(b.rtc.length, 0, 'chi ha l\'id più alto aspetta');
  b.get({ ...a.rtc[0], from: 1, visit: 1 }); await tick(); assert.equal(b.pcs[0].lines.length, 1, 'un canale solo'); assert.equal(b.pcs[0].lines[0].direction, 'sendrecv'); assert.equal(b.pcs[0].lines[0].sender.track.name, 'mia');
  assert.equal(b.rtc[0].n, a.rtc[0].n); a.get({ ...b.rtc[0], from: 2, visit: 1, n: 7 }); await tick(); assert.equal(a.pcs[0].remote, undefined, 'risposta a un\'altra offerta: ignorata'); a.get({ ...b.rtc[0], from: 2, visit: 1 }); await tick(); assert.equal(a.pcs[0].remote, 'risposta 1');
  b.voice.toggle(); assert.equal(b.pcs[0].lines[0].sender.track, null); assert.equal(b.pcs[0].connectionState, 'new', 'spento, il collegamento resta');
});
test('collegamenti: si rifanno se uno dei due rientra, si chiudono se esce', async () => {
  const a = page(1), said = (v2, v1 = 1) => room([{ id: 1, visit: v1 }, { id: 2, mic: true, visit: v2 }]); a.get(said(1)); a.get(said(1)); await tick(); assert.equal(a.pcs.length, 1); a.get(said(2)); await tick(); assert.equal(a.pcs.length, 2); assert.equal(a.pcs[0].connectionState, 'closed'); a.get(said(2, 2)); await tick(); assert.equal(a.pcs.length, 3, 'anche se a rientrare è chi offre');
  a.get(room([{ id: 1, visit: 2 }])); assert.equal(a.pcs[2].connectionState, 'closed');
});
test('collegamenti: chi offre riprova, con attese crescenti', async () => {
  const a = page(1); a.get(room([{ id: 1 }, { id: 2, mic: true }])); await tick(); a.fire(8000); a.fire(500); await tick(); assert.equal(a.rtc.length, 2, 'risposta mai arrivata');
  a.pcs[1].go('failed'); a.fire(0); a.fire(2000); await tick(); assert.equal(a.rtc.length, 3, 'collegamento fallito'); a.pcs[2].go('connected'); a.pcs[2].go('disconnected'); a.pcs[2].go('connected'); a.fire(4000); await tick(); assert.equal(a.rtc.length, 3, 'tornato da solo');
  a.pcs[2].go('failed'); a.fire(0); a.fire(500); await tick(); assert.equal(a.rtc.length, 4, 'dopo un collegamento buono si riparte dall\'attesa più corta'); const b = page(2); b.get(room([{ id: 1, mic: true }, { id: 2 }])); await tick(); assert.equal(b.timers.length, 0, 'chi risponde non riprova');
});
test('dopo una caduta di rete il server sa di nuovo che il microfono è acceso', async () => {
  const a = page(1); a.get(room([{ id: 1 }])); a.voice.toggle(); await tick(); a.get(room([{ id: 1, mic: true }])); assert.deepEqual(a.mics, [true]); a.status('rientro'); a.status('dentro'); a.get(room([{ id: 1, visit: 2 }])); assert.deepEqual(a.mics, [true, true]);
});
test('«No»: rilascia il microfono, chiude i collegamenti e non ne accetta', async () => {
  const track = new Track('mia'), a = page(1, { getMedia: async () => new MediaStream([track]) }), who = [{ id: 1, mic: true }, { id: 2, mic: true }]; a.get(room(who)); a.voice.toggle(); await tick(); a.get(room(who, { voice: 'no' })); assert.equal(track.readyState, 'ended'); assert.equal(a.voice.on, false); assert.ok(a.pcs.every((p) => p.connectionState === 'closed'));
  const n = a.pcs.length; a.get({ t: 'rtc', from: 2, visit: 1, n: 1, k: 'offer', sdp: 'x' }); await tick(); assert.equal(a.pcs.length, n);
});
test('silenziare vale finché si resta nella lobby', () => { const a = page(1); a.get(room([{ id: 1 }, { id: 2 }])); a.voice.mute(2, true); assert.equal(a.voice.muted(2), true); a.voice.mute(2, false); assert.equal(a.voice.muted(2), false); a.voice.mute(2, true); a.status('fermo'); assert.equal(a.voice.muted(2), false); });
test('posto scaduto o server ripartito: si rientra col microfono spento', async () => {
  const track = new Track('mia'), a = page(1, { getMedia: async () => new MediaStream([track]) }); a.get(room([{ id: 1 }])); a.voice.toggle(); await tick(); a.conn.me = 5; a.get(room([{ id: 5 }])); assert.equal(track.readyState, 'ended'); assert.equal(a.voice.mic, 'spento'); assert.deepEqual(a.mics, [true, false]);
});
test('collegamento che non si apre: lo si dice una volta, a chi offre e a chi risponde', async () => {
  const a = page(1), b = page(2), both = room([{ id: 1, name: 'Anna' }, { id: 2, name: 'Bruno', mic: true }]); a.get(both); b.get(both); await tick(); b.get({ ...a.rtc[0], from: 1, visit: 1 }); await tick();
  a.fire(8000); a.fire(500); await tick(); a.fire(12000); b.fire(12000); assert.deepEqual(a.said, ['Voce non collegata con Bruno: controlla VPN e firewall.']); assert.match(b.said[0], /Anna/);
  a.fire(8000); a.fire(2000); await tick(); a.fire(12000); assert.equal(a.said.length, 1, 'non si ripete a ogni tentativo'); assert.equal(a.pcs.length, 3, 'ma si continua a provare');
  const c = page(1); c.get(both); await tick(); c.pcs[0].go('connected'); c.fire(12000); assert.deepEqual(c.said, []); const d = page(1); d.get(both); await tick(); d.get(room([{ id: 1 }])); d.fire(12000); assert.deepEqual(d.said, [], 'chi è uscito non si nomina');
});
test('offerta rifiutata dal browser, e poi chi offriva esce: nessun avviso', async () => {
  const b = page(2); b.get(room([{ id: 1, name: 'Anna', mic: true }, { id: 2 }]));
  b.get({ t: 'rtc', from: 1, visit: 1, n: 1, k: 'offer', sdp: 'rotta' }); b.pcs[0].getTransceivers = () => []; await tick(); assert.equal(b.pcs[0].connectionState, 'closed'); b.get(room([{ id: 2 }])); b.fire(12000); assert.deepEqual(b.said, []);
});
test('ingresso che non si apre: si resta su quello di prima, e la scelta torna a lui', async () => {
  const back = [], a = page(1, { kept: (id) => back.push(id), getMedia: async (c) => { if (c.audio.deviceId?.ideal === 'occupato') throw Object.assign(new Error('x'), { name: 'NotReadableError' }); return new MediaStream([new Track('mia')]); } });
  a.get(room([{ id: 1 }])); a.voice.toggle(); await tick(); a.voice.setDevice('buono'); await tick(); a.voice.setDevice('occupato'); await tick(); assert.deepEqual(back, ['buono']); assert.equal(a.voice.mic, 'acceso'); assert.match(a.said.at(-1), /occupato/);
  a.voice.setDevice('occupato'); a.voice.setDevice('buono'); await tick(); assert.deepEqual(back, ['buono'], 'chi arriva in ritardo non conta');
});
