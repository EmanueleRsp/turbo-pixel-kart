// Grafica delle feste (client/game/season.js dice quale): i pezzi che cadono nei menu. In gara non c'è nulla: le piste restano sempre le stesse.
import { bmp, set, get, fromAscii, outline, sprite, mix } from './pix.js';

const PAL = { w: '#ffffff', b: '#bfe2f8', r: '#ff4d6a', p: '#ffa8c4', o: '#ff962e', k: '#3a2450', v: '#8a5cf0', y: '#ffd23e', g: '#63cf4a', t: '#4cc9d8', d: '#b3541e' };
const A = {
  fiocco: ['..w.w..', '.w.w.w.', 'w.www.w', '.wwbww.', 'w.www.w', '.w.w.w.', '..w.w..'], neve: ['.ww.', 'wwww', 'wwwb', '.bb.'], fioccone: ['...w...', '.w.w.w.', '..www..', 'wwwbwww', '..www..', '.w.w.w.', '...w...'],
  cuore: ['.rr.rr.', 'rpprrrr', 'rprrrrr', 'rrrrrrr', '.rrrrr.', '..rrr..', '...r...'], cuorino: ['p.p', 'ppp', '.p.'],
  zucca: ['....g....', '..oogoo..', '.ooooooo.', 'ookoookoo', 'oooooooo.', 'okokokoko', '.ookokoo.', '..ooooo..'], pipistrello: ['v.......v', 'vv.v.v.vv', 'vvvvvvvvv', '.vvvvvvv.', '..v.v.v..'], foglia: ['...d', '.oo.', 'oodo', 'odo.', 'd...'],
  uovo: ['..tt..', '.tttt.', 'ywywyw', 'tttttt', 'pppppp', 'tttttt', '.tttt.', '..tt..'], uovoviola: ['..pp..', '.pppp.', 'pwppwp', 'vvvvvv', 'pwppwp', 'pppppp', '.pppp.', '..pp..'], petalo: ['.pp.', 'pppw', 'ppw.', '.p..'],
  stella: ['...y...', '..yyy..', 'yyywyyy', '.ywwwy.', '.yyyyy.', '.yy.yy.', 'y.....y'], striscia: ['rr.....', '..rr...', '...rr..', '..rr...', 'rr.....', '..rr...', '....rr.'], strisciona: ['....yy.', '..yy...', '.yy....', '..yy...', '....yy.', '..yy...', 'yy.....'],
  coriandolo: ['ttt', 'ttt', 'ttt'], coriandolone: ['ggg', 'ggg', 'ggg'], ghiacciolo: ['rrrrr', 'rprrr', 'rprrr', 'wwwww', 'wwwww', 'ggggg', '..d..', '..d..'], cocomero: ['g.......g', 'gwrrrrrwg', '.gwrkrwg.', '..gwwwg..', '...ggg...'],
};
/** Un pezzo che gira su se stesso: lo si stringe fino al taglio e si riallarga. */
function piece(name, flat = false) {
  const src = fromAscii(A[name], PAL), widths = flat ? [1] : [1, 0.75, 0.35, 0.75];
  return widths.map((k) => {
    const w = Math.max(1, Math.round(src.w * k)), b = bmp(src.w + 2, src.h + 2), x0 = 1 + ((src.w - w) >> 1);
    for (let y = 0; y < src.h; y++) for (let x = 0; x < w; x++) { const c = get(src, Math.floor(((x + 0.5) * src.w) / w), y); if (c) set(b, x0 + x, y + 1, c); }
    outline(b, (c) => mix(c, '#2a1430', 0.55));
    return sprite(b, 2.4, b.w / 2, b.h / 2);
  });
}

/** Ciò che cade nei menu, festa per festa: [nome, fermo]. */
const LOOKS = {
  natale: [['fiocco', 1], ['neve', 1], ['fioccone', 1], ['neve', 1]],
  capodanno: [['stella'], ['striscia'], ['coriandolo'], ['strisciona']],
  sanvalentino: [['cuore'], ['cuorino', 1], ['petalo']],
  carnevale: [['coriandolo'], ['striscia'], ['coriandolone'], ['strisciona'], ['stella']],
  pasqua: [['uovo', 1], ['petalo'], ['uovoviola', 1], ['petalo']],
  ferragosto: [['stella'], ['ghiacciolo', 1], ['cocomero', 1]],
  halloween: [['zucca', 1], ['foglia'], ['pipistrello'], ['foglia']],
};
export const SEASON_IDS = Object.freeze(Object.keys(LOOKS));
export const seasonBits = (id) => (LOOKS[id] || []).map(([name, flat]) => piece(name, !!flat));
