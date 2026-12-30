// Gara in locale: passo fisso con accumulatore, interpolazione tra gli ultimi due stati, pausa.
import { TICK, PHASE, MODE, NO_INPUT } from '/shared/constants.js';
import { lerp, lerpAngle, dist2 } from '/shared/math.js';
import { createRace } from '/shared/sim/race.js';
import { createTally } from '/shared/progress/tally.js';
import { createRecorder, createGhost } from './ghost.js';

const STEP_MS = 1000 / TICK;
const HURRY_MS = 11;             // avanti veloce: quanto calcolo per fotogramma
const MAX_CATCHUP_MS = 130;      // dopo un blocco la gara riprende da dov'era, non corre a recuperare
const TELEPORT2 = 90 * 90;       // oltre questa distanza in un tick è una ricomparsa: niente interpolazione
const BUTTONS = ['accel', 'brake', 'drift', 'item', 'look'];

/** `ghost`: fantasma impacchettato da riproporre (solo prova a tempo). */
export function createLocalSession(config, localIdxs, { ghost: packedGhost = null } = {}) {
  // Sullo stesso schermo nessuno perde la gara perché un amico è arrivato molto prima: si aspettano tutti.
  const race = createRace({ ...config, waitAll: localIdxs.length > 1 });
  const trial = config.mode === MODE.TRIAL;
  const ghost = trial ? createGhost(packedGhost) : null;
  const recorder = trial ? createRecorder() : null;
  const tally = localIdxs.length ? createTally(race) : null;   // senza persone (la gara del titolo) non c'è nulla da contare
  const inputs = localIdxs.map(() => ({ ...NO_INPUT }));
  const latch = localIdxs.map(() => ({}));
  const prev = race.karts.map((k) => ({ x: k.x, y: k.y, z: k.z, ang: k.ang }));
  const views = race.karts.map(() => ({}));
  const ghostView = {};
  let prevEnts = new Map();
  let acc = 0, last = null, events = [], goTick = null, dead = false;

  function remember() {
    race.karts.forEach((k, i) => { const p = prev[i]; p.x = k.x; p.y = k.y; p.z = k.z; p.ang = k.ang; });
    prevEnts = new Map(race.entities.map((e) => [e.eid, { x: e.x, y: e.y, z: e.z }]));
  }

  function step() {
    remember();
    localIdxs.forEach((idx, n) => {
      const merged = { ...inputs[n] };
      // Un tocco più breve di un tick resterebbe invisibile alla simulazione.
      for (const b of BUTTONS) if (latch[n][b]) merged[b] = true;
      if (latch[n].aim && !merged.aim) merged.aim = latch[n].aim;
      latch[n] = {};
      race.setInput(idx, merged);
    });
    const before = race.phase;
    race.step();
    tally?.step();
    if (before === PHASE.COUNTDOWN && race.phase !== PHASE.COUNTDOWN) goTick = race.tick;
    for (const e of race.events) { e.tick = race.tick; events.push(e); }
    if (recorder && goTick !== null) recorder.sample(race.karts[localIdxs[0]], race.tick - goTick);
    if (ghost) updateDelta();
  }

  function updateDelta() {
    const me = race.karts[localIdxs[0]];
    if (goTick === null || me.finished) return;
    const t = ghost.tickAt(me.prog);
    session.ghostDelta = t === null ? null : (race.tick - goTick - t) / TICK;
  }

  function kartView(k, i, a) {
    const v = Object.assign(views[i], k), p = prev[i];
    if (dist2(p.x, p.y, k.x, k.y) < TELEPORT2) {
      v.x = lerp(p.x, k.x, a); v.y = lerp(p.y, k.y, a); v.z = lerp(p.z, k.z, a); v.ang = lerpAngle(p.ang, k.ang, a);
    }
    return v;
  }

  function ghostKart(a) {
    const g = ghost.at(goTick === null ? 0 : race.tick - goTick - 1 + a);
    if (g.ended) return null;
    const boost = g.boost ? 10 : 0;
    return Object.assign(ghostView, race.karts[localIdxs[0]], {
      idx: race.karts.length, id: 'fantasma', name: 'Fantasma', char: ghost.char, body: ghost.body, ...ghost.look, color: undefined, bot: true, isGhost: true, ghostT: 60,
      x: g.x, y: g.y, z: g.z, ang: g.ang, steer: g.steer, drift: g.drift, driftLv: 0, gliding: g.gliding, onGround: g.onGround,
      boostT: boost, spinT: 0, squashT: 0, starT: 0, shrinkT: 0, bulletT: 0, inkT: 0, invT: 0, plantT: 0, pepperT: 0, respawnT: 0, stallT: 0,
      held: null, orbit: null, items: [null, null], rank: 0, finished: false, out: false,
    });
  }

  const session = {
    kind: 'local', race, states: race.states, localIdxs, config,
    paused: false,
    ghost, ghostDelta: null,       // secondi: negativo = in vantaggio sul fantasma
    hurry: false,                  // avanti veloce fino alla fine, per chi è già fuori
    earned: null,                  // {outcome, rewards} dopo l'arrivo
    outcome: (about) => tally.outcome(about),
    /** Pista dello stato attuale: cambia durante la gara. */
    get track() { return race.track; },
    get recorder() { return recorder; },
    get goTick() { return goTick; },

    setInput(n, input) {
      if (!inputs[n]) return;
      inputs[n] = input;
      for (const b of BUTTONS) if (input[b]) latch[n][b] = true;
      if (input.aim) latch[n].aim = input.aim;
    },
    update(nowMs) {
      if (dead) return;
      if (last === null || session.paused) { last = nowMs; return; }
      if (session.hurry && race.phase === PHASE.RACING) {
        const until = performance.now() + HURRY_MS;
        do step(); while (race.phase === PHASE.RACING && performance.now() < until);
        last = nowMs; acc = 0; events = events.filter((e) => e.type === 'raceOver' || e.type === 'eliminated');
        return;
      }
      acc += Math.min(MAX_CATCHUP_MS, Math.max(0, nowMs - last));
      last = nowMs;
      while (acc >= STEP_MS && !race.rule?.hold) { acc -= STEP_MS; step(); }
      if (race.rule?.hold) acc = 0;                // una lezione aspetta che si prema il tasto: il tempo non passa
    },
    frame() {
      const a = Math.min(1, acc / STEP_MS);
      const karts = race.karts.map((k, i) => kartView(k, i, a));
      if (ghost) { const g = ghostKart(a); if (g) karts.push(g); }
      const entities = race.entities.map((e) => {
        const p = prevEnts.get(e.eid);
        if (!p || dist2(p.x, p.y, e.x, e.y) > TELEPORT2) return e;
        return { ...e, x: lerp(p.x, e.x, a), y: lerp(p.y, e.y, a), z: lerp(p.z, e.z, a) };
      });
      return {
        tick: race.tick, time: (race.tick - 1 + a) / TICK, phase: race.phase, countdown: race.countdown,
        karts, entities, boxes: race.boxes, coinsT: race.coinsT, trackState: race.trackState, stateWarn: race.stateWarn, race,
      };
    },
    drainEvents() { const e = events; events = []; return e; },
    setPaused(b) { session.paused = !!b; if (!b) last = null; },
    destroy() { dead = true; events = []; },
  };
  return session;
}
