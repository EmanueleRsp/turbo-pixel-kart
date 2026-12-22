// Chi gioca con che cosa: ogni posto tiene il suo dispositivo, anche se il gamepad si scollega e torna.
// Dispositivi: 'k0' (tastiera WASD), 'k1' (tastiera frecce), 'p0'..'p3' (gamepad per posizione nel browser).
export const MAX_LOCAL = 4;
export const KEYBOARDS = Object.freeze(['k0', 'k1']);

export function createSeats() {
  let list = [];
  const at = (dev) => list.findIndex((s) => s.dev === dev && !s.missing);

  return {
    get list() { return list; },
    at,
    /** Assegna il primo posto libero; ritorna il suo numero, o −1. */
    join(dev, padId = null) {
      if (at(dev) >= 0 || list.length >= MAX_LOCAL) return -1;
      list.push({ dev, padId, missing: false });
      return list.length - 1;
    },
    leave(n) { list.splice(n, 1); },
    dropMissing() { const n = list.length; list = list.filter((s) => !s.missing); return n - list.length; },
    clear() { list = []; },

    /**
     * Riallinea i posti ai gamepad presenti. `pads`: [{id}|null], `pressed`: posizioni dei pad che hanno appena premuto qualcosa.
     * Un pad uguale a quello perso torna subito al suo posto; uno diverso lo prende solo se qualcuno lo usa.
     */
    settle(pads, pressed = []) {
      const mine = list.filter((s) => s.dev[0] === 'p');
      for (const s of mine) { const p = pads[+s.dev[1]]; s.missing = !p || p.id !== s.padId || (s.missing && at(s.dev) >= 0); }
      const free = () => pads.map((p, i) => (p && at(`p${i}`) < 0 ? i : -1)).filter((i) => i >= 0);
      for (const s of mine) {
        if (!s.missing) continue;
        const same = free().find((i) => pads[i].id === s.padId), i = same ?? free().find((k) => pressed.includes(k));
        if (i !== undefined) Object.assign(s, { dev: `p${i}`, padId: pads[i].id, missing: false });
      }
    },
  };
}
