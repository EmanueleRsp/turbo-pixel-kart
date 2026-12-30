// Terre di Casa: una piazza con la fontana, un anello di strada e ai quattro angoli i prati, la fabbrica, il bosco e la spiaggia.
// A est, in fondo al viale, la stanza delle gemme.
import { FINAL_RIVAL, RIVALS, SURF } from '../../../constants.js';
import { gate, pins, ring, row, solids, things, toward, trackGate } from './shapes.js';

const BOSS = RIVALS.find((r) => r.land === 'terracasa').id;
const { WATER, SHALLOW, MUD, OFFROAD } = SURF, C = [2048, 2080];
const GEMS = [3400, 2060];
const gem = (id, a) => gate('gemma', id, [`gemma:${id}`], [Math.round(GEMS[0] + Math.cos(a) * 200), Math.round(GEMS[1] + Math.sin(a) * 200), a + Math.PI]);
const PORT = { prato: [1150, 1190], fabbrica: [3060, 1130], bosco: [3170, 2960], spiaggia: [1010, 2800], tana: [2048, 880], cristalli: [1580, 3270], estrema: [740, 2060], mobile: [2560, 3260] };
const MEET = { prato: [1420, 1580], fabbrica: [2690, 1560], bosco: [2790, 2620], spiaggia: [1330, 2590], tana: [2048, 1330], cristalli: [1700, 2840], estrema: [1160, 2130], mobile: [2320, 2860] };
const at = (id) => [...PORT[id], toward(PORT[id], MEET[id])];
const spur = (id, bend = [0, 0], hw = 56) => ({ pts: [PORT[id], [(PORT[id][0] + MEET[id][0]) / 2 + bend[0], (PORT[id][1] + MEET[id][1]) / 2 + bend[1]], MEET[id]], hw });

export default {
  name: 'Valle Verde', theme: 'prato',
  outline: [[2048, 690], [2620, 800], [3200, 790], [3440, 1150], [3380, 1620], [3700, 1820], [3760, 2080], [3700, 2330], [3400, 2520], [3480, 3000], [3180, 3290], [2700, 3470], [2100, 3400], [1500, 3480], [980, 3250], [640, 2900], [720, 2420], [560, 2060], [740, 1660], [830, 1180], [1130, 830], [1600, 850]],
  rim: { tex: 'fence', h: 26 },
  spawn: [2048, 2690, -Math.PI / 2],
  terrain: [
    { poly: [[-300, 2470], [600, 2560], [860, 2600], [900, 2900], [1060, 3080], [1300, 3170], [1400, 3600], [1300, 4400], [-300, 4400]], surf: SHALLOW },
    { poly: [[-300, 2560], [560, 2640], [790, 2690], [830, 2950], [1010, 3150], [1230, 3270], [1320, 3700], [1200, 4400], [-300, 4400]], surf: WATER },
    { circle: [1480, 1960, 96], surf: WATER },
    { circle: [3270, 2560, 70], surf: MUD },
  ],
  roads: [
    { circle: [...C, 260] },
    { pts: [[2048, 1330], [2420, 1370], [2690, 1560], [2900, 1830], [2950, 2200], [2790, 2620], [2580, 2790], [2320, 2860], [2048, 2890], [1700, 2840], [1330, 2590], [1190, 2330], [1160, 2130], [1220, 1820], [1420, 1580], [1700, 1390]], hw: 68, closed: true },
    { pts: [C, [2048, 1330]], hw: 60 }, { pts: [C, [2048, 2890]], hw: 60 }, { pts: [C, [1600, 2210], [1160, 2130]], hw: 54 }, { pts: [C, [2500, 2080], [2940, 2060], GEMS], hw: 60 },
    spur('prato', [40, -30]), spur('fabbrica', [0, 30]), spur('bosco', [-40, 40]), spur('spiaggia', [30, 40]), spur('tana'), spur('cristalli', [20, 0]), spur('estrema'), spur('mobile', [30, 0]),
    // Il sentiero tra i fiori e quello tra gli alberi: due scorciatoie senza fretta.
    { pts: [[1150, 1190], [1330, 1000], [1700, 1010], [2048, 1130]], hw: 38 }, { pts: [[3170, 2960], [2960, 3160], [2740, 3230], [2560, 3260]], hw: 38 },
    { circle: [...GEMS, 272] },
  ],
  over: [{ circle: [...C, 92], wob: 0, surf: OFFROAD }],
  regions: [
    { id: 'fabbrica', theme: 'fabbrica', poly: [[2560, 560], [3700, 500], [3800, 1560], [3500, 1700], [2980, 1640], [2740, 1420], [2520, 1180]] },
    { id: 'bosco', theme: 'bosco', mood: 'notte', poly: [[2800, 2850], [3000, 2540], [3440, 2440], [3800, 2900], [3400, 3700], [2780, 3700], [2740, 3080]] },
    { id: 'spiaggia', theme: 'spiaggia', poly: [[-300, 2400], [900, 2400], [1250, 2700], [1440, 3060], [1500, 3640], [1400, 4400], [-300, 4400]] },
  ],
  walls: [
    { pts: ring(...C, 74, 18), closed: true, tex: 'rock', h: 16 },
    // Cinta della stanza delle gemme, aperta verso il viale.
    { pts: Array.from({ length: 23 }, (_, i) => { const a = Math.PI + 0.5 + (i / 22) * (Math.PI * 2 - 1); return [GEMS[0] + Math.cos(a) * 292, GEMS[1] + Math.sin(a) * 292]; }), tex: 'rock', h: 34 },
  ],
  portals: [
    trackGate('prato', at('prato')), trackGate('spiaggia', at('spiaggia'), 'wood'), trackGate('fabbrica', at('fabbrica'), 'barrier'), trackGate('bosco', at('bosco'), 'wood'),
    gate('rivale', BOSS, [`rivale:${BOSS}`], at('tana')), gate('cristalli', 'cristalli', ['cristalli:terracasa'], at('cristalli'), 'rock'),
    { ...gem('rossa', -1.62), r: 72 }, { ...gem('verde', -0.86), r: 72 }, { ...gem('blu', 0.86), r: 72 }, { ...gem('viola', 1.62), r: 72 },
    { ...gate('finale', FINAL_RIVAL, [`finale:${FINAL_RIVAL}`, `rivincita:${FINAL_RIVAL}`], [GEMS[0] + 210, GEMS[1], Math.PI]), r: 84 },
  ],
  doors: [{ to: 'terraestrema', at: at('estrema'), nook: 'ice' }, { to: 'terramobile', at: at('mobile'), nook: 'wood' }],
  scenery: [
    { kind: 'fontana', at: C, scale: 1 },
    ...things('lampione', 0.8, ring(...C, 292, 8, Math.PI / 8)), ...things('fiore', 1.1, ring(...C, 84, 10, 0.2)),
    // prati
    { kind: 'mulino', at: [900, 1330], solid: true, r: 34, scale: 1.1 }, ...solids('staccionata', 14, 1, [[960, 1010], [1000, 980], [1044, 952]]),
    // fabbrica
    ...solids('ciminiera', 30, 1.05, [[2830, 900], [2920, 880], [3340, 1330]]), ...solids('cassa', 20, 1, [[3090, 1390], [3122, 1408], [3290, 960], [3318, 988], [2660, 900]]), ...solids('ingranaggio', 20, 1.2, [[2700, 1010], [3270, 1500]]), ...things('cartello', 1, [[2780, 1340]]),
    // bosco
    ...solids('alberomorto', 14, 1.15, [[3330, 2780], [2880, 2990], [3010, 3330]]), ...solids('lapide', 12, 1, [[3300, 3060], [3340, 3020], [3260, 3100]]), ...things('lanterna', 1, [[2959, 2677], [3052, 2712], [2890, 3110], [3124, 2780]]), ...things('zucca', 1.1, [[3050, 3080], [3240, 2860], [2700, 3150]]),
    // spiaggia
    ...solids('ombrellone', 10, 1, [[1000, 2560], [1090, 2540], [1180, 2920]]), { kind: 'barca', at: [820, 3020], scale: 1.1 }, ...solids('palma', 10, 1, [[930, 2560], [1126, 2594], [1280, 3010], [1240, 2830]]), ...things('conchiglia', 1, [[960, 3000], [1150, 3090], [860, 2620]]),
    ...things('bandierina', 1, [...row([1960, 1290], [1960, 1000], 4), ...row([2136, 1290], [2136, 1000], 4)]),
  ],
  toys: [
    { kind: 'birillo', at: pins(2048, 2560, -Math.PI / 2) }, { kind: 'birillo', at: pins(1560, 2190, 0) },
    { kind: 'palla', at: [[1130, 2920], [1290, 2640], [1560, 1050]], r: 12 }, { kind: 'cono', at: [...row([2790, 1240], [2930, 1130], 5)] }, { kind: 'barile', at: [[3150, 1290], [3180, 1310], [3165, 1270], [2620, 1300]], r: 12 },
    { kind: 'zucca', at: [[2850, 2790], [3010, 2980], [2840, 3180], [2930, 3240]], r: 11 }, { kind: 'balla', at: [[1300, 1120], [1000, 1480], [1040, 1500], [1720, 1180]], r: 14 },
  ],
  groves: [
    { kinds: ['albero'], n: 46, solid: true, gap: 120, region: '' }, { kinds: ['fiore', 'fiore', 'cespuglio'], n: 90, gap: 46, region: '' },
    { kinds: ['bidone', 'gomme'], n: 12, solid: true, gap: 130, region: 'fabbrica' },
    { kinds: ['pino', 'alberomorto'], n: 34, solid: true, gap: 104, scale: [1, 1.4], region: 'bosco' }, { kinds: ['fungo'], n: 22, gap: 60, region: 'bosco' },
    { kinds: ['palma'], n: 8, solid: true, gap: 130, region: 'spiaggia' }, { kinds: ['conchiglia'], n: 14, gap: 70, region: 'spiaggia' },
  ],
  scatter: [{ kinds: ['albero'], n: 90, min: 60, max: 700, solid: true, gap: 96, scale: [1, 1.5] }],
};
