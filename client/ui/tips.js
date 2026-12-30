// Il consiglio mentre la gara si carica: una frase, e solo se serve nella gara che sta per partire. Chi lancia la gara può passare la sua
// (`job.tip`: il Torneo dice la regola della prova). Contratto: docs/CONTRATTI.md, «Il manuale e i «?»».
import { BATTLE, KNOCKOUT_PER_LAP, MAX_COINS, MODE, SURF } from '/shared/constants.js';
import { HITS } from '/shared/sim/kart.js';
import { SLIP_TICKS } from '/shared/sim/collisions.js';
import { REAR_COIN, powerOn } from '/shared/sim/items/power.js';
import { CRATE_HOPS, T } from '/shared/sim/items/tuning.js';
import { TRACK_DEFS } from '/shared/track/defs/index.js';
import { lapsOf } from './track-art.js';
import { fillKeys } from './keys-text.js';
import { secs } from './howto-text.js';
import { TIPS_OWN } from './howto-own.js';

const race = (c) => !c.battle, items = (c) => c.items, driving = (c) => !c.battle && !c.trial, foes = (c) => c.items && c.karts > 1;
/** `when(contesto)`: in quali gare vale, vedi `aboutRace`. */
export const TIPS = [
  { text: 'Tieni premuto {drift} in curva: a ogni colore delle scintille il turbo dura di più.' },
  { text: 'Sterza verso l\'interno mentre derapi: le scintille cambiano colore prima.' },
  { text: 'Premi {accel} appena compare il 2 e tieni premuto fino al via: parti col turbo.', when: (c) => !c.touch },
  { text: 'Tieni premuto {drift} appena compare il 2, fino al via: parti col turbo.', when: (c) => c.touch },
  { text: `Resta dietro a un kart per ${secs(SLIP_TICKS)} secondi: parte un turbo.`, when: (c) => driving(c) && c.karts > 1 },
  { text: 'Premi {drift} appena stacchi da una rampa: atterri con un turbo.', when: race },
  { text: 'Con un turbo puoi tagliare sull\'erba senza rallentare.', when: (c) => race(c) && c.grass },
  { text: `Ogni moneta ti rende più veloce, fino a ${MAX_COINS}. Un colpo te ne toglie ${HITS.spin.coins}.`, when: driving },
  { text: `Con ${MAX_COINS} monete la casella diventa d'oro e l'oggetto è potenziato.`, when: (c) => c.power },
  { text: `Se sei nella seconda metà del gruppo, ogni moneta raccolta in pista vale ${REAR_COIN}.`, when: (c) => c.power && driving(c) && c.karts > 1 },
  { text: 'Tieni premuto {item} con una Banana o un Disco: resta dietro e para un colpo.', when: foes },
  { text: 'Non serve aspettare la ruota: dopo un attimo premi {item} e si ferma.', when: items },
  { text: 'Hai due caselle: se sono piene, un cubo oggetto non ti dà niente.', when: items },
  { text: 'Il Megafono e lo Scudo fermano anche la Corona.', when: (c) => foes(c) && driving(c) },
  { text: `Se hai una Cassa TNT in testa, premi {drift}: dopo ${CRATE_HOPS} salti si stacca.`, when: foes },
  { text: 'Lo schermo è sporco d\'inchiostro? Un turbo lo pulisce molto prima.', when: foes },
  { text: `Il Fantasmino ruba un oggetto, e per ${secs(T.fantasma)} secondi nessuno ti colpisce.`, when: foes },
  { text: 'Nei tratti antigravità urtare gli altri dà una spinta a tutti e due.', when: (c) => c.antigrav && c.karts > 1 },
  { text: 'Un tratto che lampeggia sulla mappa sta per cambiare: dopo, i cartelli con la freccia indicano dove passare.', when: (c) => c.changes },
  { text: `Hai ${BATTLE.balloons} palloncini, ma vince chi fa più punti: ogni colpo a segno ne vale uno.`, when: (c) => c.battle && !c.teams },
  { text: 'Contano i punti di tutta la squadra. I compagni non si possono colpire.', when: (c) => c.teams },
  { text: `A ogni giro escono gli ultimi ${KNOCKOUT_PER_LAP} a tagliare il traguardo.`, when: (c) => c.knockout },
  { text: 'Hai un Triplo peperoncino e nessun cubo oggetto: scegli tu dove usarlo.', when: (c) => c.trial },
  { text: 'In LAN premi V per accendere il microfono. In gara senti solo chi ti è vicino: con le cuffie è meglio.', when: (c) => c.voice },
];

/** Fuori strada c'è erba, o un altro fondo che rallenta? Dove c'è solo il vuoto si cade. Lo dice la definizione: per saperlo non si costruisce la pista. */
function hasGrass(def) {
  if (!def || (def.base ?? SURF.OFFROAD) === SURF.OFFROAD) return !!def;
  return [def.terrain, def.bands].some((list) => list?.some((o) => o.surf === SURF.OFFROAD));
}

/** Ciò che i consigli chiedono di una gara, dalla sua configurazione. */
export function aboutRace(config = {}, { touch = false, voice = false } = {}) {
  const trial = config.mode === MODE.TRIAL, boxes = config.items !== false && !trial;
  return {
    touch, voice, trial, battle: config.mode === MODE.BATTLE, items: boxes, power: boxes && powerOn(config), karts: config.players?.length ?? 1,
    teams: !!config.rules?.teams, knockout: !!config.rules?.knockout, antigrav: !!TRACK_DEFS[config.trackId]?.zones?.some((z) => z.surf === SURF.ANTIGRAV),
    grass: hasGrass(TRACK_DEFS[config.trackId]),
    changes: !!TRACK_DEFS[config.trackId] && config.laps !== 1 && lapsOf(config.trackId).length > 1,
  };
}
export const tipsFor = (about) => [...TIPS, ...TIPS_OWN].filter((tip) => !tip.when || tip.when(about));

export function createTips({ input }, random = Math.random) {
  const told = new Set();       // finché ce n'è uno nuovo, non si ripete
  return {
    /** `players`: quante persone leggono da questo schermo. `voice`: c'è la chat vocale. */
    next(config, { players = 1, voice = false } = {}) {
      const list = tipsFor(aboutRace(config, { touch: input.device === 'touch', voice }));
      if (list.every((tip) => told.has(tip))) for (const tip of list) told.delete(tip);
      const fresh = list.filter((tip) => !told.has(tip)), tip = fresh[Math.floor(random() * fresh.length)];
      told.add(tip);
      return fillKeys(input, tip.text, { many: players > 1 });
    },
  };
}
