// La chat vocale di una lobby: mette insieme microfono, collegamenti e ascolto. Contratto: docs/CONTRATTI.md, sezione 30.
import { STAGE } from '/shared/net/protocol.js';
import { reach } from '/shared/net/voice.js';
import { createMic } from './mic.js';
import { createMesh } from './mesh.js';
import { createMixer } from './mixer.js';

const media = () => globalThis.navigator?.mediaDevices;

/** Avvisi: una riga sola, che deve stare nello schermo. */
export const MUTE = 'Il microfono è acceso ma muto: controllalo, o cambia ingresso.';
export const BLOCKED = (name) => `Voce non collegata con ${name}: controlla VPN e firewall.`;

/** `conn`: da createConnection. `say(testo)`: un avviso a chi gioca. `kept(id)`: il microfono scelto non si è aperto e resta questo. Il resto serve alle prove. */
export function createVoice({
  conn, say = () => {}, kept = () => {}, volume = 1, device = '', Peer = globalThis.RTCPeerConnection, getMedia = media()?.getUserMedia ? (c) => media().getUserMedia(c) : null,
  AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext, makeAudio = () => new Audio(), secure = () => globalThis.isSecureContext,
  now = () => performance.now(), delay = (f, ms) => setTimeout(f, ms), cancelDelay = (t) => clearTimeout(t),
}) {
  const muted = new Set();
  let loud = volume, used = device;       // used: il microfono da cui si sta parlando
  let room = null, seat = '', view = null;     // view: {karts, ears}, l'ultimo fotogramma della gara a schermo
  const mixer = createMixer({ AudioCtx, makeAudio, now });
  const mesh = createMesh({ send: (m) => conn.send(m), heard: (id, s) => { mixer.add(id, s); place(); }, gone: (id) => mixer.remove(id), stuck: (id) => say(BLOCKED(room?.members.find((m) => m.id === id)?.name ?? 'qualcuno')), Peer, delay, cancelDelay });
  const mic = createMic({ getMedia, secure, say, lost: () => own(null) });
  mixer.setVolume(volume); mic.device = device;

  const isOn = () => !!Peer && !!room && room.settings.voice !== 'no';
  /** La propria voce cambia: la sentono gli altri, e il server lo dice a chi non è ancora collegato. */
  function own(track) {
    mesh.setTrack(track);
    mixer.setOwn(track && new MediaStream([track]));
    conn.send({ t: 'mic', v: !!track });
    if (room) mesh.sync(room.members, conn.me, isOn());
  }
  const MUTE_MS = 6000;
  /** Un ingresso muto o sbagliato si sente solo dall'altra parte: qui lo si dice. */
  function listen(track) {
    delay(() => {
      if (mic.track !== track) return;
      if (mixer.dead === null) listen(track);      // non lo si è ancora ascoltato abbastanza: la scheda era nascosta
      else if (mixer.dead) say(MUTE);
    }, MUTE_MS);
  }
  function open() {
    mic.open().then((track) => {
      if (track) { used = mic.device; own(track); listen(track); }
      else if (track === null && mic.state === 'acceso') { mic.device = used; kept(used); }     // il nuovo non si apre: si parla ancora da quello di prima
    });
  }
  function hush() { const had = mic.state === 'acceso'; mic.close(); if (had) own(null); }
  /** Quanto si sente ciascuno, e da che parte. */
  function place() {
    const me = room?.members.find((m) => m.id === conn.me);
    if (!me) return;
    for (const m of room.members) if (m !== me) mixer.setSpot(m.id, muted.has(m.id) ? { vol: 0, pan: 0 } : reach(room, me, m, view ? { ears: view.ears, mouth: view.karts[m.seat] } : {}));
  }
  function leave() { mic.close(); mesh.reset(); mixer.reset(); muted.clear(); room = view = null; seat = ''; }

  conn.on('json', (msg) => {
    if (msg.t === 'rtc') { if (isOn()) mesh.signal(msg); return; }
    if (msg.t !== 'room') return;
    room = msg;
    // Un posto nuovo è un ingresso nuovo: il vecchio era scaduto, o il gioco di chi ospita è ripartito. Il microfono si riaccende a mano.
    const now = `${conn.server?.id ?? ''}:${conn.me}`;
    if (now !== seat) { if (seat) { hush(); muted.clear(); } seat = now; }
    if (room.stage !== STAGE.RACE) view = null;
    if (!isOn()) hush();
    mesh.sync(room.members, conn.me, isOn());
    // Dopo una caduta di rete il server ricomincia da «spento»: il microfono invece è rimasto com'era.
    const live = mic.state === 'acceso';
    if (isOn() && room.members.some((m) => m.id === conn.me && m.mic !== live)) conn.send({ t: 'mic', v: live });
    place();
  });
  conn.on('status', (s) => { if (s === 'fermo' || s === 'chiuso') leave(); });

  return {
    /** La chat c'è: si è in una lobby, e l'host non l'ha tolta. */
    get on() { return isOn(); },
    /** 'spento', 'chiedo' (il browser sta chiedendo il permesso) o 'acceso'. */
    get mic() { return mic.state; },
    /** 'si', 'pagina' (il browser dà il microfono solo a una pagina protetta, e questa non lo è) o 'no'. */
    get can() { return mic.can; },
    /** Accende o spegne. → '' se ci ha pensato lei; 'pagina' o 'no' se qui non si può, e lo deve dire chi chiama. */
    toggle() {
      if (!isOn()) return '';
      if (mic.state !== 'spento') { hush(); return ''; }
      if (mic.can !== 'si') return mic.can;
      mixer.unlock();
      open();
      return '';
    },
    mute(id, v) { if (v) muted.add(id); else muted.delete(id); place(); },
    muted: (id) => muted.has(id),
    setVolume(v) { loud = v; mixer.setVolume(v); },
    unlock: () => mixer.unlock(),
    /** Un altro microfono, anche mentre si parla. */
    setDevice(id) { if (id === mic.device) return; mic.device = id; if (mic.state !== 'spento') open(); },
    /** Qualcuno sta parlando, chi gioca qui compreso: la musica gli fa posto. */
    get speaking() { return this.hearing || mixer.self > 0; },
    /** Si sente parlare qualcun altro: anche effetti e motori gli fanno posto. */
    get hearing() { return loud > 0 && mixer.talking.length > 0; },
    /** A ogni fotogramma di gara, coi kart da cui si ascolta; senza niente fuori dalla gara. */
    update(frame = null, ears = null) { if (!frame && !view) return; view = frame && { karts: frame.karts, ears }; place(); },
    /** Chi si sente parlare adesso, dal più forte: [{id, seat, level: 0..1}]. */
    get talking() { return mixer.talking.map((e) => ({ ...e, seat: room?.members.find((m) => m.id === e.id)?.seat ?? -1 })); },
    /** La voce di chi guida il kart `seat`, per il simbolo accanto al nome: {vol: 0..1, level: 0..1, off}. `level`: sta parlando; `off`: silenziato da chi gioca qui. null se non ha il microfono acceso o è troppo lontano. */
    mark(seat) {
      const m = seat >= 0 && isOn() ? room.members.find((q) => q.seat === seat && q.id !== conn.me) : null;
      if (!m?.mic) return null;
      const vol = mixer.volume(m.id), off = muted.has(m.id);
      return vol > 0 || off ? { vol, level: mixer.talking.find((e) => e.id === m.id)?.level ?? 0, off } : null;
    },
    /** Il livello della propria voce, 0 se si tace. */
    get self() { return mixer.self; },
  };
}
