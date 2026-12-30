// I fantasmi del maestro: file generati da tools/medals.mjs, presi solo quando servono e tenuti da parte.
import { MASTER_LOOK } from './own.js';

const got = new Map();

/** Il fantasma del maestro su una pista, nella forma di ghost.js; null se non si riesce a prenderlo. */
export async function loadMaster(trackId) {
  if (!got.has(trackId)) {
    try {
      const res = await fetch(`/data/maestro/${trackId}.json`);
      if (!res.ok) return null;
      got.set(trackId, { ...await res.json(), ...MASTER_LOOK });
    } catch { return null; }   // non si tiene: la prossima volta si riprova
  }
  return got.get(trackId);
}
