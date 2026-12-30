// Scenario: dai modelli agli sprite, alla densità di pixel di ciascuno.
import { Model, bake, render, FRONT_LIGHT } from './solid.js';
import { trim } from './pix.js';
import { NATURE } from './scenery-nature.js';
import { MADE } from './scenery-made.js';
import { BUSSOLA } from './scenery-bussola.js';
import { LANDS } from './scenery-lands.js';

const ALL = { ...NATURE, ...MADE, ...BUSSOLA, ...LANDS };
export const SCENERY_KINDS = Object.keys(ALL);
export function buildScenery(kind) {
  const d = ALL[kind] || ALL.cespuglio, m = new Model().group('obj', [0, 0, 0]);
  d.build(m);
  const W = 250, H = 230;
  return trim(render(bake(m), { w: W, h: H, ax: W / 2, ay: H - 30, ppu: d.ppu, yaw: d.yaw || 0, pitch: d.pitch ?? 12, edge: Math.max(2, 4.6 / d.ppu), floor: -0.6, light: FRONT_LIGHT }));
}
