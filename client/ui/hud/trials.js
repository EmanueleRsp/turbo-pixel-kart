// Le prove nel HUD: lettere raccolte, casse e cristalli che restano, cronometro che si ferma, righe del cartello finale.
import { LETTERS, TICK } from '/shared/constants.js';
import { relicClock } from '/shared/sim/rules/crates.js';
import { trialGifts, trialHazards, trialProps } from '../../render/trials.js';
import { C, chip, rect } from '../kit.js';
import { INK } from './lettering.js';

const small = (color, align = 'left') => ({ color, shadow: null, align, font: 'small' });
const PANEL = 'rgba(21,15,43,.86)', ICE = '#9fe8ff';

/** Quale prova si corre: 'letters' | 'crates' | 'crystals' | null. Senza lo stato della regola non c'è niente da mostrare. */
export const trialOn = (race) => (race?.rule && ['letters', 'crates', 'crystals'].find((r) => race.config.rules?.[r])) || null;

function crateIcon(ctx, x, y) {
  rect(ctx, x, y, 9, 9, INK); rect(ctx, x + 1, y + 1, 7, 7, '#c98a48');
  ctx.fillStyle = '#8a5428'; for (let i = 0; i < 7; i++) ctx.fillRect(x + 1 + i, y + 1 + i, 1, 1);
  rect(ctx, x + 1, y + 1, 7, 1, '#e6b070'); rect(ctx, x + 1, y + 7, 7, 1, '#8a5428');
}
function gemIcon(ctx, x, y) {
  [1, 2, 3, 4, 4, 3, 2, 1].forEach((w, j) => { ctx.fillStyle = INK; ctx.fillRect(x + 4 - w - 1, y + j, w * 2 + 1, 1); ctx.fillStyle = j < 4 ? '#e6c4ff' : '#b05cff'; ctx.fillRect(x + 5 - w, y + j, w * 2 - 1, 1); });
}

/** Il riquadro della prova, in fila dopo monete e giro. `x` è il primo posto libero; ritorna quello dopo. */
export function drawTrialChip(ctx, art, L, race, x) {
  const kind = trialOn(race), { y, h } = L.chips, ty = y + (h >> 1) - 4;
  if (!kind) return x;
  if (kind === 'letters') {
    chip(ctx, x, y, 38, h, PANEL, 2);
    LETTERS.forEach((ch, i) => {
      const got = race.rule.got[i];
      if (got) chip(ctx, x + 3 + i * 11, y + 1, 10, h - 2, C.yellow, 2);
      art.text(ctx, ch, x + 8 + i * 11, ty, small(got ? INK : '#7a6ba6', 'center'));
    });
    return x + 42;
  }
  const all = race.track[kind].length, gone = (kind === 'crates' ? race.rule.broken : race.rule.got).filter(Boolean).length, s = `${gone}/${all}`;
  const w = Math.ceil(art.measure(`${all}/${all}`, { font: 'small' })) + 23;
  chip(ctx, x, y, w, h, PANEL, 2);
  (kind === 'crates' ? crateIcon : gemIcon)(ctx, x + 5, ty);
  art.text(ctx, s, x + w - 5, ty, small(gone === all ? C.yellow : C.cream, 'right'));
  return x + w + 4;
}

/** Il cronometro della prova: {ticks} che sale fermandosi, {left} che scende, oppure null quando vale quello normale. */
export function trialClock(race, kart) {
  const kind = trialOn(race);
  if (kind === 'crystals') return { left: race.timeLeft || 0 };
  if (kind === 'crates') return { ticks: race.phase === 'countdown' ? 0 : relicClock(race, kart), stop: kart.finished ? 0 : race.rule.stop };
  return null;
}
/** Quanto resta fermo il cronometro, sotto al tempo. Ritorna lo spazio occupato. */
export function drawStop(ctx, art, x, y, stop) {
  if (!(stop > 0)) return 0;
  const s = `Fermo ${Math.ceil(stop / TICK)} s`, w = Math.ceil(art.measure(s, { font: 'small' })) + 12;
  chip(ctx, x - w, y, w, 12, ICE, 2);
  art.text(ctx, s, x - 6, y + 2, small(INK, 'right'));
  return 15;
}
export const STOPPED = ICE;

/** Lettere e cristalli che restano, sulla minimappa; i cristalli in aria hanno la punta in su. Sotto, le casse da evitare: quadretti le TNT, crocette le
 *  instabili; tonde le scatole, scure con la bomba e arancio col turbo. Le casse della reliquia sono troppe: coprirebbero la strada. */
export function drawTrialDots(ctx, map, x, y, race, track) {
  if (!['letters', 'crystals'].includes(trialOn(race))) return;
  const tiny = map.size < 50, at = (p) => { const [a, b] = map.at(p.x, p.y).map(Math.round); return [x + a, y + b]; };
  if (!tiny) for (const e of trialHazards(race)) {
    const [a, b] = at(e);
    if (e.type === 'cassa') { rect(ctx, a - 1, b - 1, 3, 3, INK); rect(ctx, a - 1, b - 1, 2, 2, '#1c8f84'); } else { rect(ctx, a - 1, b, 3, 1, '#c01238'); rect(ctx, a, b - 1, 1, 3, '#c01238'); }
  }
  if (!tiny) for (const g of trialGifts(race, track)) {
    if (g.back) continue;
    const [a, b] = at(g);
    rect(ctx, a - 1, b - 2, 3, 5, INK); rect(ctx, a - 2, b - 1, 5, 3, INK); rect(ctx, a - 1, b - 1, 3, 3, g.item === 'bomba' ? '#4a4a68' : '#ff7a1c'); rect(ctx, a, b - 1, 1, 1, '#ffffff');
  }
  for (const p of trialProps(race, track)) {
    const [a, b] = at(p), gem = p.sprite.startsWith('cristallo');
    if (tiny) { rect(ctx, a - 1, b - 1, 2, 2, p.z ? '#2f7fe0' : gem ? '#8a3be0' : '#e08a00'); continue; }   // nel quarto di schermo il contorno se li mangerebbe
    if (p.z) { [0, 1, 2, 3].forEach((w) => rect(ctx, a - w, b - 3 + w, w * 2 + 1, 2, INK)); [0, 1, 2].forEach((w) => rect(ctx, a - w, b - 2 + w, w * 2 + 1, 1, '#a8dcff')); continue; }
    rect(ctx, a - 1, b - 2, 3, 5, INK); rect(ctx, a - 2, b - 1, 5, 3, INK);
    rect(ctx, a - 1, b - 1, 3, 3, gem ? '#d79bff' : C.yellow);
  }
}

/** Cartello finale: → {won, title, lines} per le prove che non si misurano con la posizione, {lines} da aggiungere per le lettere. */
export function trialCard(race, kart, clock) {
  const kind = trialOn(race);
  if (kind === 'letters') return { lines: [['Lettere', LETTERS.filter((_, i) => race.rule.got[i]).join(' ') || 'Nessuna', race.rule.got.every(Boolean) ? C.green : '#ff8a7a']] };
  if (kind === 'crates') {
    const all = race.track.crates.length, n = race.rule.broken.filter(Boolean).length;
    return { won: true, title: 'TRAGUARDO!', lines: [['Tempo', clock(relicClock(race, kart))], ['Casse', `${n}/${all}`, n === all ? C.green : undefined]] };
  }
  if (kind === 'crystals') {
    const all = race.track.crystals.length, won = race.rule.left === 0;
    return { won, title: won ? 'TUTTI PRESI!' : 'TEMPO SCADUTO!', lines: [['Cristalli', `${all - race.rule.left}/${all}`], ...(won ? [['Tempo rimasto', clock(race.timeLeft)]] : [])] };
  }
  return null;
}
