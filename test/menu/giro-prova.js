// Regole di prova del Grande Giro per le terre: seguono la tabella delle aperture del contratto (docs/CONTRATTI.md, sezione 22).
import { nomeDi, BOSS } from '../own.js';
import { CUPS, GEMS, LANDS, TOKENS } from '../../shared/constants.js';
const [B1, B2, B3, BF] = BOSS;

export const giroDiProva = (more = {}) => ({ v: 1, cc: 100, land: 'terracasa', at: null, trophies: {}, rivals: {}, relics: {}, tokens: {}, crystals: {}, gems: {}, final: 0, losses: {}, hinted: false, seen: [], ...more });
const NEED = [0, 0, 1, 2];
const cupOf = (l) => CUPS.find((c) => c.id === l.cup);
const names = { [B1]: nomeDi(B1), [B2]: nomeDi(B2), [B3]: nomeDi(B3) };
export const regoleDiProva = {
  keysOf: (g) => LANDS.filter((l) => g.rivals[l.rival]).length,
  percent: (g) => Math.floor(((Object.keys(g.trophies).length + Object.keys(g.rivals).length + Object.keys(g.relics).length + Object.keys(g.tokens).length + Object.keys(g.crystals).length + Object.keys(g.gems).length + g.final) / 48) * 100),
  isOpen(g, id) {
    const [kind, t] = id.split(':'), land = LANDS.find((l) => l.id === t || l.rival === t || cupOf(l).tracks.includes(t)), i = LANDS.indexOf(land);
    const won = land ? cupOf(land).tracks.filter((q) => g.trophies[q]).length : 0, on = i <= 0 || g.rivals[LANDS[i - 1].rival];
    const say = (open, why) => ({ open: !!open, why: open ? '' : why }), many = (n, one, more) => `${n === 1 ? 'Serve' : 'Servono'} ${n} ${n === 1 ? one : more}`;
    if (land && !on) return say(false, `Serve la chiave di ${names[LANDS[i - 1].rival]}`);
    if (kind === 'trofeo') { const n = NEED[cupOf(land).tracks.indexOf(t)]; return say(won >= n, many(n, 'trofeo di questo mondo', 'trofei di questo mondo')); }
    if (kind === 'rivale') return say(won === 4, 'Servono i 4 trofei di questo mondo');
    if (kind === 'gemma') { const q = GEMS.find((x) => x.id === t), n = t === 'viola' ? Object.keys(g.crystals).length : Object.keys(g.tokens).filter((k) => TOKENS[k] === t).length; return say(n >= q.need, `Gettoni di questo colore: ${n} di ${q.need}`); }
    if (kind === 'finale') return say(regoleDiProva.keysOf(g) === 3, `Chiavi: ${regoleDiProva.keysOf(g)} di 3`);
    if (kind === 'rivincita') return say(g.final >= 1 && Object.keys(g.relics).length === 12, 'Dopo il finale, con 12 reliquie');
    return say(g.rivals[land.rival], `Prima batti ${names[land.rival]}`);
  },
};
