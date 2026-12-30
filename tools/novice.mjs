// Principiante simulato: serve a sapere se gli avversari Facili sono davvero facili. Guida con i soli tasti e fa ciò che fa chi
// prende in mano il gioco da poco: tiene premuto il gas, corregge in ritardo e a scatti, non derapa e non fa acrobazie, va largo,
// ogni tanto si distrae, ha paura degli orli, non prende scorciatoie, usa gli oggetti come capitano e sbaglia la partenza.
// uso: const novice = createNovice(race, idx, seed); prima di ogni race.step() si chiama novice().
// `wanted`: () → [{x, y}], ciò che vorrebbe raccogliere (lettere, casse). Se lo vede davanti ci punta, con gli stessi riflessi.
import { CELL, GRID, SURF } from '../shared/constants.js';
import { Rng, angleDiff, clamp } from '../shared/math.js';
import { surfOf } from '../shared/sim/kart.js';

const DELAY = 16;               // tick tra ciò che succede e il dito che si muove (un quarto di secondo)
const DEAD = 0.1;               // errore di direzione che non nota neanche
const LATE_ITEM = 80;           // quanto ci mette a ricordarsi dell'oggetto

const SEES = 380;               // da quanto lontano si accorge di ciò che cerca

const pit = (track, x, y) => { const s = surfOf(track, x, y); return s === SURF.VOID || s === SURF.WATER; };
const paved = (track, x, y) => track.edge[Math.floor(y / CELL) * GRID + Math.floor(x / CELL)] > 0 && !pit(track, x, y);

/** Ciò che sta davanti, a portata e con la strada fino a lì: niente muri né prati in mezzo. Il più vicino. */
function ahead(track, k, spots) {
  let best = null, near = SEES;
  for (const p of spots) {
    const dx = p.x - k.x, dy = p.y - k.y, d = Math.hypot(dx, dy);
    if (d >= near || Math.abs(angleDiff(Math.atan2(dy, dx), k.ang)) > 0.5 || [0.2, 0.4, 0.6, 0.8].some((t) => !paved(track, k.x + dx * t, k.y + dy * t))) continue;
    near = d; best = p;
  }
  return best;
}

export function createNovice(race, idx, seed = 1, wanted = null) {
  const rng = new Rng(seed * 6151 + idx * 97 + 5), k = race.karts[idx], seen = new Array(DELAY).fill(0);
  const go = rng.next() < 0.25 ? rng.range(124, 200) : -rng.range(0, 30); // un quarto preme troppo presto e ingolfa, gli altri dopo il via
  let t = 0, side = 0, want = 0, wander = 0, lost = 0, nextLost = rng.range(3, 7) * 60, held = 0, stuck = 0, back = 0, turn = 0, key = 0;

  return function novice() {
    if (k.finished || k.bot) return;
    t++;
    if (race.phase === 'countdown') { race.setInput(idx, { accel: race.countdown <= go }); return; }
    const { path, length } = race.track, n = path.length, step = length / n, v = Math.max(0, k.speed);
    // Non sta al centro: vaga da un lato all'altro della strada.
    if (--wander <= 0) { wander = rng.range(1, 3) * 60; want = rng.range(-0.55, 0.55); }
    side += (want - side) * 0.02;
    // Davanti a un orlo ha paura: molla il gas e torna verso il centro. Se è la strada stessa a finire nel vuoto è un salto, e si va.
    const near = path[(((k.seg + Math.round((v * 0.5) / step)) % n) + n) % n];
    const edge = k.onGround && v > 90 && [0.3, 0.5].some((s) => pit(race.track, k.x + k.vx * s, k.y + k.vy * s)) && !pit(race.track, near.x, near.y);
    if (edge) want = side = 0;
    const p = path[(((k.seg + Math.round((60 + v * 0.42) / step)) % n) + n) % n], off = side * p.hw;
    const prey = wanted && !edge ? ahead(race.track, k, wanted()) : null, tx = prey ? prey.x : p.x - Math.sin(p.ang) * off, ty = prey ? prey.y : p.y + Math.cos(p.ang) * off;
    const err = angleDiff(Math.atan2(ty - k.y, tx - k.x), k.ang);
    const old = seen[t % DELAY]; seen[t % DELAY] = err;
    if (lost > 0) lost--;
    else if (--nextLost <= 0) { lost = Math.round(rng.range(25, 56)); nextLost = rng.range(3, 7) * 60; }
    // Distratto tiene premuto quello che stava premendo.
    if (edge) key = Math.abs(err) < 0.05 ? 0 : Math.sign(err);
    else if (!lost) key = Math.abs(old) < DEAD ? 0 : clamp(old * 2.4, -1, 1); // per gli errori piccoli dà colpetti al tasto
    // Contro un muro: dopo un secondo fa retromarcia sterzando.
    const free = !(k.spinT > 0 || k.respawnT > 0 || k.stallT > 0 || k.bulletT > 0);
    stuck = free && race.tick - race.goTick > 90 && v < 40 ? stuck + 1 : 0;
    if (stuck > 60) { if (Math.abs(err) > 0.7) turn = 80; else back = 50; stuck = 0; }
    // Se è di traverso la retromarcia non basta: gas e freno insieme girano sul posto, e lo scopre anche lui.
    if (turn > 0) { turn = Math.abs(err) < 0.35 ? 0 : turn - 1; race.setInput(idx, { accel: true, brake: true, steer: Math.sign(err) }); return; }
    if (back > 0) { back--; race.setInput(idx, { brake: true, steer: -clamp(err * 3, -1, 1) }); return; }
    held = k.items[0] && !(k.roulette[0] > 0) ? held + 1 : 0;
    const wide = Math.abs(old) > 0.75 && v > 200; // molla il gas solo quando ormai sta andando fuori
    race.setInput(idx, { accel: !wide && !edge, steer: key, item: held > LATE_ITEM && held % 20 < 3 });
  };
}
