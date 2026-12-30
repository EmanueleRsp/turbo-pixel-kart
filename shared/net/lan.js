// Ciò che i giochi accesi sulla stessa rete si raccontano: lobby aperte, chi c'è, inviti. Arriva da altri computer, quindi si ricostruiscono solo
// campi noti. Contratto: docs/CONTRATTI.md, sezione 29.
import { MAX_KARTS } from '../constants.js';
import { cleanLook } from '../look.js';
import { DEFAULT_SETTINGS, LIMITS, cleanChar, cleanName, mergeSettings } from './protocol.js';

/** Dal gioco al suo server: chi c'è in rete e gli inviti (NET_PATH), e il passaggio verso la lobby di un altro computer (BRIDGE_PATH). */
export const NET_PATH = '/rete', BRIDGE_PATH = '/ponte', LAN_API = '/api/lan';
export const ACCESS = Object.freeze(['aperta', 'richiesta', 'invito']);
export const DOING = Object.freeze(['menu', 'lobby', 'gara']);
export const INVITE_MS = 5 * 60000, ASK_MS = 60000, ASK_RACE_MS = 5 * 60000;
export const LOBBY_NAME = 16;
/** Il nome con cui nasce un account, finché chi gioca non ne sceglie uno. */
export const isPlainName = (name) => /^Giocatore \d+$/.test(name);
export const sameName = (a, b) => a.toLowerCase() === b.toLowerCase();
/** La porta su cui i giochi si annunciano: la stessa per tutti, qualunque sia quella del gioco. */
export const LAN_PORT = 42425;

const count = (v, max) => (Number.isInteger(v) && v >= 0 ? Math.min(v, max) : 0);
export const cleanAccess = (v, def = 'aperta') => (ACCESS.includes(v) ? v : def);
export const cleanId = (v) => (typeof v === 'string' && /^[0-9a-f]{8}$/.test(v) ? v : '');
export const cleanPid = (v) => (typeof v === 'string' && /^[0-9a-f]{8}\.\d{1,6}$/.test(v) ? v : '');
export const cleanPass = (v) => (typeof v === 'string' && /^[0-9a-f]{16}$/.test(v) ? v : '');
/** Il nome di una lobby sempre aperta: i caratteri dei nomi dei piloti, ma un po' più lungo. */
export const cleanLobbyName = (v, max = LOBBY_NAME) => (typeof v === 'string' ? v.trim().split(/\s+/).map(cleanName).filter(Boolean).join(' ').slice(0, max).trim() : '');
/** Il nome intero di una lobby, col numero se era già usato. */
export const cleanLabel = (v) => cleanLobbyName(v, 28);

const face = (v) => ({ name: cleanName(v?.name), char: cleanChar(v?.char), ...cleanLook(v) });
/** Una lobby come la si legge nell'elenco; null se non c'è niente da mostrare. */
export function cleanCard(v) {
  if (v === null || typeof v !== 'object') return null;
  const set = mergeSettings(DEFAULT_SETTINGS, v.set), total = count(v.total, 9);
  return {
    ...face(v), label: cleanLabel(v.label), access: cleanAccess(v.access), busy: v.busy === true, players: count(v.players, MAX_KARTS), full: v.full === true,
    round: Math.min(count(v.round, 9), total), total, set: { mode: set.mode, track: set.track, arena: set.arena, cup: set.cup, cc: set.cc, mirror: set.mirror },
  };
}
export const cleanPerson = (v) => ({ ...face(v), doing: DOING.includes(v?.doing) ? v.doing : 'menu', at: cleanId(v?.at) });
export const cleanFace = face;
/** Ciò che un altro gioco risponde a `GET /api/lan`; null se non è una risposta sensata. */
export function cleanPeer(v, id) {
  if (v === null || typeof v !== 'object' || v.id !== id) return null;
  const people = (Array.isArray(v.people) ? v.people : []).slice(0, LIMITS.clients + 8).flatMap((p) => (cleanPid(p?.pid).startsWith(`${id}.`) && cleanName(p.name) ? [{ pid: p.pid, ...cleanPerson(p) }] : []));
  return { room: cleanCard(v.room), people, door: typeof v.door === 'string' ? v.door.slice(0, 80) : '' };
}
