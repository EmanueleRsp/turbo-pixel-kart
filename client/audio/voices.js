// I versi dei piloti in gara: rari, e solo di chi è vicino. Si ricavano dagli eventi che ogni schermo riceve già, quindi
// in LAN funzionano da soli e sulla rete non passa nulla. Regole pure, provate in Node: qui si decide chi, non si suona.
import { PHASE } from '/shared/constants.js';

export const QUIET = 13;          // secondi di silenzio tra un verso e l'altro
export const SAME = 45;           // e prima che lo stesso pilota lo rifaccia
const HOLD = 1.2;                 // il primo posto va tenuto un momento prima di vantarsene
const NEAR = 360;                 // oltre, non si capirebbe di chi è
/** Quante volte su cento un'occasione diventa un verso. */
const ODDS = { colpito: 45, colpo: 55, caduta: 55, primo: 60, ultimo: 35, vittoria: 100 };
/** Sempre lo stesso esito per la stessa occasione: niente dadi, così tutti gli schermi vicini sentono la stessa cosa. */
const roll = (k, what, tick) => { let h = Math.imul(k + 1, 374761393) ^ Math.imul(what.length * 31 + what.charCodeAt(0), 668265263) ^ Math.imul(Math.round(tick / 30), 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) % 100; };

/** Chi fa il suo verso, e quando. `hear(events, frame, locals, dt)` una volta a fotogramma → {k, char, local} o null; `locals` sono i kart di chi guarda. */
export function createVoices() {
  let time = 0, silent = 4, spoke = new Map(), leader = -1, led = 0, boasted = -1;
  const near = (k, frame, locals) => locals.includes(k.idx) || locals.some((i) => { const o = frame.karts[i]; return o && Math.hypot(o.x - k.x, o.y - k.y) < NEAR; });

  function speak(idx, what, frame, locals) {
    const k = frame.karts[idx];
    // Chi è invisibile tace: il verso direbbe che è lì accanto.
    if (!k || k.out || k.veilT > 0 || (what !== 'vittoria' && (time < silent || k.finished)) || time < (spoke.get(idx) ?? 0) || !near(k, frame, locals)) return null;
    if (roll(idx, what, frame.tick || 0) >= ODDS[what]) return null;
    silent = time + QUIET; spoke.set(idx, time + SAME);
    return { k: idx, char: k.char, local: locals.includes(idx) };
  }
  return {
    hear(events, frame, locals, dt) {
      time += dt;
      if (!frame || !locals.length) return null;
      let now = null;
      for (const e of events || []) {
        if (e.type === 'itemHit' && e.by >= 0 && e.by !== e.k) { const mine = locals.includes(e.by); now ||= speak(mine ? e.by : e.k, mine ? 'colpo' : 'colpito', frame, locals); }
        else if (e.type === 'fall') now ||= speak(e.k, 'caduta', frame, locals);
        else if (e.type === 'finalLap') now ||= speak(e.k, 'ultimo', frame, locals);
        else if (e.type === 'finish' && (e.rank ?? frame.karts[e.k]?.rank) === 1) now ||= speak(e.k, 'vittoria', frame, locals);
      }
      // Se in pista ci siete solo voi non c'è nessuno davanti a cui vantarsi.
      const rivals = frame.karts.some((k) => !k.isGhost && !locals.includes(k.idx));
      const first = rivals && frame.phase === PHASE.RACING ? frame.karts.find((k) => k.rank === 1 && !k.finished) : null;
      if ((first?.idx ?? -1) !== leader) { leader = first?.idx ?? -1; led = time; }
      else if (first && leader !== boasted && time - led > HOLD) { boasted = leader; now ||= speak(leader, 'primo', frame, locals); }
      return now;
    },
  };
}
