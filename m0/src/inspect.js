// Reads the real type and stored pixel size from the bytes, without decoding.
export function inspect(buf) {
  const d = new DataView(buf), n = d.byteLength;
  const ascii = (o, l) => String.fromCharCode(...new Uint8Array(buf, o, Math.min(l, n - o)));
  if (n >= 24 && d.getUint32(0) === 0x89504e47)
    return { type: 'png', width: d.getUint32(16), height: d.getUint32(20) };
  if (n >= 12 && ascii(4, 4) === 'ftyp') return { type: `heif family (${ascii(8, 4)})` };
  if (n >= 12 && ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') return { type: 'webp' };
  if (n < 4 || d.getUint16(0) !== 0xffd8) return { type: 'unknown' };
  const out = { type: 'jpeg', exif: false, icc: false };
  for (let o = 2; o + 4 <= n && d.getUint8(o) === 0xff;) {
    const m = d.getUint8(o + 1);
    if (m === 0xff) { o++; continue; }
    if (m === 0xda) break;
    if (m === 0xe1 && ascii(o + 4, 4) === 'Exif') out.exif = true;
    if (m === 0xe2 && ascii(o + 4, 11) === 'ICC_PROFILE') out.icc = true;
    if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m) && o + 9 <= n)
      Object.assign(out, { height: d.getUint16(o + 5), width: d.getUint16(o + 7) });
    o += 2 + d.getUint16(o + 2);
  }
  return out;
}
