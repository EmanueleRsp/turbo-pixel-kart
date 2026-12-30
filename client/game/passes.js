// Il sorpasso decisivo: chi, all'ultimo giro, ha dato a una persona il posto con cui arriva. Lavora sulle posizioni mostrate, non sul
// numero in classifica: con due kart affiancati quello va e viene, e in rete arriva in ritardo su ciò che si vede.
import { locate, placeOn, sDelta } from '/shared/sim/progress.js';

const HOLD = 90;          // un sorpasso vale se tiene un secondo e mezzo
const CLOSE = 160;        // più lontani di così non si sono superati: uno dei due ha preso un'altra strada
const RETURN = 180;       // chi è ripartito da meno di tre secondi era in ritardo per quello
const TORN = 12;          // un vuoto più lungo tra due fotogrammi: il passaggio non si è visto
const TOP = 3;

/**
 * `human(i)`: è una persona; `cut(tick)` mette da parte la pellicola attorno a un tick, `drop(clip)` la rilascia.
 * Per ogni persona si tengono al massimo due sorpassi: l'ultimo, e quello che le ha tolto il primo posto.
 */
export function createPasses(session, { human, cut, drop }) {
  const { race } = session, { karts } = race, n = karts.length, people = karts.map((k) => k.idx).filter(human);
  const at = new Float64Array(n), fell = new Float64Array(n).fill(-1e9), back = new Float64Array(n).fill(-1e9), spot = {};
  // Una casella per coppia persona-kart: `side` 1 davanti, -1 dietro; `turn` tick del passaggio in prova, NaN se non ce n'è.
  const side = new Int8Array(n * n), gap = new Float64Array(n * n), turn = new Float64Array(n * n).fill(NaN), good = new Uint8Array(n * n);
  const last = [], lost = [];
  let before = null, closed = false;

  const unit = () => race.track.lapUnit || race.track.length;
  /** Ascissa lungo la pista del punto in cui un kart si disegna. */
  function along(k, v) {
    const { track } = race;
    spot.x = v.x; spot.y = v.y; spot.onGround = true;
    placeOn(track, spot, k.s); locate(track, spot);
    return spot.s;
  }
  /** Di quanto `a` è avanti a `b`. Da vicino conta dove li si vede: in rete il progresso di chi guida è quello dell'ultima istantanea, il kart no. */
  function lead(a, b) {
    const far = a.prog - b.prog, seen = (sDelta(race.track, at[a.idx], at[b.idx]) * unit()) / race.track.length;
    return Math.abs(far - seen) < 200 ? seen : far;
  }
  /** Quanti tra chi corre stanno davanti alla persona, secondo i sorpassi confermati. */
  const ahead = (i) => karts.reduce((c, o) => c + (o.idx !== i && !o.out && side[i * n + o.idx] < 0 ? 1 : 0), 0);

  function put(list, i, pass) {
    const old = list[i];
    list[i] = pass;
    if (old && last[i] !== old && lost[i] !== old) drop(old.clip);
  }

  function confirm({ i, j, up, tick, clip = true }) {
    const c = i * n + j, led = !ahead(i), passed = up ? j : i;
    side[c] = up ? 1 : -1; turn[c] = NaN;
    const place = ahead(i) + 1, late = back[passed] > tick - RETURN && fell[passed] < tick + HOLD / 2;
    // Un cambio di posto che non si può raccontare cancella comunque quello di prima, che non è più l'ultimo.
    const pass = good[c] && !late && (place <= TOP || (led && !up)) ? { by: up ? i : j, on: passed, up, tick, place: up ? place : place - 1, clip: clip ? cut(tick) : null } : null;
    if (!up && led) put(lost, i, pass);
    if (up && place === 1) put(lost, i, null);
    put(last, i, pass);
  }

  /** I passaggi confermati insieme si contano nell'ordine in cui sono avvenuti. */
  const settle = (ripe) => ripe.sort((a, b) => a.tick - b.tick).forEach(confirm);

  return {
    /** Da chiamare a ogni posa registrata, al tick `t`. */
    push(frame, t) {
      if (closed) return;
      for (const k of karts) {
        at[k.idx] = along(k, frame.karts[k.idx]);
        if (k.respawnT > 0) { if (t - back[k.idx] > 40) fell[k.idx] = t; back[k.idx] = t; }
      }
      for (const i of people) {
        if (karts[i].finished || karts[i].out) continue;
        const ripe = [];
        for (const o of karts) {
          const j = o.idx, c = i * n + j, d = lead(karts[i], o), was = gap[c];
          if (j === i || o.out) { turn[c] = NaN; continue; }
          const want = o.finished ? -1 : Math.sign(d) || side[c] || (karts[i].rank < o.rank ? 1 : -1);
          gap[c] = d;
          if (!side[c]) side[c] = want;
          if (want === side[c]) { turn[c] = NaN; continue; }
          if (Number.isNaN(turn[c])) {
            const f = was * d < 0 ? was / (was - d) : 1, a = frame.karts[i], b = frame.karts[j];
            turn[c] = before === null ? t : before + (t - before) * f;
            good[c] = t - (before ?? t) <= TORN && Math.hypot(a.x - b.x, a.y - b.y) <= CLOSE && karts[i].prog >= (race.config.laps - 1) * unit() ? 1 : 0;
          }
          if (t - turn[c] >= HOLD) ripe.push({ i, j, up: want > 0, tick: turn[c] });
        }
        settle(ripe);
      }
      before = t;
    },
    /** L'orologio è ripartito: ciò che era in prova non si può più datare. */
    reset() { turn.fill(NaN); before = null; fell.fill(-1e9); back.fill(-1e9); },
    /** La persona `i` è al traguardo: chi le stava davanti o dietro ci resta, anche se non c'è stato il tempo di confermarlo. */
    close(i, tick) {
      if (closed) return;
      closed = true;
      const order = race.finishOrder, mine = order.indexOf(i), ripe = [];
      for (const o of karts) {
        const c = i * n + o.idx, place = order.indexOf(o.idx), want = place >= 0 && place < mine ? -1 : 1;
        if (o.idx === i || o.out || !side[c] || want === side[c]) continue;
        if (Number.isNaN(turn[c])) good[c] = 0;      // passato sulla linea tra un fotogramma e l'altro: lo dice già il fotofinish
        ripe.push({ i, j: o.idx, up: want > 0, tick: Number.isNaN(turn[c]) ? tick : turn[c], clip: false });
      }
      settle(ripe);
      for (const p of people) if (p !== i) { put(last, p, null); put(lost, p, null); }
    },
    /** Il sorpasso da rivedere per la persona arrivata: chi le ha tolto il primo posto, o l'ultimo che le ha dato un posto sul podio. */
    pick(i) {
      const { rank } = karts[i], p = lost[i] || last[i];
      if (!p || (p === lost[i] ? rank === 1 : rank > TOP || rank !== (p.up ? p.place : p.place + 1))) return null;
      return p;
    },
  };
}
