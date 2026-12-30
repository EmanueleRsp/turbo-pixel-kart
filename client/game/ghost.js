// Fantasma della prova a tempo: campioni a 15 Hz compressi in interi a 16 bit, salvati in base64.
import { cleanLook } from '/shared/look.js';
import { angleDiff, lerp, lerpAngle, clamp } from '/shared/math.js';

const STEP = 4;             // un campione ogni 4 tick
const FIELDS = 7;           // x, y, z, ang, prog, sterzo+derapata, stato
const VERSION = 1;
const PROG_OFFSET = 4000;   // prima del traguardo il progresso è negativo
const BIT = { GLIDE: 1, AIR: 2, BOOST: 4 };

function toBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 4096) s += String.fromCharCode(...bytes.subarray(i, i + 4096));
  return btoa(s);
}
function fromBase64(str) {
  const s = atob(str), out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

export function createRecorder() {
  let data = [], done = false;
  return {
    /** Da chiamare dopo ogni passo della simulazione; `t` = tick dal via. */
    sample(kart, t) {
      if (done || t < 0) return;
      if (t % STEP === 0 || kart.finished) {
        const flags = (kart.gliding ? BIT.GLIDE : 0) | (kart.onGround === false ? BIT.AIR : 0) | (kart.boostT > 0 ? BIT.BOOST : 0);
        data.push(
          clamp(Math.round(kart.x * 8), 0, 65535), clamp(Math.round(kart.y * 8), 0, 65535), clamp(Math.round(kart.z * 16) + 8192, 0, 65535),
          Math.round(angleDiff(kart.ang, 0) * 10000) + 32768, clamp(Math.round(kart.prog) + PROG_OFFSET, 0, 65535),
          Math.round(clamp(kart.steer || 0, -1, 1) * 100) + 128 + ((kart.drift || 0) + 1) * 256, flags,
        );
      }
      if (kart.finished) done = true;
    },
    pack({ char, body, total, ...look }) {
      const u16 = Uint16Array.from(data), bytes = new Uint8Array(u16.length * 2);
      for (let i = 0; i < u16.length; i++) { bytes[i * 2] = u16[i] & 255; bytes[i * 2 + 1] = u16[i] >> 8; }
      return { v: VERSION, step: STEP, char, body, ...cleanLook(look), total, data: toBase64(bytes) };
    },
    reset() { data = []; done = false; },
  };
}

/** Ritorna null se i dati sono rovinati o di un'altra versione. */
export function createGhost(packed) {
  if (!packed || packed.v !== VERSION || typeof packed.data !== 'string' || !(packed.step > 0)) return null;
  let bytes;
  try { bytes = fromBase64(packed.data); } catch { return null; }
  const n = Math.floor(bytes.length / (FIELDS * 2));
  if (n < 2) return null;
  const at = (i, f) => { const o = (i * FIELDS + f) * 2; return bytes[o] | (bytes[o + 1] << 8); };
  const prog = (i) => at(i, 4) - PROG_OFFSET;
  let hint = 0;

  return {
    char: packed.char, body: packed.body, look: cleanLook(packed), total: packed.total,
    /** Stato al tick `t` (anche frazionario) dal via. */
    at(t) {
      const f = clamp(t / packed.step, 0, n - 1), i = Math.min(n - 2, Math.floor(f)), k = f - i;
      const pose = at(i, 5), flags = at(i, 6);
      return {
        x: lerp(at(i, 0), at(i + 1, 0), k) / 8, y: lerp(at(i, 1), at(i + 1, 1), k) / 8, z: (lerp(at(i, 2), at(i + 1, 2), k) - 8192) / 16,
        ang: lerpAngle((at(i, 3) - 32768) / 10000, (at(i + 1, 3) - 32768) / 10000, k),
        steer: ((pose % 256) - 128) / 100, drift: Math.floor(pose / 256) - 1,
        gliding: !!(flags & BIT.GLIDE), onGround: !(flags & BIT.AIR), boost: !!(flags & BIT.BOOST), ended: f >= n - 1,
      };
    },
    /** Tick a cui il fantasma aveva questo progresso, o null se non ci è mai arrivato. */
    tickAt(p) {
      // Il progresso cresce quasi sempre: si riparte dall'ultimo punto trovato.
      while (hint > 0 && prog(hint) > p) hint--;
      while (hint < n - 1 && prog(hint + 1) <= p) hint++;
      if (hint >= n - 1) return null;
      const a = prog(hint), b = prog(hint + 1);
      return (hint + (b > a ? clamp((p - a) / (b - a), 0, 1) : 0)) * packed.step;
    },
  };
}
