// Numeri degli oggetti in un posto solo. Tempi in tick, distanze in unità, velocità in unità/s.
import { BASE_SPEED, CC, GRAVITY, TICK } from '../../constants.js';

export const ROULETTE = Math.round(2.5 * TICK);
export const ROULETTE_MIN = 40;        // giro minimo prima che il pulsante possa fermarla
export const ROULETTE_STOP = 6;        // tick residui dopo averla fermata
export const NO_RECOVERY = 20 * TICK;  // niente corona né fulmine all'inizio della gara

export const MAX_ENTITIES = 90;

/** Cariche iniziali diverse da ITEMS[id].charges: quante volte si può davvero usare l'oggetto. */
export const CHARGES = Object.freeze({ boomerang: 3, fuoco: 10, otto: 8 });
export const OTTO_LIST = Object.freeze(['moneta', 'buccia', 'disco', 'peperone', 'cacciatore', 'bomba', 'inchiostro', 'stella']);

export const T = Object.freeze({
  stella: 7.5 * TICK, peperoneoro: 7 * TICK, fuoco: 7 * TICK, pianta: 7 * TICK, fantasma: 5 * TICK,
  inchiostro: 6 * TICK, otto: 16 * TICK, razzoMin: 4.5 * TICK, razzoMax: 8 * TICK, razzoPrimo: 2 * TICK,
  fulmineMin: 3 * TICK, fulmineMax: 8 * TICK, furto: 45,
  cassa: 3 * TICK, scudo: 6 * TICK, nuvola: 5 * TICK, velo: 6 * TICK,
});
/** Saltelli che servono a scrollarsi la cassa dalla testa: ci si riesce solo mettendosi subito. */
export const CRATE_HOPS = 6;
export const COOLDOWN = Object.freeze({ peperoneoro: 8, peperoneoroTenuto: 26, fuoco: 7, fuocoTenuto: 14, morso: 24, dash: 60 });

export const RADIUS = Object.freeze({
  buccia: 8, disco: 8, cacciatore: 8, corona: 12, bomba: 10, fuoco: 7, boomerang: 11, moneta: 9, esplosione: 0,
  cassa: 11, ampolla: 9, instabile: 12,
});
export const LIFE = Object.freeze({
  buccia: 60 * TICK, disco: 12 * TICK, cacciatore: 14 * TICK, cacciatoreDritto: 5 * TICK, corona: 45 * TICK,
  bomba: 3.4 * TICK, bombaDietro: 1.6 * TICK * 1.4, fuoco: 2.6 * TICK, boomerang: 5 * TICK, moneta: 10 * TICK, esplosione: 30,
  cassa: 60 * TICK, ampolla: 60 * TICK, instabile: 60 * TICK,
});
export const DISC_BOUNCES = 6;
export const FIRE_BOUNCES = 4;
export const OWNER_GRACE = 26;         // tick in cui un oggetto appena lanciato ignora chi l'ha lanciato

export const LAUNCH_DIST = 28;         // distanza dal centro del kart a cui nasce un oggetto
export const HELD_DIST = 27;
export const ORBIT_R = 31;
export const ORBIT_R_OTTO = 36;
export const ORBIT_SPIN = 0.22;        // rad/tick: abbastanza veloce da coprire tutto il giro con tre pezzi

export const BLAST = Object.freeze({ bomba: 82, corona: 56, cassa: 50, instabile: 60 });
export const BLAST_HOT = 14;           // tick in cui l'esplosione fa danno
export const HORN_R = 135;
export const HONK_GAP = 24;         // tick tra un colpo di clacson e l'altro
export const STAR_REACH = 36;
export const BITE_KART = 56;
export const BITE_ENTITY = 62;

export const CORONA = Object.freeze({ z: 46, spin: 72, dive: 28, ring: 42, reach: 80 });
const LEAP_VZ = 220;
/**
 * Molla: spinta in su, e in avanti quante volte la velocità di crociera: un volo di `air` secondi, a 150cc circa 500 unità. In gara schiaccia
 * scendendo sotto `low`. Chi scavalca un vuoto e fino a `watch` tick dopo l'atterraggio (un terzo, se è su strada) guadagna `skip` unità di
 * pista più della strada fatta ha saltato un pezzo di giro.
 */
export const MOLLA = Object.freeze({ vz: LEAP_VZ, push: 1.5, air: (2 * LEAP_VZ) / GRAVITY, low: 40, skip: 300, watch: 300 });

/**
 * Oggetti potenziati (power.js). Durate e stordimento: quante volte quelle normali; `speed`: quante volte la velocità di lancio;
 * `blast`, `horn`: raggi. La corona potente vola bassa e colpisce chi le passa entro `sweep`. `spill`: monete che fa perdere la buccia;
 * `slick`: quanta tenuta resta a chi è inchiostrato; `leap`: fin dove il dischetto cerca il secondo avversario, entro `cone` (rad) dalla sua corsa.
 */
export const POWER = Object.freeze({
  stella: 1.25, razzo: 1.25, peperoneoro: 1.25, scatto: 1.4, fulmine: 1.35, inchiostro: 1.4, nuvola: 1.6, velo: 1.5, buccia: 1.5,
  speed: 1.18, blast: 108, horn: 180, coronaZ: 14, sweep: 30,
  spill: 6, slick: 0.65, leap: 340, cone: 0.9,
});

export const bombBlast = (pow) => (pow ? POWER.blast : BLAST.bomba);

/** Velocità massima di riferimento della cilindrata in corso. */
export const cruise = (race) => BASE_SPEED * (CC[race.config.cc] || CC[100]).speed;
export const SPEED = Object.freeze({ disco: 1.6, cacciatore: 1.55, corona: 2.5, fuoco: 1.45, boomerang: 1.9 });
