// L'indirizzo di un collega, come lo si scrive a mano o lo si incolla dal browser.
import { PORT } from '../constants.js';

const NAME = /^(?=.{1,63}(\.local)?$)[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.local)?$/;

/**
 * «192.168.1.7», «192.168.1.7:4242», «http://pc-sala:4242/» → {host, port}, o null. Si accettano solo indirizzi IPv4 e nomi di computer
 * della rete: sono gli unici che un server del gioco riconosce come propri.
 */
export function parseAddress(text, port = PORT) {
  if (typeof text !== 'string' || text.length > 200) return null;
  const m = /^(?:https?:\/\/)?([a-z0-9.-]+)(?::(\d{1,5}))?\/?$/.exec(text.trim().toLowerCase());
  if (!m) return null;
  const host = m[1], n = m[2] === undefined ? port : Number(m[2]);
  if (n < 1 || n > 65535) return null;
  if (/^[\d.]+$/.test(host)) {
    const parts = host.split('.');
    if (parts.length !== 4 || parts.some((p) => !/^(0|[1-9]\d{0,2})$/.test(p) || Number(p) > 255) || parts[0] === '0') return null;
  } else if (!NAME.test(host)) return null;
  return { host, port: n };
}
export const addressText = ({ host, port }) => `${host}:${port}`;
