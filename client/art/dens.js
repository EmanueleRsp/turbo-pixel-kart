// Ciò che le tane dei boss hanno in comune: metalli, assi e il fondo dell'ingresso. Le tane stanno in dens-own.js.
// Ognuna ha l'ingresso al centro alto una cinquantina, il ritratto sopra, dentro buio e sbarrato oppure acceso, l'insegna d'oro a boss battuto.
import { mat } from './solid.js';
import { grain } from './scenery-nature.js';

/** I metalli delle tane; l'oro serve anche ai varchi di gates.js. */
export const GOLD = '#ffc933';
export const steel = () => mat('#a4aebf', { shiny: 2 });
export const dark = () => mat('#2e2b40', { shiny: 1 });
export const wood = (c = '#a8764a') => mat(c), every = (v, n, w) => (((v % n) + n) % n) < w;
/** Assi: fessure ogni `n` lungo `k` ('x' in piedi, 'z' coricate), con la grana. */
export const boards = (n, k = 'x') => { const g = grain(3, 0.1, k === 'x' ? 0.6 : 3, k === 'x' ? 4 : 0.6); return (x, y, z, f) => (every(k === 'x' ? x + 200 : z + 200, n, 1) ? -2 : g(x, y, z)); };
/** Fondo dell'ingresso: buio, o la luce di chi ci abita. */
export const inside = (m, pts, open, light, y = -3) => m.prism(open ? mat(light, { glow: 3, contrast: 0.5 }) : mat('#1c1828'), 0, y, 0, pts, 1);
