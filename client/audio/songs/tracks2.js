// Temi delle piste della seconda coppa: ghiaccio, vulcano, neon, stelle. Composizioni originali.
const ghiaccioA = {
  chords: 'Eb | Bb/D | Cm | Gm | Ab | Eb | Fm | Bb',
  lead: `l8 g4. b- e-4 g4 | f4. g f4 d4 | e-4. g >c4< b-4 | b-4 g4 d2 |
         >c4.< b- a-4 >c4< | b-4 g4 e-4 g4 | a-4 g4 f4 a-4 | b-2 r4 f4`,
  arp: '0.1.2.1.3.1.2.1.', bass: 'R-----R-5---8---', beat: 'glide',
};
export const ghiaccio = {
  id: 'ghiaccio', name: 'Aurora in discesa', gain: 0.78, bpm: 132, tonic: 'Eb', scale: 'major', shift: -3, echo: 0.36,
  inst: { lead: 'glass', counter: 'soft', arp: 'bell', comp: 'pad', bass: 'triangle' },
  parts: {
    A: { ...ghiaccioA, crash: true },
    A2: { ...ghiaccioA, counter: 'auto', comp: 'X-------X-------', arp: '0121312101213121', fill: 'short' },
    B: {
      chords: 'Cm | Ab | Eb | Bb | Cm | Ab | Bb | Bb7',
      lead: `l8 >c< g e- g >c4 e-4< | >c< a- e- a- >c4< a-4 | b- g e- g b-4 g4 | f g a- b- f4 d4 |
             e- g >c d e-4 c4< | a- >c e- c< a-4 >c4< | d f b- >d f4 d4< | b-2. r4`,
      counter: 'auto', comp: 'X---X---X---X---', bass: 'R-.R..R-5-.5..8-', beat: 'pop', crash: true, fill: 'roll',
    },
    C: {
      chords: 'Ab | Gm | Fm | Eb | Ab | Gm | Fm | Bb',
      lead: `>c2 e-2< | >d2< b-2 | >c2< a-2 | b-2 g2 | a-4 b-4 >c4 e-4< | >d4.< b-8 g2 | a-4 g4 f4 >c4< | b-2 r2`,
      comp: 'X---------------', arp: '0.2.1.3.2.1.3.2.', bass: 'R-----------5---', beat: 'soft', fill: 'toms',
    },
  },
  order: ['A', 'A2', 'B', 'C'],
};

const vulcanoA = {
  chords: 'E5 | E5 | F5 | E5 | E5 | G5 | F5 | E5',
  lead: `l8 e e r e f e g4 | e e r e a g e4 | f f r f a g f4 | e2 r <b> d e |
         e e r e g a b4 | b >d< r b g a b4 | >c< a r a f a >c4< | b2 r4 e4`,
  bass: ['R.RRR.RRR.RRR.8.', 'R.RRR.RRR.RR8.7.'], comp: 'X--.x...X--.x.x.', beat: 'rock',
};
export const vulcano = {
  id: 'vulcano', name: 'Lava nel carburatore', gain: 0.92, bpm: 158, tonic: 'E', scale: 'phrygian', extra: ['G#'], shift: 0, echo: 0.14,
  inst: { lead: 'lead50', counter: 'pulse25', arp: 'pluck', comp: 'saw', bass: 'pulseBass' },
  parts: {
    A: { ...vulcanoA, crash: true },
    A2: { ...vulcanoA, counter: 'auto', fill: 'toms', crash: true },
    B: {
      chords: 'Am | G | F | E | Am | G | F | E7',
      lead: `l8 >c4.< b a4 e4 | b4. a g4 d4 | a4. g f4 c4 | e4 g+4 b2 |
             >c4. d e4 c4< | >d4.< b g4 b4 | >c4< a4 f4 a4 | g+4 b4 >e4< r4`,
      counter: 'auto', arp: '0121012101210121', comp: 'X-------X-------', bass: 'R.RRR.RR5.55R.RR', beat: 'gallop', crash: true, fill: 'roll',
    },
    C: {
      chords: 'Em | F | Em | F | Em | F | G | F',
      lead: `l8 <e e b e >c< b g b> | <f f >c< f a g f a> | <e e b e >d c< b g> | <a4> c4 f4 a4 |
             e <b> e <b> g e <b> e | f c f c a f c f | g d g d b g d g | f g a b >c4< b4`,
      comp: 'x.......x.......', bass: 'R-....R-..R-..R-', beat: 'tribal', fill: 'toms',
    },
  },
  order: ['A', 'A2', 'B', 'C'],
};

const neonA = {
  chords: 'Bm | G | D | A | Bm | G | D | A',
  lead: `l8 f+4. e d4 f+4 | b2 a4 g4 | f+4. a d2 | e4. f+ e4 c+4 |
         d e f+ b >d4< b4 | >d4.< b g4 b4 | a4. f+ d4 f+4 | e2. r4`,
  arp: '0121312101213121', bass: '..R-..R-..R-..8-', beat: 'drive',
};
export const neon = {
  id: 'neon', name: 'Tangenziale 2099', bpm: 128, tonic: 'B', scale: 'minor', extra: ['A#'], shift: -4, echo: 0.36,
  inst: { lead: 'synth', counter: 'soft', arp: 'pluck', comp: 'pad', bass: 'pulseBass' },
  parts: {
    A: { ...neonA, crash: true },
    A2: { ...neonA, counter: 'auto', comp: 'X-------X-------', bass: 'R.R.8.R.R.R.8.R.', fill: 'roll' },
    B: {
      chords: 'G | A | Bm | Bm | G | A | D | F#7',
      lead: `l8 b4. >d< g4 b4 | >c+4.< a e4 a4 | b >c+ d4 f+4 d4< | b2. r4 |
             >d4. e d4< b4 | >c+4. d c+4< a4 | >d4 f+4 d4< a4 | a+4 >c+4 f+4< r4`,
      counter: 'auto', comp: 'X-----X-----X---', bass: 'R.R.8.R.R.R.8.R.', arp: '0.1.2.3.0.1.2.3.', beat: 'drive', crash: true, fill: 'toms',
    },
    C: {
      chords: 'Em | F#m | G | A | Em | F#m | G | F#',
      lead: `l8 e g b g e4 g4 | f+ a >c+< a f+4 a4 | g b >d< b g4 b4 | a >c+ e c+< a4 >c+4< |
             b4. g e4 b4 | >c+4.< a f+4 a4 | >d4.< b g4 >d4< | >c+2< a+4 f+4`,
      comp: 'X---------------', bass: 'R-------R---8---', beat: 'driveHalf', fill: 'roll',
    },
  },
  order: ['A', 'A2', 'B', 'C'],
};

const stelleA = {
  chords: 'F | Eb | Bb | F | F | Eb | Db | C',
  lead: `l8 f4. >c c4< a4 | b-4. g e-4 g4 | f4. b- >d4< b-4 | >c2< a4 f4 |
         f4. >c f4 c4< | >e-4. d e-4< b-4 | a-4. b- >d-4 f4< | >e4. c< g4 r4`,
  arp: '0123210101232101', bass: 'R..RR..RR..RR.R.', beat: 'gallop',
};
export const stelle = {
  id: 'stelle', name: 'Ultima uscita: Andromeda', gain: 0.87, bpm: 154, tonic: 'F', scale: 'mixolydian', extra: ['Db', 'E', 'Ab'], shift: -3, echo: 0.3,
  inst: { lead: 'synth', counter: 'pulse12', arp: 'pluck', comp: 'pad', bass: 'triangle' },
  parts: {
    A: { ...stelleA, crash: true },
    A2: { ...stelleA, counter: 'auto', comp: 'X-------X-------', fill: 'roll', crash: true },
    B: {
      chords: 'Dm | Bb | F | C | Dm | Bb | Gm | C',
      lead: `l8 >d4.< a f4 a4 | b-4. a b-4 >d4< | >c4.< a f4 a4 | g4. a g4 e4 |
             f g a >d f4 d4< | >d4.< b- f4 b-4 | b-4 a4 g4 b-4 | >c2.< r4`,
      counter: 'auto', comp: 'X---X---X---X---', bass: 'R-.R8-.R5-.58-.R', beat: 'pop', crash: true, fill: 'toms',
    },
    C: {
      chords: 'Db | Eb | F | F | Db | Eb | C | C7',
      lead: `l8 a-4. >d-< a-4 f4 | b-4. >e-< b-4 g4 | >c4< a f >c4< a f | a4 >c4 f2< |
             >d-4. c< a-4 f4 | >e-4. d-< b-4 g4 | e g >c< g >e4 c4< | >c2.< r4`,
      counter: 'auto', comp: 'X---------------', bass: 'R---R---R---5---', beat: 'drive', fill: 'roll',
    },
  },
  order: ['A', 'A2', 'B', 'C'],
};
