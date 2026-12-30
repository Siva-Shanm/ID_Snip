/** The smallest EXIF block that still says which way up the photo goes. */
export function orientationTiff(orientation: number): Uint8Array<ArrayBuffer> {
  return new Uint8Array([0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, orientation, 0, 0, 0, 0, 0, 0]);
}
/** Orientation from an EXIF block, or 1 when there isn't a usable one. */
export function readOrientation(b: Uint8Array): number {
  try {
    const d = new DataView(b.buffer, b.byteOffset, b.byteLength), le = d.getUint16(0) === 0x4949;
    const ifd = d.getUint32(4, le);
    for (let i = 0, n = d.getUint16(ifd, le); i < n; i++) {
      const at = ifd + 2 + i * 12;
      if (d.getUint16(at, le) !== 0x0112) continue;
      const v = d.getUint16(at + 8, le);
      return v >= 1 && v <= 8 ? v : 1;
    }
  } catch { /* cut short */ }
  return 1;
}
