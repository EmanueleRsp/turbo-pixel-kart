// Banco di prova: 12 kart su una pista vera, in posa o in gara simulata.
// ?track=prato &at=0.2 (frazione di giro) &pose=drift|boost|star|glide|ghost|bullet|spin|tumble|squash|shrink|held|orbit|battle|items|fall|carry|trick|crate|shield|cloud|veil
// &split=1 (due viste) &split=4 &mode=orbit|flyover|podium &t=0.5 &look=1 &mirror=1 &art=fake &off=0.4 (fuori centro) &dir=0.5 (radianti) &race=1 (simulazione vera) &speed=0 (fermo) &names=1 &eyes=0 (con che occhi si guarda: chi è invisibile sparisce; senza, in trasparenza) &bare=1 (senza cappelli) &dress=1 (kart da vincere e vestito completo) &rank=4 (rarità di tutti) &calm=1
import { CHARACTERS, KARTS, FREE_KARTS, HATS, EYES, PAINTS, LIVERIES, CHARMS } from '/shared/constants.js';
import { getTrack } from '/shared/track/index.js';
import { createRenderer } from '/render/renderer.js';
import { createFakeArt } from './fake-art.js';

const Q = new URLSearchParams(location.search), num = (k, d) => (Q.has(k) ? +Q.get(k) : d);
const ctx = document.getElementById('c').getContext('2d');
let art;
if (Q.get('art') === 'fake') art = createFakeArt();
else art = (await import('/art/index.js')).createArt();
const t0 = performance.now();
const track = getTrack(Q.get('track') || 'prato', { mirror: Q.has('mirror') });
const t1 = performance.now();
const renderer = createRenderer(ctx);
if (Q.has('calm')) renderer.setCalm(true);
await renderer.loadTrack(track, art);
const t2 = performance.now();
const N = num('n', 12), path = track.path || [], pose = Q.get('pose') || '';
const dressed = (i) => ({ body: KARTS[(i + 6 + num('dress', 0)) % KARTS.length].id, paint: PAINTS[(i * 5) % PAINTS.length].id, livery: LIVERIES[i % 5].id, charm: CHARMS[(i * 3) % 8].id, rarity: 4 - (i % 5), shiny: i % 3 === 1 });
const players = Array.from({ length: N }, (_, i) => ({ id: 'p' + i, name: ['Ada', 'Bruno', 'Càrola', 'Dino'][i % 4] + i, char: CHARACTERS[i % CHARACTERS.length].id, body: FREE_KARTS[i % 6].id, ...(Q.has('dress') ? dressed(i) : {}), ...(Q.has('rank') ? { rarity: num('rank', 4) } : {}), hat: Q.has('bare') ? '' : HATS[1 + (i % 7)]?.id ?? '', eyes: EYES[i % 6]?.id ?? 'dot', bot: !(Q.has('names') || i === 0), skill: 0.4 + i * 0.05 }));
renderer.warm?.(players);
console.log(`pista ${(t1 - t0) | 0} ms, preparazione ${(t2 - t1) | 0} ms, sprite ${(performance.now() - t2) | 0} ms`);

const blank = (i) => ({ ...players[i], idx: i, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, ang: 0, steer: 0, speed: 0, onGround: true, drift: 0, driftLv: 0, hopT: 0, gliding: false, pitch: 0, trickT: 0, boostT: 0, boostMul: 1, slipT: 0, antigrav: false,
  spinT: 0, spinKind: null, invT: 0, squashT: 0, starT: 0, shrinkT: 0, bulletT: 0, ghostT: 0, plantT: 0, held: null, orbit: null, startCharge: 0, stallT: 0, rank: i + 1, finished: false, respawnT: 0, balloons: 0, out: false });
const karts = Array.from({ length: N }, (_, i) => blank(i));
const POSES = {
  drift: (k) => { k.drift = 1; k.steer = 0.7; k.driftLv = 1 + (k.idx % 3); k.ang += 0.25; }, driftl: (k) => { k.drift = -1; k.steer = -0.7; k.driftLv = 1 + ((k.idx + 1) % 3); k.ang -= 0.25; },
  boost: (k) => { k.boostT = 30; k.boostMul = 1.42; }, star: (k) => { k.starT = 300; }, glide: (k, t) => { k.gliding = true; k.onGround = false; k.z = 70 + Math.sin(t) * 8; k.steer = Math.sin(t * 1.4 + k.idx) * 0.8; }, ghost: (k) => { k.ghostT = 100; },
  bullet: (k) => { k.bulletT = 100; }, spin: (k, t) => { k.spinT = 58 - ((t * 60) % 58); k.spinKind = 'spin'; }, tumble: (k, t) => { const u = (t * 60) % 84; k.spinT = 84 - u; k.spinKind = 'tumble'; k.z = Math.max(0, 175 * (u / 60) - 260 * (u / 60) ** 2); k.onGround = false; },
  squash: (k) => { k.squashT = 60; }, shrink: (k) => { k.shrinkT = 200; }, held: (k) => { k.held = { id: ['buccia', 'disco', 'cacciatore', 'bomba', 'cassa', 'ampolla'][k.idx % 6] }; }, orbit: (k, t) => { k.orbit = { id: ['disco3', 'buccia3', 'cacciatore3'][k.idx % 3], n: 3, phase: t * 9 }; },
  battle: (k) => { k.balloons = 5 - (k.idx % 4); }, plant: (k) => { k.plantT = 100; }, trick: (k, t) => { k.trickT = 34 - ((t * 60) % 34); k.z = 30; k.onGround = false; }, fall: (k, t) => { k.respawnT = 80; k.z = -20 - ((t * 40) % 90); k.onGround = false; }, carry: (k) => { k.respawnT = 30; k.z = 26; k.onGround = false; },
  truce: (k) => { k.invT = k.idx % 3 === 2 ? 0 : 240 - ((k.idx * 41) % 230); },
  crate: (k, t) => { k.crateN = 6 - (k.idx % 6); k.crateT = 180 - ((t * 60) % 180); }, shield: (k) => { k.shieldT = 300; }, cloud: (k) => { k.cloudT = 300; }, veil: (k) => { k.veilT = num('veil', 300); },
  jump: (k) => { k.z = 34; k.onGround = false; },
};
const entities = [];
let race = null;
if (Q.has('race')) {
  const { createRace } = await import('/shared/sim/race.js');
  race = createRace({ trackId: track.id, mode: track.arena ? 'battle' : 'race', cc: num('cc', 150), mirror: Q.has('mirror'), seed: 7, items: true, players: players.map((p) => ({ ...p, bot: true })) });
  for (let i = 0; i < num('skip', 0) * 60; i++) race.step();
  if (Q.has('names')) race.karts.forEach((k) => { k.bot = false; });
}
let time = num('time', 0), last = performance.now(), frames = 0;
function pathAt(s) { const n = path.length, i = ((Math.floor(s) % n) + n) % n, a = path[i], b = path[(i + 1) % n], f = s - Math.floor(s); return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, ang: Math.atan2(b.y - a.y, b.x - a.x), hw: a.hw }; }
function place() {
  const speed = num('speed', 300), grid = Q.has('grid');
  karts.forEach((k, i) => {
    Object.assign(k, blank(i));
    if (grid || !path.length) { const s = track.starts[i % 12]; Object.assign(k, { x: s.x, y: s.y, ang: s.ang }); } else {
      const row = Math.ceil(i / 2), p = pathAt(num('at', 0.05) * path.length + row * 4.2 + (time * speed) / 16), off = i === 0 ? num('off', 0) : i % 2 ? -0.42 : 0.42;
      k.ang = p.ang + (i === 0 ? num('dir', 0) : 0); k.x = p.x - Math.sin(p.ang) * off * p.hw; k.y = p.y + Math.cos(p.ang) * off * p.hw; k.speed = speed; k.vx = Math.cos(p.ang) * speed; k.vy = Math.sin(p.ang) * speed;
    }
    for (const q of pose.split(',')) POSES[q]?.(k, time + i * 0.17);
  });
}
if (pose === 'items') {
  const p = pathAt(num('at', 0.05) * path.length + 12);
  ['buccia', 'disco', 'cacciatore', 'corona', 'bomba', 'fuoco', 'boomerang', 'moneta', 'esplosione', 'cassa', 'ampolla'].forEach((type, i) => { const r = (i - 5) * 24; entities.push({ eid: i, type, x: p.x - Math.sin(p.ang) * r, y: p.y + Math.cos(p.ang) * r, z: type === 'corona' ? 40 : 0, t: 10, r: 60 }); });
}
const views = () => {
  const base = { lookBack: Q.has('look'), mode: Q.get('mode') || 'chase' };
  if (Q.has('t')) base.t = num('t', 0);
  if (Q.has('eyes')) base.eyes = [num('eyes', 0)];
  const me = num('me', 0);
  if (num('split', 0) === 4) return [0, 1, 2, 3].map((i) => ({ ...base, kartIdx: me + i, x: (i % 2) * 240, y: (i >> 1) * 135, w: 240, h: 135 }));
  return Q.has('split') ? [{ ...base, kartIdx: me, x: 0, y: 0, w: 480, h: 135 }, { ...base, kartIdx: me + 1, x: 0, y: 135, w: 480, h: 135 }] : [{ ...base, kartIdx: me, x: 0, y: 0, w: 480, h: 270 }];
};
function frame(dt) {
  time += dt;
  let f;
  if (race) {
    race.step();
    if (race.events.length) renderer.handleEvents(race.events);
    f = { tick: race.tick, time, phase: race.phase, countdown: race.countdown, karts: race.karts, entities: race.entities, boxes: race.boxes, coinsT: race.coinsT, race };
  } else { place(); f = { tick: Math.floor(time * 60), time, phase: 'racing', countdown: 0, karts, entities, boxes: [], coinsT: [], race: null }; }
  renderer.render(f, views(), dt);
  frames++;
}
window.demo = { renderer, track, karts, get race() { return race; }, frame, event: (type, data) => renderer.handleEvents([{ type, ...data }]),
  /** Avanza di n fotogrammi fissi e misura il costo medio del disegno. */
  run(n) { const ms = []; for (let i = 0; i < n; i++) { frame(1 / 60); ms.push(renderer.stats.ms); } ms.sort((a, b) => a - b); return { media: +(ms.reduce((a, b) => a + b, 0) / n).toFixed(2), mediana: +ms[n >> 1].toFixed(2), p95: +ms[Math.floor(n * 0.95)].toFixed(2), max: +ms[n - 1].toFixed(2), sprites: renderer.stats.sprites, particelle: renderer.stats.particles }; } };
if (Q.has('live')) requestAnimationFrame(function loop(now) { frame(Math.min(0.05, (now - last) / 1000)); last = now; requestAnimationFrame(loop); });
else window.demo.run(num('frames', 40));
window.ready = true;
