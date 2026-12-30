// La moviola: registra le pose della gara mentre la si gioca e ne ricava fino a tre scene: il colpo più crudele, il sorpasso decisivo e l'arrivo.
// Guarda solo i fotogrammi mostrati, quindi vale uguale da soli, sullo stesso schermo e in LAN. Contratto: docs/CONTRATTI.md, sezione 16.
import { MODE, PHASE, TICK } from '/shared/constants.js';
import { lerp, lerpAngle } from '/shared/math.js';
import { createPasses } from './passes.js';

const EVERY = TICK / 30 - 0.05;   // al massimo 30 pose al secondo
const KEEP = 8 * TICK;            // quanto indietro si può tornare
const JUDGE = 150;                // un colpo si giudica due secondi e mezzo dopo, quando si vede che cosa è costato
const CRUEL = 5;                  // sotto questo punteggio nessuno se lo ricorda
const PHOTO = 6;                  // fotofinish: distacco sotto un decimo di secondo
const NEAR = 90;                  // oltre un secondo e mezzo chi segue non entra nella ripresa
const LATE = 3 * TICK;            // un sorpasso così vicino al traguardo sta nella scena dell'arrivo, che parte prima
const TELEPORT = 90;
const MAX_ENTS = 40;

/** Campi numerici di un kart che cambiano il disegno; poi flag, testi e orbita. `angle` e `mix` si interpolano, gli altri scattano. */
const NUMS = ['x', 'y', 'z', 'ang', 'vx', 'vy', 'vz', 'speed', 'steer', 'pitch', 'spinT', 'trickT', 'squashT', 'shrinkT', 'starT', 'bulletT', 'ghostT', 'invT', 'boostT',
  'boostMul', 'plantT', 'respawnT', 'stallT', 'slipT', 'surf', 'drift', 'driftLv', 'balloons', 'rank', 'coins',
  'crateT', 'crateN', 'shieldT', 'cloudT', 'veilT', 'pow'];
const MIXED = NUMS.indexOf('slipT') + 1, ANG = NUMS.indexOf('ang');
const FLAGS = ['onGround', 'gliding', 'antigrav', 'finished', 'out'];
const AT_FLAGS = NUMS.length, AT_SPIN = AT_FLAGS + 1, AT_HELD = AT_SPIN + 1, AT_ORBIT = AT_HELD + 1, KF = AT_ORBIT + 4;
const EF = 9;                     // eid, tipo, x, y, z, ang, t, r, potenziato
/** Eventi che nella scena rifanno scintille, botti e schizzi. */
const SHOWN = new Set(['itemHit', 'rivalHit', 'explosion', 'bump', 'wall', 'land', 'trick', 'miniTurbo', 'coinsLost', 'balloonLost', 'balloonStolen', 'eliminated', 'entityGone', 'shellBounce',
  'blocked', 'boxHit', 'starStart', 'bulletStart', 'horn', 'plantBite', 'ink', 'lightning', 'fall', 'finish', 'steal', 'shieldPop', 'cloudOn', 'crateOn', 'veilOn', 'veilOff', 'glideStart', 'antigravBoost', 'boost']);

/**
 * Tempo della scena: si corre, si rallenta verso il momento che conta, ci si ferma un attimo, si riparte.
 * `run` (a velocità `v0`, se c'è), `lead` e `tail` in secondi di proiezione, `v0 → slow → v1` in tick al secondo.
 */
const PACE = {
  colpo: { lead: 2.3, freeze: 0, tail: 2.7, v0: 60, slow: 13, v1: 46 },
  sorpasso: { lead: 1.6, freeze: 0, tail: 1.8, v0: 60, slow: 16, v1: 46 },
  arrivo: { lead: 1.5, freeze: 0, tail: 1.5, v0: 60, slow: 13, v1: 45 },
  foto: { lead: 1.6, freeze: 0.7, tail: 1.3, v0: 60, slow: 9, v1: 45 },
};
const travel = (t, len, a, b) => a * t + ((b - a) * t * t) / (2 * len);      // spazio fatto passando da velocità a a b in len
const before = (p) => (p.run || 0) * p.v0 + travel(p.lead, p.lead, p.v0, p.slow), after = (p) => travel(p.tail, p.tail, p.slow, p.v1);
const lengthOf = (p) => (p.run || 0) + p.lead + p.freeze + p.tail;
/** Tick mostrato dopo `s` secondi di proiezione; `key` è il tick del momento che conta. */
function tickAt(p, key, s) {
  if (p.run) { if (s < p.run) return key - before(p) + s * p.v0; s -= p.run; }
  if (s < p.lead) return key - travel(p.lead, p.lead, p.v0, p.slow) + travel(s, p.lead, p.v0, p.slow);
  if (s < p.lead + p.freeze) return key;
  return key + travel(Math.min(p.tail, s - p.lead - p.freeze), p.tail, p.slow, p.v1);
}

/**
 * Quanto è stato crudele un colpo. `lost`: posizioni perse; `done`: parte di gara fatta (0..1); `duel`: persona contro persona;
 * `self`: se l'è fatto da sé; `victims`: quanti ne ha presi insieme; `end`: ha chiuso la battaglia, e allora si rivede comunque.
 */
export function cruelty({ kind, item, lost = 0, done = 0, duel = false, leader = false, victims = 1, fell = false, out = false, self = false, end = false }) {
  return ({ tumble: 1.5, squash: 1.2, spin: 1, zap: 0.2 }[kind] ?? 1) + Math.min(8, Math.max(0, lost)) * 0.8 + 3 * Math.max(0, (done - 0.66) / 0.34) + (done > 0.95 ? 1.5 : 0)
    + (duel ? 2.5 : 0) + (leader ? 1.5 : 0) + (fell ? 1.5 : 0) + (out ? 3.5 : 0) + (end ? CRUEL : 0) + (item === 'corona' ? 1 : 0) + Math.min(1.5, (victims - 1) * 0.5) - (self ? 1 : 0);
}

/** `session`: la gara da registrare (locale o in rete). */
export function createReel(session) {
  const { race } = session, n = race.karts.length, words = [null], wordId = new Map([[null, 0]]);
  const free = [];                 // pose da riusare: in gara la moviola non lascia nulla da raccogliere
  let ring = [], events = [], hits = [], crime = null, arrival = null, made = 0;

  const word = (s) => {
    if (s == null) return 0;
    let i = wordId.get(s);
    if (i === undefined) { i = words.length; words.push(s); wordId.set(s, i); }
    return i;
  };
  const newPose = () => { made++; return { t: 0, tick: 0, hazard: 0, state: 1, used: 0, ne: 0, k: new Float32Array(n * KF), e: new Float32Array(MAX_ENTS * EF), boxes: new Float32Array(race.boxes.length), coins: new Float32Array(race.coinsT.length) }; };
  const release = (p) => { if (--p.used === 0) free.push(p); };

  function write(frame, t) {
    const p = free.pop() || newPose();
    p.used = 1; p.t = t; p.tick = frame.tick; p.hazard = race.hazardTick; p.state = frame.trackState || 1;
    for (let i = 0; i < n; i++) {
      const k = frame.karts[i], o = i * KF, d = p.k;
      for (let f = 0; f < AT_FLAGS; f++) d[o + f] = k[NUMS[f]] || 0;
      let bits = 0;
      for (let f = 0; f < FLAGS.length; f++) if (k[FLAGS[f]]) bits |= 1 << f;
      d[o + AT_FLAGS] = bits; d[o + AT_SPIN] = word(k.spinKind); d[o + AT_HELD] = word(k.held?.id);
      const orb = k.orbit;
      d[o + AT_ORBIT] = orb ? word(orb.id) : 0; d[o + AT_ORBIT + 1] = orb?.n || 0; d[o + AT_ORBIT + 2] = orb?.phase || 0; d[o + AT_ORBIT + 3] = orb?.list ? word(orb.list.join()) : 0;
    }
    let c = 0;
    for (const e of frame.entities) {
      if (e.dead || c === MAX_ENTS) continue;
      const o = c++ * EF, d = p.e;
      d[o] = e.eid; d[o + 1] = word(e.type); d[o + 2] = e.x; d[o + 3] = e.y; d[o + 4] = e.z || 0; d[o + 5] = e.ang || 0; d[o + 6] = e.t || 0; d[o + 7] = e.r || 0; d[o + 8] = e.pow ? 1 : 0;
    }
    p.ne = c;
    p.boxes.set(frame.boxes); p.coins.set(frame.coinsT);
    return p;
  }

  /** Un pezzo di pellicola che non si butta più. */
  function cut(from, to) {
    const poses = ring.filter((p) => p.t >= from - 4 && p.t <= to + 4);
    for (const p of poses) p.used++;
    return { poses, events: events.filter((e) => e.tick >= from && e.tick <= to) };
  }
  const drop = (clip) => clip?.poses.forEach(release);

  const human = (i) => !!race.karts[i] && !race.config.players[i]?.bot && !race.karts[i].bot;
  const passes = race.config.mode === MODE.BATTLE ? null : createPasses(session, { human, drop, cut: (tick) => cut(tick - before(PACE.sorpasso), tick + after(PACE.sorpasso)) });
  /** Parte di gara fatta da un kart. */
  const done = (k) => (race.config.mode === MODE.BATTLE ? 0.5 : k.prog / Math.max(1, race.config.laps * (race.track.lapUnit || race.track.length)));

  function noteHit(e) {
    const k = race.karts[e.k], self = e.by === e.k;
    if (!k || !(e.by >= 0) || !(human(e.k) || human(e.by))) return;
    const same = hits.find((h) => h.by === e.by && h.item === e.item && Math.abs(h.tick - e.tick) < 4);
    if (same) { same.victims++; if (human(same.k) || !human(e.k)) return; same.k = e.k; same.rank = k.rank; same.leader = k.rank === 1; same.done = done(k); same.self = self; same.duel = !self && human(e.k) && human(e.by); return; }
    hits.push({ tick: e.tick, k: e.k, by: e.by, item: e.item, kind: e.kind, rank: k.rank, leader: k.rank === 1 && n > 2, done: done(k), duel: !self && human(e.k) && human(e.by), self, victims: 1, fell: false, out: false, end: false });
  }

  function judge(h) {
    const lost = race.config.mode === MODE.BATTLE ? 0 : race.karts[h.k].rank - h.rank, score = cruelty({ ...h, lost });
    if (score < CRUEL || (crime && crime.score >= score)) return;
    drop(crime?.clip);
    const from = h.tick - before(PACE.colpo), to = h.tick + after(PACE.colpo);
    crime = { ...h, lost: Math.max(0, lost), score, clip: cut(from, to) };
  }

  const reel = {
    /** Da chiamare a ogni fotogramma mostrato, con gli eventi appena consegnati. */
    push(frame, fresh = []) {
      if (frame.phase === PHASE.COUNTDOWN) return;
      const t = frame.time * TICK, last = ring[ring.length - 1];
      if (last && t < last.t - KEEP / 2) { ring.forEach(release); ring = []; hits = []; passes?.reset(); }      // l'orologio della rete è ripartito
      for (const e of fresh) {
        const tick = e.tick ?? frame.tick;
        if (SHOWN.has(e.type)) events.push({ ...e, tick });
        if (e.type === 'itemHit' || e.type === 'rivalHit') noteHit({ ...e, tick });
        else if (e.type === 'fall' || e.type === 'eliminated') for (const h of hits) { if (h.k === e.k && tick - h.tick < 90) h[e.type === 'fall' ? 'fell' : 'out'] = true; }
        else if (e.type === 'raceOver' && race.config.mode === MODE.BATTLE) { for (const h of hits) if (h.out && tick - h.tick < 4) h.end = true; }
        else if (e.type === 'finish' && !arrival && human(e.k)) { arrival = { k: e.k, tick: race.karts[e.k].finishTick || tick, clip: null }; passes?.close(e.k, arrival.tick); }
      }
      if (last && t < last.t + EVERY) return;
      ring.push(write(frame, t));
      passes?.push(frame, t);
      let old = 0;
      while (ring[old].t < t - KEEP) release(ring[old++]);
      if (old) ring.splice(0, old);
      old = 0;
      while (old < events.length && events[old].tick < t - KEEP) old++;
      if (old) events.splice(0, old);
      while (hits.length && t - hits[0].tick >= JUDGE) judge(hits.shift());
      if (arrival && !arrival.clip && t - arrival.tick >= NEAR + 8) shelve();
    },

    /** Le scene da mostrare, nell'ordine: prima il colpo, poi il sorpasso, poi l'arrivo. Si chiama una volta, a gara finita. */
    scenes() {
      while (hits.length) judge(hits.shift());
      const out = [];
      if (crime?.clip.poses.length > 20) {
        const { k, by, item, kind, lost, tick, self, victims, out: gone, done: at } = crime;
        out.push(scene('colpo', PACE.colpo, tick, crime.clip, { focus: [k, self ? null : by], photo: false, gap: null, hit: { item, kind, lost, self, victims, out: gone, last: race.config.laps > 1 && at > 1 - 1 / race.config.laps } }));
      }
      if (arrival && !arrival.clip) shelve();
      const pass = arrival && turning(out[0]), left = pass && arrival.tick - pass.tick;
      if (pass && left > LATE && pass.clip?.poses.length > 20) out.push(scene('sorpasso', PACE.sorpasso, pass.tick, pass.clip, { focus: [pass.by, pass.on], photo: false, gap: null, hit: null, pass: { ...pass, clip: null, left } }));
      if (arrival?.clip.poses.length > 20) out.push(arrivalScene(left <= LATE ? pass : null, left));
      return out;
    },
    /** Quanta memoria tiene, in byte: serve alle prove. */
    get bytes() { return made * 4 * (n * KF + MAX_ENTS * EF + race.boxes.length + race.coinsT.length); },
    get length() { return ring.length; },
  };

  /** L'arrivo si mette da parte; con più strada prima se il sorpasso decisivo è avvenuto lì. */
  function shelve() {
    const p = passes?.pick(arrival.k), back = p && arrival.tick - p.tick <= LATE ? arrival.tick - p.tick + TICK : 0;
    arrival.clip = cut(arrival.tick - Math.max(KEEP / 3, back), arrival.tick + NEAR);
  }

  /** Il sorpasso da raccontare, se non lo si vede già nella scena del colpo. */
  function turning(hit) {
    const p = passes?.pick(arrival.k);
    if (!p || (hit?.focus.includes(p.by) && hit.focus.includes(p.on) && p.tick >= hit.from && p.tick <= hit.to)) return null;
    return p;
  }

  /** Tick in cui un kart ha passato il traguardo, prima o dopo la bandiera; null se non ci è arrivato. */
  const lineTick = (k) => (k.finished ? k.finishTick : k.lateTick || null);

  function arrivalScene(pass, left) {
    const { k, clip } = arrival, tick = lineTick(race.karts[k]) ?? arrival.tick;
    let mate = null, gap = null;
    for (const o of race.karts) {
      const at = o.idx === k || o.out ? null : lineTick(o);
      if (at === null || at === undefined) continue;
      if (gap === null || Math.abs(at - tick) < Math.abs(gap)) { gap = at - tick; mate = o.idx; }
    }
    const photo = gap !== null && Math.abs(gap) < PHOTO, seen = gap !== null && Math.abs(gap) <= NEAR;
    const key = photo && gap < 0 ? tick + gap : tick, base = photo ? PACE.foto : PACE.arrivo, focus = [k, seen ? mate : null], other = pass && (pass.by === k ? pass.on : pass.by);
    // Un sorpasso negli ultimi metri: la scena parte poco prima, così si vede anche quello.
    const run = pass ? Math.max(0, (key - pass.tick + 40 - before(base)) / base.v0) : 0;
    if (pass && other !== mate) focus.push(other);
    const s = scene('arrivo', { ...base, run }, key, clip, { focus, photo, gap: seen ? gap : null, hit: null, pass: pass && { ...pass, clip: null, left }, run: run / (run + lengthOf(base)) });
    // In rete la posa mostrata può essere un soffio avanti o indietro: chi conta passa sulla linea al suo tick, o la foto direbbe un'altra cosa.
    for (const i of s.focus) if (i !== null) s.shift[i] = drift(clip.poses, i, lineTick(race.karts[i]));
    return s;
  }

  /** Di quanti tick la pellicola di un kart è sfasata rispetto al suo arrivo vero. Entro il tick va lasciata stare: dice chi è passato di un soffio. */
  function drift(poses, i, tick) {
    const { x, y, ang } = race.track.finish, c = Math.cos(ang), s = Math.sin(ang), o = i * KF, d = (p) => (p.k[o] - x) * c + (p.k[o + 1] - y) * s;
    let best = 0, far = 12;
    for (let j = 1; j < poses.length; j++) {
      const a = d(poses[j - 1]), b = d(poses[j]);
      if (a >= 0 || b < 0 || b - a > TELEPORT) continue;
      const off = poses[j - 1].t + ((poses[j].t - poses[j - 1].t) * -a) / (b - a) - tick;
      if (Math.abs(off) < far) { far = Math.abs(off); best = off; }
    }
    return best > -1.05 && best < 0.05 ? 0 : best + 0.5;
  }

  function scene(kind, pace, key, clip, about) {
    const { poses } = clip, seconds = lengthOf(pace), first = poses[0].t, last = poses[poses.length - 1].t;
    const now = session.frame().karts, views = race.karts.map((k) => ({ ...now[k.idx], inkT: 0, pepperT: 0, startCharge: 0, items: [null, null] }));
    const ents = Array.from({ length: MAX_ENTS }, () => ({})), shift = new Float32Array(n);
    let hint = 1;
    const seek = (t) => {
      t = Math.max(first, Math.min(last, t));
      if (poses[hint - 1].t > t) hint = 1;
      while (hint < poses.length - 1 && poses[hint].t < t) hint++;
      const a = poses[hint - 1], b = poses[hint];
      return [a, b, Math.max(0, Math.min(1, (t - a.t) / (b.t - a.t || 1)))];
    };
    const spotOf = (i, t) => {
      const [a, b, f] = seek(t + shift[i]), o = i * KF, A = a.k, B = b.k, jump = Math.abs(A[o] - B[o]) + Math.abs(A[o + 1] - B[o + 1]) > TELEPORT, g = jump ? 0 : f;
      return { x: lerp(A[o], B[o], g), y: lerp(A[o + 1], B[o + 1], g), z: lerp(A[o + 2], B[o + 2], g), ang: lerpAngle(A[o + ANG], B[o + ANG], g) };
    };
    function pose(v, i, t) {
      const [a, b, f] = seek(t + shift[i]), o = i * KF, A = a.k, B = b.k, jump = Math.abs(A[o] - B[o]) + Math.abs(A[o + 1] - B[o + 1]) > TELEPORT;
      for (let j = 0; j < AT_FLAGS; j++) {
        const p = A[o + j], q = B[o + j];
        // Un contatore che riparte non si interpola: tra 0 e 58 non c'è mai stato un 29.
        v[NUMS[j]] = jump || j >= MIXED || (j >= 10 && q > p) ? p : j === ANG ? lerpAngle(p, q, f) : lerp(p, q, f);
      }
      for (let j = 0; j < FLAGS.length; j++) v[FLAGS[j]] = !!((A[o + AT_FLAGS] >> j) & 1);
      v.spinKind = words[A[o + AT_SPIN]];
      v.held = A[o + AT_HELD] ? { id: words[A[o + AT_HELD]] } : null;
      const id = words[A[o + AT_ORBIT]], list = words[A[o + AT_ORBIT + 3]];
      v.orbit = id !== null ? { id, n: A[o + AT_ORBIT + 1], phase: lerpAngle(A[o + AT_ORBIT + 2], B[o + AT_ORBIT + 2], f), ...(list ? { list: list.split(',') } : {}) } : null;
    }
    const tick = (t) => tickAt(pace, key, t * seconds);
    return {
      kind, key, seconds, shift, ...about, from: key - before(pace), to: key + after(pace),
      /** Momento che conta, 0..1. */
      peak: ((pace.run || 0) + pace.lead) / seconds,
      tick,
      /** Quanto corre il tempo in quel punto rispetto al vero: serve a rallentare anche scintille e fumo. */
      rate(t) { const s = 0.004; return Math.max(0.02, (tick(Math.min(1, t + s)) - tick(t)) / (s * seconds * TICK)); },
      /** Dov'era un kart in quel punto della scena, senza comporre un fotogramma: lo usano le inquadrature. */
      spot: (i, t) => spotOf(i, tick(t)),
      stateAt: (t) => seek(tick(t))[0].state,
      /** Eventi tra due punti della scena, per rifare botti e scintille. */
      eventsIn(t0, t1) { const a = tick(t0), b = tick(t1); return clip.events.filter((e) => e.tick > a && e.tick <= b); },
      /** Fotogramma nel punto `t` (0..1), nella stessa forma di quelli della sessione. */
      at(t) {
        const now = tick(t), [a, b, f] = seek(now);
        views.forEach((v, i) => pose(v, i, now));
        const entities = [];
        for (let i = 0; i < a.ne; i++) {
          const o = i * EF, A = a.e, e = ents[i];
          e.eid = A[o]; e.type = words[A[o + 1]]; e.x = A[o + 2]; e.y = A[o + 3]; e.z = A[o + 4]; e.ang = A[o + 5]; e.t = A[o + 6]; e.r = A[o + 7]; e.pow = A[o + 8] === 1;
          for (let j = 0; j < b.ne; j++) {
            const q = j * EF, B = b.e;
            if (B[q] !== e.eid) continue;
            if (Math.abs(B[q + 2] - e.x) + Math.abs(B[q + 3] - e.y) < TELEPORT) { e.x = lerp(e.x, B[q + 2], f); e.y = lerp(e.y, B[q + 3], f); e.z = lerp(e.z, B[q + 4], f); e.ang = lerpAngle(e.ang, B[q + 5], f); e.t = lerp(e.t, B[q + 6], f); }
            break;
          }
          entities.push(e);
        }
        const at = lerp(a.tick, b.tick, f), hazardTick = lerp(a.hazard, b.hazard, f);
        return {
          tick: at, time: now / TICK, phase: PHASE.RACING, countdown: 0, karts: views, entities, boxes: a.boxes, coinsT: a.coins, trackState: a.state, stateWarn: 0, scene: kind,
          race: { config: race.config, track: session.states[a.state - 1], tick: at, hazardTick, trackState: a.state },
        };
      },
    };
  }
  return reel;
}
