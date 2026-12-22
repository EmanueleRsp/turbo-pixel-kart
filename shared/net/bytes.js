// Scrittura e lettura di byte per i messaggi di rete. Interi a lunghezza variabile: i delta piccoli pesano un byte.
const utf8enc = new TextEncoder();
const utf8dec = new TextDecoder('utf-8', { fatal: false });

export class ByteWriter {
  constructor(size = 1024) { this.buf = new Uint8Array(size); this.view = new DataView(this.buf.buffer); this.n = 0; }

  room(k) {
    if (this.n + k <= this.buf.length) return;
    const b = new Uint8Array(Math.max(this.buf.length * 2, this.n + k));
    b.set(this.buf.subarray(0, this.n));
    this.buf = b;
    this.view = new DataView(b.buffer);
  }
  reset() { this.n = 0; return this; }
  u8(v) { this.room(1); this.buf[this.n++] = v; }
  /** Intero senza segno, fino a 2^53 (divisioni e non shift: gli shift si fermano a 32 bit). */
  varu(v) {
    this.room(8);
    while (v > 127) { this.buf[this.n++] = (v % 128) | 128; v = Math.floor(v / 128); }
    this.buf[this.n++] = v;
  }
  vari(v) { this.varu(v < 0 ? -2 * v - 1 : 2 * v); }
  f32(v) { this.room(4); this.view.setFloat32(this.n, v, true); this.n += 4; }
  bytes(b) { this.room(b.length); this.buf.set(b, this.n); this.n += b.length; }
  str(s) { const b = utf8enc.encode(s); this.varu(b.length); this.bytes(b); }
  /** Copia dei byte scritti. */
  done() { return this.buf.slice(0, this.n); }
}

/** Ogni lettura oltre la fine lancia RangeError: chi riceve dati non fidati la intercetta una volta sola. */
export class ByteReader {
  constructor(bytes) {
    this.buf = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    this.view = new DataView(this.buf.buffer, this.buf.byteOffset, this.buf.byteLength);
    this.n = 0;
  }
  get left() { return this.buf.length - this.n; }
  need(k) { if (this.n + k > this.buf.length) throw new RangeError('messaggio troncato'); }
  u8() { this.need(1); return this.buf[this.n++]; }
  varu() {
    let v = 0, m = 1;
    for (let i = 0; i < 8; i++) {
      const b = this.u8();
      v += (b & 127) * m;
      if (b < 128) return v;
      m *= 128;
    }
    throw new RangeError('intero troppo lungo');
  }
  vari() { const u = this.varu(); return u % 2 ? -(u + 1) / 2 : u / 2; }
  f32() { this.need(4); const v = this.view.getFloat32(this.n, true); this.n += 4; return v; }
  bytes(k) { this.need(k); const b = this.buf.subarray(this.n, this.n + k); this.n += k; return b; }
  str() { return utf8dec.decode(this.bytes(this.varu())); }
}
