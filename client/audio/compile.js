// Dallo spartito alla sequenza: eventi in secondi per canale, pronti per il sequencer. Puro, provabile in Node.
import { parseMML, parseChords, WHOLE, STEP } from './mml.js';
import { BEATS, FILLS } from './beats.js';

export const FINAL_TEMPO = 1.16;   // versione "ultimo giro": più veloce…
export const FINAL_SHIFT = 1;      // …e un semitono sopra
const DRUM_VEL = { x: 1, o: 0.45 };

const above = (pcVal, floor) => floor + ((((pcVal - floor) % 12) + 12) % 12);

/** Suoni dell'accordo dal basso in posizione stretta sopra `floor`: le parti si muovono poco da un accordo all'altro. */
function voicing(ch, floor) {
  return [...new Set(ch.tones.map((i) => above((ch.root + i) % 12, floor)))].sort((a, b) => a - b);
}
function tone(v, i) {
  return v[i % v.length] + 12 * Math.floor(i / v.length);
}

/** Percorre uno schema a passi: simboli = attacchi, '-' prolunga, '.' pausa. */
function steps(pattern, fn) {
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === '.' || c === '-') continue;
    let n = 1;
    while (pattern[i + n] === '-') n++;
    fn(c, i * STEP, n * STEP);
  }
}

function compilePart(part, song, at, push) {
  const bar = (song.beats || 4) * (WHOLE / 4);
  const chords = parseChords(part.chords, bar), bars = part.chords.split('|').length;
  const chordAt = (t) => chords.find((c) => t >= c.t && t < c.t + c.d) || chords[chords.length - 1];
  const nextChord = (t) => chords.find((c) => c.t > t) || chords[0];

  // I registri di basso e accordi restano gli stessi anche nei brani trasposti.
  const low = song.shift || 0, bassFloor = 36 - low;

  const lead = part.lead ? parseMML(part.lead, { bar, oct: song.oct ?? 5 }) : { notes: [], bars };
  if (lead.bars !== bars) throw new Error(`${song.id}: ${lead.bars} battute di melodia su ${bars} di accordi`);
  for (const n of lead.notes) push('lead', at + n.t, n.d, n.m, n.t % (WHOLE / 4) === 0 ? 1 : 0.88);
  if (part.counter === 'auto') {
    // Seconda voce: la nota dell'accordo più alta che stia almeno una terza sotto la melodia.
    for (const n of lead.notes) {
      if (n.d < WHOLE / 8) continue;
      const v = voicing(chordAt(n.t), n.m - 14).filter((m) => m <= n.m - 3);
      if (v.length) push('counter', at + n.t, n.d, v[v.length - 1], 1);
    }
  } else if (part.counter) {
    for (const n of parseMML(part.counter, { bar, oct: 4 }).notes) push('counter', at + n.t, n.d, n.m, 1);
  }
  for (let b = 0; b < bars; b++) {
    const t0 = b * bar;
    if (part.bass) steps([part.bass].flat()[b % [part.bass].flat().length], (c, t, d) => {
      const ch = chordAt(t0 + t), root = above(ch.bass, bassFloor);
      const third = ch.tones[1], fifth = ch.tones.find((i) => i >= 6 && i <= 8) ?? 7;
      const off = { R: 0, 3: third, 5: fifth, 8: 12, 7: 10, l: fifth - 12 }[c];
      const m = c === 'n' ? above(nextChord(t0 + t).bass, bassFloor) - 1 : root + off;
      push('bass', at + t0 + t, d, m, 1);
    });
    if (part.arp) steps([part.arp].flat()[b % [part.arp].flat().length], (c, t, d) =>
      push('arp', at + t0 + t, d, tone(voicing(chordAt(t0 + t), (song.arpFloor ?? 60) - low), +c), t % (WHOLE / 4) === 0 ? 1 : 0.8));
    if (part.comp) steps([part.comp].flat()[b % [part.comp].flat().length], (c, t, d) => {
      const ch = chordAt(t0 + t);
      const v = voicing(ch.tones.length > 3 ? { root: ch.root, tones: ch.tones.slice(1) } : ch, 54 - low);
      for (let i = 0; i < 3; i++) push('comp' + i, at + t0 + t, d, tone(v, i), c === 'x' ? 0.75 : 1);
    });
    if (part.beat) {
      const set = BEATS[part.beat], beat = part.fill && b === bars - 1 ? FILLS[part.fill] : set[b % set.length];
      for (const [name, pat] of Object.entries(beat)) {
        for (let i = 0; i < pat.length; i++) if (pat[i] !== '.') push('drum', at + t0 + i * STEP, STEP, name, DRUM_VEL[pat[i]]);
      }
      if (part.crash && b === 0) push('drum', at, STEP, 'c', 1);
    }
  }
  return bars * bar;
}

/** Ritardo delle crome deboli: `swing` in tacche (0 = dritto, 4 = terzinato). */
function warp(t, swing) {
  if (!swing) return t;
  const q = WHOLE / 4, h = q / 2, base = Math.floor(t / q) * q, r = t - base;
  return base + (r < h ? (r * (h + swing)) / h : h + swing + ((r - h) * (h - swing)) / h);
}

/** song → {id, dur, bars, inst, gain, echo, events:[{t,d,ch,m|n,v}]} con i tempi in secondi. */
export function compileSong(song, { final = false } = {}) {
  const sec = 60 / (song.bpm * (final ? FINAL_TEMPO : 1)) / (WHOLE / 4);
  const shift = (song.shift || 0) + (final ? FINAL_SHIFT : 0);
  const events = [];
  const push = (ch, t, d, m, v) => {
    const a = warp(t, song.swing) * sec, e = { t: a, d: warp(t + d, song.swing) * sec - a, ch, v };
    if (ch === 'drum') e.n = m; else e.m = m + shift;
    events.push(e);
  };
  let at = 0;
  for (const name of song.order) at += compilePart(song.parts[name], song, at, push);
  events.sort((a, b) => a.t - b.t);
  return {
    id: song.id, final, dur: at * sec, bars: at / ((song.beats || 4) * (WHOLE / 4)), beat: (WHOLE / 4) * sec,
    inst: song.inst || {}, gain: song.gain ?? 1, echo: song.echo ?? 0.22, events,
  };
}
