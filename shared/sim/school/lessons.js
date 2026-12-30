// Le lezioni di «Impara a guidare»: dove comincia ciascuna, che cosa la fa ripartire dal riquadro, quando è riuscita e che cosa è andato storto.
// Qui niente testi (client/ui/school-text.js) e niente ritmo (rules/school.js). Il kart 0 è chi impara; gli altri due li muove la lezione.
import { COUNTDOWN_TICKS, NO_INPUT, PHASE, ROCKET, SURF, TICK } from '../../constants.js';
import { angleDiff, clamp } from '../../math.js';
import { cruiseSpeed } from '../kart.js';
import { putItem } from '../items/slots.js';
import { launch } from '../items/launch.js';
import { ROULETTE, ROULETTE_MIN } from '../items/tuning.js';

export const TRACK_ID = 'scuola';
/** Quanto si guida da soli prima di dire che cosa non va, dopo una derapata lasciata senza turbo. */
const SECOND_TRY = 45;
/** Dopo quanto parte il disco della lezione sulla difesa: sempre uguale, così il colpo arriva ogni volta allo stesso modo. */
const SHOT_AT = 40;
export const COINS_WANTED = 5;
/** Quando compare questa cifra del conto alla rovescia è il momento di premere: la prima in cui il motore non si ingolfa. */
export const START_CALL = Math.floor(ROCKET.early / TICK);

const mine = (events, type) => events.find((e) => e.type === type && e.k === 0);
const hit = (events, k, item) => events.some((e) => e.type === 'itemHit' && e.k === k && (!item || e.item === item));
const flying = (race, type) => race.entities.some((e) => !e.dead && e.type === type && e.owner === 0);

/** Guida un kart della lezione verso (x,y), non più svelto di `top` volte la sua andatura. */
function steerTo(race, k, x, y, top) {
  const off = angleDiff(Math.atan2(y - k.y, x - k.x), k.ang), want = cruiseSpeed(race, k) * top;
  race.inputs[k.idx] = { ...NO_INPUT, steer: k.spinT > 0 ? 0 : clamp(off * 2.5, -1, 1), accel: k.speed < want, brake: k.speed > want + 40 };
}
const along = (race, k, n = 8) => { const { path } = race.track; return path[(k.seg + n) % path.length]; };
/** Segue la strada al centro. */
const cruiseOn = (race, k, top) => { const p = along(race, k); steerTo(race, k, p.x, p.y, top); };
/** Sta `gap` unità dietro a chi impara, sulla sua stessa riga. */
function tail(race, k, gap) {
  const me = race.karts[0], d = Math.hypot(me.x - k.x, me.y - k.y), pace = me.speed / cruiseSpeed(race, k);
  steerTo(race, k, me.x, me.y, clamp(pace + (d - gap) / 150, 0, 1.15));
}

/** Perché una derapata è finita senza il turbo chiesto. Chi in questo tentativo ha già avuto le scintille giuste doveva solo lasciare; se il salto è ancora premuto si è spenta da sola. */
function lost(d, input, min) {
  return d.best >= min ? 'oltre' : !input.drift ? 'presto' : input.accel ? 'spenta' : 'gas';
}
/** Scintille: riuscita quando si lascia al livello `min` o oltre. */
const sparks = (min) => (race, k, d, events) => {
  const turbo = mine(events, 'miniTurbo');
  if (turbo && turbo.lv >= min) return 'ok';
  if (mine(events, 'driftStart')) { d.began = true; d.off = 0; }
  if (k.drift) d.best = Math.max(d.best || 0, k.driftLv); else if (d.began && !d.off) { d.off = race.tick; d.lost = lost(d, race.inputs[0], min); }
  return d.off && race.tick - d.off > SECOND_TRY && !k.drift ? d.lost : null;
};
/** Chi arriva in fondo al tratto senza aver mai lasciato. */
const unspent = (min) => (d) => (d.best >= min ? 'oltre' : d.lost ?? 'fine');

/**
 * Ogni lezione: `id`; `at`: dove comincia, `ang`: verso dove se non lungo la strada, `v`: a che andatura (1 = la propria punta); `want`: i comandi che fanno ripartire dal riquadro
 * (`steer`: da che parte, se conta; `gas`: insieme all'acceleratore; `auto`: gli altri, per chi accelera da solo); `freeze(race, k, d)`: il riquadro compare lì e non all'inizio; `reps`: quante volte, la prima guidata e le altre senza riquadro;
 * `reach`: oltre queste unità di strada si ricomincia; `look`: si guarda indietro e il kart va dritto da sé; `cast`: che cosa fanno gli altri due;
 * `count(race, k, d)`: a ogni passo del conto alla rovescia, dove `check` non gira;
 * `check(race, k, d, events, rule)`: 'ok', il nome dell'errore, o null finché non si sa. `d` è la memoria di questo tentativo, dati semplici.
 * `late(d)`: l'errore di chi va oltre il tratto o si ferma, se non è 'fine'.
 */
export const LESSONS = Object.freeze([
  { id: 'guida', at: [1420, 3560], v: 0, want: { key: 'accel' }, auto: { key: 'steer' }, coins: [0, 8], reach: 1640, patient: true,
    check(race, k, d, events) { d.got = (d.got || 0) + events.filter((e) => e.type === 'coin' && e.k === 0).length; return d.got >= COINS_WANTED ? 'ok' : null; } },

  { id: 'derapata', at: [3130, 3545], v: 1, want: { key: 'drift', steer: -1, gas: true }, reach: 1150, check: sparks(1), late: unspent(1) },
  { id: 'viola', at: [3520, 1010], v: 1, want: { key: 'drift', steer: -1, gas: true }, reach: 1500, check: sparks(3), late: unspent(3) },

  { id: 'scatole', at: [3520, 3040], v: 1, want: { key: 'item' }, boxes: true, reach: 1700,
    freeze: (race, k) => k.roulette[0] > 0 && ROULETTE - k.roulette[0] >= ROULETTE_MIN,
    // Escono sempre gli stessi due, quelli che servono nelle lezioni dopo.
    check(race, k, d, events) {
      if (mine(events, 'boxHit')) {
        const slot = k.roulette[1] > 0 ? 1 : 0;
        if (k.items[slot]) k.items[slot] = { id: d.got ? 'buccia' : 'disco', charges: 1 };
        if (d.got) k.roulette[slot] = Math.min(k.roulette[slot], TICK);
        d.got = (d.got || 0) + 1;
      }
      return d.got >= 2 && !k.roulette[0] && !k.roulette[1] ? 'ok' : null;
    } },

  { id: 'lancio', at: [3520, 2900], v: 0.9, want: { key: 'item' }, items: ['disco', 'buccia'], reach: 1800, others: [{ gap: 290, v: 0.5 }],
    cast: (race) => cruiseOn(race, race.karts[1], 0.5),
    check(race, k, d, events) {
      if (hit(events, 1, 'disco')) return 'ok';
      if (mine(events, 'itemUse')) d.used = race.tick;
      if (d.used) return race.tick - d.used > (flying(race, 'disco') ? 2 * TICK : 20) ? 'mancato' : null;   // un disco che rimbalza sui bordi non si aspetta
      return race.karts[1].prog < k.prog ? 'tardi' : null;
    } },

  { id: 'banana', at: [3520, 2900], v: 1, want: { key: 'item' }, items: ['buccia'], look: true, reach: 1800, others: [{ gap: -150, v: 1 }],
    cast: (race) => tail(race, race.karts[1], 150),
    check(race, k, d, events, rule) {
      if (hit(events, 1, 'buccia')) return 'ok';
      if (mine(events, 'itemUse')) d.used = race.tick;
      return d.used ? (race.tick - d.used > 2 * TICK ? 'mancato' : null) : rule.t > 5 * TICK ? 'tieni' : null;
    } },

  { id: 'difesa', at: [3520, 2900], v: 1, want: { key: 'item' }, items: ['buccia'], look: true, reach: 1900, others: [{ gap: -250, v: 1 }],
    cast(race, rule) {
      const foe = race.karts[1];
      tail(race, foe, 250);
      if (rule.phase !== 'try' || rule.t !== SHOT_AT) return;
      launch(race, foe, 'cacciatore', 1);
      race.emit('itemUse', { k: 1, item: 'cacciatore', back: false });
    },
    check(race, k, d, events) {
      if (mine(events, 'blocked')) return 'ok';
      return mine(events, 'itemUse') || hit(events, 0) ? 'lasciato' : null;
    } },

  { id: 'taglio', at: [600, 2960], ang: 1.02, v: 1, want: { key: 'item' }, items: ['peperone'], coins: [8, 12], reach: 1300,
    check(race, k, d) {
      if (k.surf === SURF.OFFROAD && k.boostT > 0) d.grass = (d.grass || 0) + 1;
      return k.surf === SURF.ROAD && k.x > 900 ? (d.grass >= 12 ? 'ok' : 'strada') : null;
    } },

  { id: 'acrobazia', at: [560, 1370], v: 1, want: { key: 'drift' }, reps: 2, reach: 1000,
    freeze: (race, k) => k.trickOk > 0,      // anche se un saltello sul bordo l'ha già fatta partire: la spiegazione si vede sempre
    check(race, k, d, events) {
      if (events.some((e) => e.type === 'boost' && e.k === 0 && e.kind === 'trick')) return 'ok';
      if (k.trickOk > 0) d.air = true;
      return d.air && k.onGround ? 'salto' : null;
    } },

  // Il riquadro ferma il conto proprio sulla cifra buona; la volta dopo si parte dal semaforo spento, da soli.
  { id: 'partenza', start: 2, want: { key: 'accel' }, reps: 2, reach: 900, others: [{ start: 1 }, { start: 3 }],
    setup(race, rule) { race.phase = PHASE.COUNTDOWN; race.countdown = rule.rep ? COUNTDOWN_TICKS : START_CALL * TICK - 6; },
    cast(race) { cruiseOn(race, race.karts[1], 1); cruiseOn(race, race.karts[2], 1); },
    count(race, k, d) { d.gas = k.startCharge > 0; d.pressed ||= d.gas; },
    // Il primo passo dopo il via dice già com'è andata.
    check: (race, k, d) => (k.boostT > 0 && k.boostKind === 'start' ? 'ok' : k.stallT > 0 ? 'presto' : d.pressed && !d.gas ? 'lasciato' : 'tardi') },
]);

/** Mette in mano a chi impara gli oggetti della lezione, già pronti. */
export const handOut = (k, items = []) => { for (const id of items) putItem(k, id, 0); };
