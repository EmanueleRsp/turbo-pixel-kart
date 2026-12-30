// Sessione di gara in rete (interfaccia: docs/CONTRATTI.md, sezione 3). Il server fa girare la gara; qui si mostra il
// proprio kart previsto, gli altri dove li mette remote.js, e gli eventi al momento giusto.
import { BATTLE, PHASE, TICK, NO_INPUT } from '/shared/constants.js';
import { createRace } from '/shared/sim/race.js';
import { SnapshotDecoder, OwnDecoder } from '/shared/net/codec.js';
import { decodeFrame, encodeInputs } from '/shared/net/protocol.js';
import { createClock } from './clock.js';
import { createRemote } from './remote.js';
import { createPredictor } from './predict.js';
import { createEncore } from './encore.js';

const BUTTONS = ['accel', 'brake', 'drift', 'item', 'look'];
const REDUNDANT = 6;              // comandi ripetuti in ogni pacchetto
const STALE_MS = 450;             // senza istantanee da tanto il mondo si ferma invece di andare per conto suo
const SLEEP_MS = 700;             // update() non chiamata: la scheda era nascosta
const MAX_EVENTS = 300;
const WARM_CALLS = 2;             // update() prima di dirsi pronti: all'ingresso e nel primo fotogramma, poi si è disegnato
const PING_RACE = 500, PING_LOBBY = 2000;

/**
 * `conn`: da createConnection. `start`: messaggio del server {race, config, you}.
 * In più rispetto al contratto: `spectator`, `waiting` ({ready,total} mentre gli altri caricano), `notice` (testo da mostrare
 * o ''), `over` e `onOver(fn)` (il server ha chiuso la gara: si torna alla lobby).
 */
export function createNetSession(conn, start, { now = () => performance.now() } = {}) {
  const race = createRace(start.config);
  const spectator = start.you < 0, me = start.you;
  // Chi guarda prende in prestito il kart che segue: viste, HUD e suoni non devono sapere che non lo guida.
  const localIdxs = [spectator ? 0 : me];
  const clock = createClock(), remote = createRemote();
  const beside = { x: 0, y: 0, z: 0, ang: 0 };
  const predictor = spectator ? null : createPredictor(race, me, { near: (i, tick) => remote.truth(i, tick, beside) });
  const views = race.karts.map(() => ({}));
  const pose = { x: 0, y: 0, z: 0, ang: 0 };
  let snaps = new SnapshotDecoder(), owns = new OwnDecoder();
  let input = { ...NO_INPUT }, latch = {}, watchDir = 0;
  let queue = [], out = [];
  let dead = false, asked = false, lastUpdate = null, lastFrameAt = null, driving = false, applied = null, first = true, stale = false, resyncing = false;
  let sendTick = 0, calls = 0, told = false, encore = null;
  const overFns = new Set();
  const offs = [conn.on('frame', onFrame), conn.on('rtt', (ms) => clock.addRtt(ms)), conn.on('status', onStatus)];
  conn.pingEvery = PING_RACE;

  function onStatus(status) {
    if (status !== 'dentro') { stale = true; driving = false; }
    if (status === 'chiuso' || status === 'fermo') { session.closed = status === 'chiuso'; finish(conn.error || 'Collegamento perso.'); }
  }

  /** `final`: {order, late} del server, l'ordine d'arrivo con cui ha chiuso la gara: la tabella di tutti finisce uguale. */
  function finish(reason = '', final = null) {
    if (session.over) return;
    session.over = true;
    session.reason = reason;
    if (final?.order?.length === race.karts.length && final.late?.length === race.karts.length) session.final = { order: final.order, late: final.late };
    // Gara interrotta (l'ospite l'ha chiusa, il server non c'è più): per chi la mostra è finita, come le altre.
    race.phase = PHASE.FINISHED;
    for (const fn of overFns) fn(reason);
  }

  /**
   * Istante disegnato. Il kart previsto sta tra il penultimo e l'ultimo tick eseguito, quindi un tick prima dell'orologio:
   * tutto il resto si mostra allo stesso istante.
   */
  const shownTick = () => (clock.tick === null ? null : driving ? clock.tick - 1 : clock.tick);

  // --- in arrivo -------------------------------------------------------------------------------------------------
  function onFrame(bytes, at) {
    if (dead || !asked) return;
    let head, snap, own = null;
    try {
      head = decodeFrame(bytes);
      snap = snaps.decode(head.shared);
      if (head.own) own = owns.decode(head.own);
    } catch {
      // Flusso inutilizzabile: si chiede al server di ricominciare da un fotogramma chiave.
      resync();
      return;
    }
    resyncing = false;
    if (session.waiting) {
      session.waiting = null;
      // Si comincia a guardare dal primo in classifica.
      if (spectator) localIdxs[0] = Math.max(0, snap.karts.findIndex((k) => k.rank === 1));
    }
    lastFrameAt = at;
    clock.arrival(snap.tick, at, own ? head.margin : null);
    followTrack(snap);
    remote.push(snap, shownTick());
    for (const e of snap.events) queue.push(e);
    if (queue.length > MAX_EVENTS) queue.splice(0, queue.length - MAX_EVENTS);
    if (!predictor) return;
    const mine = own && !own.finished && !own.out && !snap.karts[me].bot && snap.phase !== PHASE.FINISHED;
    if (mine) {
      const go = snap.phase === PHASE.COUNTDOWN ? snap.tick + snap.countdown + 1 : -1;
      if (!driving) beginDriving(snap.tick, own, go);
      else predictor.reconcile(snap.tick, own, go);
    } else {
      if (driving) stopDriving();
      if (own) Object.assign(predictor.kart, own);
    }
  }

  /** La pista la cambia il server. Va adottata prima di rieseguire i comandi: da quel tick in poi il proprio kart corre già su quella nuova. */
  function followTrack(snap) {
    race.stateWarn = snap.stateWarn;
    if (snap.trackState === race.trackState || !race.states[snap.trackState - 1]) return;
    race.trackState = snap.trackState;
    race.stateTick = snap.tick;
  }

  function beginDriving(tick, own, go) {
    driving = true;
    const was = first ? null : { ...views[me] };
    predictor.stop();
    predictor.reconcile(tick, own, go);
    if (was && Math.hypot(was.x - own.x, was.y - own.y) < 90) {
      predictor.err.x = was.x - own.x; predictor.err.y = was.y - own.y;
    }
  }
  function stopDriving() {
    driving = false;
    if (clock.tick !== null) remote.adopt(me, clock.tick, views[me]);
    predictor.stop();
  }

  // --- avanzamento -----------------------------------------------------------------------------------------------
  function merged() {
    const m = { ...input };
    for (const b of BUTTONS) if (latch[b]) m[b] = true;
    if (latch.aim && !m.aim) m.aim = latch.aim;
    latch = {};
    return m;
  }

  function update(nowMs = now()) {
    if (dead) return;
    if (session.over) { if (session.final) (encore ||= createEncore(race)).update(now(), views); return; }
    asked = true;
    // «Pronto» solo dopo un disegno intero: il primo è il più pesante e, su un computer lento, si mangerebbe il conto alla rovescia.
    if (!told && ++calls > WARM_CALLS) { told = true; conn.send({ t: 'loaded', race: start.race }); }
    const t = now(); // orologio degli arrivi: `nowMs` può venire da requestAnimationFrame, che è un istante diverso
    const dt = lastUpdate === null ? 0 : (t - lastUpdate) / 1000;
    const slept = lastUpdate !== null && t - lastUpdate > SLEEP_MS;
    lastUpdate = t;
    if (!remote.latest) return;
    if (slept) wakeUp();
    stale = lastFrameAt === null || t - lastFrameAt > STALE_MS;
    if (stale) { clock.hold(t); remote.decay(dt); applyState(); return; }
    const tick = clock.advance(t, driving);
    remote.decay(dt);
    if (driving) {
      predictor.decay(dt);
      const goal = Math.floor(tick);
      if (goal - predictor.tick > 40) predictor.restart(goal - 1);
      let n = 0;
      while (predictor.tick < goal) { out.push(...predictor.advance(merged())); n++; }
      if (n) conn.sendBytes(encodeInputs(predictor.tick, predictor.recent(Math.min(12, REDUNDANT + n))));
    } else if (!spectator && !race.karts[me].finished && !race.karts[me].out) {
      // Non si guida ancora (rientro, scheda nascosta): i comandi che arrivano al server dicono che si è tornati.
      const goal = Math.max(remote.latest.tick, Math.floor(tick));
      if (goal > sendTick) { sendTick = goal; const p = merged(); conn.sendBytes(encodeInputs(goal, [pack(p)])); }
    }
    applyState();
    releaseEvents(tick);
    first = false;
  }
  const pack = (i) => { const p = [0, Math.round((i.steer || 0) * 127)]; BUTTONS.forEach((b, n) => { if (i[b]) p[0] |= 1 << n; }); if (i.aim > 0) p[0] |= 32; if (i.aim < 0) p[0] |= 64; return p; };

  /** Tornati da una scheda nascosta: si butta l'arretrato di suoni e si riparte dallo stato più recente. */
  function wakeUp() {
    queue = []; out = [];
    const last = remote.latest;
    remote.clear();
    remote.push(last, null);
    clock.reset();
    clock.arrival(last.tick, lastFrameAt);
    if (driving) predictor.stop();
    driving = false;
    first = true;
  }

  function resync() {
    // Ciò che era già in viaggio è illeggibile per forza: una richiesta sola basta.
    if (resyncing) return;
    resyncing = true;
    snaps = new SnapshotDecoder(); owns = new OwnDecoder();
    conn.send({ t: 'loaded', race: start.race, again: true });
  }

  /** Porta `race` allo stato mostrato: è quello che leggono HUD, audio e disegno. */
  function applyState() {
    const last = remote.latest, tick = shownTick() ?? last.tick;
    if (applied !== last) {
      applied = last;
      race.boxes = last.boxes; race.coinsT = last.coinsT; race.finishOrder = last.finishOrder;
    }
    for (let i = 0; i < race.karts.length; i++) {
      const v = views[i], k = race.karts[i];
      if (i === me && driving) { predictor.pose(Math.min(1, Math.max(0, tick + 1 - predictor.tick)), pose); Object.assign(v, k, pose); continue; }
      const src = remote.kart(i, tick, pose);
      Object.assign(k, src);
      Object.assign(v, k, pose);
      k.x = pose.x; k.y = pose.y; k.z = pose.z; k.ang = pose.ang;
    }
    race.entities = remote.entities(tick);
    const ahead = Math.round(tick - last.tick);
    race.phase = session.over ? PHASE.FINISHED : last.phase; race.countdown = last.countdown;
    if (!session.over && last.phase === PHASE.COUNTDOWN) {
      race.countdown = Math.max(0, last.countdown - ahead);
      if (race.countdown === 0) race.phase = PHASE.RACING;
    }
    race.timeLeft = last.timeLeft > 0 ? Math.min(BATTLE.seconds * TICK, Math.max(0, last.timeLeft - ahead)) : 0;   // prima del via si disegna un istante passato: non sono 3:01
    race.tick = Math.max(0, Math.floor(tick));
    race.hazardTick = Math.max(0, last.hazardTick + Math.floor(tick) - last.tick);
  }

  function releaseEvents(tick) {
    // Chi guida è avanti rispetto al server: gli eventi si sentono appena arrivano. Chi guarda è indietro: aspettano il loro tick.
    const keep = [];
    for (const e of queue) {
      if (e.tick > tick) { keep.push(e); continue; }
      if (!spectator && e.k === me && predictor.isEcho(e)) continue;
      out.push(e);
    }
    queue = keep;
    if (out.length > MAX_EVENTS) out.splice(0, out.length - MAX_EVENTS);
  }

  // --- interfaccia -----------------------------------------------------------------------------------------------
  const session = {
    kind: 'net', race, states: race.states, config: race.config, localIdxs, raceId: start.race,
    spectator, waiting: { ready: 0, total: 0 }, final: null, over: false, reason: '', closed: false, paused: false,
    clock, remote, predictor,
    /** Pista dello stato attuale: cambia durante la gara. */
    get track() { return race.track; },
    get driving() { return driving; },
    /** La schermata di gara ha già cominciato a farla avanzare. */
    get begun() { return asked; },
    get rtt() { return clock.rtt; },
    get notice() {
      if (session.over) return session.reason;
      if (conn.status !== 'dentro') return 'Collegamento perso: provo a rientrare…';
      if (session.waiting) return session.waiting.total > 1 ? `Aspetto gli altri: ${session.waiting.ready} su ${session.waiting.total}` : 'Preparo la gara…';
      return stale ? 'Rete lenta…' : '';
    },
    onOver(fn) { overFns.add(fn); if (session.over) fn(session.reason); return () => overFns.delete(fn); },

    setInput(n, i) {
      if (n !== 0) return;
      if (spectator) { follow(i); return; }
      input = i;
      for (const b of BUTTONS) if (i[b]) latch[b] = true;
      if (i.aim) latch.aim = i.aim;
    },
    update,
    frame() {
      if (!remote.latest) race.karts.forEach((k, i) => Object.assign(views[i], k));
      const tick = shownTick() ?? 0;
      return {
        tick: race.tick, time: tick / TICK, phase: race.phase, countdown: race.countdown,
        karts: views, entities: race.entities, boxes: race.boxes, coinsT: race.coinsT, trackState: race.trackState, stateWarn: race.stateWarn, race,
      };
    },
    drainEvents() { const e = out; out = []; return e; },
    setPaused() {}, // in rete il mondo non si ferma

    // Chiamati dalla lobby, che riceve i messaggi JSON.
    onLoading(msg) { if (session.waiting) session.waiting = { ready: msg.ready, total: msg.total }; },
    end: finish,
    /** Rientrati dopo una caduta nella stessa gara. */
    resume() {
      snaps = new SnapshotDecoder(); owns = new OwnDecoder();
      driving = false; resyncing = false; predictor?.stop();
      remote.clear(); clock.reset(); queue = []; first = true; lastFrameAt = null; sendTick = 0;
      asked = told = false;
    },
    destroy() {
      if (dead) return;
      dead = true;
      for (const off of offs) off();
      conn.pingEvery = PING_LOBBY;
      if (!session.over) conn.send({ t: 'quit', race: start.race });
      overFns.clear();
    },
  };

  /** Chi guarda cambia kart con sinistra e destra, nell'ordine della classifica. */
  function follow(i) {
    const dir = i.steer > 0.5 ? 1 : i.steer < -0.5 ? -1 : 0;
    if (dir && dir !== watchDir) {
      const order = race.standings(), at = order.indexOf(localIdxs[0]);
      localIdxs[0] = order[(at + dir + order.length) % order.length];
    }
    watchDir = dir;
  }
  return session;
}
