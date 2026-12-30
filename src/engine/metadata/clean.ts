import type { SniffedType } from '../decode/sniff';
import { orientationTiff, readOrientation } from './tiff';

type Bytes = Uint8Array<ArrayBuffer>;
const ascii = (b: Uint8Array, o: number, n: number) => String.fromCharCode(...b.subarray(o, o + n));
const encode = (s: string) => new TextEncoder().encode(s);
export function join(parts: Uint8Array[]): Bytes {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

/**
 * Removes everything that isn't needed to show the picture, without touching the picture itself.
 * Colour profiles stay, and so does the orientation if the photo is stored sideways.
 */
export function cleanFile(type: SniffedType, b: Bytes): Bytes {
  if (type === 'jpeg') return cleanJpeg(b);
  if (type === 'png') return cleanPng(b);
  if (type === 'webp') return cleanWebp(b);
  throw new Error('cannot-clean');
}

export function cleanJpeg(b: Bytes): Bytes {
  const d = new DataView(b.buffer, b.byteOffset, b.byteLength), keep: Uint8Array[] = [];
  let o = 2, orientation = 1, jfif: Uint8Array | undefined;
  for (;;) {
    while (b[o] === 0xff && b[o + 1] === 0xff) o++;
    const m = b[o + 1]!;
    if (b[o] === 0xff && m === 0xd9) break; // whatever follows the end isn't part of this picture: motion clips, depth maps
    if (b[o] !== 0xff || o + 4 > b.length) throw new Error('bad-jpeg');
    const end = o + 2 + d.getUint16(o + 2), segment = b.subarray(o, end);
    if (m === 0xda) {
      // Compressed data runs to the next real marker. Progressive files have several of these.
      let e = end;
      while (e + 1 < b.length && !(b[e] === 0xff && b[e + 1] !== 0 && b[e + 1] !== 0xff && !(b[e + 1]! >= 0xd0 && b[e + 1]! <= 0xd7))) e++;
      if (e + 1 >= b.length) { keep.push(b.subarray(o)); break; } // no end marker, as some cameras write
      keep.push(b.subarray(o, e));
      o = e;
      continue;
    }
    const app = m >= 0xe0 && m <= 0xef;
    if (m === 0xe0 && ascii(b, o + 4, 4) === 'JFIF') { jfif = new Uint8Array([...b.subarray(o, o + 16), 0, 0]); jfif.set([0, 16], 2); } // without its thumbnail
    else if (m === 0xe1 && ascii(b, o + 4, 4) === 'Exif') orientation = readOrientation(b.subarray(o + 10, end));
    // Profiles and Adobe's colour marker change how the picture looks.
    else if ((!app && m !== 0xfe) || (m === 0xe2 && ascii(b, o + 4, 11) === 'ICC_PROFILE') || (m === 0xee && ascii(b, o + 4, 5) === 'Adobe')) keep.push(segment);
    o = end;
  }
  const head: Uint8Array[] = [new Uint8Array([0xff, 0xd8])];
  if (jfif) head.push(jfif);
  if (orientation !== 1) { const t = orientationTiff(orientation); head.push(new Uint8Array([0xff, 0xe1, 0, t.length + 8, ...encode('Exif\0\0'), ...t])); }
  return join([...head, ...keep, new Uint8Array([0xff, 0xd9])]);
}

const PNG_KEEP = new Set(['IHDR', 'PLTE', 'tRNS', 'IDAT', 'IEND', 'iCCP', 'sRGB', 'gAMA', 'cHRM', 'cICP', 'sBIT', 'bKGD', 'pHYs', 'acTL', 'fcTL', 'fdAT']);
export function cleanPng(b: Bytes): Bytes {
  const d = new DataView(b.buffer, b.byteOffset, b.byteLength), keep: Uint8Array[] = [b.subarray(0, 8)];
  for (let o = 8; o + 12 <= b.length;) {
    const type = ascii(b, o + 4, 4), end = o + 12 + d.getUint32(o);
    if (PNG_KEEP.has(type)) keep.push(b.subarray(o, end));
    else if (type === 'eXIf') { const v = readOrientation(b.subarray(o + 8, end - 4)); if (v !== 1) keep.push(pngChunk('eXIf', orientationTiff(v))); }
    if (type === 'IEND') break;
    o = end;
  }
  return join(keep);
}
export function crc32(b: Uint8Array): number {
  let c = ~0;
  for (const v of b) { c ^= v; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; }
  return ~c >>> 0;
}
export function pngChunk(type: string, data: Uint8Array): Bytes {
  const out = new Uint8Array(data.length + 12), d = new DataView(out.buffer);
  d.setUint32(0, data.length);
  out.set(encode(type), 4); out.set(data, 8);
  d.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

export function cleanWebp(b: Bytes): Bytes {
  const d = new DataView(b.buffer, b.byteOffset, b.byteLength), keep: Uint8Array[] = [];
  let flags: Uint8Array | undefined, orientation = 1;
  for (let o = 12; o + 8 <= b.length;) {
    const type = ascii(b, o, 4), size = d.getUint32(o + 4, true), end = Math.min(b.length, o + 8 + size + (size & 1));
    if (type === 'EXIF') { const from = o + 8 + (ascii(b, o + 8, 4) === 'Exif' ? 6 : 0); orientation = readOrientation(b.subarray(from, end)); }
    else if (type === 'VP8X') keep.push((flags = b.slice(o, end)));
    else if (type !== 'XMP ') keep.push(b.subarray(o, end));
    o = end;
  }
  if (flags) flags[8] = flags[8]! & ~0x0c; // no EXIF, no XMP
  if (flags && orientation !== 1) {
    const t = orientationTiff(orientation), chunk = new Uint8Array(8 + t.length);
    chunk.set(encode('EXIF')); new DataView(chunk.buffer).setUint32(4, t.length, true); chunk.set(t, 8);
    keep.push(chunk); flags[8] = flags[8]! | 8;
  }
  const body = join(keep), head = new Uint8Array(12);
  head.set(encode('RIFF')); new DataView(head.buffer).setUint32(4, body.length + 4, true); head.set(encode('WEBP'), 8);
  return join([head, body]);
}
/** Size and chunk names, without decoding. */
export function readWebp(b: Uint8Array): { width: number; height: number; chunks: string[] } {
  if (ascii(b, 0, 4) !== 'RIFF' || ascii(b, 8, 4) !== 'WEBP') throw new Error('not-webp');
  const d = new DataView(b.buffer, b.byteOffset, b.byteLength), chunks: string[] = [];
  let width = 0, height = 0;
  for (let o = 12; o + 8 <= b.length;) {
    const type = ascii(b, o, 4), size = d.getUint32(o + 4, true), p = o + 8;
    chunks.push(type);
    if (type === 'VP8 ') { width = d.getUint16(p + 6, true) & 0x3fff; height = d.getUint16(p + 8, true) & 0x3fff; }
    if (type === 'VP8L') { const v = d.getUint32(p + 1, true); width = (v & 0x3fff) + 1; height = ((v >> 14) & 0x3fff) + 1; }
    o = p + size + (size & 1);
  }
  return { width, height, chunks };
}
