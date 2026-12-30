// Brani del Garage e dei duelli del Grande Giro. Composizioni originali.
const garageA = {
  chords: 'G | Em7 | Am7 | D7 | G | Em7 | Am7 D7 | G',
  lead: `l8 b r b a g4 d4 | e r e g b4 g4 | >c r c< b a4 e4 | f+ r a f+ d2 |
         b r >d< b g4 b4 | e g b g e4 g4 | a >c< a e f+4 a4 | g4 d4 g4 r4`,
  bass: 'R..5..8.R..5.n..', comp: '....x..x....x..x', beat: 'lounge',
};
export const garage = {
  id: 'garage', name: 'Olio e vernice', gain: 0.95, bpm: 114, tonic: 'G', scale: 'major', swing: 3, echo: 0.22,
  inst: { lead: 'marimba', counter: 'soft', arp: 'pluck', comp: 'organ', bass: 'triangle' },
  parts: {
    A: garageA,
    A2: { ...garageA, counter: 'auto', arp: '0.1.2.1.0.1.2.1.', beat: 'shuffle' },
    B: {
      chords: 'C | Bm7 | Am7 | D7 | C | G | Am7 | D7',
      lead: `l8 e4 g e c4 e4 | f+4 a f+ d4 f+4 | e4 a g e4 c4 | d4 f+ a >c4< a4 |
             g4 >c< b g4 e4 | d4 g a b4 g4 | a4 >c< a e4 a4 | f+4 a4 d2`,
      counter: 'auto', arp: '0121012101210121', comp: 'X-----..X-----..', bass: 'R---5.8-R---5.n.', beat: 'shuffle', fill: 'short',
    },
  },
  order: ['A', 'A2', 'B'],
};

const duelloA = {
  chords: 'Em | Em | C | D | Em | G | Am B7 | Em',
  lead: `l8 e e b e >e4< b4 | e e b e g f+ e4 | c c g c >c4< g4 | d d a d f+ e d4 |
         e e b e >e4< b4 | >d< b g b >d4< g4 | >c< a e a b f+ d+4 | e2 r4 b4`,
  bass: ['R.RR8.R.R.RR8.7.', 'R.RR8.R.R.RR5.n.'], beat: 'gallop',
};
/** Uno contro uno con un rivale. */
export const duello = {
  id: 'duello', name: 'Uno di troppo', bpm: 158, tonic: 'E', scale: 'minor', extra: ['D#'], shift: -2, echo: 0.16,
  inst: { lead: 'lead50', counter: 'pulse12', arp: 'pluck', comp: 'saw', bass: 'pulseBass' },
  parts: {
    A: { ...duelloA, comp: 'x.....x.....x...', crash: true },
    A2: { ...duelloA, comp: 'x..x..x.x..x..x.', counter: 'auto', arp: '0.1.2.1.0.1.2.1.', fill: 'toms' },
    B: {
      chords: 'C | D | Em | Em | C | D | B | B7',
      lead: `l8 >e4.< g >c4< g4 | >d4.< a f+4 a4 | g4. e b4 g4 | e f+ g a b4 r4 |
             >c4. d e4 c4< | >d4. e f+4 d4< | >d+4.< b f+4 b4 | b >d+ f+ d+< b4 r4`,
      counter: 'auto', arp: '0123012301230123', comp: 'X---..X-..X-..X-', bass: 'R.R.8.R.R.R.8.5.', beat: 'rock', crash: true, fill: 'roll',
    },
  },
  order: ['A', 'A2', 'B'],
};

const finaleA = {
  chords: 'Cm | Cm | Ab | G | Cm | Fm | Ab G | Cm',
  lead: `l8 c4 c e- g4 c4 | c4 c e- g4 >c4< | >c4.< a- e-4 a-4 | b4. g d4 <b4> |
         c4 c e- g4 >c4< | >c4.< a- f4 a-4 | a- g a- >c< b4 g4 | c2 r2`,
  bass: ['R--.5--.R--.5.n.', 'R--.8--.R--.5.n.'], beat: 'march',
};
/** La sfida nel castello: più lenta e più pesante. */
export const finalissima = {
  id: 'finalissima', name: 'Passi pesanti', bpm: 136, tonic: 'C', scale: 'harmonic', extra: ['Bb'], echo: 0.2,
  inst: { lead: 'brass', counter: 'pulse50', arp: 'pluck', comp: 'saw', bass: 'pulseBass' },
  parts: {
    A: { ...finaleA, comp: 'x.......x.......', crash: true },
    A2: { ...finaleA, comp: 'x...x...x...x.x.', counter: 'auto', arp: '0.2.1.2.0.2.1.2.', beat: 'tribal', fill: 'toms' },
    B: {
      chords: 'Fm | Cm | G | Cm | Ab | Eb | Fm | G7',
      lead: `l8 f4. g a-4 f4 | e-4. f g4 e-4 | d4 g4 b4 >d4< | >c4.< g e-4 c4 |
             >c4.< a- e-4 a-4 | b-4. g e-4 g4 | a-4 f4 a-4 >c4< | b4 >d4< g4 r4`,
      counter: 'auto', arp: '0121012101210121', comp: 'X---..X-X---..X-', bass: 'R-R.8-R.R-R.8-n.', beat: 'rock', crash: true, fill: 'roll',
    },
  },
  order: ['A', 'A2', 'B'],
};
