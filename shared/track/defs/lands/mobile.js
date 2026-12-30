// Terre che Cambiano: isole attorno a una laguna col faro. La luce passa dal giorno al tramonto alla notte; si gira sui pontili, si
// attraversano guadi e si salta da una riva all'altra.
import { RIVALS, SURF } from '../../../constants.js';
import { gate, offshore, pins, rails, ring, row, solids, things, toward, trackGate } from './shapes.js';

const BOSS = RIVALS.find((r) => r.land === 'terramobile').id;
const { WATER, OFFROAD, SHALLOW, MUD } = SURF, C = [2048, 2060];
const ISLES = { cuore: [...C, 860], rovine: [1010, 1080, 450], crinale: [2920, 920, 500], scalo: [3250, 2480, 440], laguna: [1120, 3010, 430], molo: [2060, 3400, 300], cristalli: [2860, 3270, 340], estrema: [600, 2060, 250] };
const PORT = { rovine: [800, 870], crinale: [3140, 730], scalo: [3480, 2640], laguna: [900, 3190], tana: [2060, 3540], cristalli: [3020, 3400], estrema: [470, 2060], casa: [3560, 1560] };
const MEET = { rovine: [1100, 1180], crinale: [2850, 1060], scalo: [3180, 2440], laguna: [1230, 2900], tana: [2060, 3230], cristalli: [2760, 3180], estrema: [770, 2062], casa: [3180, 1640] };
const at = (id) => [...PORT[id], toward(PORT[id], MEET[id])];
const spur = (id, hw = 56) => ({ pts: [PORT[id], MEET[id]], hw });
const RING = 620, on = (deg) => { const a = (deg * Math.PI) / 180; return [Math.round(C[0] + Math.cos(a) * RING), Math.round(C[1] + Math.sin(a) * RING)]; };
const ford = (deg) => { const a = (deg * Math.PI) / 180, q = (r) => [Math.round(C[0] + Math.cos(a) * r), Math.round(C[1] + Math.sin(a) * r)]; return { river: [q(420), q(600), q(730)], hw: 42, surf: SHALLOW }; };
/** Pontili tra le isole. */
const BRIDGES = [
  { pts: [on(-135), [1360, 1420], MEET.rovine], hw: 58 }, { pts: [on(-52), [2660, 1300], MEET.crinale], hw: 58 }, { pts: [on(20), [2920, 2340], MEET.scalo], hw: 58 }, { pts: [on(138), [1410, 2690], MEET.laguna], hw: 58 },
  { pts: [on(90), [2056, 2960], MEET.tana], hw: 58 }, { pts: [MEET.tana, [2400, 3310], MEET.cristalli], hw: 50 }, { pts: [MEET.scalo, [3190, 2900], MEET.cristalli], hw: 46 }, { pts: [on(180), [1160, 2066], MEET.estrema], hw: 58 },
  { pts: [MEET.rovine, [1560, 860], [2160, 800], MEET.crinale], hw: 46 }, { pts: [MEET.crinale, [3130, 1330], MEET.casa, [3260, 2040], MEET.scalo], hw: 50 }, { pts: [MEET.rovine, [850, 1560], MEET.estrema, [850, 2500], MEET.laguna], hw: 46 },
];
const LAND = [...Object.values(ISLES), [...PORT.casa, 230], [...MEET.casa, 170]];
const open = offshore(LAND);

export default {
  name: 'Terre Mutanti', theme: 'laguna', moods: ['giorno', 'tramonto', 'notte'],
  base: WATER, floor: WATER,
  outline: [[100, 100], [2048, 100], [3996, 100], [3996, 2048], [3996, 3996], [2048, 3996], [100, 3996], [100, 2048]],
  spawn: [2060, 3080, -Math.PI / 2],
  terrain: [
    ...LAND.map(([x, y, r]) => ({ circle: [x, y, r + 34], wob: 0.08, surf: SHALLOW })), ...LAND.map((circle) => ({ circle, wob: 0.08, surf: OFFROAD })),
    { circle: [...C, 440], wob: 0.05, surf: SHALLOW }, { circle: [...C, 400], wob: 0.05, surf: WATER }, { circle: [...C, 170], wob: 0.05, surf: SHALLOW }, { circle: [...C, 140], wob: 0.05, surf: OFFROAD },
  ],
  roads: [
    { pts: ring(...C, RING, 16), hw: 60, closed: true }, ...BRIDGES,
    spur('rovine'), spur('crinale'), spur('scalo'), spur('laguna'), spur('tana'), spur('cristalli'), spur('estrema'), spur('casa'),
    { circle: [...MEET.rovine, 120] }, { circle: [...MEET.crinale, 120] }, { circle: [...MEET.scalo, 120] }, { circle: [...MEET.laguna, 116] }, { circle: [...MEET.cristalli, 110] }, { circle: [...MEET.tana, 116] }, { circle: [...MEET.casa, 100] }, { circle: [...MEET.estrema, 90] },
  ],
  over: [
    // Dove l'anello scende al livello dell'acqua: tre guadi, dalla laguna fino a mezza riva.
    ford(202), ford(-22), ford(42),
    { circle: [900, 1240, 60], surf: MUD }, { circle: [3420, 2330, 60], surf: MUD },
  ],
  regions: [
    { id: 'rovine', theme: 'rovine', circle: [1010, 1080, 560] }, { id: 'crinale', theme: 'crinale', circle: [2920, 920, 610] },
    { id: 'scalo', theme: 'scalo', circle: [3250, 2480, 540] },
  ],
  walls: [
    ...BRIDGES.flatMap(({ pts, hw }) => rails(pts, hw + 8, 'wood', 10, open)),
    { pts: ring(...C, 60, 14), closed: true, tex: 'rock', h: 14 },
  ],
  // Due voli da una riva all'altra della laguna, uno per verso, e un tuffo giù dal crinale.
  ramps: [
    { x: 1830, y: 1590, ang: Math.PI / 2, w: 110, l: 50, kind: 'glide', power: 300 }, { x: 2266, y: 2530, ang: -Math.PI / 2, w: 110, l: 50, kind: 'glide', power: 300 },
    { x: 2560, y: 860, ang: 2.72, w: 110, l: 50, kind: 'glide', power: 280 },
  ],
  pads: [{ x: 1830, y: 1500, ang: Math.PI / 2, w: 90 }, { x: 2266, y: 2620, ang: -Math.PI / 2, w: 90 }, { x: 2670, y: 812, ang: 2.72, w: 90 }],
  portals: [
    trackGate('rovine', at('rovine'), 'rock'), trackGate('laguna', at('laguna'), 'wood'), trackGate('scalo', at('scalo'), 'barrier'), trackGate('crinale', at('crinale'), 'wood'),
    gate('rivale', BOSS, [`rivale:${BOSS}`], at('tana')), gate('cristalli', 'cristalli', ['cristalli:terramobile'], at('cristalli'), 'rock'),
  ],
  doors: [{ to: 'terraestrema', at: at('estrema'), nook: 'ice' }, { to: 'terracasa', at: at('casa'), nook: 'fence' }],
  scenery: [
    { kind: 'faro', at: C, scale: 0.9 },
    ...things('lampara', 1, [on(8), on(52), on(110), on(160), on(205), on(250), on(285), on(330)].map(([x, y]) => [Math.round(C[0] + (x - C[0]) * 1.17), Math.round(C[1] + (y - C[1]) * 1.17)])),
    ...solids('palma', 10, 1.05, [[1300, 2400], [2620, 2560], [2100, 1330], [2850, 1880], [1000, 2850], [1340, 3080], [1930, 3380], [2210, 3420], [2700, 3380]]), ...things('boa', 1.1, [[1820, 2060], [2280, 2060], [560, 2500], [3650, 2050], [1600, 3260], [2520, 2960]]), ...things('canne', 1, [[1650, 2110], [2440, 2200], [1930, 2440], [2180, 1680], [1010, 2560]]), ...things('pontile', 1, [[690, 3200], [2280, 3560]]),
    ...solids('capitello', 16, 1.1, [[1210, 1010], [960, 1210], [760, 1100]]), ...solids('statua', 18, 1.05, [[960, 760], [1310, 1240]]), ...solids('anfora', 10, 1, [[1040, 920], [1080, 1330], [870, 1040]]), ...things('braciere', 1, [[850, 1040], [1010, 890]]), ...solids('rampicante', 14, 1, [[1180, 800], [700, 1260]]),
    ...solids('baita', 34, 1, [[2720, 900], [3230, 1040]]), ...solids('abete', 14, 1.15, [[3010, 560], [3270, 860], [2650, 1100], [2930, 1240], [3350, 1000]]), ...solids('spuntone', 26, 1.1, [[2820, 520], [3380, 760], [2540, 640]]), ...things('bandierina', 1, row([2870, 890], [3010, 730], 4)),
    ...solids('vagone', 34, 0.95, [[3420, 2820], [3050, 2720]]), ...solids('gru', 26, 1, [[3560, 2440], [3330, 2160]]), ...solids('segnale', 8, 1, [[3340, 2420], [3390, 2700]]), ...solids('respingente', 16, 1, [[3560, 2790]]), ...solids('balla', 18, 1, [[3080, 2240], [3130, 2215]]),
    ...solids('cristallo', 14, 1.2, [[2700, 3400], [2880, 3400], [3130, 3260]]),
  ],
  toys: [
    { kind: 'salvagente', at: [[1220, 2760], [1100, 3110], [2210, 3330], [1920, 3290], [2790, 1960], [1900, 1300]], r: 11 }, { kind: 'anfora', at: [[1130, 1010], [1165, 1035], [1100, 1040], [900, 1150]], r: 9 },
    { kind: 'cassa', at: [[3400, 2500], [3440, 2525], [3140, 2560]], r: 13 }, { kind: 'cono', at: row([3040, 2350], [2900, 2290], 4) }, { kind: 'pallaneve', at: [[2740, 1000], [3090, 960], [3000, 1100]], r: 12 },
    { kind: 'birillo', at: pins(1330, 2062, Math.PI) }, { kind: 'palla', at: [[1500, 2700], [2820, 2130]], r: 12 },
  ],
  groves: [
    { kinds: ['palma'], n: 26, solid: true, gap: 120, region: '' }, { kinds: ['conchiglia', 'cespuglio', 'canne'], n: 26, gap: 80, region: '' },
    { kinds: ['rampicante', 'capitello'], n: 9, solid: true, gap: 130, region: 'rovine' }, { kinds: ['cespuglio', 'fiore'], n: 14, gap: 60, region: 'rovine' },
    { kinds: ['abete'], n: 22, solid: true, gap: 104, scale: [1, 1.4], region: 'crinale' }, { kinds: ['fiore'], n: 14, gap: 60, region: 'crinale' }, { kinds: ['bidone', 'gomme', 'cassa'], n: 12, solid: true, gap: 120, region: 'scalo' },
  ],
};
