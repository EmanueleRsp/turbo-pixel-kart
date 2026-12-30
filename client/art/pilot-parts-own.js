// I pezzi che i piloti di questo gioco hanno in comune: colori, occhi, braccia.
import { mat } from './solid.js';

export const BLACK = () => mat('#23202e', { shiny: 1 });
export const WHITE = () => mat('#fbf8f0');
/** Occhi: bianco, pupilla e lucina. */
export function eyes(m, { x, y, z, r = 1.9, tall = 1.25, look = 0.25, iris }) {
  keep(m, () => m.pair((s) => {
    m.ball(WHITE(), s * x, y, z, r, r * 0.7, r * tall, { rot: [0, 0, -s * 16] });
    m.ball(iris ? mat(iris) : BLACK(), s * (x - look), y + r * 0.42, z - 0.1, r * 0.62, r * 0.5, r * tall * 0.7);
    if (iris) m.ball(BLACK(), s * (x - look), y + r * 0.62, z - 0.1, r * 0.36, r * 0.4, r * tall * 0.48);
    m.ball(mat('#ffffff', { glow: 4 }), s * (x - look) - r * 0.22, y + r * 0.88, z + r * 0.42, r * 0.24, r * 0.2, r * 0.26);
  }));
}
/** Occhi a bottone, tutti scuri con la lucina. */
export const buttons = (m, x, y, z, r, tall) => keep(m, () => m.pair((s) => {
  m.ball(BLACK(), s * x, y, z, r, r * 0.8, tall, { rot: [0, 0, -s * 18] });
  m.ball(mat('#ffffff', { glow: 4 }), s * x - r * 0.42, y + r * 0.7, z + tall * 0.45, r * 0.33);
}));
export const arms = (m, col, glove, { w = 4.6, r = 1.5, grip = [3.3, 7.6, 5.2], z = 6 } = {}) => m.pair((s) => {
  m.chain(col, [[s * w, 0.6, z, r * 1.1], [s * (w + 1.3), 3.4, z - 1.8, r], [s * grip[0], grip[1] - 1, grip[2], r * 0.95]]);
  m.ball(glove, s * grip[0], grip[1], grip[2], r * 1.25);
});
/** Segna gli occhi: i colori shiny non li toccano. */
export function keep(m, draw) { const first = m.prims.length; draw(); for (let i = first; i < m.prims.length; i++) m.prims[i].keep = true; }
/** Niente sopra la testa, a parte l'aureola che galleggia. */
export const bare = (look) => !look.hat || look.hat === 'halo';
