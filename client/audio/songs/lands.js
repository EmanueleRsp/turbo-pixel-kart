// Brani delle terre del Grande Giro: calmi, per girare senza fretta. Composizioni originali.
const casaA = {
  chords: 'G | Em | C | D | G | Bm | C D | G',
  lead: `l8 d4 g a b2 | g4. f+ e2 | e4 g4 >c4< b a | a2. r4 |
         b4 a g d2 | f+4 b4 d2 | e4 g4 f+4 a4 | g2. r4`,
  bass: ['R---..5-R---..5-', 'R---..5-8---..5-'], comp: '....x-......x-..', beat: 'country',
};
export const terracasa = {
  id: 'terracasa', name: 'Strade di casa', gain: 0.8, bpm: 98, tonic: 'G', scale: 'major', swing: 3, echo: 0.24,
  inst: { lead: 'hollow', counter: 'soft', arp: 'pluck', comp: 'organ', bass: 'triangle' },
  parts: {
    A: casaA,
    A2: { ...casaA, counter: 'auto', arp: '0.1.2.1.0.1.2.1.' },
    B: {
      chords: 'C | G | Am | D | C | G | Am D | G',
      lead: `l8 e4 g4 >c2< | b4 a g d2 | c4 e4 a4. g | f+2 r2 |
             g4 e4 c4 e4 | d4 g4 b2 | a4 e4 f+4 d4 | g2. r4`,
      counter: 'auto', arp: '0.2.1.2.0.2.1.2.', comp: 'X-------X-------', bass: 'R---5---8---5---', beat: 'soft', fill: 'short',
    },
  },
  order: ['A', 'A2', 'B'],
};

const estremaA = {
  chords: 'Em | C | G | D | Em | C | Am | Bm',
  lead: `l8 e2 b2 | g2. e4 | d2 b4 g4 | a2. r4 |
         b2 g4 e4 | >c2< g2 | a4. b >c4< e4 | f+2. r4`,
  bass: ['R-------5-------', 'R-------8---5---'], comp: 'X-------X-------', arp: '0.1.2.3.2.1.2.1.', beat: 'soft',
};
export const terraestrema = {
  id: 'terraestrema', name: 'Isole tra le stelle', gain: 0.85, bpm: 88, tonic: 'E', scale: 'minor', echo: 0.36,
  inst: { lead: 'glass', counter: 'soft', arp: 'bell', comp: 'pad', bass: 'triangle' },
  parts: {
    A: estremaA,
    A2: { ...estremaA, counter: 'auto', beat: 'glide' },
    B: {
      chords: 'C | D | Bm | Em | C | D | Em | Em',
      lead: `l8 e4 g4 >c2< | a4. g f+4 d4 | f+4 b4 >d2< | b2 g2 |
             g4 >c4 e2< | >d4.< b a4 f+4 | g4 b4 e2 | e2. r4`,
      counter: 'auto', arp: '0121012101210121', comp: 'X-------X-------', bass: 'R---5---8---5---', beat: 'glide', fill: 'short',
    },
  },
  order: ['A', 'A2', 'B'],
};

const mobileA = {
  chords: 'Dmaj7 | Bm7 | Em7 | A7 | Dmaj7 | F#m | G A | D',
  lead: `l8 f+4. e d4 a4 | b4. a f+4 d4 | g4 b4 e2 | c+4 e4 a2 |
         a4. g f+4 d4 | c+4 f+4 a2 | b4 g4 e4 c+4 | d2. r4`,
  bass: ['R--...5-R---..5-', 'R--...5-8---..n-'], comp: '..x-..x-..x-..x-', beat: 'lounge',
};
export const terramobile = {
  id: 'terramobile', name: 'Acqua che gira', gain: 0.95, bpm: 106, tonic: 'D', scale: 'major', swing: 2, echo: 0.28,
  inst: { lead: 'marimba', counter: 'soft', arp: 'pluck', comp: 'organ', bass: 'triangle' },
  parts: {
    A: mobileA,
    A2: { ...mobileA, counter: 'auto', arp: '0.1.2.3.2.1.0.1.' },
    B: {
      chords: 'G | D | Em | Bm | G | D | Em A | D',
      lead: `l8 b4 >d4< g4 b4 | a4. g f+4 a4 | g4. f+ e4 b4 | f+4 d4 <b2> |
             d4 g4 b2 | a4 f+4 d2 | e4 g4 a4 c+4 | d2. r4`,
      counter: 'auto', arp: '0121012101210121', comp: 'X-----..X-----..', bass: 'R-.5..8-R-.5..8-', beat: 'calypso', fill: 'short',
    },
  },
  order: ['A', 'A2', 'B'],
};
