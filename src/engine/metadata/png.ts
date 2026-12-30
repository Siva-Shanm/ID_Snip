type Bytes = Uint8Array<ArrayBuffer>;
export interface PngInfo { width: number; height: number; dpi?: number; chunks: string[] }

export function readPng(b: Uint8Array): PngInfo {
  const d = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (b.length < 33 || d.getUint32(0) !== 0x89504e47) throw new Error('not-png');
  const info: PngInfo = { width: d.getUint32(16), height: d.getUint32(20), chunks: [] };
  for (let o = 8; o + 12 <= b.length;) {
    const type = String.fromCharCode(...b.subarray(o + 4, o + 8));
    info.chunks.push(type);
    if (type === 'pHYs' && b[o + 16] === 1) info.dpi = Math.round(d.getUint32(o + 8) * 0.0254);
    o += 12 + d.getUint32(o);
  }
  return info;
}

function crc32(b: Uint8Array): number {
  let c = ~0;
  for (const v of b) { c ^= v; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; }
  return ~c >>> 0;
}

/** Inserts a pHYs chunk straight after IHDR. Expects a file without one, as our encoder writes. */
export function setPngDpi(b: Bytes, dpi: number): Bytes {
  const chunk = new Uint8Array(21), d = new DataView(chunk.buffer), perMetre = Math.round(dpi / 0.0254);
  d.setUint32(0, 9);
  chunk.set([0x70, 0x48, 0x59, 0x73], 4);
  d.setUint32(8, perMetre); d.setUint32(12, perMetre); chunk[16] = 1;
  d.setUint32(17, crc32(chunk.subarray(4, 17)));
  const out = new Uint8Array(b.length + 21);
  out.set(b.subarray(0, 33)); out.set(chunk, 33); out.set(b.subarray(33), 54);
  return out;
}
