// Notazione dei brani: melodie in MML, accordi per battuta, schemi a passi. Tutto puro, provabile in Node.
// Una semibreve vale 96 tacche: sedicesimo = 6, terzina di croma = 8.
export const WHOLE = 96;
export const STEP = WHOLE / 16;

const NOTE = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
const RE = /\s+|([a-g])([+-]?)(\d*)(\.?)|r(\d*)(\.?)|o(\d)|l(\d+)(\.?)|([<>|~])/y;

/**
 * "o5 l8 c d e4. | f+2 r4 g4": note con durata (1/n, punto), `l` durata predefinita, `>` e `<` ottava su e giù,
 * `~` lega la nota seguente alla precedente se è la stessa, `|` stanghetta (controllata: ogni battuta deve essere piena).
 */
export function parseMML(src, { bar = WHOLE, oct = 5 } = {}) {
  const notes = [];
  let o = oct, def = WHOLE / 8, t = 0, barAt = 0, bars = 0, tie = false;
  const len = (n, dot) => {
    const v = n ? WHOLE / +n : def;
    return dot ? v * 1.5 : v;
  };
  const closeBar = () => {
    if (t - barAt !== bar) throw new Error(`battuta ${bars + 1}: ${t - barAt} tacche invece di ${bar} in "${src.trim().slice(0, 40)}…"`);
    barAt = t; bars++;
  };
  RE.lastIndex = 0;
  while (RE.lastIndex < src.length) {
    const at = RE.lastIndex, m = RE.exec(src);
    if (!m) throw new Error(`simbolo inatteso "${src.slice(at, at + 8)}"`);
    if (m[1]) {
      const midi = 12 * (o + 1) + NOTE[m[1]] + (m[2] === '+' ? 1 : m[2] === '-' ? -1 : 0);
      const d = len(m[3], m[4]), last = notes[notes.length - 1];
      if (tie && last && last.m === midi && last.t + last.d === t) last.d += d;
      else notes.push({ t, d, m: midi });
      t += d; tie = false;
    } else if (m[5] !== undefined) t += len(m[5], m[6]);
    else if (m[7]) o = +m[7];
    else if (m[8]) def = len(m[8], m[9]);
    else if (m[10] === '>') o++;
    else if (m[10] === '<') o--;
    else if (m[10] === '~') tie = true;
    else if (m[10] === '|') closeBar();
  }
  if (t > barAt) closeBar();
  return { notes, len: t, bars };
}

const QUALITY = {
  '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], dim: [0, 3, 6],
  sus4: [0, 5, 7], 5: [0, 7, 12], 6: [0, 4, 7, 9], add9: [0, 4, 7, 14],
};
const pc = (s) => (NOTE[s[0].toLowerCase()] + (s[1] === '#' ? 1 : s[1] === 'b' ? -1 : 0) + 12) % 12;

/** "Am7", "C/E" → {root, tones (intervalli), bass} */
export function parseChord(s) {
  const m = /^([A-G][#b]?)([^/]*)(?:\/([A-G][#b]?))?$/.exec(s);
  if (!m || !QUALITY[m[2]]) throw new Error(`accordo sconosciuto "${s}"`);
  const root = pc(m[1]);
  return { root, tones: QUALITY[m[2]], bass: m[3] ? pc(m[3]) : root };
}

/** "C | F G | Am" → [{t,d,root,tones,bass}]: gli accordi di una battuta se la dividono in parti uguali. */
export function parseChords(src, bar = WHOLE) {
  const out = [];
  src.split('|').forEach((b, i) => {
    const cs = b.trim().split(/\s+/), d = bar / cs.length;
    cs.forEach((c, j) => out.push({ t: i * bar + j * d, d, ...parseChord(c) }));
  });
  return out;
}

export const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], harmonic: [0, 2, 3, 5, 7, 8, 11],
  phrygian: [0, 1, 3, 5, 7, 8, 10], mixolydian: [0, 2, 4, 5, 7, 9, 10],
};
export const pitchClass = pc;
