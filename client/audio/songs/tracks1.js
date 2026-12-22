// Temi delle piste della prima coppa: prato, spiaggia, fabbrica, bosco. Composizioni originali.
const pratoA = {
  chords: 'G | G | C | D | G | Em | C D | G',
  lead: `l8 g b4 g d4 e d | g4. b a4 g4 | e g4 e c4 d e | f+4. e d2 |
         g b4 g >d4< b g | e4. f+ g4 b4 | a4 g e f+4 a4 | g2 r4 d4`,
  bass: ['R-..5-..R-..5-..', 'R-..5-..R-3-5-n.'], comp: '..x-..x-..x-..x-', beat: 'country',
};
export const prato = {
  id: 'prato', name: 'Erba sotto le ruote', gain: 1.12, bpm: 148, tonic: 'G', scale: 'major', shift: -2,
  inst: { lead: 'pulse25', counter: 'pulse12', arp: 'pluck', comp: 'organ', bass: 'triangle' },
  parts: {
    A: { ...pratoA, crash: true },
    A2: { ...pratoA, counter: 'auto', arp: '0.2.1.2.0.2.1.2.', fill: 'short' },
    B: {
      chords: 'C | D | Bm | Em | Am | D | G | D7',
      lead: `l8 >c4.< b a4 g4 | a4. b a4 f+4 | b4. a f+4 d4 | e2 r e f+ g |
             a4 >c4 c4.< b | a4 f+4 d4 a4 | b4 g b >d2< | >c4< b4 a4 f+4`,
      counter: 'auto', arp: '0121012101210121', bass: 'R-.R5-..8-..5-..', beat: 'pop', crash: true, fill: 'roll',
    },
    C: {
      chords: 'Em | C | G | D | Em | C | D | D7',
      lead: `l8 b4 r b b a g4 | e4 r e e f+ g4 | d4 r d g4 b4 | a2. r4 |
             b4 r b b a b4 | >c4< r g g a g4 | f+4 g4 a4 b4 | >c4< a4 f+4 d4`,
      arp: '0.1.2...0.1.2.3.', comp: 'x-..x-..x-..x-..', bass: 'R---R---5---5---', beat: 'country', fill: 'toms',
    },
  },
  order: ['A', 'A2', 'B', 'C'],
};

const spiaggiaA = {
  chords: 'A | D | E | A | A | D | E | A',
  lead: `l8 e. e. e c+ e a4 | f+. f+. f+ d f+ a4 | g+. b. g+ e4 e4 | a2 r4 e4 |
         >c+.< a. e c+ e a4 | f+. a. f+ d4 f+4 | e. g+. b >d4< b4 | a2. r4`,
  bass: ['R--.R-5-..5-8-5-', 'R--.R-5-..5-R-n-'], comp: '..x...x...x...x.', beat: 'calypso',
};
export const spiaggia = {
  id: 'spiaggia', name: 'Sale e limone', gain: 0.9, bpm: 134, tonic: 'A', scale: 'major', shift: -2,
  inst: { lead: 'marimba', counter: 'pulse12', arp: 'pluck', comp: 'organ', bass: 'triangle' },
  parts: {
    A: { ...spiaggiaA, crash: true },
    A2: { ...spiaggiaA, counter: 'auto', arp: '..0.2...1.2...3.', fill: 'toms' },
    B: {
      chords: 'F#m | D | A | E | F#m | D | E | E7',
      lead: `l8 >c+4.< a f+4 a4 | f+4. a d2 | e. a. >c+< e4 >c+4< | <b2> r4 e4 |
             >c+4. d c+4< a4 | f+4. a >d2< | >d. c+.< b g+4 b4 | e f+ g+ a b4 r4`,
      counter: 'auto', arp: '0.1.2.1.0.1.2.3.', bass: 'R--5--8-R--5--8-', beat: 'calypso', crash: true, fill: 'short',
    },
    C: {
      chords: 'D | E | A | F#m | D | E | A | A',
      lead: `l8 d f+ a f+ d4 r4 | e g+ b g+ e4 r4 | a e c+ e a4 e4 | f+ a >c+< a f+4 r4 |
             d f+ a >d< a4 f+4 | e g+ b >d< b4 g+4 | a. a. a e4 c+4 | a4 r4 r2`,
      comp: '..x-..x-..x-..x-', bass: 'R--.R-5-..5-8-5-', beat: 'calypsoBreak', fill: 'toms',
    },
  },
  order: ['A', 'A2', 'B', 'C'],
};

const fabbricaA = {
  chords: 'Dm | Dm | F | G | Dm | Dm | Bb | A7',
  lead: `l8 d16 d16 r d f g f d4 | d16 d16 r d a g f d4 | f16 f16 r f a >c< a f4 | g16 g16 r g b a g d4 |
         d16 d16 r d f g a >d4< | >c< a g f g f d4 | b- b- r b- a g f4 | e4 g4 a4 >c+4<`,
  bass: ['R.R.R.8.R.R.5.7.', 'R.R.R.8.R.8.5.R.'], beat: 'machine',
};
export const fabbrica = {
  id: 'fabbrica', name: 'Turno di notte', gain: 1.22, bpm: 140, tonic: 'D', scale: 'minor', extra: ['B', 'C#'], shift: -2, echo: 0.16,
  inst: { lead: 'pulse12', counter: 'pulse50', arp: 'pluck', comp: 'saw', bass: 'pulseBass' },
  parts: {
    A: { ...fabbricaA, crash: true },
    A2: { ...fabbricaA, counter: 'auto', comp: 'x...x...x...x.x.', arp: '0.0.2.2.1.1.2.2.', fill: 'roll' },
    B: {
      chords: 'Gm | Dm | Gm | Dm | Bb | F | A7 | A7',
      lead: `l8 g4. b- a4 g4 | f4. a d2 | g4. b- >d4< b-4 | a2. r4 |
             b-4. >d f4 d4< | >c4.< a f4 a4 | a4. g e4 c+4 | e f g a >c+4< r4`,
      counter: 'auto', arp: '0123210101232101', comp: 'X---....X---....', bass: 'R..R..R.5..5..8.', beat: 'machine', crash: true, fill: 'toms',
    },
    C: {
      chords: 'Dm | Dm | C | C7 | Bb | Bb | A7 | A7',
      lead: `l8 d r d16 e16 f d4 r4 | f r f16 g16 a f4 r4 | e r e16 f16 g e4 r4 | g r g16 a16 b- g4 r4 |
             d r f16 g16 a b-4 r4 | >d< r b-16 a16 g f4 r4 | e r e16 f16 g a4 >c+4< | >e4 c+4< a4 r4`,
      comp: '........x.x.x...', bass: 'R.R.R.8.R.R.R.8.', beat: 'machineBreak', fill: 'roll',
    },
  },
  order: ['A', 'A2', 'B', 'C'],
};

const boscoA = {
  chords: 'Em | Em | Am | B7 | Em | C | B7 | Em',
  lead: `l8 e4 g4 b4 | b a+ b4 e4 | >c4< b4 a4 | b2 d+4 | e4 g4 b4 | >e d+ e4 c4< | b4 a4 f+4 | e2 r4`,
  bass: 'R---5---5---', comp: '....x...x...', beat: 'waltz',
};
export const bosco = {
  id: 'bosco', name: 'Valzer delle zucche', gain: 0.78, bpm: 186, beats: 3, tonic: 'E', scale: 'harmonic', extra: ['A#', 'D'], shift: -4, echo: 0.34,
  inst: { lead: 'hollow', counter: 'pulse12', arp: 'bell', comp: 'organ', bass: 'triangle' },
  parts: {
    A: boscoA,
    A2: { ...boscoA, counter: 'auto', arp: '0.1.2.3.2.1.', beat: 'waltzFull', fill: 'waltz' },
    B: {
      chords: 'Am | Em | B7 | Em | Am | Em | F#dim | B7',
      lead: `l8 a b >c4< a4 | g a b4 g4 | f+ g a4 d+4 | e2 r4 | >c d e4 c4< | b >c< b4 g4 | >c4< a4 f+4 | b4 a4 d+4`,
      counter: 'auto', arp: '012321012321', comp: 'x...x...x...', bass: 'R---3---5---', beat: 'waltzFull', crash: true, fill: 'waltz',
    },
    C: {
      chords: 'Em | C | Am | B7 | Em | C | Am | B7',
      lead: `l8 b2. | >c2< g4 | a2. | f+2 d+4 | e2 b4 | >e2.< | >c4< a4 e4 | d+2 r4`,
      arp: '0.2.1.2.3.2.', bass: 'R-----------', beat: 'waltzEerie', fill: 'waltz',
    },
  },
  order: ['A', 'A2', 'B', 'C'],
};
