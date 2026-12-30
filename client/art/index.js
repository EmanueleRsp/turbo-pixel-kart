// Facciata della grafica (contratto, sezione 5): tutto pigro e in cache, niente file esterni.
// Le bitmap nascono da funzioni pure; il canvas compare solo in toCanvas, text, icon, portrait, logo e cup.
import { ITEM_IDS, KART_ANGLES } from '/shared/constants.js';
import { buildKart, kartTurn, kartIcon } from './karts.js';
import { OBJ, entityFrames, boxFrames, iconBmp } from './objects.js';
import { isTrial, trialFrames } from './trials.js';
import { buildScenery } from './scenery.js';
import { hazardFrame } from './hazards.js';
import { fxFrames, partyBits } from './fx.js';
import { seasonBits } from './season.js';
import { buildGlider, buildRocket, buildBalloon, portraitBmp } from './extras.js';
import { buildGround, buildWall } from './ground.js';
import { buildDetour, boardOf } from './detour.js';
import { buildBackdrop } from './backdrop.js';
import { createText, measure } from './font.js';
import { dressOf, dressKey, faceKey, headKey } from './looks.js';
import { logoBmp, cupBmp } from './ui.js';
import { gateFrames, GATE_FPS } from './gates.js';
import { prizeFrame, PRIZE_FRAMES } from './prizes.js';
import { dyeNow } from './cangiante.js';

/** Fotogrammi al secondo delle entità animate. */
const FPS = { disco: 16, cacciatore: 16, corona: 12, bomba: 12, fuoco: 14, boomerang: 20, moneta: 12, fantasma: 8, stella: 10, pianta: 12, molla: 10, scatola: 10, esplosione: 22, cassa: 12, instabile: 14, ampolla: 8, scia: 12 };

const putPixels = (c, b) => c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(b.px.buffer, b.px.byteOffset, b.w * b.h * 4), b.w, b.h), 0, 0);
function makeCanvas(b, scale = 1) {
  const c = document.createElement('canvas');
  c.width = b.w; c.height = b.h; putPixels(c, b);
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
  let season = '';
  const memo = (key, build) => { let v = cache.get(key); if (v === undefined) cache.set(key, (v = build())); return v; };
  const loop = (list, t, fps) => list[((Math.floor((t || 0) * fps) % list.length) + list.length) % list.length];
  const toCanvas = (s) => { if (s.dye) dyeNow(s); let c = canvases.get(s); if (!c) canvases.set(s, (c = makeCanvas(s))); else if (s.dye && s.dye.shown !== s.dye.step) putPixels(c, s); if (s.dye) s.dye.shown = s.dye.step; return c; };

  return {
    /** look (facoltativo): oggetto coi campi dell'aspetto, anche il giocatore o il kart stesso; vedi dressOf. La tinta scelta vince su `color`. */
    kart(char, body, color, look) { const d = dressOf(look); return memo(`k|${char}|${body}|${color || ''}|${dressKey(d)}`, () => buildKart(char, body, color, d)); },
    /** Solo l'angolo `i` del kart, pronto subito: le caselle dei menu e il Garage provano un aspetto senza preparare tutte le pose. */
    kartAt(char, body, i, look) {
      const a = ((Math.round(i) % KART_ANGLES) + KART_ANGLES) % KART_ANGLES;
      const d = dressOf(look), key = `${char}|${body}|${dressKey(d)}`;
      return memo(`k1|${key}|${a}`, () => memo(`kt|${key}`, () => kartTurn(char, body, d))(a));
    },
    /** Il kart senza pilota, piccolo, all'angolo `i`. */
    kartIcon(char, body, i) {
      const a = ((Math.round(i) % KART_ANGLES) + KART_ANGLES) % KART_ANGLES, key = `${char}|${body}`;
      return memo(`ki|${key}|${a}`, () => memo(`kI|${key}`, () => kartIcon(char, body))(a));
    },
    /** t in secondi; per 'esplosione' è il tempo dalla nascita e l'ultimo fotogramma resta fermo. */
    entity(type, t = 0) {
      if (type === 'esplosione') { const l = fxFrames('esplosione'); return l[Math.max(0, Math.min(l.length - 1, Math.floor(t * FPS.esplosione)))]; }
      if (type === 'scatola') return loop(memo('e|scatola', () => boxFrames()), t, FPS.scatola);
      if (isTrial(type)) return loop(memo(`e|${type}`, () => trialFrames(type)), t, 10);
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
    /** Festa d'arrivo (PARTIES): pezzi da lanciare in aria, ognuno è una lista di fotogrammi da far girare. */
    party: (id) => partyBits(id),
    glider: (char) => memo(`g|${char}`, () => buildGlider(char)),
    /** Razzo pilota con la testa del pilota: 24 angoli, stesso punto d'appoggio del kart. */
    rocket(char, look) { const d = dressOf(look); return memo(`r|${char}|${headKey(d)}`, () => buildRocket(char, d)); },
    balloon: (color, rhomb = false) => memo(`b|${color}|${rhomb}`, () => buildBalloon(color, rhomb)),
    /** Varco di una terra: portale, tana del boss, cristalli, gemma, porta o finale. `spec`: vedi gateFrames. */
    gate: (spec, t = 0) => loop(memo(`v|${spec.kind}|${spec.id}|${+!!spec.open}${+!!spec.won}${spec.state ?? ''}${spec.keys ?? ''}`, () => gateFrames(spec)), t, GATE_FPS),
    /** Premio del Grande Giro in grande, che gira: trofeo, reliquia, gettone, chiave o gemma. Un angolo per volta, preparato quando serve. */
    prize(kind, color, t = 0) { const i = Math.floor(t * 12) % PRIZE_FRAMES; return memo(`pz|${kind}|${color}|${i}`, () => prizeFrame(kind, color, i)); },
    ground: (theme) => memo(`gr|${theme}`, () => buildGround(theme)),
    wall: (tex) => memo(`w|${tex}`, () => buildWall(tex)),
    /** Cartelli, lampade e paletti della strada cambiata, nella veste di quel tema. */
    detour: (theme) => memo(`dt|${boardOf(theme)}`, () => buildDetour(boardOf(theme))),
    backdrop: (theme) => memo(`bd|${theme}`, () => buildBackdrop(theme)),
    icon: (id, size = 24) => memo(`i|${id}|${size}`, () => makeCanvas(iconBmp(ITEM_IDS.includes(id) || OBJ[id] ? id : 'moneta', Math.max(6, Math.round(size))))),
    portrait(char, size = 32, look) { const d = dressOf(look); return memo(`p|${char}|${size}|${faceKey(d)}`, () => makeCanvas(portraitBmp(char, Math.max(6, Math.round(size)), d))); },
    logo: () => memo('logo', () => makeCanvas(logoBmp())),
    cup: (id, rank) => memo(`c|${id}|${rank || 1}`, () => makeCanvas(cupBmp(id, rank || 1))),
    /** Festa in corso (client/game/season.js), '' = nessuna. Cambia solo i menu: piste e gara restano sempre uguali. */
    setSeason(id) { season = id || ''; },
    /** Pezzi che cadono nei menu durante la festa: ognuno è una lista di fotogrammi; vuota se non c'è festa. */
    seasonBits: () => memo(`f|${season}`, () => seasonBits(season)),
    toCanvas,
    text: createText(makeCanvas),
    measure,
  };
}
