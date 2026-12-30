// Il percorso tra le schermate di ogni modalità: cosa si lancia, cosa si salva, dove si va dopo.
import { CUPS, GIRO_OPEN, MEDAL_CC, MODE, TRACKS } from '/shared/constants.js';
import { cleanLook } from '/shared/look.js';
import { NIGHT, NIGHT_ID, NIGHT_NAME, nightConfig, nightCup } from '/shared/night.js';
import { snakeTeams } from '/shared/net/teams.js';
import { C } from './kit.js';
import { isArena } from './track-art.js';
import { buildDrivers, raceConfig, gridLast, humanIdxs, cupSkill, classOf, battleBots, knockoutBots, nightBots, teamSize, teamDrivers } from '../game/setup.js';
import { createCup, finishers, racingIds } from '../game/cup.js';
import { createLocalSession } from '../game/local-session.js';
import { isNamed, dressed } from '../game/account.js';
import { createCampaign } from '../game/campaign.js';
import { loadMaster } from '../game/master.js';
import { cupPay } from './receipt.js';

const MODES = {
  gp: { title: 'Gran Premio', sky: 'tramonto', accent: C.orange },
  single: { title: 'Gara singola', sky: 'giorno', accent: C.blue },
  trial: { title: 'Prova a tempo', sky: 'alba', accent: C.teal },
  knockout: { title: 'Eliminazione', sky: 'incendio', accent: C.pink },
  battle: { title: 'Battaglia', sky: 'incendio', accent: C.red },
  giro: { title: 'Avventura', sky: 'alba', accent: C.yellow },
  teams: { title: 'Battaglia a squadre', sky: 'alba', accent: C.blue },
  night: { title: NIGHT_NAME, sky: 'notte', accent: C.yellow },
};
/** A che posto siede una persona, dal suo pilota (g1 = 0). */
const seatOf = (d) => +d.id.slice(1) - 1;
const newSeed = () => (Math.random() * 0xffffffff) >>> 0;

export function createFlow(app) {
  const { save, input } = app;
  const flow = {
    mode: 'gp', local: false, cup: null, prizes: [], trophy: null, trophyIsBest: false, cupPays: {},
    sides: [0, 0, 0, 0],   // la squadra scelta da ogni giocatore di questo schermo
    get title() { return MODES[flow.mode].title; },
    get sky() { return MODES[flow.mode].sky; },
    get accent() { return MODES[flow.mode].accent; },
    /** Pilota e kart del giocatore `n`: da soli i propri, in compagnia quelli di chi siede a quel posto. */
    pick: (n) => (flow.local ? save.pickAt(n) : save.profile.picks[n]),
    /** Lo stesso, col vestito di chi corre. */
    rider: (n) => (flow.local ? save.riderAt(n) : dressed(save.active, save.profile.picks[n])),
    /** Chi gioca adesso da solo, vestito com'è. */
    driver: () => dressed(save.active),
    /** La prima gara dopo le lezioni: una pista facile contro avversari facili, senza cambiare le scelte di chi gioca. */
    easyRace() {
      flow.mode = 'single'; flow.local = false; input.seated = false;
      startSingle({ ...save.profile, trackId: TRACKS[0].id, cc: '50', skill: 'facile', bots: 11, laps: TRACKS[0].laps, items: true });
    },
    /** Con questa classe la prova a tempo dà medaglie? */
    medals: (cls) => GIRO_OPEN && cls === String(MEDAL_CC),
    /** Si gioca in un'arena? Lì non ci sono giri, specchio né oggetti da togliere. */
    get arena() { return flow.mode === 'battle' || flow.mode === 'teams'; },
    get players() { return flow.local ? input.seats.list.length : 1; },

    /** `local`: più giocatori su questo schermo, che prima si presentano ciascuno col suo dispositivo. */
    start(mode, { local = false } = {}) {
      flow.mode = mode; flow.local = local; input.seated = local;
      if (!local) app.screens?.close();
      app.go(local ? 'players' : 'class');
    },
    backFromClass() { if (flow.local) app.go('players'); else flow.toModes(); },
    backFromDrivers() { if (flow.mode !== 'giro') app.go('class'); else flow.giro.backFromDrivers(); },
    toModes() { app.go('main', { page: flow.local ? 'local' : 'solo', sel: flow.mode }); },
    afterDrivers() { if (flow.mode === 'giro') flow.giro.afterDrivers(); else app.go(flow.mode === 'gp' ? 'cup' : flow.mode === 'night' ? 'rules' : 'track'); },
    /** Tutte le scelte sono fatte: si corre. */
    launch() { ({ gp: startCup, single: startSingle, knockout: startKnockout, trial: startTrial, battle: startBattle, teams: startTeams, night: startNight })[flow.mode](); },

    afterStandings() {
      if (!flow.cup.done) return (flow.cup.next || cupRace)();
      // La serata si gioca per il podio: di trofei non ne dà.
      flow.trophy = flow.night ? null : flow.cup.trophy();
      // L'ha già registrato l'esito dell'ultima gara, a ciascuno il suo: qui si dice solo se è un passo avanti.
      const mine = flow.trophy ? flow.prizes.filter((p) => p.account) : [];
      flow.trophyIsBest = mine.some((p) => p.seat === seatOf(flow.trophy.driver) && p.items.some((i) => i.kind === 'coppa'));
      flow.cupPays = Object.fromEntries(mine.map((p) => [p.seat, cupPay(p.items)]).filter(([, pay]) => pay));   // posto a sedere: monete del trofeo
      app.go('podium');
    },
    endCup() { const { night } = flow; flow.cup = null; if (night) flow.toModes(); else app.go('cup'); },
    /** La prova che viene adesso, se la coppa in corso è una serata. */
    get night() { return flow.cup?.cup.id === NIGHT_ID; },
    get nextEvent() { return flow.night ? NIGHT[flow.cup.raceN] ?? null : null; },
  };

  const picksOf = () => [0, 1, 2, 3].map((n) => flow.rider(n));
  const accountAt = (n) => (flow.local ? save.placeAt(n) : save.active.code);
  /** Chi gioca col proprio account porta il suo titolo e, in compagnia, corre col proprio nome. */
  const named = (drivers) => drivers.map((d) => {
    const code = d.bot ? null : accountAt(+d.id.slice(1) - 1), who = code && save.account(code);
    return who ? { ...d, title: who.title, ...(flow.local && isNamed(who) ? { name: `${d.id.toUpperCase()} ${who.name}` } : {}) } : d;
  });
  /** Che cosa dire dell'esito oltre a ciò che è successo in pista: che gara era e chi c'era. */
  const about = (config, more = {}) => ({
    id: `${newSeed().toString(36)}-${Date.now().toString(36)}`, kind: flow.local ? 'schermo' : 'solo', ...more,
    people: humanIdxs(config).map((idx, seat) => { const account = accountAt(seat); return { idx, seat, account, name: account && save.account(account)?.name }; }),
  });
  const local = (config, opts) => createLocalSession({ power: save.options.power, ...config }, humanIdxs(config), opts);
  const toMenu = { id: 'menu', label: 'Menu', go: () => app.go('main') };

  function startCup() {
    const p = save.profile, seed = newSeed();
    const drivers = named(buildDrivers({ picks: picksOf(), players: flow.players, bots: 12 - flow.players, skill: cupSkill(p.cc), seed }));
    flow.cup = createCup({ cupId: p.cup, cls: p.cc, drivers });
    cupRace();
  }

  /** Quattro prove diverse coi punti sommati. Le piste le sorteggia il gioco; per l'ultima fa le squadre sulla classifica. */
  function startNight() {
    const p = save.profile, seed = newSeed();
    flow.cup = createCup({
      cup: nightCup(seed), cls: p.cc,
      drivers: named(buildDrivers({ picks: picksOf(), players: flow.players, bots: nightBots(p.bots, flow.players), skill: p.skill, seed })),
    });
    cupRace();
  }

  function cupRace() {
    const cup = flow.cup, event = flow.nextEvent, skill = event ? save.profile.skill : cupSkill(cup.cls), extra = event ? nightConfig(cup.raceN) : {};
    let drivers = cup.grid();
    if (extra.rules?.teams) { const teams = snakeTeams(drivers); drivers = drivers.map((d, i) => ({ ...d, team: teams[i] })); }
    const config = raceConfig({ trackId: cup.trackId, cls: cup.cls, drivers, seed: newSeed(), ...extra });
    app.go('race', {
      config, trackId: cup.trackId, mirror: config.mirror, points: true, tip: event?.text,
      title: event ? `${event.name}  Prova ${cup.raceN + 1} di ${cup.cup.tracks.length}` : `${cup.cup.name}  Gara ${cup.raceN + 1} di ${cup.cup.tracks.length}`,
      make: () => local(config),
      quit: () => { flow.cup = null; app.go('main'); },
      pending: (out) => cup.undecided(finishers(out), racingIds(out)),
      close: (out) => { const { cup: context, table } = cup.closing(finishers(out)); return about(config, { skill, context: { cup: context }, table }); },
      // I punti seguono la tabella com'è quando si va avanti: fino ad allora chi è in pista può ancora arrivare.
      actions: (out) => [{ id: 'next', label: 'Avanti', go: () => { cup.addResults(finishers(out)); flow.prizes = out.rewards; app.go('standings'); } }],
    });
  }

  /** `own`: scelte diverse da quelle salvate (la prima gara dopo le lezioni). */
  function startSingle(own = null) {
    const p = own ?? save.profile, seed = newSeed();
    const drivers = gridLast(named(buildDrivers({ picks: picksOf(), players: flow.players, bots: Math.min(p.bots, 12 - flow.players), skill: p.skill, seed })));
    const config = raceConfig({ trackId: p.trackId, cls: p.cc, drivers, laps: p.laps, items: p.items, seed });
    launchFree(config, () => startSingle(own), own ? 'Cambia gara' : 'Cambia pista', own);
  }

  /** Come la gara singola, ma i giri li decide il numero di kart: due fuori a ogni giro. */
  function startKnockout() {
    const p = save.profile, seed = newSeed();
    const drivers = gridLast(named(buildDrivers({ picks: picksOf(), players: flow.players, bots: knockoutBots(p.bots, flow.players), skill: p.skill, seed })));
    launchFree(raceConfig({ trackId: p.trackId, cls: p.cc, drivers, items: p.items, rules: { knockout: true }, seed }), startKnockout, 'Cambia pista');
  }

  function startBattle() {
    const p = save.profile, seed = newSeed(), n = battleBots(p.battleBots, flow.players);
    const drivers = named(buildDrivers({ picks: picksOf(), players: flow.players, bots: n, skill: p.skill, seed }));
    launchFree(raceConfig({ trackId: p.arenaId, mode: MODE.BATTLE, cls: p.cc, drivers, seed }), startBattle, 'Cambia arena');
  }

  function startTeams() {
    const p = save.profile, seed = newSeed(), sides = flow.sides.slice(0, flow.players), size = teamSize(p.teamSize, sides);
    const drivers = teamDrivers(named(buildDrivers({ picks: picksOf(), players: flow.players, bots: size * 2 - flow.players, skill: p.skill, seed })), sides);
    launchFree(raceConfig({ trackId: p.arenaId, mode: MODE.BATTLE, cls: p.cc, drivers, rules: { teams: true }, seed }), startTeams, 'Cambia arena');
  }

  /** `own`: come in `startSingle`. Da lì per cambiare si riparte dalla cilindrata: con le scelte salvate la gara dopo può essere più dura, e si deve vedere. */
  function launchFree(config, again, changeLabel, own = null) {
    const p = own ?? save.profile;
    app.go('race', {
      config, trackId: config.trackId, mirror: config.mirror, title: `${flow.title}  ${isArena(config.trackId) ? '' : classOf(p.cc).name}`.trim(),
      make: () => local(config), restart: again, quit: () => app.go('main'), close: () => about(config, { skill: p.skill }),
      actions: () => [{ id: 'again', label: 'Rigioca', go: again }, { id: 'track', label: changeLabel, go: () => app.go(own ? 'class' : 'track') }, toMenu],
    });
  }

  /** Il fantasma da inseguire: il proprio, o quello del maestro dove si corre per le medaglie. */
  async function ghostFor(trackId, cls) {
    if (!save.options.ghost) return null;
    if (!flow.medals(cls) || save.profile.chase !== 'maestro') return save.ghost(trackId, cls);
    const master = await loadMaster(trackId);
    if (!master) app.toast('Il fantasma del maestro non si è caricato: corri col tuo');
    return master || save.ghost(trackId, cls);
  }

  function startTrial({ skipIntro = false } = {}) {
    const p = save.profile, cls = p.cc, trackId = p.trackId;
    const drivers = buildDrivers({ picks: picksOf(), players: 1, bots: 0, seed: 1 });
    // Seme fisso: ostacoli e pista identici a ogni tentativo, altrimenti il confronto col fantasma non vale.
    const config = raceConfig({ trackId, mode: MODE.TRIAL, cls, drivers, items: false, seed: 1 });
    const again = () => startTrial({ skipIntro: true });
    app.go('race', {
      config, trackId, mirror: config.mirror, skipIntro, title: `Prova a tempo  ${classOf(cls).name}`,
      make: async () => local(config, { ghost: await ghostFor(trackId, cls) }),
      restart: again, quit: () => app.go('main'), close: () => about(config),
      actions: (out) => {
        const me = out.rows[0], before = save.record(trackId, cls).total;
        out.ghostDelta = before ? (me.ticks - before.ticks) / 60 : null;
        out.records = save.addTime(trackId, cls, { total: me.ticks, lap: Math.min(...me.laps), char: me.char, body: me.body, ...cleanLook(me) });
        if (out.records.total && !save.setGhost(trackId, cls, out.session.recorder.pack({ char: me.char, body: me.body, ...cleanLook(me), total: me.ticks }))) {
          app.toast('Tempo salvato, ma non c\'è spazio per il fantasma');
        }
        if (out.records.total || out.records.lap) app.audio.jingle('record');
        return [{ id: 'again', label: 'Riprova', go: again }, { id: 'track', label: 'Cambia pista', go: () => app.go('track') }, toMenu];
      },
    });
  }

  flow.giro = createCampaign({ app, flow, about, local, seed: newSeed, people: () => named(buildDrivers({ picks: picksOf(), players: flow.players, bots: 0, seed: 1 })) });

  /** Giro di prova del Garage o di un kart appena vinto: pista vuota, un giro solo, niente esito e quindi niente monete. Finito o interrotto, si torna da `back`. */
  flow.tryOut = (rider, back = () => app.go('garage')) => {
    const p = save.profile, { trackId } = p;
    const config = raceConfig({ trackId, mode: MODE.TRIAL, cls: p.cc, drivers: buildDrivers({ picks: [rider], players: 1, bots: 0, seed: 1 }), laps: 1, items: false, seed: 1 });
    flow.local = false;
    app.go('race', { config, trackId, mirror: config.mirror, skipIntro: true, title: 'Giro di prova', make: () => createLocalSession(config, [0]), restart: () => flow.tryOut(rider, back), quit: back, over: back });
  };

  /** Dal Passaporto si corre subito per la medaglia di una pista. */
  flow.trialOn = (trackId) => {
    flow.mode = 'trial'; flow.local = false; input.seated = false;
    Object.assign(save.profile, { trackId, cc: String(MEDAL_CC) }); save.persist();
    startTrial();
  };

  /** La lobby consegna una sessione già collegata; a fine gara si torna alla stessa lobby. */
  flow.startNetRace = (session) => {
    flow.local = false; input.seated = false;
    const back = () => app.go('lobby'), { cup } = session, event = cup?.id === NIGHT_ID ? NIGHT[cup.round] : null;
    app.go('race', {
      session, trackId: session.track.id, mirror: session.track.mirror, tip: event?.text,
      title: event ? `${event.name}  Prova ${cup.round + 1} di ${cup.total}` : cup ? `${CUPS.find((c) => c.id === cup.id)?.name || 'Coppa'}  Gara ${cup.round + 1} di ${cup.total}` : 'Partita in LAN',
      quit: back, actions: () => [{ id: 'next', label: 'Avanti', go: back }],
    });
  };
  return flow;
}
