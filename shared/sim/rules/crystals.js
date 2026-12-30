// Prova dei cristalli: in arena, da raccogliere tutti prima che scada il tempo. Non c'è classifica: o ci si riesce o no.
// Attorno ai cristalli ci sono casse, sempre nello stesso posto: le TNT sono l'oggetto di sempre, le instabili scoppiano appena toccate.
// Una cassa saltata non torna. Le scatole danno ciascuna sempre lo stesso oggetto, turbo o bomba, e tornano dopo poco.
import { TICK } from '../../constants.js';
import { clearBurden } from '../kart.js';
import { putItem } from '../items/slots.js';
import { detonate, kill, spawn } from '../items/spawn.js';
import { BLAST } from '../items/tuning.js';
import { collect, leftIn } from './pickup.js';

const STAY = 3600 * TICK;            // le casse aspettano quanto dura la prova
const GIFT_BACK = 3 * TICK, GIFT_SPIN = 8;    // che cosa c'è dentro si vede da fuori: presa e subito pronta
const GROUND = 8, SPAN = 13;         // un saltello passa ancora per terra; in aria si prende solo ciò che è all'altezza del kart
const AMONG = 50;                    // tra quattro casse la bomba può cadere proprio nel mezzo
const CRATES = new Set(['cassa', 'instabile']);

export function init(race) {
  const { crystals, gifts = [] } = race.track;
  race.timeLeft = race.config.rules.crystals.seconds * TICK;
  return { got: crystals.map(() => false), left: crystals.length, gifts: gifts.map(() => 0) };   // `gifts`: tick in cui la scatola torna, 0 se c'è
}

export function place(race) {
  const { tnt = [], unstable = [] } = race.track;
  for (const [type, list] of [['cassa', tnt], ['instabile', unstable]]) for (const { x, y } of list) spawn(race, type, { x, y, state: 'terra', ttl: STAY });
}

/** In volo ci si arriva dalla rampa; chi è sbalzato da uno scoppio non prende niente. */
const level = (k, p) => (p.z ? !k.onGround && !(k.spinT > 0) && Math.abs(k.z - p.z) <= SPAN : k.z <= GROUND);
const handy = (k) => k.z <= GROUND && !(k.items[0] && k.items[1]);

/** Qui la bomba non aspetta la miccia: scoppia quando tocca una cassa, o quando è a terra lì in mezzo e chi l'ha lanciata è lontano. */
function bombsOnCrates(race) {
  const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  for (const b of race.entities) {
    if (b.dead || b.type !== 'bomba') continue;
    const reach = b.z < 4 && (!race.karts[b.owner] || far(race.karts[b.owner], b) > BLAST.bomba + 10) ? AMONG : b.r;
    if (race.entities.some((e) => !e.dead && CRATES.has(e.type) && Math.abs(e.z - b.z) < 24 && far(e, b) < e.r + reach)) detonate(race, b, BLAST.bomba);
  }
}

export function step(race) {
  if (race.phase !== 'racing') return;
  const { rule, track } = race, { crystals, gifts = [] } = track;
  race.timeLeft = Math.max(0, race.timeLeft - 1);
  bombsOnCrates(race);
  rule.gifts.forEach((at, i) => { if (at > 0 && at <= race.tick) rule.gifts[i] = 0; });
  collect(race, gifts, rule.gifts, (k, i) => {
    rule.gifts[i] = race.tick + GIFT_BACK;
    putItem(k, gifts[i].item, GIFT_SPIN);
    race.emit('boxHit', { k: k.idx, gift: i, x: gifts[i].x, y: gifts[i].y });
  }, handy);
  collect(race, crystals, rule.got, (k, i) => {
    rule.left = leftIn(rule.got);
    race.emit('crystal', { k: k.idx, left: rule.left, crystal: i, x: crystals[i].x, y: crystals[i].y });
  }, level);
  if (!over(race)) return;
  // Dietro il cartello non scoppia più niente: né la cassa in testa, né una bomba già lanciata.
  race.karts.forEach(clearBurden);
  for (const e of race.entities) if (e.type === 'bomba') kill(race, e, true);
}

export const over = (race) => race.rule.left === 0 || race.timeLeft === 0;
