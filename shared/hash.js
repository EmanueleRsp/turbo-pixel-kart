// Impronta di un testo: serve a riconoscere, non a proteggere.

/** 53 bit in base 36. La lettera davanti la tiene una chiave di testo: un numero puro cambierebbe posto dentro un oggetto. */
export function hashCode(text) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return `k${(4294967296 * (2097151 & b) + (a >>> 0)).toString(36)}`;
}
