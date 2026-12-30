// `http` e `https` sulla stessa porta: il primo byte dice quale dei due è. I telefoni danno i sensori di movimento solo a una pagina sicura, e per un
// indirizzo di rete locale nessun ente rilascia certificati: ce lo facciamo qui, e il browser avvisa una volta. Contratto: docs/CONTRATTI.md, sezione 19.
import { X509Certificate, createPrivateKey, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { isIPv4 } from 'node:net';
import { hostname } from 'node:os';
import { join } from 'node:path';
import tls from 'node:tls';
import { WORK } from './update/source.js';

const DAY = 86400000, LIFE = 800, SPARE = 30;   // giorni: oltre 825 Safari lo rifiuta; quando ne mancano pochi se ne fa uno nuovo
const KNOWN_MAX = 16;                           // indirizzi che un certificato ricorda
const HELLO_MS = 10000, TLS_BYTE = 22;

// --- Il certificato, in DER ------------------------------------------------------------------------------------------
const tlv = (tag, ...parts) => {
  const body = Buffer.concat(parts.map((p) => Buffer.from(p))), n = body.length;
  return Buffer.concat([Buffer.from(n < 128 ? [tag, n] : n < 256 ? [tag, 0x81, n] : [tag, 0x82, n >> 8, n & 255]), body]);
};
const seq = (...p) => tlv(0x30, ...p), oid = (hex) => tlv(0x06, Buffer.from(hex, 'hex'));
const time = (ms) => tlv(0x17, Buffer.from(`${new Date(ms).toISOString().replace(/[-:T]/g, '').slice(2, 14)}Z`));
const SIGNED = seq(oid('2a8648ce3d040302'));                       // ecdsa-with-SHA256
const extension = (id, value) => seq(oid(id), tlv(0x04, value));

/** → testo PEM con chiave e certificato, valido per questo computer e per gli indirizzi `ips`. */
export function makeCert({ name = 'Turbo Kart', ips = [], now = Date.now() } = {}) {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const who = seq(tlv(0x31, seq(oid('550403'), tlv(0x0c, Buffer.from(name))))), own = hostname().replace(/[^\w.-]/g, '');
  const names = [...new Set(['localhost', own].filter(Boolean))].map((n) => tlv(0x82, Buffer.from(n)));
  const addresses = [...new Set(['127.0.0.1', ...ips.filter(isIPv4)])].map((ip) => tlv(0x87, Buffer.from(ip.split('.').map(Number))));
  const serial = randomBytes(16); serial[0] = (serial[0] & 0x7f) | 0x40;   // positivo e senza zeri davanti
  const body = seq(
    tlv(0xa0, tlv(0x02, [2])), tlv(0x02, serial), SIGNED, who, seq(time(now - DAY), time(now + LIFE * DAY)), who,
    publicKey.export({ type: 'spki', format: 'der' }),
    tlv(0xa3, seq(extension('551d13', seq()), extension('551d25', seq(oid('2b06010505070301'))), extension('551d11', seq(...names, ...addresses)))),
  );
  const der = seq(body, SIGNED, tlv(0x03, [0], sign('sha256', body, privateKey)));
  return `${privateKey.export({ type: 'pkcs8', format: 'pem' })}-----BEGIN CERTIFICATE-----\n${der.toString('base64').match(/.{1,64}/g).join('\n')}\n-----END CERTIFICATE-----\n`;
}

/**
 * Quello di questa copia del gioco: sempre lo stesso, così chi l'ha accettato non rivede l'avviso a ogni avvio. Su una rete nuova se ne fa uno che
 * vale anche per gli indirizzi di prima: tornando alla rete vecchia non cambia più.
 */
export function ownCert(root, { name, ips, now = Date.now() } = {}) {
  const folder = join(root, WORK), file = join(folder, 'https.pem'), here = (ips ?? []).filter(isIPv4);
  let before = [];
  try {
    const pem = readFileSync(file, 'utf8'), cert = new X509Certificate(pem);
    before = [...(cert.subjectAltName ?? '').matchAll(/IP Address:([\d.]+)/g)].map((m) => m[1]);
    if (cert.checkPrivateKey(createPrivateKey(pem)) && new Date(cert.validTo) - now > SPARE * DAY && here.every((ip) => before.includes(ip))) return pem;
  } catch { /* non c'è, o è rovinato */ }
  const pem = makeCert({ name, ips: [...new Set([...here, ...before])].slice(0, KNOWN_MAX), now });
  try { mkdirSync(folder, { recursive: true }); writeFileSync(file, pem, { mode: 0o600 }); } catch { /* cartella in sola lettura: vale finché il gioco è acceso */ }
  return pem;
}

/** Davanti a un server http: un collegamento cifrato si decifra e poi segue la strada degli altri, con gli stessi limiti. */
export function addSecure(server, pem) {
  const [plain] = server.listeners('connection');                  // ciò che http fa con ogni collegamento
  const secure = tls.createServer({ key: pem, cert: pem, handshakeTimeout: HELLO_MS, minVersion: 'TLSv1.2' }, (socket) => plain.call(server, socket));
  secure.on('tlsClientError', (_, socket) => socket.destroy());    // il browser chiude così quando mostra l'avviso
  server.off('connection', plain);
  server.on('connection', (socket) => {
    const drop = () => socket.destroy();
    socket.setTimeout(HELLO_MS, drop);
    socket.on('error', drop);
    socket.once('data', (first) => {
      socket.pause(); socket.setTimeout(0); socket.off('timeout', drop); socket.off('error', drop);
      socket.unshift(first);
      if (first[0] === TLS_BYTE) secure.emit('connection', socket);
      else { plain.call(server, socket); socket.resume(); }
    });
  });
}
