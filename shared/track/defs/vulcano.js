// Canyon Vulcano: si gira attorno al cratere, si plana sulla lava e si scende a spirale tra le fiammate.
import { SURF } from '../../constants.js';

export default {
  hw: 98,
  points: [[2260, 2960], [1690, 2960], [1210, 2830], [980, 2440], [990, 1910], [1170, 1430], [1600, 1160], [2130, 1120, 104], [2660, 1190, 108], [3010, 1510], [2970, 1920], [2570, 2070],
    [2170, 1900], [1780, 1780], [1510, 2080], [1720, 2440], [2170, 2500], [2660, 2450], [3100, 2540], [3100, 2870], [2760, 2965]],
  terrain: [
    // Lago di lava tra l'anello esterno e la spirale interna, più il cratere al centro.
    { poly: [[1330, 1720], [1500, 1460], [1900, 1340], [2400, 1340], [2720, 1470], [2780, 1720], [2520, 1850], [2200, 1690], [1800, 1560], [1480, 1720], [1310, 2060], [1420, 2480], [1700, 2690], [1500, 2740], [1250, 2560], [1190, 2160]], surf: SURF.WATER },
    { circle: [2010, 2200, 150], surf: SURF.WATER },
    { river: [[1240, 2150], [900, 2170], [560, 2120], [200, 2200], [0, 2150]], hw: 50, surf: SURF.WATER },
    { river: [[2020, 1450], [2020, 1100], [2000, 700], [2120, 350], [2080, 0]], hw: 180, surf: SURF.WATER },
    { circle: [3560, 2350, 170], surf: SURF.WATER }, { circle: [2300, 3420, 160], surf: SURF.WATER }, { circle: [620, 3300, 190], surf: SURF.WATER },
  ],
  jumps: [
    { u: 3.25, gap: 104, surf: SURF.WATER, power: 215 },
    { u: 6.3, gap: 380, surf: SURF.WATER, power: 300, kind: 'glide', l: 52 },
  ],
  walls: [
    { side: 'l', off: 16, tex: 'rock', h: 44 },
    { from: 0, to: 13.4, side: 'r', off: 14, tex: 'rock', h: 30 }, { from: 14.4, to: 0, side: 'r', off: 14, tex: 'rock', h: 30 },
  ],
  fence: { tex: 'rock', h: 70 },
  shortcuts: [{ pts: [{ u: 7.8, d: 0.45 }, [2790, 1430], [2870, 1640], { u: 9.98, d: 0.45 }], hw: 50, needsBoost: true, surf: SURF.OFFROAD }],
  pads: [{ u: 0.55, d: 0.2 }, { u: 2.75, d: 0.3 }, { u: 2.75, d: -0.3 }, { u: 6, ds: 10, d: 0.35 }, { u: 6, ds: 10, d: -0.35 }, { u: 11.5, d: -0.2 }, { u: 16.4, d: 0.35 }, { x: 2838, y: 1545, ang: 1.21 }],
  ramps: [{ u: 9.35, d: -0.3, w: 84, power: 185 }, { u: 15.55, d: -0.4, w: 84, power: 185 }],
  via: [{ u: 0.55, d: 0.2 }, { u: 2.75, d: 0.3 }, { u: 6, ds: 10, d: 0.35 }, { u: 11.5, d: -0.2 }, { u: 16.4, d: 0.35 }],
  boxes: [{ u: 0.85, n: 5 }, { u: 4.3, n: 5 }, { u: 8.7, n: 5 }, { u: 12.6, n: 4 }, { u: 16.8, n: 4 }],
  coins: [
    { u: 1.4, n: 5, d: 0.3, d1: 0.6 }, { u: 2.3, n: 5, d: 0.55, step: 40 }, { u: 4.8, n: 6, d: 0.5 }, { u: 7.62, n: 4, d: -0.3, d1: 0.3 }, { u: 9.35, ds: 130, n: 3, d: -0.3 },
    { u: 10.5, n: 5, d: 0.5 }, { u: 13.7, n: 6, d: -0.55, step: 42 }, { u: 17.2, n: 5, d: -0.4 }, { at: [[2760, 1390], [2800, 1446], [2836, 1530], [2866, 1620]] },
  ],
  hazards: [
    { kind: 'fiammata', u: 1.95, d: -0.55 }, { kind: 'fiammata', u: 5.35, d: -0.4, phase: 0.3 }, { kind: 'fiammata', u: 5.65, d: 0.45, phase: 0.75 },
    { kind: 'fiammata', u: 9.9, d: -0.45, phase: 0.1 }, { kind: 'fiammata', u: 11.9, d: 0.5, phase: 0.5 }, { kind: 'fiammata', u: 12.3, d: -0.5, phase: 0 },
    { kind: 'fiammata', u: 14.6, d: 0.45, phase: 0.6 }, { kind: 'fiammata', u: 17.7, d: 0, phase: 0.2 }, { kind: 'fiammata', u: 18.5, d: -0.5, phase: 0.7 }, { kind: 'fiammata', u: 19.4, d: 0.4, phase: 0.4 },
  ],
  decals: [{ kind: 'arrow', u: 1.8 }, { kind: 'arrow', u: 5 }, { kind: 'arrow', u: 8.95 }, { kind: 'arrow', u: 10.7 }, { kind: 'arrow', u: 13.4 }, { kind: 'arrow', u: 17.9 }, { kind: 'crack', u: 4.6, d: 0.3 }, { kind: 'crack', u: 12.9, d: 0.2 }, { kind: 'crack', u: 16.1, d: -0.3 }],
  scenery: [
    { kind: 'colonna', at: [3350, 1200], scale: 2, solid: true, r: 44 }, { kind: 'colonna', at: [700, 1500], scale: 2, solid: true, r: 44 }, { kind: 'teschio', at: [2500, 2740], scale: 1.6, solid: true, r: 48 },
    { kind: 'teschio', at: [780, 2900], scale: 1.6, solid: true, r: 48 }, { kind: 'geyser', at: [2320, 2230], scale: 1.4 }, { kind: 'geyser', at: [2500, 3280], scale: 1.4 }, { kind: 'geyser', at: [640, 1950], scale: 1.4 },
  ],
  scatter: [
    { kinds: ['rocciascura'], n: 70, min: 60, max: 800, solid: true, r: 28, scale: [1, 1.8], gap: 100 },
    { kinds: ['cactus'], n: 40, min: 44, max: 600, solid: true, r: 14, scale: [0.9, 1.3], gap: 80 },
    { kinds: ['geyser', 'teschio', 'colonna'], n: 26, min: 60, max: 600, scale: [0.9, 1.3], gap: 150 },
  ],
};
