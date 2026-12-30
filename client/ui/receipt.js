// La ricevuta in fondo ai risultati: una riga con ciò che ogni persona di questo schermo ha appena guadagnato. Legge i premi
// già calcolati da rewards.js e non rifà conti. Il trofeo di coppa e le sue monete no: quelli li racconta il podio, che viene dopo.
import { CHARACTERS, KARTS, MEDALS, TRACKS } from '/shared/constants.js';
import { titleName } from '/shared/progress/feats.js';
import { C, W, chip, fitText } from './kit.js';
import { PLAYER_COLORS } from '../game/setup.js';
import { giroWords } from '../game/own.js';
import { COINS_OWN } from './coins-own.js';

const PAGE = 2.6;         // secondi per ogni premio, quando sono più d'uno
const trackName = (id) => TRACKS.find((t) => t.id === id)?.name || id;
const nameOf = (id) => CHARACTERS.find((c) => c.id === id)?.name || id;

/** La frase di una casella shiny appena presa. `lit`: il pilota è già stato acceso dalla festa. */
export const shinyWords = (i) => (i.lit ? `Adesso ${nameOf(i.char)} è shiny! Dalla prossima gara si vede` : i.n >= i.total ? `Adesso ${nameOf(i.char)} è shiny! Attivalo nel Garage` : `Casella shiny di ${nameOf(i.char)}: ${i.n} su ${i.total}`);

const MEDAL_OF = MEDALS.map((m) => (/^[aeiou]/.test(m) ? `d'${m}` : `di ${m}`));
/** Come si dice un premio, dal testo intero al più corto: in compagnia si mostra il primo che ci sta. Un tipo nuovo aggiunge qui la sua voce; chi manca non si mostra. */
const WORDS = {
  medaglia: (i) => (i.n === i.total ? [`Hai battuto il maestro su ${trackName(i.id)}!`, 'Maestro battuto!'] : [`Medaglia ${MEDAL_OF[i.n - 1]} su ${trackName(i.id)}`, `Medaglia ${MEDAL_OF[i.n - 1]}`]),
  impresa: (i) => [`Obiettivo raggiunto: il titolo «${titleName(i.id)}» è tuo`, `Obiettivo raggiunto: ${titleName(i.id)}`, titleName(i.id)],
  ...giroWords,
  kart: (i) => [`Hai vinto un kart nuovo: ${KARTS.find((k) => k.id === i.id)?.name || i.id}!`, 'Kart nuovo!'],
  shiny: (i) => [shinyWords(i), i.n >= i.total ? `Adesso ${nameOf(i.char)} è shiny!` : `Shiny di ${nameOf(i.char)}: ${i.n} su ${i.total}`, i.n >= i.total ? 'Shiny!' : `Shiny ${i.n} su ${i.total}`],
};

/** Da dove vengono le monete di un premio. Un tipo che nessuno ha nominato conta lo stesso, e si legge «di premio». */
const PAID = { coppa: 'per la coppa', ...COINS_OWN };

/** Le monete del trofeo di coppa appena vinto {n, total}, o undefined: le dice il podio. */
export const cupPay = (items) => {
  const cup = items.find((i) => i.kind === 'coppa');
  return cup && items.find((i) => i.kind === 'monete' && i.id === `coppa:${cup.id}`);
};

/** Tutte le monete entrate con questa gara, in una voce sola: quante, da dove vengono e quante ce ne sono adesso. */
function coinLine(items) {
  const told = cupPay(items), got = items.filter((i) => i.kind === 'monete' && i !== told), once = {};
  if (!got.length) return null;
  const pay = got.find((i) => i.id === 'gara'), sum = got.reduce((n, i) => n + i.n, 0);
  for (const i of got) if (i !== pay) { const why = PAID[i.id.split(':')[0]] ?? 'di premio'; once[why] = (once[why] || 0) + i.n; }
  const prizes = Object.entries(once).map(([why, n]) => `${n} ${why}`);
  const parts = [pay?.picked ? `${pay.picked} ${pay.picked === 1 ? 'raccolta' : 'raccolte'}` : '', pay?.place ? `${pay.place} per il posto` : '', ...prizes].filter(Boolean);
  // `total` di ogni voce è il portamonete dopo averla incassata: l'ultima ha dentro anche il trofeo, che qui non si è ancora detto.
  const total = items.findLast((i) => i.kind === 'monete').total - (told?.n ?? 0);
  return { coins: sum, text: parts.join(', '), half: prizes.length && parts.length > 1 ? `di cui ${prizes.join(', ')}` : undefined, short: '', total };
}

/** Le voci da mostrare per una persona: prima le monete, poi il resto. */
export function receiptOf(items, guest = false) {
  // Un ospite non ha un portamonete: dirgli una cifra vorrebbe dire promettergliela.
  if (guest) return items.length ? [{ coins: 0, text: 'Giochi da ospite: non guadagni monete', short: 'Ospite' }] : [];
  const coins = coinLine(items), out = coins ? [coins] : [];
  for (const i of items) {
    if (i.kind === 'titolo' && items.some((o) => o.kind === 'impresa' && o.id === i.id)) continue;   // lo dice già l'obiettivo, come per gli altri
    const said = WORDS[i.kind]?.(i);
    if (said) out.push({ coins: 0, text: said[0], half: said.at(-2), short: said.at(-1) });
  }
  return out;
}

/** Il testo più lungo di una voce che ci sta tutto; se non ce n'è, il più corto. */
export const receiptText = ({ text, half = text, short }, fits) => [text, half].find(fits) ?? short;

/** `rewards`: [{account, seat, items}]; `y`: riga in cui sta; `t`: secondi da quando si è aperta la tabella. */
export function drawReceipt(ctx, art, rewards, y, t) {
  const people = rewards.map((r) => ({ ...r, lines: receiptOf(r.items, !r.account) })).filter((r) => r.lines.length).sort((a, b) => a.seat - b.seat);
  const many = rewards.length > 1;
  if (!people.length) return;
  const small = { shadow: null, font: 'small' }, w = many ? Math.floor((W - 16) / people.length) - 6 : 0;
  people.forEach((p, i) => {
    const line = p.lines[Math.floor(t / PAGE) % p.lines.length], plus = line.coins ? `+${line.coins}` : '';
    const sum = !many && line.coins ? `Monete: ${line.total}` : '';
    const len = (s, gap) => (s ? Math.ceil(art.measure(s, { font: 'small' })) + gap : 0);
    const tag = many ? 20 : 0, room = w - tag - 12 - (plus ? 15 + len(plus, 8) : 0);
    const text = many ? receiptText(line, (s) => len(s, 0) <= room) : line.text, width = many ? w : 16 + tag + (plus ? 16 : 0) + len(plus, 8) + len(text, 0) + len(sum, 16);
    let x = many ? 8 + i * (w + 6) + 3 : Math.round((W - width) / 2);
    const color = many ? PLAYER_COLORS[Math.max(0, p.seat)] : C.yellow;
    chip(ctx, x - 1, y - 1, width + 2, 16, color, 3); chip(ctx, x, y, width, 14, C.ink, 2);
    x += 8;
    if (many) { art.text(ctx, `G${p.seat + 1}`, x - 2, y + 3, { ...small, color }); x += tag; }
    if (plus) { ctx.drawImage(art.icon('moneta', 12), x, y + 1, 12, 12); x += 15; art.text(ctx, plus, x, y + 3, { ...small, color: C.yellow }); x += len(plus, 8); }
    if (text) { art.text(ctx, many ? fitText(art, text, room, { font: 'small' }) : text, x, y + 3, { ...small, color: C.cream }); x += len(text, 16); }
    if (sum) art.text(ctx, sum, x, y + 3, { ...small, color: C.lilac });
  });
}
