type Bytes = Uint8Array<ArrayBuffer>;
export interface JpegInfo {
  width: number; height: number; dpi?: number;
  /** APP and comment segments other than JFIF: EXIF, XMP, ICC, thumbnails and so on. */
  extras: string[];
}

/** Reads the header segments without decoding. Throws if this isn't a JPEG. */
export function readJpeg(b: Uint8Array): JpegInfo {
  if (b[0] !== 0xff || b[1] !== 0xd8) throw new Error('not-jpeg');
  const d = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const info: JpegInfo = { width: 0, height: 0, extras: [] };
  for (let o = 2; o + 4 <= b.length && b[o] === 0xff;) {
    const m = b[o + 1]!;
    if (m === 0xff) { o++; continue; }
    if (m === 0xda) break;
    const name = String.fromCharCode(...b.subarray(o + 4, o + 8));
    if (m === 0xe0 && name === 'JFIF') { if (b[o + 11] === 1) info.dpi = d.getUint16(o + 12); }
    else if ((m >= 0xe0 && m <= 0xef) || m === 0xfe) info.extras.push(`${m.toString(16)}:${name}`);
    else if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
      info.height = d.getUint16(o + 5); info.width = d.getUint16(o + 7);
    }
    o += 2 + d.getUint16(o + 2);
  }
  return info;
}

/** Writes the DPI into the JFIF header, adding the header if it's missing. */
export function setJpegDpi(b: Bytes, dpi: number): Bytes {
  const value = Math.round(dpi), hi = value >> 8, lo = value & 255;
  if (b[2] === 0xff && b[3] === 0xe0 && b[6] === 0x4a && b[7] === 0x46) {
    const out = b.slice();
    out.set([1, hi, lo, hi, lo], 13);
    return out;
  }
  const out = new Uint8Array(b.length + 18);
  out.set([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 1, hi, lo, hi, lo, 0, 0]);
  out.set(b.subarray(2), 20);
  return out;
}
