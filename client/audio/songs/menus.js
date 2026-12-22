// Brani fuori gara: menu, lobby, podio. Composizioni originali.
const menuA = {
  chords: 'C | Em | F | G | Am | Em | F G | C',
  lead: `l8 e g4 e c4 d e | g4. e <b4> d4 | c f4 e d4 c d | e d4. <b4 g4> |
         a4 g e c4 d e | g4. b g4 e4 | f e f a g4 d e | c2. r4`,
  bass: ['R-..5-..R-..5-n.', 'R-..5-..8-..5-..'], comp: '..x-..x-..x-..x-', beat: 'shuffle',
};
export const menu = {
  id: 'menu', name: 'Si accende il motore', gain: 1.1, bpm: 122, tonic: 'C', scale: 'major', swing: 3, shift: 0,
  inst: { lead: 'pulse25', counter: 'pulse12', arp: 'pulse50', comp: 'organ', bass: 'triangle' },
  parts: {
    A: { ...menuA, crash: true },
    A2: { ...menuA, counter: 'auto', arp: '0.1.2.1.0.1.2.3.', fill: 'short' },
    B: {
      chords: 'F | G | Em | Am | F | G | C | G7',
      lead: `l8 a4. g f4 a4 | g4. f d4 g4 | e4. d <b4> e4 | c2 r c d e |
             f4. e f4 a4 | b4. a g4 b4 | >c2< g4 e4 | d4. e d4 r4`,
      counter: 'auto', arp: '0121012101210121', bass: 'R-.R5-..8-..5-..', beat: 'shuffle', crash: true, fill: 'roll',
    },
    C: {
      chords: 'Am | F | C | G | Am | F | Dm G | C',
      lead: `l8 a2. e4 | f4. g a2 | g2. e4 | d2 r4 d4 |
             e4. f e4 c4 | a4. g f4 c4 | d4 f4 b4 g4 | >c4< g4 c4 r4`,
      counter: 'auto', arp: '0.2.1.2.0.2.1.2.', comp: 'X-------X-------', bass: 'R---..5-R---5---', beat: 'popLight', fill: 'short',
    },
  },
  order: ['A', 'A2', 'B', 'C'],
};

const lobbyA = {
  chords: 'Fmaj7 | Dm7 | Gm7 | C7 | Fmaj7 | Dm7 | Gm7 | C7',
  lead: `l8 r a4 g f4 a4 | d2 r4 c d | r b-4 a g4 b-4 | c2 r2 |
         r a4 >c4< a g f | d4. f a2 | b-4 a4 g4 f4 | g4. e c2`,
  bass: ['R---..R-5---..n-', 'R---..5-8---..n-'], comp: '....X-.x..X-....', beat: 'lounge',
};
export const lobby = {
  id: 'lobby', name: 'Sala d’attesa', gain: 0.9, bpm: 104, tonic: 'F', scale: 'major', swing: 4, echo: 0.3,
  inst: { lead: 'soft', counter: 'pulse12', arp: 'bell', comp: 'organ', bass: 'triangle' },
  parts: {
    A: lobbyA,
    A2: { ...lobbyA, counter: 'auto', arp: '0...2...1...3...' },
    B: {
      chords: 'Bbmaj7 | Am7 | Gm7 | C7 | Bbmaj7 | Am7 | Gm7 C7 | F6',
      lead: `l8 d4. f b-4 a4 | a4. e c4 e4 | r g a b- a4 g4 | e2 r4 c4 |
             d4. f b-4 >d4< | >c4.< a e4 c4 | b-4 g4 e4 g4 | f2. r4`,
      counter: 'auto', arp: '0.1.2.3.2.1.0.1.', comp: 'X-----..X-----..', bass: 'R--R--5-8--5--n-', beat: 'lounge', fill: 'short',
    },
  },
  order: ['A', 'A2', 'B'],
};

const podioA = {
  chords: 'D | G | D | A | Bm | G | A | D',
  lead: `l8 d4 d16 d16 d f+4 a4 | b4. a g4 b4 | a4 f+ d f+2 | e4. f+ e2 |
         f+4 f+16 f+16 f+ b4 >d4< | >d4< b g b2 | a4 b4 >c+4< e4 | >d2.< r4`,
  bass: 'R---5---R---5---', comp: '....x-..x-..x-..', beat: 'march',
};
export const podio = {
  id: 'podio', name: 'Gradino più alto', bpm: 126, tonic: 'D', scale: 'major', shift: -2,
  inst: { lead: 'brass', counter: 'pulse50', arp: 'pulse12', comp: 'organ', bass: 'triangle' },
  parts: {
    A: { ...podioA, crash: true },
    A2: { ...podioA, counter: 'auto', arp: '0.1.2.3.2.1.2.1.', fill: 'roll', crash: true },
    B: {
      chords: 'G | A | F#m | Bm | G | A | D | A',
      lead: `l8 b4 >d4 d4. c+< | >c+4.< b a4 e4 | f+4 a4 a4. g | f+2 b2 |
             g4 b4 b4. a | a4. b >c+4< e4 | >d4< a f+ d2 | e4 f+4 e4 r4`,
      counter: 'auto', arp: '0121012101210121', bass: 'R-..R-..5-..5-..', beat: 'pop', fill: 'toms', crash: true,
    },
  },
  order: ['A', 'A2', 'B'],
};
