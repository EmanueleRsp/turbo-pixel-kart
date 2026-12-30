// Terre Estreme: isole sospese tra le stelle, unite da ponti. Al centro un lago ghiacciato su cui scivolare, attorno la neve, il vulcano,
// la città al neon e la spianata delle stelle.
import { RIVALS, SURF } from '../../../constants.js';
import { gate, offshore, pins, rails, ring, row, solids, things, toward, trackGate } from './shapes.js';

const BOSS = RIVALS.find((r) => r.land === 'terraestrema').id;
const { VOID, OFFROAD, ICE, SHALLOW, ANTIGRAV, MUD } = SURF, C = [2048, 2080];
const ISLES = { centro: [...C, 590], neve: [1120, 2820, 440], vulcano: [1060, 1330, 480], stelle: [2070, 850, 400], neon: [3080, 1380, 500], cristalli: [3020, 2730, 430], porto: [2060, 3230, 330] };
const PORT = { ghiaccio: [900, 3010], vulcano: [800, 1500], tana: [1010, 1020], stelle: [2070, 620], neon: [3330, 1190], cristalli: [3230, 2890], casa: [2060, 3420], mobile: [3420, 1660] };
const MEET = { ghiaccio: [1250, 2700], vulcano: [1150, 1450], tana: [1150, 1450], stelle: [2070, 860], neon: [3000, 1430], cristalli: [2930, 2640], casa: [2060, 3130], mobile: [3000, 1430] };
const at = (id) => [...PORT[id], toward(PORT[id], MEET[id])];
const spur = (id, hw = 56) => ({ pts: [PORT[id], MEET[id]], hw });
/** Ponti: dove passano, larghezza, sponde. */
const BRIDGES = [
  { pts: [[2060, 3130], [2054, 2850], [2048, 2520]], hw: 66 },
  { pts: [[1250, 2700], [1450, 2560], [1680, 2350]], hw: 60 },
  { pts: [[1150, 1450], [1420, 1620], [1680, 1810]], hw: 60 },
  { pts: [[3000, 1430], [2700, 1600], [2430, 1820]], hw: 60 },
  { pts: [[2930, 2640], [2680, 2530], [2420, 2340]], hw: 60 },
  { pts: [[1150, 1450], [1180, 1700], [1080, 2150], [1100, 2500], [1250, 2700]], hw: 50 },
  { pts: [[2930, 2640], [2790, 2960], [2480, 3140], [2060, 3130]], hw: 50 },
];
const FLOAT = [{ pts: [[1150, 1450], [1440, 1080], [1760, 880], [2070, 860]], hw: 56 }, { pts: [[2070, 860], [2440, 830], [2760, 1040], [3000, 1430]], hw: 56 }];
const blob = (circle) => ({ circle, wob: 0.09, surf: OFFROAD });
const open = offshore(Object.values(ISLES));

export default {
  name: 'Isole Estreme', theme: 'stelle',
  base: VOID, floor: VOID,
  outline: [[120, 120], [2048, 120], [3976, 120], [3976, 2048], [3976, 3976], [2048, 3976], [120, 3976], [120, 2048]],
  spawn: [2060, 3130, -Math.PI / 2],
  terrain: [...Object.values(ISLES).map(blob), { circle: [1120, 3110, 90], surf: MUD }],
  roads: [
    ...BRIDGES, ...FLOAT,
    { pts: ring(...C, 430, 14), hw: 58, closed: true },
    spur('ghiaccio'), spur('vulcano'), spur('tana'), spur('stelle'), spur('neon'), spur('cristalli'), spur('casa'), spur('mobile'),
    { circle: [1250, 2700, 120] }, { circle: [1150, 1450, 120] }, { circle: [2070, 860, 150] }, { circle: [3000, 1430, 130] }, { circle: [2930, 2640, 120] }, { circle: [2060, 3130, 120] },
    // La città: due isolati attorno al portale.
    { pts: [[3000, 1430], [2880, 1200], [3080, 1050], [3330, 1190]], hw: 44 },
  ],
  over: [
    { circle: [...C, 318], wob: 0.05, surf: ICE }, { circle: [...C, 74], wob: 0, surf: OFFROAD },
    { river: [[1600, 975], [1760, 884], [1880, 862]], hw: 63, surf: ANTIGRAV }, { river: [[2260, 838], [2440, 832], [2620, 915]], hw: 63, surf: ANTIGRAV },
    { circle: [1290, 1180, 84], surf: SHALLOW }, { circle: [760, 1240, 70], surf: SHALLOW }, { circle: [1010, 1690, 60], surf: SHALLOW },
  ],
  regions: [
    { id: 'neve', theme: 'ghiaccio', circle: [...C, 640] }, { id: 'neve2', theme: 'ghiaccio', circle: [1120, 2820, 520] }, { id: 'neve3', theme: 'ghiaccio', circle: [2060, 3230, 400] },
    { id: 'vulcano', theme: 'vulcano', mood: 'brace', circle: [1060, 1330, 540] }, { id: 'neon', theme: 'neon', circle: [3080, 1380, 570] },
  ],
  walls: [
    ...[...BRIDGES, ...FLOAT].flatMap(({ pts, hw }) => rails(pts, hw + 8, 'neon', 10, open)),
    { pts: ring(...C, 60, 14), closed: true, tex: 'ice', h: 16 },
  ],
  ramps: [{ x: 2070, y: 1080, ang: Math.PI / 2, w: 130, l: 50, kind: 'glide', power: 300 }],
  pads: [{ x: 2070, y: 990, ang: Math.PI / 2, w: 90 }],
  portals: [
    trackGate('ghiaccio', at('ghiaccio'), 'ice'), trackGate('vulcano', at('vulcano'), 'rock'), trackGate('neon', at('neon'), 'neon'), trackGate('stelle', at('stelle'), 'neon'),
    gate('rivale', BOSS, [`rivale:${BOSS}`], at('tana')), gate('cristalli', 'cristalli', ['cristalli:terraestrema'], at('cristalli'), 'rock'),
  ],
  doors: [{ to: 'terracasa', at: at('casa'), nook: 'ice' }, { to: 'terramobile', at: at('mobile'), nook: 'neon' }],
  scenery: [
    { kind: 'obelisco', at: C, scale: 0.9 },
    ...solids('cristallo', 14, 1.1, [60, 116, 165, 192, 250, 272, 292, 345, 8].map((d) => ring(...C, 540, 1, (d * Math.PI) / 180)[0])), ...solids('pupazzo', 13, 1.1, [[2170, 3270], [1930, 3300], [1330, 2960]]), ...solids('pino', 13, 1.1, [[820, 2700], [960, 2560], [1300, 3060], [1880, 3380], [2230, 3390]]),
    ...solids('geyser', 14, 1, [[1330, 1330], [860, 1120], [1240, 1690]]), ...solids('rocciascura', 24, 1.1, [[700, 1330], [880, 1720], [1390, 1420], [1200, 990]]), ...things('teschio', 1.1, [[930, 1330]]),
    ...solids('palazzo', 40, 1, [[2720, 1290], [3250, 1375], [3260, 920], [2860, 960], [3480, 1440]]), ...solids('insegna', 10, 1, [[2920, 1610], [3420, 1330]]), ...solids('cristalloneon', 12, 1, [[3130, 1590], [2700, 1440], [3040, 1240]]), ...solids('semaforo', 8, 1, [[2830, 1370]]),
    { kind: 'navicella', at: [1880, 660], solid: true, r: 24, scale: 1 }, ...things('stellina', 1.2, [[1850, 1020], [2290, 1030], [2260, 640], [1960, 560]]), ...things('pianeta', 1.6, [[1500, 520], [2820, 420], [3700, 2150], [420, 2060]]), ...things('satellite', 1.2, [[2600, 520], [3560, 3080]]), ...things('isolotto', 1.5, [[620, 3560], [3500, 3480], [1560, 3380], [3760, 780]]),
    ...solids('cristallo', 14, 1.2, [[2760, 2830], [3130, 2560], [3320, 2700], [2960, 2990]]), ...solids('cristalloneon', 12, 1.1, [[3060, 3040], [2800, 2460]]),
  ],
  toys: [
    { kind: 'pallaneve', at: [[1010, 2820], [1130, 2920], [1330, 2850], [1900, 3190], [2230, 3200], [1700, 2560], [2400, 2560]], r: 12 }, { kind: 'birillo', at: pins(2230, 2080, 0) },
    { kind: 'cubo', at: [[2830, 1430], [2815, 1405], [2810, 1460], [3180, 1590], [3180, 1195], [3150, 1180]], r: 10 }, { kind: 'barile', at: [[1330, 1390], [1360, 1410], [980, 1560], [900, 1330]], r: 12 },
    { kind: 'cubo', at: [[1890, 990], [2250, 990], [1840, 1010], [2300, 700], [1960, 640], [2190, 610]], r: 10 },
  ],
  groves: [
    { kinds: ['iceberg', 'cristallo'], n: 12, solid: true, gap: 130, region: 'neve2' }, { kinds: ['pino'], n: 14, solid: true, gap: 110, region: 'neve2' }, { kinds: ['pino'], n: 10, solid: true, gap: 130, region: 'neve' }, { kinds: ['pino'], n: 8, solid: true, gap: 110, region: 'neve3' },
    { kinds: ['alberomorto', 'rocciascura'], n: 14, solid: true, gap: 120, region: 'vulcano' }, { kinds: ['cristalloneon'], n: 14, solid: true, gap: 120, region: 'neon' }, { kinds: ['stellina', 'cristallo'], n: 14, gap: 90, region: '' },
  ],
};
