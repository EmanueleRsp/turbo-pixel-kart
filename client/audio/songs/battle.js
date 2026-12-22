// Battaglia e stella. Composizioni originali.
const battA = {
  chords: 'Am | Am | Dm | E | Am | F | Dm E | Am',
  lead: `l8 a r a >c< a g e4 | a r a >c d c< a4 | >d r d f d c< a4 | g+4. b >e4< b4 |
         >c< a r >c e c< a4 | >c< a r a f a >c4< | >d4< f4 e4 g+4 | a2 r2`,
  bass: ['R..R..8.R..5..7.', 'R..R..8.R.8.5.n.'], beat: 'funk',
};
export const battaglia = {
  id: 'battaglia', name: 'Tutti contro tutti', bpm: 150, tonic: 'A', scale: 'harmonic', extra: ['G'], shift: -3, echo: 0.16,
  inst: { lead: 'lead50', counter: 'pulse12', arp: 'pluck', comp: 'saw', bass: 'pulseBass' },
  parts: {
    A: { ...battA, comp: 'x.....x.....x...', crash: true },
    A2: { ...battA, comp: 'x..x..x...x.x...', counter: 'auto', arp: '0.2.1.2.0.2.1.2.', fill: 'toms' },
    B: {
      chords: 'F | G | Am | Am | F | G | E | E7',
      lead: `l8 >c4.< a f4 a4 | b4. g d4 g4 | >c d c< b a4 e4 | a2. r4 |
             >c4. d c4< a4 | b4. >c d4< b4 | >e4.< b g+4 b4 | >e d c< b g+4 r4`,
      counter: 'auto', arp: '0121012101210121', comp: 'X---..X-..X-..X-', bass: 'R.R.8.R.R.R.8.5.', beat: 'gallop', crash: true, fill: 'roll',
    },
  },
  order: ['A', 'A2', 'B'],
};

export const stella = {
  id: 'stella', name: 'Intoccabile', gain: 1.05, bpm: 176, tonic: 'C', scale: 'major', extra: ['F#'], shift: -4, echo: 0.2,
  inst: { lead: 'pulse25', counter: 'pulse12', arp: 'pluck', comp: 'organ', bass: 'triangle' },
  parts: {
    A: {
      chords: 'C | D | F | G | C | D | F | G',
      lead: `l8 e16 g16 >c< g e g4 r4 | f+16 a16 >d< a f+ a4 r4 | f16 a16 >c< a f a4 r4 | g16 b16 >d< b g b4 r4 |
             e16 g16 >c< g e >c4< e4 | f+16 a16 >d< a f+ >d4< a4 | >c< a f a >c4 f4< | >d< b g b >d4< b4`,
      arp: '0123012301230123', bass: 'R.8.R.8.R.8.R.8.', comp: '..x...x...x...x.', beat: 'rush', crash: true,
    },
    B: {
      chords: 'Am | G | F | G | Am | G | F | G',
      lead: `l8 >c c< a >c e4 c4< | b b g b >d4< b4 | a a f a >c4< a4 | b4 >c4 d4< b4 |
             >e e c e< a4 >c4< | >d d< b >d< g4 b4 | >c c< a >c< f4 a4 | g a b >c d4 e4<`,
      counter: 'auto', arp: '0121012101210121', bass: 'R.8.R.8.5.8.R.8.', beat: 'rush', crash: true, fill: 'roll',
    },
  },
  order: ['A', 'B'],
};
