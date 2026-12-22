// Un collegamento: limiti di frequenza e dimensione, messaggi incomprensibili, battito e latenza.
import { BIN, LIMITS, CLOSE, parseMessage, decodeInputs } from '../shared/net/protocol.js';
import { ByteWriter } from '../shared/net/bytes.js';

const HELLO_MS = 6000;
const DEAD_MS = 9000;               // senza risposta al battito il collegamento è morto
const MAX_BUFFER = 4 * 1024 * 1024; // un client che non legge non deve riempire la memoria

export class Connection {
  constructor(ws, room, { now = () => performance.now() } = {}) {
    this.ws = ws; this.room = room; this.now = now;
    this.member = null; this.ping = 0; this.lastPong = now();
    this.tokens = LIMITS.burst; this.refill = now(); this.strikes = 0; this.closed = false;
    this.helloTimer = setTimeout(() => { if (!this.member) this.close(CLOSE.ABUSE); }, HELLO_MS);
    ws.on('message', (data, binary) => this.onMessage(data, binary));
    // Anche i battiti nativi contano nella quota: una raffica costa quanto una di messaggi.
    ws.on('ping', () => { if (!this.closed && !this.allowed()) this.close(CLOSE.ABUSE); });
    ws.on('pong', (data) => { if (this.closed) return; if (this.allowed()) this.onPong(data); else this.close(CLOSE.ABUSE); });
    ws.on('close', () => this.onClose());
    ws.on('error', () => {}); // seguirà sempre 'close'
  }

  text(s) { if (this.ws.readyState === 1) this.ws.send(s); }
  json(o) { this.text(JSON.stringify(o)); }
  send(bytes) { if (this.ws.readyState === 1) this.ws.send(bytes); }
  buffered() { return this.ws.bufferedAmount; }
  close(code) {
    if (this.closed) return;
    this.closed = true;
    clearTimeout(this.helloTimer);
    this.ws.close(code);
    // Chi non risponde alla chiusura non deve restare appeso.
    setTimeout(() => this.ws.terminate(), 2000).unref();
  }

  allowed() {
    const t = this.now();
    this.tokens = Math.min(LIMITS.burst, this.tokens + (t - this.refill) / 1000 * LIMITS.rate);
    this.refill = t;
    if (this.tokens < 1) return false;
    this.tokens--;
    return true;
  }
  strike() { if (++this.strikes > LIMITS.strikes) this.close(CLOSE.ABUSE); }

  onMessage(data, binary) {
    if (this.closed) return;
    if (!this.allowed()) { this.close(CLOSE.ABUSE); return; }
    if (binary) {
      if (data.length > LIMITS.binary || !data.length) return this.strike();
      if (data[0] === BIN.PING) {
        const w = new ByteWriter(16);
        w.u8(BIN.PONG); w.bytes(data.subarray(1, 9));
        return this.send(w.done());
      }
      const packet = this.member && decodeInputs(data);
      if (!packet) return this.strike();
      return this.room.input(this.member, packet);
    }
    const msg = data.length <= LIMITS.json ? parseMessage(data.toString('utf8')) : null;
    if (!msg) return this.strike();
    if (!this.member) {
      if (msg.t !== 'hello') return this.strike();
      clearTimeout(this.helloTimer);
      this.member = this.room.join(this, msg);
      return undefined;
    }
    if (msg.t === 'hello' || !this.room.handle(this.member, msg)) this.strike();
    return undefined;
  }

  beat() {
    if (this.now() - this.lastPong > DEAD_MS || this.ws.bufferedAmount > MAX_BUFFER) { this.ws.terminate(); return; }
    const b = Buffer.alloc(8);
    b.writeDoubleLE(this.now());
    if (this.ws.readyState === 1) this.ws.ping(b);
  }
  onPong(data) {
    const t = this.now();
    this.lastPong = t;
    if (data.length !== 8) return;
    const rtt = t - data.readDoubleLE(0);
    if (rtt >= 0 && rtt < 60000) this.ping = this.ping ? this.ping * 0.7 + rtt * 0.3 : rtt;
  }
  onClose() {
    this.closed = true;
    clearTimeout(this.helloTimer);
    if (this.member) this.room.drop(this.member, this);
    this.member = null;
  }
}
