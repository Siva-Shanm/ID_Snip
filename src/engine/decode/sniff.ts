export type SniffedType = 'jpeg' | 'png' | 'webp' | 'heic' | 'unsupported';
const HEIF_BRANDS = new Set(['heic', 'heix', 'heim', 'heis', 'hevc', 'hevx', 'hevm', 'hevs', 'mif1', 'msf1']);

/** Type from the bytes, never from the file name. */
export function sniff(b: Uint8Array): { type: SniffedType; animated: boolean } {
  const text = (o: number, n = 4) => String.fromCharCode(...b.subarray(o, o + n));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { type: 'jpeg', animated: false };
  if (b[0] === 0x89 && text(1, 3) === 'PNG') {
    // acTL has to come before the first IDAT.
    const d = new DataView(b.buffer, b.byteOffset, b.byteLength);
    for (let o = 8; o + 8 <= b.length && text(o + 4) !== 'IDAT'; o += 12 + d.getUint32(o))
      if (text(o + 4) === 'acTL') return { type: 'png', animated: true };
    return { type: 'png', animated: false };
  }
  if (text(0) === 'RIFF' && text(8) === 'WEBP') return { type: 'webp', animated: text(12) === 'VP8X' && !!(b[20]! & 2) };
  if (text(4) === 'ftyp') {
    const size = Math.min(b.length, new DataView(b.buffer, b.byteOffset, b.byteLength).getUint32(0));
    const brands = [text(8)];
    for (let o = 16; o + 4 <= size; o += 4) brands.push(text(o));
    if (!brands.includes('avif') && brands.some((x) => HEIF_BRANDS.has(x))) return { type: 'heic', animated: false };
  }
  return { type: 'unsupported', animated: false };
}
