// Stacchi brevi: una volta sola, con la musica abbassata. Composizioni originali.
const inst = { lead: 'brass', counter: 'pulse50', arp: 'pluck', comp: 'organ', bass: 'triangle' };
const one = (id, o, part) => ({ id, scale: 'major', shift: 0, echo: 0.2, inst, order: ['A'], ...o, parts: { A: part } });

export const JINGLES = {
  partenza: one('partenza', { bpm: 150, tonic: 'C' }, {
    chords: 'C F | G C', lead: 'l8 c16 e16 g e g a4 >c4< | b g a b >c4< r4',
    counter: 'auto', bass: 'R-..R-..R-..R-..', comp: 'x...x...x...X---', beat: 'march', fill: 'stop',
  }),
  ultimo: one('ultimo', { bpm: 168, tonic: 'D' }, {
    chords: 'D | A D', lead: 'l16 a a r a r a >d8< f+ a >d8< a >d8.< | >e e r e r c+ e8 d4< r4',
    counter: 'auto', bass: 'R.R.R.R.R.R.R.R.', comp: 'x..x..x.x...x...', beat: 'rush', fill: 'stop',
  }),
  vittoria: one('vittoria', { bpm: 144, tonic: 'C', extra: ['Ab', 'Bb'], shift: -3 }, {
    chords: 'C | Ab Bb | C | F G | C', lead: `l8 g16 g16 g >c< g >e4 c4< | a-4 >c4< b-4 >d4< | >e4 c16 d16 e g4 e4< | >f e d c d4< b4 | >c2.< r4`,
    counter: 'auto', arp: '0123210101232101', bass: 'R-..R-..5-..8-..', comp: 'X-..x-..X-..x-..', beat: 'march', fill: 'stop', crash: true,
  }),
  piazzamento: one('piazzamento', { bpm: 138, tonic: 'F' }, {
    chords: 'F | Bb C | F', lead: 'l8 f a >c4< a4 f a | b-4 >d4< g4 b-4 | a16 b-16 >c< f4 r2',
    counter: 'auto', bass: 'R-..5-..R-..5-..', comp: '..x-..x-..x-..x-', beat: 'popLight', fill: 'stop',
  }),
  sconfitta: one('sconfitta', { bpm: 108, tonic: 'D', scale: 'minor' }, {
    chords: 'Dm | Gm A | Dm', lead: 'l8 a4. g f4 d4 | b-4 g4 e4 <a4> | d2. r4',
    counter: 'auto', bass: 'R---5---R---5---', comp: 'X-------X-------', beat: 'soft',
  }),
  record: one('record', { bpm: 160, tonic: 'G', shift: -5 }, {
    chords: 'G C | D G', lead: 'l16 g b >d g c8 e8 c8 d8 c8< g8 | >d f+ a f+ d8< a8 b4 r4',
    counter: 'auto', bass: 'R-..8-..R-..8-..', comp: 'x...x...x...X---', beat: 'rush', fill: 'stop',
  }),
  premio: one('premio', { bpm: 150, tonic: 'G', shift: -2 }, {
    chords: 'G C | D G', lead: 'l8 g b >d< b >c4 e4< | >d< a f+ a b4 g4',
    counter: 'auto', bass: 'R-..R-..R-..R-..', comp: 'x...x...x...X---', beat: 'popLight', fill: 'stop',
  }),
  tesoro: one('tesoro', { bpm: 132, tonic: 'D', extra: ['Bb', 'C'], shift: -2 }, {
    chords: 'D | Bb C | D', lead: 'l8 d16 d16 d f+ a >d4< a4 | b-4 >d4 c4 e4< | >d2.< r4',
    counter: 'auto', arp: '0123210101232101', bass: 'R-..R-..5-..8-..', comp: 'X-..x-..X-..x-..', beat: 'march', fill: 'stop', crash: true,
  }),
  varco: one('varco', { bpm: 116, tonic: 'G', echo: 0.36, inst: { ...inst, lead: 'glass', arp: 'bell', comp: 'pad' } }, {
    chords: 'C D | G', lead: 'l8 c16 e16 g16 >c16< e g d16 f+16 a16 >d16< f+ a | b4 g4 >d4< r4',
    counter: 'auto', arp: '0123012301230123', bass: 'R---R---R---R---', comp: 'X-------X-------', beat: 'soft', crash: true,
  }),
};
/** Nomi alternativi accettati da audio.jingle(). */
export const JINGLE_ALIAS = {
  start: 'partenza', intro: 'partenza', via: 'partenza', final: 'ultimo', finalLap: 'ultimo', ultimoGiro: 'ultimo', 'ultimo-giro': 'ultimo',
  win: 'vittoria', victory: 'vittoria', place: 'piazzamento', finish: 'piazzamento', lose: 'sconfitta', defeat: 'sconfitta',
  newRecord: 'record', trofeo: 'vittoria',
};
