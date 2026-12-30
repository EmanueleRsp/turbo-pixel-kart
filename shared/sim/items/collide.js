// Contatti: entità con scudi, scudi tra loro e coi kart, entità tra loro, entità coi kart, esplosioni.
import { KART_R, MAX_COINS } from '../../constants.js';
import { ENTITIES } from '../duel/entities.js';
import { hitKart, isUntouchable } from '../kart.js';
import { inTruce, passThrough } from '../truce.js';
import { BLAST, BLAST_HOT, OWNER_GRACE, POWER, bombBlast } from './tuning.js';
import { isJuggernaut, isParked, isSolid } from './state.js';
import { detonate, explode, kill } from './spawn.js';
import { ricochet } from './motion.js';
import { cloudOver, stickCrate } from './burden.js';
import { spares } from '../teams.js';
import { isPowered } from './power.js';
import { collectGuards, takeGuard } from './guards.js';
import { attackFromVeil } from './veil.js';

const FLYING = new Set(['disco', 'cacciatore', 'fuoco', 'boomerang']);
const LYING = new Set(['buccia', 'bomba', 'cassa', 'ampolla', 'instabile', ...Object.keys(ENTITIES).filter((type) => ENTITIES[type].lying)]);
/** Ciò che non fa sbandare ma resta addosso a chi lo tocca. */
const STICKY = { cassa: stickCrate, ampolla: cloudOver };
/** Ciò che scoppia appena lo si tocca, e quanto è largo lo scoppio. */
const VOLATILE = { bomba: (e) => bombBlast(e.pow), instabile: () => BLAST.instabile };
const SALVO = 60;
const GUARD_SLACK = 3; // gli scudi coprono un po' più della loro sagoma: con tre pezzi quasi tutto il giro
const ABOVE = 20, BELOW = 24; // quanto un kart può stare sopra o sotto un oggetto toccandolo ancora

const within = (a, b, r) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 < r * r;
const kartR = (k) => (k.shrinkT > 0 ? KART_R * 0.65 : KART_R);

/** La buccia potente tiene in testacoda più a lungo e fa perdere più monete. */
const harder = (type, pow) => (type === 'buccia' && pow ? { long: POWER.buccia, coins: POWER.spill } : {});
/** Dopo il rimbalzo il dischetto passa oltre chi ha già colpito, difese comprese; anche oltre chi l'ha lanciato, finché non tocca un muro. */
const spared = (e, k) => e.type === 'disco' && ((e.mask & (1 << k.idx)) !== 0 || e.skip === k.idx);

function breakGuard(race, g, by) {
  g.broken = true;
  if (g.id === 'bomba') explode(race, g.x, g.y, g.z, { owner: g.k.idx, item: 'bomba', r: bombBlast(g.pow), pow: g.pow });
  else race.emit('blocked', { k: g.k.idx, item: g.id, by });
}
/** Gli indici dei pezzi in orbita cambiano a ogni rottura: si tolgono tutti insieme, dall'ultimo. */
function removeBroken(race, guards) {
  for (let i = guards.length - 1; i >= 0; i--) if (guards[i].broken) takeGuard(race, guards[i].k, guards[i].i);
}

function entityVsGuards(race, guards) {
  for (const e of race.entities) {
    if (e.dead || !(FLYING.has(e.type) || LYING.has(e.type))) continue;
    for (const g of guards) {
      if (g.broken || spared(e, g.k) || spares(race, e.owner, g.k) || (e.owner === g.k.idx && (e.t < OWNER_GRACE || e.type === 'boomerang'))) continue;
      if (Math.abs(e.z - g.z) > BELOW || !within(e, g, e.r + g.r + GUARD_SLACK)) continue;
      breakGuard(race, g, e.owner);
      if (VOLATILE[e.type]) detonate(race, e, VOLATILE[e.type](e), g.k.idx);
      else if (e.type === 'boomerang') e.mask |= 1 << g.k.idx; // parato: questo passaggio non colpisce più
      else if (e.type === 'cacciatore' && e.pow) { e.pow = false; break; } // la sfonda e prosegue: la prossima lo ferma
      else kill(race, e);
      if (e.dead) break;
    }
  }
}

function guardsVsKarts(race, guards) {
  for (let i = 0; i < guards.length; i++) {
    const g = guards[i];
    for (let j = i + 1; j < guards.length && !g.broken; j++) {
      const h = guards[j];
      if (h.k === g.k || spares(race, h.k.idx, g.k) || h.broken || passThrough(race, g.k, h.k) || Math.abs(h.z - g.z) > BELOW || !within(g, h, g.r + h.r)) continue;
      breakGuard(race, g, h.k.idx);
      breakGuard(race, h, g.k.idx);
    }
    for (const o of race.karts) {
      if (g.broken) break;
      if (o === g.k || spares(race, g.k.idx, o) || !isSolid(o) || Math.abs(o.z - g.z) > ABOVE || !within(g, o, g.r + kartR(o))) continue;
      // Chi lampeggia dopo un colpo passa senza consumare lo scudo altrui; stella e razzo lo distruggono.
      if ((isUntouchable(o) || inTruce(race, g.k)) && !isJuggernaut(o)) continue;
      breakGuard(race, g, o.idx);
      if (STICKY[g.id] || g.id === 'bomba') { if (!isJuggernaut(o) && (g.id === 'bomba' || STICKY[g.id](race, o, g.k.idx, g.pow))) attackFromVeil(g.k); } else hitKart(race, o, 'spin', { by: g.k.idx, item: g.id, touch: true, ...harder(g.id, g.pow) });
    }
  }
}

function entityPairs(race) {
  const list = race.entities;
  for (const a of list) {
    if (a.dead || !FLYING.has(a.type)) continue;
    for (const b of list) {
      if (a.dead) break;
      if (b === a || b.dead || !(FLYING.has(b.type) || LYING.has(b.type))) continue;
      if (Math.abs(a.z - b.z) > BELOW || !within(a, b, a.r + b.r)) continue;
      // Colpi ravvicinati della stessa mano (raffica, tripli) non si annullano tra loro appena partiti.
      if (a.owner === b.owner && FLYING.has(b.type) && a.type === b.type && Math.min(a.t, b.t) < SALVO) continue;
      if (VOLATILE[b.type]) detonate(race, b, VOLATILE[b.type](b), a.owner);
      else if (b.type !== 'boomerang') kill(race, b);
      if (a.type !== 'boomerang') kill(race, a);
    }
  }
}

function hurt(race, e, k, kind) {
  return !isJuggernaut(k) && hitKart(race, k, kind, { by: e.owner, item: e.type, ...harder(e.type, e.pow) });
}

function entityVsKarts(race) {
  if (isParked(race)) return;
  for (const e of race.entities) {
    if (e.dead || e.type === 'corona') continue;
    if (e.type === 'esplosione') { blast(race, e); continue; }
    for (const k of race.karts) {
      if (!isSolid(k) || k.z - e.z > ABOVE || e.z - k.z > BELOW || !within(e, k, e.r + kartR(k))) continue;
      const own = e.owner === k.idx;
      if (e.type === 'moneta') {
        if (own || k.finished || e.t < OWNER_GRACE) continue; // chi le ha perse non le riprende più, chi è arrivato non ne prende altre
        k.coins = Math.min(MAX_COINS, k.coins + 1);
        race.emit('coin', { k: k.idx, n: 1 });
        kill(race, e, true);
        break;
      }
      if (spares(race, e.owner, k)) continue;   // ciò che lancia un compagno passa oltre: non ferisce e non si spreca
      if (spared(e, k) || (own && (e.t < OWNER_GRACE && !(e.n > 0)))) continue;
      if (ENTITIES[e.type]) {
        if (own || isUntouchable(k) || !ENTITIES[e.type].touch(race, e, k)) continue;
        kill(race, e);
        break;
      }
      if (e.type === 'boomerang') {
        if (own || e.mask & (1 << k.idx)) continue;
        e.mask |= 1 << k.idx;
        hurt(race, e, k, 'spin');
        continue;
      }
      if (VOLATILE[e.type]) { detonate(race, e, VOLATILE[e.type](e)); break; }
      if (STICKY[e.type]) { kill(race, e, !isJuggernaut(k) && STICKY[e.type](race, k, e.owner, !!e.pow)); break; }
      // Il dischetto potente, se il colpo va a segno, non si ferma lì.
      if (hurt(race, e, k, 'spin') && e.type === 'disco' && e.pow) ricochet(race, e, k);
      else kill(race, e);
      break;
    }
  }
}

function blast(race, e) {
  if (e.t > BLAST_HOT) return;
  const r = e.r * Math.min(1, 0.45 + e.t * 0.08);
  for (const k of race.karts) {
    if (!isSolid(k) || e.mask & (1 << k.idx) || k.z - e.z > e.r * 0.8 || !within(e, k, r + kartR(k) * 0.5)) continue;
    e.mask |= 1 << k.idx;
    if (!isJuggernaut(k)) hitKart(race, k, 'tumble', { by: e.owner, item: e.item });
  }
  for (const o of race.entities) {
    if (o.dead || o === e || !(FLYING.has(o.type) || LYING.has(o.type)) || o.z - e.z > e.r || !within(e, o, r)) continue;
    if (VOLATILE[o.type]) detonate(race, o, VOLATILE[o.type](o), e.owner);
    else kill(race, o);
  }
}

export function collide(race) {
  const guards = collectGuards(race);
  for (const g of guards) g.pow = isPowered(race, g.k); // scudi e tripli contano come lanci: valgono le monete di adesso
  if (guards.length) {
    entityVsGuards(race, guards);
    guardsVsKarts(race, guards);
    removeBroken(race, guards);
  }
  if (!race.entities.length) return;
  entityPairs(race);
  entityVsKarts(race);
}
