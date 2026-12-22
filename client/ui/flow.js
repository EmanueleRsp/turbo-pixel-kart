// Il percorso tra le schermate di ogni modalità: cosa si lancia, cosa si salva, dove si va dopo.
import { MODE } from '/shared/constants.js';
import { C } from './kit.js';
import { isArena } from './track-art.js';
import { buildDrivers, raceConfig, gridLast, humanIdxs, cupSkill, classOf, battleBots } from '../game/setup.js';
import { createCup } from '../game/cup.js';
import { createLocalSession } from '../game/local-session.js';

const MODES = {
  gp: { title: 'Gran Premio', sky: 'tramonto', accent: C.orange },
  single: { title: 'Gara singola', sky: 'giorno', accent: C.blue },
  trial: { title: 'Prova a tempo', sky: 'alba', accent: C.teal },
  battle: { title: 'Battaglia', sky: 'incendio', accent: C.red },
};
const newSeed = () => (Math.random() * 0xffffffff) >>> 0;

export function createFlow(app) {
  const { save, input } = app;
  const flow = {
    mode: 'gp', local: false, cup: null, trophy: null, trophyIsBest: false,
    get title() { return MODES[flow.mode].title; },
    get sky() { return MODES[flow.mode].sky; },
    get accent() { return MODES[flow.mode].accent; },
    get players() { return flow.local ? input.seats.list.length : 1; },

    /** `local`: più giocatori su questo schermo, che prima si presentano ciascuno col suo dispositivo. */
    start(mode, { local = false } = {}) {
      flow.mode = mode; flow.local = local; input.seated = local;
      app.go(local ? 'players' : 'class');
    },
    backFromClass() { if (flow.local) app.go('players'); else flow.toModes(); },
    toModes() { app.go('main', { page: flow.local ? 'local' : 'solo', sel: flow.mode }); },
    afterDrivers() { app.go(flow.mode === 'gp' ? 'cup' : 'track'); },
    /** Tutte le scelte sono fatte: si corre. */
    launch() { ({ gp: startCup, single: startSingle, trial: startTrial, battle: startBattle })[flow.mode](); },

    afterStandings() {
      if (!flow.cup.done) return cupRace();
      flow.trophy = flow.cup.trophy();
      flow.trophyIsBest = flow.trophy ? save.addTrophy(flow.cup.cup.id, flow.cup.cls, flow.trophy) : false;
      app.go('podium');
    },
    endCup() { flow.cup = null; app.go('cup'); },
  };

  const picksOf = () => save.profile.picks.map((p) => ({ ...p }));
  const local = (config, opts) => createLocalSession(config, humanIdxs(config), opts);
  const toMenu = { id: 'menu', label: 'Menu', go: () => app.go('main') };

  function startCup() {
    const p = save.profile, seed = newSeed();
    flow.cup = createCup({
      cupId: p.cup, cls: p.cc,
      drivers: buildDrivers({ picks: picksOf(), players: flow.players, bots: 12 - flow.players, skill: cupSkill(p.cc), seed }),
    });
    cupRace();
  }

  function cupRace() {
    const cup = flow.cup, config = raceConfig({ trackId: cup.trackId, cls: cup.cls, drivers: cup.grid(), seed: newSeed() });
    app.go('race', {
      trackId: cup.trackId, mirror: config.mirror, points: true, title: `${cup.cup.name}  Gara ${cup.raceN + 1} di ${cup.cup.tracks.length}`,
      make: () => local(config),
      quit: () => { flow.cup = null; app.go('main'); },
      actions: (out) => [{ id: 'next', label: 'Avanti', go: () => { cup.addResults(out.rows.map((r) => r.id)); app.go('standings'); } }],
    });
  }

  function startSingle() {
    const p = save.profile, seed = newSeed();
    const drivers = gridLast(buildDrivers({ picks: picksOf(), players: flow.players, bots: Math.min(p.bots, 12 - flow.players), skill: p.skill, seed }));
    const config = raceConfig({ trackId: p.trackId, cls: p.cc, drivers, laps: p.laps, items: p.items, seed });
    launchFree(config, startSingle, 'Cambia pista');
  }

  function startBattle() {
    const p = save.profile, seed = newSeed(), n = battleBots(p.battleBots, flow.players);
    const drivers = buildDrivers({ picks: picksOf(), players: flow.players, bots: n, skill: p.skill, seed });
    launchFree(raceConfig({ trackId: p.arenaId, mode: MODE.BATTLE, cls: p.cc, drivers, seed }), startBattle, 'Cambia arena');
  }

  function launchFree(config, again, changeLabel) {
    app.go('race', {
      trackId: config.trackId, mirror: config.mirror, title: `${flow.title}  ${isArena(config.trackId) ? '' : classOf(save.profile.cc).name}`.trim(),
      make: () => local(config), restart: again, quit: () => app.go('main'),
      actions: () => [{ id: 'again', label: 'Rigioca', go: again }, { id: 'track', label: changeLabel, go: () => app.go('track') }, toMenu],
    });
  }

  function startTrial({ skipIntro = false } = {}) {
    const p = save.profile, cls = p.cc, trackId = p.trackId;
    const drivers = buildDrivers({ picks: picksOf(), players: 1, bots: 0, seed: 1 });
    // Seme fisso: ostacoli e pista identici a ogni tentativo, altrimenti il confronto col fantasma non vale.
    const config = raceConfig({ trackId, mode: MODE.TRIAL, cls, drivers, items: false, seed: 1 });
    const again = () => startTrial({ skipIntro: true });
    app.go('race', {
      trackId, mirror: config.mirror, skipIntro, title: `Prova a tempo  ${classOf(cls).name}`,
      make: () => local(config, { ghost: save.options.ghost ? save.ghost(trackId, cls) : null }),
      restart: again, quit: () => app.go('main'),
      actions: (out) => {
        const me = out.rows[0], before = save.record(trackId, cls).total;
        out.ghostDelta = before ? (me.ticks - before.ticks) / 60 : null;
        out.records = save.addTime(trackId, cls, { total: me.ticks, lap: Math.min(...me.laps), char: me.char, body: me.body });
        if (out.records.total && !save.setGhost(trackId, cls, out.session.recorder.pack({ char: me.char, body: me.body, total: me.ticks }))) {
          app.toast('Tempo salvato, ma non c\'è spazio per il fantasma');
        }
        if (out.records.total || out.records.lap) app.audio.jingle('record');
        return [{ id: 'again', label: 'Riprova', go: again }, { id: 'track', label: 'Cambia pista', go: () => app.go('track') }, toMenu];
      },
    });
  }

  /** La lobby consegna una sessione già collegata; a fine gara si torna alla stessa lobby. */
  flow.startNetRace = (session) => {
    flow.local = false; input.seated = false;
    const back = () => app.go('lobby');
    app.go('race', {
      session, trackId: session.track.id, mirror: session.track.mirror, title: 'Partita in LAN',
      quit: back, actions: () => [{ id: 'next', label: 'Avanti', go: back }],
    });
  };
  return flow;
}
