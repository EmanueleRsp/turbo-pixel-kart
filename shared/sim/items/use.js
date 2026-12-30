// Pulsante dell'oggetto: attivazione, scudo tenuto, lancio, raffiche. Più gli effetti immediati.
import { BOOSTS, ITEMS, MAX_COINS, PHASE } from '../../constants.js';
import { clamp } from '../../math.js';
import { inTruce, spendTruce } from '../truce.js';
import { absorbHit, applyBoost, hitKart } from '../kart.js';
import { COOLDOWN, HONK_GAP, HORN_R, MOLLA, OTTO_LIST, POWER, T } from './tuning.js';
import { hasPath } from './world.js';
import { isBattle, isJuggernaut, isSolid, itemState, kartState, rivalsAhead } from './state.js';
import { kill } from './spawn.js';
import { dropFirst, isDeployed, loseItems, putItem, slotReady, spend, stopRoulette } from './slots.js';
import { leapSpeed, startLeap } from './effects.js';
import { mates } from '../teams.js';
import { POW, POWERED, isPowered, setPow } from './power.js';
import { frontOrb, orbId, startOrbit, takeGuard } from './guards.js';
import { launch, launchCorona } from './launch.js';
import { attackFromVeil } from './veil.js';

const BACK_BY_DEFAULT = new Set(['buccia', 'cassa']);
const THROWN = new Set(['buccia', 'disco', 'cacciatore', 'bomba', 'fuoco', 'boomerang', 'cassa', 'ampolla']);

/** Attacchi che non sono lanci. */
const HOSTILE = new Set(['corona', 'fulmine', 'inchiostro', 'megafono', 'pianta']);
/** Lasciati alle spalle restano a terra: non è un attacco che fa riapparire chi è invisibile. */
const LEFT = new Set(['buccia', 'cassa', 'ampolla', 'bomba']);

const direction = (id, input) => (input.aim > 0 ? 1 : input.aim < 0 ? -1 : BACK_BY_DEFAULT.has(id) ? -1 : 1);

function canUse(race, k) {
  return race.phase === PHASE.RACING && !k.out && !k.finished && !(k.spinT > 0) && !(k.squashT > 0)
    && !(k.respawnT > 0) && !(k.bulletT > 0);
}
function announce(race, k, item, back = false) {
  if (THROWN.has(item) || HOSTILE.has(item)) { spendTruce(k); if (!(back && LEFT.has(item))) attackFromVeil(k); }
  race.emit('itemUse', { k: k.idx, item, back, ...(POWERED.has(item) && isPowered(race, k) ? { pow: true } : {}) });
}

function throwItem(race, k, id, input) {
  const dir = direction(id, input);
  launch(race, k, id, dir);
  announce(race, k, id, dir < 0);
}

/** Durata di un effetto, più lunga se chi lo usa è potenziato. */
const lasting = (pow, ticks, by) => (pow ? Math.round(ticks * by) : ticks);

function dash(race, k) {
  const pow = isPowered(race, k);
  applyBoost(race, k, 'pepper', lasting(pow, BOOSTS.pepper.t, POWER.scatto));
  if (k.boostKind === 'pepper') setPow(k, POW.scatto, pow);
}

/** Effetto degli oggetti che non diventano proiettili. */
const EFFECTS = {
  peperone: dash,
  corona: (race, k) => { if (hasPath(race.track)) launchCorona(race, k); },
  stella: startStar,
  fulmine: strikeLightning,
  razzo: startRocket,
  inchiostro: splashInk,
  fantasma: startGhost,
  megafono: blast,
  pianta(race, k) { k.plantT = T.pianta; Object.assign(kartState(race, k), { biteT: 0, dashT: 20 }); },
  scudo(race, k) { k.shieldT = T.scudo; setPow(k, POW.scudo, isPowered(race, k)); race.emit('shieldOn', { k: k.idx }); },
  velo(race, k) {
    const pow = isPowered(race, k), again = k.veilT > 0;
    k.veilT = Math.max(k.veilT, lasting(pow, T.velo, POWER.velo)); // la seconda non accorcia la prima
    if (pow) setPow(k, POW.velo, true);
    race.emit('veilOn', { k: k.idx, ...(pow ? { pow } : {}), ...(again ? { again } : {}) });
  },
  moneta(race, k) {
    k.coins = Math.min(MAX_COINS, k.coins + 2);
    race.emit('coin', { k: k.idx, n: 2 });
  },
  molla(race, k) {
    startLeap(race, k);
    const v = leapSpeed(race, k);
    k.vx = Math.cos(k.ang) * v; k.vy = Math.sin(k.ang) * v; k.speed = v;
    k.vz = MOLLA.vz;
    k.z = Math.max(k.z, 0) + 1;
    k.onGround = false;
    k.drift = 0; k.charge = 0; k.driftLv = 0;
    k.trickOk = 36; k.tricked = false; // in volo si può fare l'acrobazia
  },
};

export function startStar(race, k, ticks = T.stella) {
  const pow = isPowered(race, k);
  k.starT = lasting(pow, ticks, POWER.stella);
  setPow(k, POW.stella, pow);
  k.shrinkT = 0;
  k.inkT = 0;
  race.emit('starStart', { k: k.idx });
}

function strikeLightning(race, k) {
  const hit = rivalsAhead(race, k), n = race.karts.length, pow = isPowered(race, k);
  let longest = 0;
  race.emit('lightning', { k: k.idx, ...(pow ? { pow } : {}) });
  for (const o of hit) {
    if (isJuggernaut(o) || !isSolid(o) || inTruce(race, o) || absorbHit(race, o, k.idx, 'fulmine')) continue;
    hitKart(race, o, 'zap', { by: k.idx, item: 'fulmine' });
    if (!o.out) loseItems(race, o);
    // Il primo resta piccolo più a lungo di chi lo segue.
    const front = isBattle(race) ? 0.4 : (n - o.rank) / Math.max(1, n - 1);
    o.shrinkT = Math.round(lasting(pow, T.fulmineMin + (T.fulmineMax - T.fulmineMin) * clamp(front, 0, 1), POWER.fulmine));
    setPow(o, POW.fulmine, pow);
    longest = Math.max(longest, o.shrinkT);
  }
  itemState(race).boltUntil = race.tick + longest;
}

function startRocket(race, k) {
  // Senza un percorso da seguire (arene) il razzo vale come una stella più breve.
  if (!hasPath(race.track)) { startStar(race, k, Math.round(T.stella / 2)); return; }
  const field = Math.max(1, race.karts.length - 1), pow = isPowered(race, k);
  k.bulletT = Math.round(lasting(pow, T.razzoMin + (T.razzoMax - T.razzoMin) * clamp((k.rank - 1) / field, 0, 1), POWER.razzo));
  setPow(k, POW.razzo, pow);
  k.shrinkT = 0; k.inkT = 0; k.drift = 0; k.charge = 0; k.driftLv = 0; k.gliding = false; k.boostT = 0;
  kartState(race, k).rocket = { t: 0 };
  race.emit('bulletStart', { k: k.idx });
}

function splashInk(race, k) {
  const pow = isPowered(race, k);
  for (const o of rivalsAhead(race, k)) {
    if (isJuggernaut(o) || !isSolid(o) || absorbHit(race, o, k.idx, 'inchiostro')) continue;
    const long = lasting(pow, T.inchiostro, POWER.inchiostro);
    if (long >= o.inkT) { o.inkT = long; setPow(o, POW.inchiostro, pow); } // il secondo schizzo non accorcia il primo
    race.emit('ink', { k: o.idx, by: k.idx });
  }
}

/** Slot che si possono rubare a un avversario: pronti e non già in uso. */
function stealable(race, o) {
  const out = [];
  if (slotReady(o, 0) && !isDeployed(race, o)) out.push(0);
  if (slotReady(o, 1)) out.push(1);
  return out;
}
function startGhost(race, k) {
  k.ghostT = T.fantasma;
  const victims = race.karts.filter((o) => o !== k && !mates(o, k) && isSolid(o) && !isJuggernaut(o) && stealable(race, o).length);
  if (!victims.length) return;
  const from = race.rng.pick(victims), slot = race.rng.pick(stealable(race, from)), loot = from.items[slot];
  if (slot === 0) dropFirst(race, from);
  else from.items[1] = null;
  if (putItem(k, loot.id, T.furto, loot.charges)) race.emit('steal', { k: k.idx, from: from.idx, item: loot.id });
}

function blast(race, k) {
  const pow = isPowered(race, k), r = pow ? POWER.horn : HORN_R;
  race.emit('horn', { k: k.idx, r, ...(pow ? { pow } : {}) });
  const near = (o) => (o.x - k.x) ** 2 + (o.y - k.y) ** 2 < r ** 2;
  for (const e of race.entities) if (e.type !== 'esplosione' && e.type !== 'moneta' && near(e)) kill(race, e);
  for (const o of race.karts) {
    if (o === k || mates(o, k) || !isSolid(o) || !near(o) || (!isJuggernaut(o) && absorbHit(race, o, k.idx, 'megafono'))) continue;
    if (o.held || o.orbit) dropFirst(race, o);
    hitKart(race, o, 'spin', { by: k.idx, item: 'megafono' });
  }
}

function useFromOtto(race, k, input) {
  const i = frontOrb(k.orbit), id = orbId(k.orbit, i);
  takeGuard(race, k, i);
  if (THROWN.has(id)) throwItem(race, k, id, input);
  else { announce(race, k, id); EFFECTS[id](race, k); }
}

/** Prima pressione su un oggetto pronto. */
function activate(race, k, ks, input) {
  const { id, charges } = k.items[0], def = ITEMS[id];
  if (def.hold) { k.held = { id }; return; }
  if (def.orbit) { startOrbit(k, id, charges); announce(race, k, id); return; }
  switch (id) {
    case 'otto':
      startOrbit(k, id, OTTO_LIST.length, OTTO_LIST);
      ks.ottoT = T.otto;
      announce(race, k, id);
      return;
    case 'peperone3':
      announce(race, k, id);
      spend(race, k);
      EFFECTS.peperone(race, k);
      return;
    case 'peperoneoro':
      k.pepperT = lasting(isPowered(race, k), T.peperoneoro, POWER.peperoneoro);
      setPow(k, POW.peperoneoro, isPowered(race, k));
      burst(race, k, ks, input);
      return;
    case 'fuoco':
      ks.fireT = T.fuoco;
      burst(race, k, ks, input);
      return;
    case 'boomerang':
      // Uno solo in volo: il lancio dopo aspetta che torni o che vada perso.
      if (race.entities.some((e) => !e.dead && e.type === 'boomerang' && e.owner === k.idx)) return;
      throwItem(race, k, id, input);
      spend(race, k);
      return;
    default:
      announce(race, k, id);
      spend(race, k);
      EFFECTS[id](race, k);
  }
}

/** Oggetti a ripetizione: un colpo a pressione, oppure più lento tenendo premuto. */
function burst(race, k, ks, input) {
  if (ks.cd > 0) return;
  if (k.pepperT > 0) {
    announce(race, k, 'peperoneoro');
    applyBoost(race, k, 'pepper');
    ks.cd = COOLDOWN.peperoneoro;
  } else {
    throwItem(race, k, 'fuoco', input);
    ks.cd = COOLDOWN.fuoco;
    spend(race, k);
  }
}

export function handleButton(race, k, input) {
  const ks = kartState(race, k), down = !!input.item, press = down && !ks.btn, usable = canUse(race, k);
  ks.btn = down;
  k.prevItem = down;
  ks.held = down ? (ks.held || 0) + 1 : 0;
  if (ks.cd > 0) ks.cd--;
  if (ks.honk > 0) ks.honk--;

  if (k.held) {
    if (down) return;
    // Rilasciato mentre non si può lanciare (testacoda, caduta): torna nello slot, non si perde.
    if (!usable) { k.held = null; return; }
    const { id } = k.held;
    spend(race, k);
    throwItem(race, k, id, input);
    return;
  }
  if (press && k.roulette[0] > 0) { stopRoulette(k); return; }
  // A mani vuote il pulsante suona il clacson: si sente e basta, non tocca nessuno. Davanti a un varco di una terra invece lo apre (rules/roam.js).
  if (press && race.rule?.near?.[k.idx] >= 0) return;
  if (press && usable && !k.bot && !k.items[0] && !ks.honk) { ks.honk = HONK_GAP; race.emit('honk', { k: k.idx }); return; }
  if (!usable || !slotReady(k, 0)) return;
  if (k.orbit) {
    if (!press) return;
    if (k.orbit.id === 'otto') { useFromOtto(race, k, input); return; }
    const id = orbId(k.orbit, 0);
    takeGuard(race, k, frontOrb(k.orbit));
    throwItem(race, k, id, input);
    return;
  }
  if (k.pepperT > 0 || ks.fireT > 0) {
    const every = k.pepperT > 0 ? COOLDOWN.peperoneoroTenuto : COOLDOWN.fuocoTenuto;
    if (press || (down && ks.held % every === 0)) burst(race, k, ks, input);
    return;
  }
  if (press) activate(race, k, ks, input);
}

/** Fine a tempo degli oggetti che occupano lo slot mentre sono in uso. */
export function expireBursts(race, k, pepperWas) {
  const ks = kartState(race, k), id = k.items[0] && k.items[0].id;
  if (pepperWas > 0 && !(k.pepperT > 0) && id === 'peperoneoro') dropFirst(race, k);
  if (ks.fireT > 0 && --ks.fireT === 0 && id === 'fuoco') dropFirst(race, k);
  if (ks.ottoT > 0 && --ks.ottoT === 0 && id === 'otto') dropFirst(race, k);
}
