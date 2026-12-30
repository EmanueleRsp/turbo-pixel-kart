// Temi della Coppa Bussola: rovine, laguna, scalo, crinale. Composizioni originali.
const rovineA = {
  chords: 'Cm | Ab | Fm | G | Cm | Eb | Fm G | Cm',
  lead: `l8 c4. e- g4 >c4< | a-4. g a-4 e-4 | f4. g a-4 >c4< | b2 g4 d4 |
         >c4. d e-4 c4< | b-4. >c< b-4 g4 | a-4 f4 g4 b4 | >c2.< r4`,
  bass: ['R--.R-5-R--.8-5-', 'R--.R-5-R-3-5-n-'], beat: 'march',
};
export const rovine = {
  id: 'rovine', name: 'Il colosso si sveglia', gain: 0.94, bpm: 146, tonic: 'C', scale: 'harmonic', extra: ['Bb'], shift: 0, echo: 0.34,
  inst: { lead: 'brass', counter: 'hollow', arp: 'bell', comp: 'pad', bass: 'triangle' },
  parts: {
    A: { ...rovineA, comp: 'X-------X-------', crash: true },
    A2: { ...rovineA, counter: 'auto', arp: '0.1.2.1.3.1.2.1.', comp: 'x..x..x.x..x..x.', fill: 'toms' },
    B: {
      chords: 'Ab | Bb | Eb | Cm | Fm | G | Ab | G',
      lead: `l8 >c4.< b- a-4 e-4 | d4. e- f4 b-4 | g4. a- b-4 >e-4< | >e- d c4< g2 |
             a- g f4 a-4 >c4< | b4. a- g4 d4 | e- a- >c4 e-4 c4< | <b4> d4 g4 b4`,
      counter: 'auto', arp: '0123210101232101', comp: 'X---X---X---X---', bass: 'R-.R5-.R8-.R5-.5', beat: 'gallop', crash: true, fill: 'roll',
    },
    C: {
      chords: 'Cm | Cm | Fm | Cm | Ab | Fm | G | G',
      lead: `l8 c c e- c g4 e-4 | c c e- c g4 r4 | f f a- f >c4< a-4 | g e- c e- g4 r4 |
             a- a- >c< a- >e-4 c4< | a- f a- f >c4< a-4 | b g d g b4 >d4< | g4 b4 >d4 g4<`,
      comp: 'x.......x.......', bass: 'R-....R-..R-..R-', beat: 'tribal', fill: 'toms',
    },
  },
  order: ['A', 'A2', 'B', 'C'],
};

const lagunaA = {
  chords: 'C | Am7 | Dm7 | G7 | C | Am7 | F G | C',
  lead: `l8 e4 g4 >c4.< b | a4. g e4 c4 | d f a4. g f4 | g4. a b4 >d4< |
         e4 g4 >c4. e< | >c4< a4 g4 e4 | f a >c4< b4 g4 | >c2.< r4`,
  bass: ['R--.5-3-R--.5-8-', 'R--.5-3-R-5-8-n-'], comp: '..x...x...x...x.', beat: 'shuffle',
};
export const laguna = {
  id: 'laguna', name: 'Bassa marea', gain: 0.68, bpm: 136, tonic: 'C', scale: 'major', shift: -2, swing: 3, echo: 0.28,
  inst: { lead: 'hollow', counter: 'soft', arp: 'marimba', comp: 'organ', bass: 'triangle' },
  parts: {
    A: { ...lagunaA, crash: true },
    A2: { ...lagunaA, counter: 'auto', arp: '0.2.1.3.0.2.1.3.', fill: 'short' },
    B: {
      chords: 'F | Em | Dm | C | F | Em | Dm7 | G7',
      lead: `l8 a4. >c f4 c4< | b4. g e2 | f4. a >d4< a4 | g2 r4 c4 |
             a >c f4 c4< a4 | g b >e4< b4 g4 | f a >c4 d4 c4< | b2. r4`,
      counter: 'auto', arp: '0121012101210121', bass: 'R-5-8-5-R-5-8-5-', beat: 'glide', crash: true, fill: 'toms',
    },
    C: {
      chords: 'Am | F | C | G | Am | F | Dm G | C',
      lead: `l8 e2 >c2< | a2 f4 a4 | g2 e4 g4 | b2. r4 |
             e4 a4 >c4 e4< | >f2 c4< a4 | a4 f4 b4 g4 | >c2< g2`,
      arp: '0.1.2.3.2.1.0.1.', comp: 'X---------------', bass: 'R-------5-------', beat: 'lounge', fill: 'short',
    },
  },
  order: ['A', 'A2', 'B', 'C'],
};

const scaloA = {
  chords: 'Am | Am | C | D | Am | Am | F G | Am',
  lead: `l8 a r a >c< a g e4 | a r a >c e4 c4< | g r g a g e c4 | f+ r f+ a >d4< a4 |
         a r a >c< a g e4 | >e d c< a >c4< a4 | a >c< f4 g b >d4< | a2. r4`,
  bass: ['R.RR8.R.R.RR5.7.', 'R.RR8.R.R.RR8.n.'], comp: '..x-..x-..x-..x.', beat: 'country',
};
export const scalo = {
  id: 'scalo', name: 'Coincidenza persa', gain: 0.96, bpm: 156, tonic: 'A', scale: 'minor', extra: ['F#', 'G#'], shift: -2, echo: 0.16,
  inst: { lead: 'lead50', counter: 'pulse25', arp: 'pluck', comp: 'organ', bass: 'pulseBass' },
  parts: {
    A: { ...scaloA, crash: true },
    A2: { ...scaloA, counter: 'auto', arp: '0.0.1.1.2.2.1.1.', beat: 'funk', fill: 'roll' },
    B: {
      chords: 'F | G | Am | Am | F | G | E7 | E7',
      lead: `l8 >c4.< a f4 a4 | b4. g d4 g4 | >c4. d e4 c4< | a2 r4 e4 |
             >f4. e c4< a4 | >d4.< b g4 b4 | >d4.< b g+4 b4 | >e2.< r4`,
      counter: 'auto', arp: '0123012301230123', comp: 'X---..x.X---..x.', bass: 'R-.RR-.R5-.58-.8', beat: 'pop', crash: true, fill: 'toms',
    },
    C: {
      chords: 'Am | D | Am | D | F | C | Dm | E7',
      lead: `l8 a >c e4 <a >c e4< | f+ a >d4< f+ a >d4< | a >c e4 <a >c e4< | f+ a >d4 f+4 d4< |
             >f e c4< a4 f4 | g4 e4 g4 >c4< | >d c< a4 f4 a4 | b4 g+4 b4 >d4<`,
      comp: 'x..x..x...x.x...', bass: 'R...R...R...R.5.', beat: 'machineBreak', fill: 'roll',
    },
  },
  order: ['A', 'A2', 'B', 'C'],
};

const crinaleA = {
  chords: 'D | A | G | D | D | A | G A | D',
  lead: `l8 d f+ a4 >d4< a4 | c+ e a4 >c+4< a4 | b4 g4 >d4< b4 | a2 f+4 a4 |
         >d4.< a f+ a >d4< | >e4. c+< a4 >c+4< | b >d g4 e4 c+4< | >d2.< r4`,
  bass: ['R-..5-..R-..5-..', 'R-..5-..R-3-5-n.'], comp: '..x-..x-..x-..x-', beat: 'popLight',
};
export const crinale = {
  id: 'crinale', name: 'Giù per di qua', gain: 1.06, bpm: 164, tonic: 'D', scale: 'major', shift: -2, echo: 0.3,
  inst: { lead: 'pulse50', counter: 'soft', arp: 'bell', comp: 'organ', bass: 'triangle' },
  parts: {
    A: { ...crinaleA, crash: true },
    A2: { ...crinaleA, counter: 'auto', arp: '0.2.1.2.3.2.1.2.', beat: 'pop', fill: 'short' },
    B: {
      chords: 'Bm | G | D | A | Bm | G | Em | A7',
      lead: `l8 >d4.< b f+4 b4 | g4. a b4 >d4< | a f+ d4 f+4 a4 | e2 r4 a4 |
             >d c+< b4 >f+4 d4< | b4 g4 >d4 g4< | >e4.< b g4 b4 | >c+4 e4 g4< r4`,
      counter: 'auto', arp: '0121312101213121', bass: 'R-.RR-.R5-.5R-.R', beat: 'gallop', crash: true, fill: 'roll',
    },
    C: {
      chords: 'G | D | A | D | G | D | Em | A',
      lead: `l8 b >d< b >d< g4 b4 | a >d< a >d< f+4 a4 | a >c+< a >c+< e4 a4 | f+ a >d4< a2 |
             >g4 d4< b4 >d4< | >f+4 d4< a4 f+4 | g4 b4 >e4< b4 | >c+4 e4 a4< r4`,
      comp: 'X-......X-......', bass: 'R---5---R---5---', beat: 'march', fill: 'toms',
    },
  },
  order: ['A', 'A2', 'B', 'C'],
};
