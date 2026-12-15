// Stable identifiers shared by the offline pipeline (Node) and the browser. Pure, synchronous, no dependencies.
// cyrb53: 53-bit string hash (public domain, bryc). ~20k positions => collision odds around 1e-8; the pipeline also asserts uniqueness.
export function cyrb53(str, seed = 0) {
  let h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return 4294967296 * (2097151 & h2) + (h1 >>> 0)
}
const b36 = n => n.toString(36).padStart(11, '0')
// Position key = first four FEN fields (placement, side, castling, en-passant square only when a capture is legal).
export const fenKeyOf = fen => fen.split(' ').slice(0, 4).join(' ')
export const posId = fen => 'p' + b36(cyrb53(fenKeyOf(fen)))
export const lineId = sans => 'l' + b36(cyrb53(sans.join(' ')))
