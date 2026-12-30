// Che fine fanno le armi in mano ai bot: quante vengono usate e quanti tick dopo averle in mano. Lo usano brawl.mjs e le prove della mischia.
// uso: const armi = watchWeapons(race); dopo ogni race.step() si chiama armi.step(); in fondo armi.done() → { used: [tick], lost, left }
// `lost`: perse senza lanciarle (parate con lo scudo, furto, fulmine, ampolla); `left`: ancora in mano all'arrivo.
const WEAPONS = new Set(['disco', 'cacciatore', 'bomba', 'fuoco', 'boomerang', 'pianta', 'ampolla', 'disco3', 'cacciatore3']);

export function watchWeapons(race) {
  const now = race.karts.map(() => null), out = { used: [], lost: 0, left: 0 };
  const close = (k, how) => { if (now[k.idx] && !now[k.idx].used) out[how]++; now[k.idx] = null; };
  return {
    step() {
      for (const k of race.karts) {
        if (!k.bot) continue;
        if (k.finished || k.out) { close(k, 'left'); continue; }
        const slot = k.items[0] && !(k.roulette[0] > 0) && WEAPONS.has(k.items[0].id) ? k.items[0].id : null, had = now[k.idx];
        // Di un triplo conta il primo pezzo lanciato, non l'apertura dell'orbita.
        if (had && !had.used && race.events.some((e) => e.type === 'itemUse' && e.k === k.idx && e.item === had.id.replace(/3$/, ''))) { had.used = true; out.used.push(race.tick - had.t); }
        if (had?.id !== slot) { close(k, 'lost'); now[k.idx] = slot && { id: slot, t: race.tick, used: false }; }
      }
    },
    done() { for (const k of race.karts) close(k, 'left'); return out; },
  };
}
