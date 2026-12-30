// Audio del gioco: musica chiptune, stacchi, effetti e motori, tutto sintetizzato. Contratto: docs/CONTRATTI.md, sezione 6.
import { MODE } from '/shared/constants.js';
import { leadingTeam } from '/shared/sim/teams.js';
import { createMaster } from './synth.js';
import { Music } from './music.js';
import { SfxPlayer } from './sfx.js';
import { Motors } from './motors.js';
import { soundFor } from './events.js';

const ROULETTE_EVERY = 0.075;
const clamp01 = (v) => Math.max(0, Math.min(1, Number(v) || 0));

/**
 * Finché il browser non concede l'audio (o se non esiste) ogni chiamata è innocua e l'ultima musica chiesta resta in attesa.
 * `makeContext` serve alle prove.
 */
export function createAudio({ makeContext } = {}) {
  let ctx = null, master = null, music = null, sfx = null, motors = null, broken = false, suspended = false;
  const vol = { music: 0.7, sfx: 0.8 };
  const DUCK = 0.2, DUCK_SFX = 0.4;           // quanto resta della musica e degli effetti mentre si parla in chat vocale: 14 e 8 dB in meno
  let ducked = false, duckedSfx = false;
  let wanted = null;                          // musica chiesta prima dello sblocco
  let roulette = [];                          // prossimo scatto della rotella, per giocatore locale
  let stars = new Set();                      // giocatori locali con la stella attiva

  const applyVolumes = (tau = 0.03) => {
    if (!master) return;
    const t = ctx.currentTime;
    // Percezione logaritmica: il quadrato rende il cursore uniforme all'orecchio.
    master.music.gain.setTargetAtTime(vol.music ** 2 * 0.95 * (ducked ? DUCK : 1), t, tau);
    master.sfx.gain.setTargetAtTime(vol.sfx ** 2 * 1.1 * (duckedSfx ? DUCK_SFX : 1), t, tau);
  };

  function build() {
    if (ctx || broken) return;
    try {
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!makeContext && !AC) { broken = true; return; }
      ctx = makeContext ? makeContext() : new AC({ latencyHint: 'interactive' });
      master = createMaster(ctx);
      master.music.gain.value = 0; master.sfx.gain.value = 0;
      applyVolumes();
      motors = new Motors(ctx, master.sfx);
      sfx = new SfxPlayer(ctx, master.sfx);
      music = new Music(ctx, master.music, () => motors.watchdog());
      if (wanted) music.set(wanted.key, wanted.final);
    } catch (err) {
      broken = true; ctx = null; music = null; sfx = null; motors = null;
      console.info('Audio non disponibile:', err?.message || err);
    }
  }
  const wake = () => { if (ctx && !suspended && ctx.state !== 'running' && ctx.state !== 'closed') ctx.resume?.()?.catch?.(() => {}); };
  const audible = () => ctx && !suspended && ctx.state === 'running';

  const verdict = (rank, count) => (rank === 1 ? 'vittoria' : rank <= Math.max(3, Math.ceil(count / 2)) ? 'piazzamento' : 'sconfitta');
  /** In battaglia non c'è un arrivo per ciascuno: la fine è una sola, spegne le stelle ancora accese e suona per il migliore di questo schermo. */
  function battleOver(ranks, count) {
    stars.clear(); music.setStar(false);
    if (ranks.length) api.jingle(verdict(Math.min(...ranks), count));
  }

  /** Coi cristalli non c'è classifica: o si sono presi tutti o no. */
  const crystalsOver = (race) => { stars.clear(); music.setStar(false); api.jingle(race.rule?.left === 0 ? 'vittoria' : 'sconfitta'); };

  const api = {
    get ready() { return !!ctx && ctx.state === 'running'; },

    /** Da chiamare in risposta a un gesto dell'utente; si può ripetere. */
    unlock() { build(); wake(); },

    music(key, { final = false } = {}) {
      wanted = key ? { key, final: !!final } : null;
      music?.set(key || null, !!final);
      if (!key) stars.clear();
    },
    jingle(name) { return audible() ? !!music.playJingle(name) : false; },
    sfx(name, opts) { return audible() ? sfx.play(name, opts) : false; },

    handleEvents(events, session, frame) {
      if (!ctx || !events?.length) return;
      const karts = frame?.karts || session?.race?.karts || [], localIdxs = session?.localIdxs || [];
      const info = { karts, localIdxs, seats: session?.spectator ? [] : localIdxs, theme: session?.track?.theme };
      // Ultimo giro e arrivo hanno il loro stacco: il suono del giro ci finirebbe sopra, stonato.
      const fanfare = new Set(events.filter((e) => e.type === 'finalLap' || e.type === 'finish').map((e) => e.k));
      for (const e of events) {
        const local = localIdxs.includes(e.k);
        if (audible() && !(e.type === 'lap' && fanfare.has(e.k))) {
          const s = soundFor(e, info);
          if (s) sfx.play(s.name, s);
        }
        if (local) api.localEvent(e, session, karts.length);
        else if (e.type === 'raceOver' && session?.race?.config?.mode === MODE.CRYSTALS) crystalsOver(session.race);
        else if (e.type === 'raceOver' && session?.race?.config?.mode === MODE.BATTLE) battleOver(localIdxs.map((i) => (karts[i]?.team != null ? (karts[i].team === leadingTeam(session.race) ? 1 : karts.length) : karts[i]?.rank)).filter(Boolean), karts.length);
      }
    },

    /** Conseguenze sulla musica degli eventi di un giocatore di questo schermo. */
    localEvent(e, session, count) {
      if (e.type === 'starStart') { stars.add(e.k); music.setStar(true); }
      else if (e.type === 'starEnd' || (e.type === 'finish' && stars.has(e.k))) { stars.delete(e.k); if (!stars.size) music.setStar(false); }
      if (e.type === 'finalLap' && wanted && !wanted.final) {
        api.jingle('ultimo');
        api.music(wanted.key, { final: true });
      } else if (e.type === 'finish') {
        const trial = session?.race?.config?.mode === MODE.TRIAL, rank = e.rank ?? 1;
        api.jingle(trial ? 'piazzamento' : verdict(rank, count));
        // Dopo lo stacco si torna al passo normale: la gara di questo giocatore è finita.
        if (wanted?.final && (session.localIdxs.length < 2 || session.localIdxs.every((i) => session.race.karts[i]?.finished))) api.music(wanted.key);
      }
    },

    /** `seats`: chi gioca qui, se non sono i kart che si ascoltano da vicino. */
    updateEngines(frame, localIdxs, seats) {
      if (!audible() || !frame) return;
      motors.update(frame, localIdxs, seats);
      const now = ctx.currentTime;
      localIdxs.forEach((idx, n) => {
        const k = frame.karts[idx], turning = k?.roulette && (k.roulette[0] > 0 || k.roulette[1] > 0);
        if (!turning) { roulette[n] = 0; return; }
        if (now >= (roulette[n] || 0)) {
          roulette[n] = now + ROULETTE_EVERY;
          sfx.play('rotella', { rate: 0.9 + ((Math.floor(now / ROULETTE_EVERY) * 5) % 7) * 0.06 });
        }
      });
    },
    stopEngines() { motors?.stop(); roulette = []; },

    setVolumes({ music: m, sfx: s } = {}) {
      if (m !== undefined) vol.music = clamp01(m);
      if (s !== undefined) vol.sfx = clamp01(s);
      applyVolumes();
    },
    /** Fa posto a chi parla, giù in fretta e su con calma: la musica se parla chiunque, effetti e motori solo se si sente qualcun altro (`heard`), o il proprio microfono li farebbe andare su e giù. */
    duck(on, heard = false) {
      if (on === ducked && heard === duckedSfx) return;
      const down = (on && !ducked) || (heard && !duckedSfx);
      ducked = on; duckedSfx = heard; applyVolumes(down ? 0.06 : 0.35);
    },
    suspend() { suspended = true; if (ctx?.state === 'running') ctx.suspend?.()?.catch?.(() => {}); },
    resume() { suspended = false; wake(); },
    destroy() { music?.destroy(); sfx?.destroy(); motors?.stop(); ctx?.close?.()?.catch?.(() => {}); ctx = null; broken = true; music = sfx = motors = null; },
  };
  return api;
}
