// Disegni delle novità che esistono solo in questo gioco: {nome: (g, t, ids) => …}, come quelli di news-art.js.
import { FREE_KARTS } from '/shared/constants.js';

export const FIGURES_OWN = {
  /** I piloti nominati, quattro alla volta, che si girano per farsi vedere. */
  nuovi({ w, road, kart }, t, ids) {
    road('giorno');
    const n = 4, cell = (w - 40) / n, turn = Math.floor(t / 4) * n;
    for (let i = 0; i < n; i++) kart({ char: ids[(turn + i) % ids.length], body: FREE_KARTS[i % FREE_KARTS.length].id }, 12 + Math.sin(t + i) * 4, 20 + cell * (i + 0.5), i % 2 ? 108 : 94, 1);
  },
};
