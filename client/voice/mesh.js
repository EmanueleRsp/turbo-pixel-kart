// I collegamenti tra i browser: uno per coppia, diretti, senza server esterni. Contratto: docs/CONTRATTI.md, sezione 30.
// Offre chi ha l'id più basso, così due offerte non si incrociano mai. Una negoziazione sola: accendere e spegnere il microfono cambia la traccia e basta.
const GATHER_MS = 1000;              // quanto si aspettano gli indirizzi di questo computer prima di mandare ciò che c'è
const ANSWER_MS = 8000, LOST_MS = 4000;
const STUCK_MS = 12000;              // dopo quanto, senza collegarsi, si dice che la voce non passa
const WAITS = [500, 2000, 5000, 10000, 15000];
const BITRATE = 64000, BUFFER_MS = 40;

/** `send(msg)`: al server della lobby. `heard(id, stream)`: è arrivata la voce di qualcuno. `gone(id)`: non c'è più. `stuck(id)`: con lui non ci si riesce a collegare. */
export function createMesh({ send, heard, gone, stuck = () => {}, Peer, delay, cancelDelay }) {
  const links = new Map(), tries = new Map(), waits = new Map();     // waits: id → il timer di chi non è ancora collegato; resta finché non ci si collega, così si avvisa una volta
  let me = -1, visit = 0, track = null;

  const calm = (id) => { cancelDelay(waits.get(id)); waits.delete(id); };
  function drop(id) {
    const link = links.get(id);
    if (!link) return;
    links.delete(id);
    cancelDelay(link.timer);
    link.pc.ontrack = link.pc.onconnectionstatechange = null;
    link.pc.close();
    gone(id);
  }
  /** Un collegamento nuovo al posto di quello che c'era. `key`: a quale ingresso di tutti e due appartiene. */
  function open(id, key) {
    drop(id);
    const pc = new Peer({ iceServers: [] }), link = { id, key, pc, n: 0, sender: null, timer: null };
    links.set(id, link);
    if (!waits.has(id)) waits.set(id, delay(() => stuck(id), STUCK_MS));
    pc.ontrack = (e) => {
      try { if ('jitterBufferTarget' in e.receiver) e.receiver.jitterBufferTarget = BUFFER_MS; } catch { /* si tiene l'attesa del browser */ }
      heard(id, e.streams[0] ?? new MediaStream([e.track]));
    };
    pc.onconnectionstatechange = () => {
      const s = pc.connectionState;
      if (s === 'connected') { tries.delete(id); calm(id); cancelDelay(link.timer); link.timer = null; }
      else if (s === 'failed') again(link, 0);
      else if (s === 'disconnected') again(link, LOST_MS);     // spesso torna da solo
    };
    return link;
  }
  /** Tra `ms`, se non si è ancora collegati, ci riprova chi offre: l'altro aspetta. */
  function again(link, ms) {
    if (me > link.id) return;
    cancelDelay(link.timer);
    link.timer = delay(() => {
      if (links.get(link.id) !== link || link.pc.connectionState === 'connected') return;
      const n = tries.get(link.id) ?? 0;
      tries.set(link.id, n + 1);
      link.timer = delay(() => { if (links.get(link.id) === link) offer(open(link.id, link.key)); }, WAITS[Math.min(n, WAITS.length - 1)]);
    }, ms);
  }
  const alive = (link) => links.get(link.id) === link;
  function gathered(pc) {
    if (pc.iceGatheringState === 'complete') return null;
    return new Promise((ok) => {
      const t = delay(ok, GATHER_MS);
      pc.onicegatheringstatechange = () => { if (pc.iceGatheringState === 'complete') { cancelDelay(t); ok(); } };
    });
  }
  function tune(link) {
    try { const p = link.sender.getParameters(); if (p.encodings?.length) { p.encodings[0].maxBitrate = BITRATE; link.sender.setParameters(p).catch(() => {}); } } catch { /* si tiene la banda del browser */ }
  }

  async function offer(link) {
    const { pc } = link, n = link.n = 1 + Math.floor(Math.random() * 2 ** 31);
    try {
      link.sender = pc.addTransceiver('audio', { direction: 'sendrecv' }).sender;
      await link.sender.replaceTrack(track);
      await pc.setLocalDescription(await pc.createOffer());
      await gathered(pc);
      if (!alive(link)) return;
      send({ t: 'rtc', to: link.id, n, k: 'offer', sdp: pc.localDescription.sdp });
      again(link, ANSWER_MS);
    } catch { if (alive(link)) again(link, 0); }
  }
  async function answer(link, sdp) {
    const { pc } = link;
    try {
      await pc.setRemoteDescription({ type: 'offer', sdp });
      // Si risponde sul canale che l'offerta ha aperto: uno nuovo l'altro non lo sentirebbe.
      const [line] = pc.getTransceivers();
      line.direction = 'sendrecv';
      link.sender = line.sender;
      await link.sender.replaceTrack(track);
      await pc.setLocalDescription(await pc.createAnswer());
      await gathered(pc);
      if (!alive(link)) return;
      send({ t: 'rtc', to: link.id, n: link.n, k: 'answer', sdp: pc.localDescription.sdp });
      tune(link);
    } catch { if (alive(link)) drop(link.id); }       // chi offre ci riprova
  }

  return {
    links,
    /** Chi c'è adesso. Ci si collega a chi ha il microfono acceso, o a tutti se è acceso il proprio; i collegamenti fatti restano. `on`: la chat c'è. */
    sync(members, myId, on) {
      me = myId; visit = members.find((m) => m.id === me)?.visit ?? 0;
      const here = new Map(on ? members.filter((m) => m.on && m.id !== me).map((m) => [m.id, m]) : []);
      for (const id of [...links.keys()]) if (!here.has(id)) { drop(id); tries.delete(id); }
      for (const id of [...waits.keys()]) if (!here.has(id)) calm(id);       // anche di chi non ha più un collegamento: la sua offerta non andava bene
      for (const [id, m] of here) {
        const key = `${visit}:${m.visit}`, had = links.get(id);
        if (had?.key === key) continue;
        // Uno dei due è rientrato: il collegamento di prima è di una pagina che non c'è più.
        if (had) { drop(id); tries.delete(id); calm(id); }
        if (me < id && (track || m.mic)) offer(open(id, key));
      }
    },
    signal({ from, visit: theirs, n, k, sdp }) {
      if (k === 'offer' && from < me) { const link = open(from, `${visit}:${theirs}`); link.n = n; answer(link, sdp); return; }
      const link = links.get(from);
      if (k !== 'answer' || !link || link.n !== n || link.pc.signalingState !== 'have-local-offer') return;    // risposta a un'offerta di prima
      link.pc.setRemoteDescription({ type: 'answer', sdp }).then(() => tune(link), () => { if (alive(link)) again(link, 0); });
    },
    /** La propria voce, o null a microfono spento. */
    setTrack(t) { track = t; for (const { sender } of links.values()) sender?.replaceTrack(t).catch(() => {}); },
    reset() { for (const id of [...links.keys()]) drop(id); for (const id of [...waits.keys()]) calm(id); tries.clear(); track = null; },
  };
}
