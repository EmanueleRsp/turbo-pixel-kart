// Facciata della grafica (contratto, sezione 5): tutto pigro e in cache, niente file esterni.
// Le bitmap nascono da funzioni pure; il canvas compare solo in toCanvas, text, icon, portrait, logo e cup.
import { ITEM_IDS, KART_ANGLES } from '/shared/constants.js';
import { buildKart, kartTurn } from './karts.js';
import { OBJ, entityFrames, boxFrames, iconBmp } from './objects.js';
import { buildScenery } from './scenery.js';
import { hazardFrame } from './hazards.js';
import { fxFrames } from './fx.js';
import { buildGlider, buildRocket, buildBalloon, portraitBmp } from './extras.js';
import { buildGround, buildWall } from './ground.js';
import { buildBackdrop } from './backdrop.js';
import { createText, measure } from './font.js';
import { logoBmp, cupBmp } from './ui.js';

/** Fotogrammi al secondo delle entità animate. */
const FPS = { disco: 16, cacciatore: 16, corona: 12, bomba: 12, fuoco: 14, boomerang: 20, moneta: 12, fantasma: 8, stella: 10, pianta: 12, molla: 10, scatola: 10, esplosione: 22 };

function makeCanvas(b, scale = 1) {
  const c = document.createElement('canvas');
  c.width = b.w; c.height = b.h;
  c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(b.px.buffer, b.px.byteOffset, b.w * b.h * 4), b.w, b.h), 0, 0);
  if (scale === 1) return c;
  const d = document.createElement('canvas');
  d.width = Math.max(1, Math.round(b.w * scale)); d.height = Math.max(1, Math.round(b.h * scale));
  const g = d.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.drawImage(c, 0, 0, d.width, d.height);
  return d;
}

export function createArt() {
  const cache = new Map(), canvases = new WeakMap();
  const memo = (key, build) => { let v = cache.get(key); if (v === undefined) cache.set(key, (v = build())); return v; };
  const loop = (list, t, fps) => list[((Math.floor((t || 0) * fps) % list.length) + list.length) % list.length];
  const toCanvas = (s) => { let c = canvases.get(s); if (!c) canvases.set(s, (c = makeCanvas(s))); return c; };

  return {
    kart: (char, body, color) => memo(`k|${char}|${body}|${color || ''}`, () => buildKart(char, body, color)),
    /** Solo l'angolo `i` del kart, pronto subito: le caselle dei menu seguono il pilota senza preparare tutte le pose. */
    kartAt(char, body, i) {
      const a = ((Math.round(i) % KART_ANGLES) + KART_ANGLES) % KART_ANGLES;
      return memo(`k1|${char}|${body}|${a}`, () => memo(`kt|${char}|${body}`, () => kartTurn(char, body))(a));
    },
    /** t in secondi; per 'esplosione' è il tempo dalla nascita e l'ultimo fotogramma resta fermo. */
    entity(type, t = 0) {
      if (type === 'esplosione') { const l = fxFrames('esplosione'); return l[Math.max(0, Math.min(l.length - 1, Math.floor(t * FPS.esplosione)))]; }
      if (type === 'scatola') return loop(memo('e|scatola', () => boxFrames()), t, FPS.scatola);
      const orbit = type.startsWith('orbita_');
      let id = type === 'monetapista' ? 'moneta' : orbit ? type.slice(7) : type;
      if (!OBJ[id] && OBJ[id.replace(/3$/, '')]) id = id.replace(/3$/, '');
      if (!OBJ[id]) id = 'disco';
      return loop(memo(`e|${id}|${orbit}`, () => entityFrames(id, orbit ? 0.82 : 1)), t, FPS[id] || 1);
    },
    scenery: (kind) => memo(`s|${kind}`, () => buildScenery(kind)),
    /** rel (facoltativo) = angolo dell'ostacolo rispetto alla telecamera in radianti: 0 = visto da dietro, orario. */
    hazard: (kind, t = 0, rel) => hazardFrame(kind, t, rel),
    fx: (name) => fxFrames(name),
    glider: (char) => memo(`g|${char}`, () => buildGlider(char)),
    /** Razzo pilota con la testa del pilota: 24 angoli, stesso punto d'appoggio del kart. */
    rocket: (char) => memo(`r|${char}`, () => buildRocket(char)),
    balloon: (color) => memo(`b|${color}`, () => buildBalloon(color)),
    ground: (theme) => memo(`gr|${theme}`, () => buildGround(theme)),
    wall: (tex) => memo(`w|${tex}`, () => buildWall(tex)),
    backdrop: (theme) => memo(`bd|${theme}`, () => buildBackdrop(theme)),
    icon: (id, size = 24) => memo(`i|${id}|${size}`, () => makeCanvas(iconBmp(ITEM_IDS.includes(id) || OBJ[id] ? id : 'moneta', Math.max(6, Math.round(size))))),
    portrait: (char, size = 32) => memo(`p|${char}|${size}`, () => makeCanvas(portraitBmp(char, Math.max(6, Math.round(size))))),
    logo: () => memo('logo', () => makeCanvas(logoBmp())),
    cup: (id, rank) => memo(`c|${id}|${rank || 1}`, () => makeCanvas(cupBmp(id, rank || 1))),
    toCanvas,
    text: createText(makeCanvas),
    measure,
  };
}
