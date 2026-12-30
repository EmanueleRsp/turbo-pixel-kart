// Simboli dei premi del Grande Giro, 9×9, disegnati a mano: trofeo, reliquia, gettone, chiave, cristallo, gemma, lucchetto.
// '#' prende il colore del premio, '+' il suo chiaro, '-' il suo scuro. Il contorno scuro si aggiunge da sé.
import { C } from './kit.js';
import { signOf } from '../art/signs.js';

const SHAPES = {
  trofeo: ['.#######.', '#.+####.#', '#.+####-#', '.#+###-#.', '...###-..', '....#....', '....#....', '..+###-..', '..#####..'],
  reliquia: ['.#######.', '..+###-..', '..+###-..', '...+#-...', '....#....', '...+.-...', '..+.#.-..', '..+###-..', '.#######.'],
  gettone: ['..#####..', '.+#####-.', '+##...##-', '+###.###-', '+###.###-', '+###.###-', '+###.###-', '.+#####-.', '..-----..'],
  chiave: ['..###....', '.+...#...', '.+...#...', '.+...#...', '..###....', '...#.....', '...###...', '...#.....', '...###...'],
  cristalli: ['....+....', '...+#-...', '...+#-...', '.+.+#-.-.', '+#-+#-+#-', '+#-+#-+#-', '+#-+#-+#-', '.#-+#-+#.', '..#####..'],
  gemma: ['.........', '..#####..', '.+++##--.', '+++###---', '.+###-#-.', '..+##--..', '...+#-...', '....#....', '.........'],
  finale: ['.........', '#...#...#', '##.###.##', '+#######-', '+#######-', '+#######-', '.........', '+#######-', '.........'],
  lucchetto: ['..####...', '.#....#..', '.#....#..', '########.', '###..###.', '###..###.', '########.', '########.', '.........'],
};
SHAPES.rivincita = SHAPES.finale; SHAPES.rivale = SHAPES.chiave;
export const GRADE_COLORS = ['', '#5a9cff', '#ffd23e', '#e4f0ff'];

const tint = (hex, k) => { const n = parseInt(hex.slice(1), 16), t = k > 0 ? 255 : 0, a = Math.abs(k); return `rgb(${[16, 8, 0].map((s) => Math.round(((n >> s) & 255) + (t - ((n >> s) & 255)) * a)).join(',')})`; };
const cache = new Map();
/** Disegna il simbolo con l'angolo in (x, y). `on`: preso, a colori pieni; `todo`: da prendere, chiaro e senza colore; altrimenti in grigio scuro. */
export function prizeIcon(ctx, kind, x, y, { color = C.yellow, on = true, todo = false } = {}) {
  const key = `${kind}|${color}|${on}|${todo}`;
  if (!cache.has(key)) {
    const c = document.createElement('canvas'), g = c.getContext('2d'), rows = SHAPES[kind] ?? SHAPES.trofeo, at = (i, j) => rows[j]?.[i] !== undefined && rows[j][i] !== '.';
    c.width = c.height = 11;
    const base = on ? color : todo ? '#c3b8ee' : '#5a5278', paint = { '#': base, '+': tint(base, on ? 0.45 : 0.18), '-': tint(base, -0.28) };
    for (let j = -1; j <= 9; j++) for (let i = -1; i <= 9; i++) {
      if (at(i, j)) g.fillStyle = paint[rows[j][i]];
      else if (at(i - 1, j) || at(i + 1, j) || at(i, j - 1) || at(i, j + 1)) g.fillStyle = C.ink;
      else continue;
      g.fillRect(i + 1, j + 1, 1, 1);
    }
    cache.set(key, c);
  }
  ctx.drawImage(cache.get(key), Math.round(x) - 1, Math.round(y) - 1);
}
/** Quante reliquie si hanno di ogni grado, una clessidra per colore: zaffiro, oro, platino. Quelle che mancano sono spente. */
export function drawGrades(ctx, art, grades, x, y, step = 28) {
  grades.forEach((n, i) => {
    prizeIcon(ctx, 'reliquia', x + i * step, y, { color: GRADE_COLORS[i + 1], on: n > 0 });
    art.text(ctx, `${n}`, x + i * step + 12, y + 1, { color: n ? GRADE_COLORS[i + 1] : C.lilac, shadow: null, font: 'small' });
  });
}
/** Simbolo di una prova secondo la guida: il colore dice che cosa si è preso. */
export const eventIcon = (ctx, e, x, y) => prizeIcon(ctx, e.kind, x, y, { color: e.kind === 'reliquia' && e.done ? GRADE_COLORS[e.done] : e.color, on: !!e.done, todo: e.open && !e.done });

const signs = new Map();
/** Segno dello stato (client/art/signs.js) centrato in (cx, cy): nuovo 11 pixel (9 con `small`), chiuso 7, gli altri 9. `hop`: di quanto è saltato su ciò che è nuovo. */
export function stateSign(ctx, state, cx, cy, { small = false, hop = 0 } = {}) {
  const key = `${state}|${small}`;
  if (!signs.has(key)) {
    const { rows, ink } = signOf(state, small), c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = rows[0].length; c.height = rows.length;
    rows.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '.') { g.fillStyle = ink[ch]; g.fillRect(i, j, 1, 1); } }));
    signs.set(key, c);
  }
  const c = signs.get(key);
  ctx.drawImage(c, Math.round(cx) - (c.width >> 1), Math.round(cy) - (c.height >> 1) - (state === 'todo' ? hop : 0));
}
/** Il saltello di ciò che è nuovo, in pixel: fermo con «Meno scosse e lampi». */
export const hopOf = (time, calm, high = 2) => (calm ? 0 : Math.round(Math.abs(Math.sin(time * 4.5)) * high));
