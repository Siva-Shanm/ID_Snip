import { join, pngChunk } from './clean';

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

/** Inserts a pHYs chunk straight after IHDR. Expects a file without one, as our encoder writes. */
export function setPngDpi(b: Bytes, dpi: number): Bytes {
  const data = new Uint8Array(9), d = new DataView(data.buffer), perMetre = Math.round(dpi / 0.0254);
  d.setUint32(0, perMetre); d.setUint32(4, perMetre); data[8] = 1;
  return join([b.subarray(0, 33), pngChunk('pHYs', data), b.subarray(33)]);
}
