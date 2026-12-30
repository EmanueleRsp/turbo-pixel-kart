// I segni dello stato di una prova o di un portale, gli stessi ovunque: rombo rosso col «!» = nuovo, mai vinto; cerchio vuoto = una prova che
// resta su una pista già vinta; disco mezzo pieno = un portale o un mondo dove resta qualcosa; disco d'oro con la spunta = fatto; lucchetto = chiuso.
// Richiama solo il primo: gli altri stanno fermi. Si distinguono anche senza i colori. Si leggono dalla guida: `state` in game/land-guide.js.
// 'k' contorno, '+' chiaro, '#' pieno, '-' scuro, 'o' disegno al centro. Il da fare è il più grande; `small` lo rimpicciolisce dove i segni stanno fitti.
const LOCK = ['..kkk..', '.k+++k.', '.k+k+k.', 'k#####k', 'k##o##k', 'k##o##k', 'k-----k', '.kkkkk.'];
const SIGNS = {
  todo: { ink: { '+': '#ff8f7a', '#': '#ee3048', '-': '#a81838', o: '#ffffff' },
    big: ['.....k.....', '....k+k....', '...koook...', '..k+ooo#k..', '.k++ooo##k.', 'k+++ooo###k', '.k+++####k.', '..k#ooo#k..', '...k#--k...', '....k-k....', '.....k.....'],
    small: ['....k....', '...k+k...', '..k+o#k..', '.k++o##k.', 'k+++o###k', '.k#####k.', '..k#o-k..', '...k-k...', '....k....'] },
  done: { ink: { '+': '#fff3b0', '#': '#ffd23e', '-': '#e09a1c', o: '#4a2408' },
    big: ['..kkkkk..', '.k+++++k.', 'k+####o#k', 'k+###oo#k', 'k#o#oo##k', 'k#ooo##-k', 'k##o##--k', '.k#----k.', '..kkkkk..'] },
  left: { ink: { '#': '#cfc3ea', o: '#2b2158' }, big: ['..kkkkk..', '.k#####k.', 'k#ooooo#k', 'k#ooooo#k', 'k#ooooo#k', 'k#ooooo#k', 'k#ooooo#k', '.k#####k.', '..kkkkk..'] },
  part: { ink: { '+': '#fff3b0', '#': '#ffd23e', '-': '#e09a1c', o: '#4a3d78' }, big: ['..kkkkk..', '.koooook.', 'koooooook', 'koooooook', 'k+++++++k', 'k#######k', 'k#####--k', '.k#----k.', '..kkkkk..'] },
  shut: { ink: { '+': '#d8d2ea', '#': '#a8a1c4', '-': '#7c749e', o: '#150f2b' }, big: LOCK },
};
/** Righe e colori di un segno. `state`: 'todo' | 'left' | 'part' | 'done' | 'shut'. */
export function signOf(state, small = false) { const s = SIGNS[state]; return { rows: (small && s.small) || s.big, ink: { k: '#150f2b', ...s.ink } }; }
