// Chi sente chi nella chat vocale: puro, provabile in Node. Contratto: docs/CONTRATTI.md, sezione 30.
import { STAGE } from './protocol.js';
import { mates } from '../sim/teams.js';

// --- Distanze: in linea d'aria, uguali a ogni cilindrata. Un kart è lungo 28 unità ---
// Poco più in là di dove si smette di sentire gli altri kart (`HEAR_DIST` in client/audio/spatial.js). Dalle gare simulate a 100cc (8 kart, 3 piste): chi è a un posto
// si capisce il 90% del tempo, a due o tre posti il 60%, chi è più lontano in classifica il 20%, per lo più quando la pista ripassa accanto.
export const VOICE_DIST = 1200;    // oltre questo la voce è zero
const NEAR = 200, DROP = 18;       // fin qui il volume è pieno; da qui al raggio cala di `DROP` decibel, e all'ultimo sfuma nel silenzio
const EDGE = 0.9;
const MATE = 0.6;                  // un compagno di squadra non scende mai sotto questo volume, 4 dB in meno del pieno
/**
 * Il suono dei kart viaggia a questa velocità: la voce di chi si avvicina arriva sempre meno in ritardo e quindi più acuta, quella di chi si allontana più grave.
 * Superare un kart fermo a 100cc la sposta del 17%. Il ritardo cresce sempre meno con la distanza e non supera `LATE`: più lungo disturberebbe chi risponde.
 */
const SOUND = 2000, LATE = 0.3;

/** Sta correndo: stage RACE, con un kart attivo (non spettatore, non eliminato, non arrivato). */
export function drives(room, m) {
  return room.stage === STAGE.RACE && m.seat >= 0 && !m.out && !m.done;
}

/**
 * Quanto si sente un'altra persona.
 * `room.settings.voice`: 'prossimita', 'tutti', 'no'.
 * `ears`: [{x, y, ang, team}], i kart da cui si ascolta; `mouth`: il kart di chi parla, {x, y, team, shrinkT}. Assenti fuori dalla gara.
 * → {vol: 0..1, pan: -1..1, late?, high?}: `late` c'è solo tra kart che non sono compagni, ed è il ritardo in secondi che fa l'effetto doppler;
 * `high`: chi parla è rimpicciolito, e la voce è acuta.
 */
export function reach(room, me, other, { ears, mouth } = {}) {
  if (room.settings.voice === 'no') return { vol: 0, pan: 0 };

  // Fuori dalla gara (lobby, caricamento, risultati) o regola 'tutti': volume pieno al centro
  const high = drives(room, other) && mouth?.shrinkT > 0 ? { high: true } : {};
  if (room.settings.voice === 'tutti' || room.stage !== STAGE.RACE) return { vol: 1, pan: 0, ...high };

  // 'prossimita' durante la gara
  const otherDrives = drives(room, other);

  // Chi parla non corre (arrivato, eliminato, spettatore, in attesa):
  // lo sente chi non corre a volume pieno; chi corre non lo sente.
  if (!otherDrives) return drives(room, me) ? { vol: 0, pan: 0 } : { vol: 1, pan: 0 };

  // Chi parla sta correndo: volume e lato dalla distanza
  if (!ears?.length || !mouth) return { vol: 0, pan: 0 };

  // Orecchio piu' vicino
  let best = null, bd = Infinity;
  for (const l of ears) {
    const d = Math.hypot(mouth.x - l.x, mouth.y - l.y);
    if (d < bd) { bd = d; best = l; }
  }
  const mate = ears.some((l) => mates(l, mouth));
  if (bd >= VOICE_DIST && !mate) return { vol: 0, pan: 0 };

  const t = Math.max(0, bd - NEAR) / (VOICE_DIST - NEAR);
  const vol = Math.max(mate ? MATE : 0, 10 ** (-DROP * t / 20) * Math.min(1, (1 - t) / (1 - EDGE)));

  // Lato, stesso calcolo di spatial.js
  const side = -Math.sin(best.ang) * (mouth.x - best.x) + Math.cos(best.ang) * (mouth.y - best.y);
  const width = ears.length > 1 ? 0.35 : 0.85;
  const pan = Math.max(-1, Math.min(1, side / 320)) * width * Math.min(1, bd / 60);

  // Tra compagni ci si coordina: niente ritardo.
  return { vol, pan, ...(mate ? {} : { late: LATE * (1 - Math.exp(-bd / (SOUND * LATE))) }), ...high };
}
