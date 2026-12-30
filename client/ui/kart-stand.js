// Quanto si mostra grande un kart in un menu, e dove poggia. La grandezza dipende dal kart e dal posto, mai da chi guida o da
// che cosa ha in testa: a parità di kart tutti i piloti stanno alla stessa scala, e chi ha le orecchie lunghe sporge.
import { TALLEST } from '../art/pilots-own.js';
import { PAD } from '../render/aura.js';

/** Scala, a ottavi, con cui su quel kart ci sta chiunque in `room` pixel di altezza. Sotto 1 non si va: il disegno si rovina. */
export const kartScale = (body, room, max = 2) => Math.max(1, Math.min(max, Math.floor((room / (TALLEST[body] ?? TALLEST.classico)) * 8) / 8));

/** Quanto sporge sopra al punto d'appoggio, in pixel di disegno, il kart nei fotogrammi `frames`; un'aura vuole un po' d'aria. */
export const tallOf = (frames) => Math.max(...frames.map((f) => f.ay + (f.aura ? PAD : 0)));

/**
 * → {scale, by}. `by`: dove poggia di solito; `drop`: di quanto può scendere; `top`: la riga che nessuna punta supera.
 * Scende solo chi è così alto da averne bisogno, e solo di quanto gli serve.
 */
export function standKart(body, tall, { by, top = 0, drop = 0, max = 2 }) {
  const scale = kartScale(body, by + drop - top, max);
  return { scale, by: Math.max(by, Math.min(by + drop, Math.ceil(tall * scale) + top)) };
}
