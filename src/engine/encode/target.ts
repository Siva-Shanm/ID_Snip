import { MAX_JPEG_QUALITY, SIZE_SAFETY } from '../../config/thresholds';

export type LimitStatus = 'ok' | 'too-big' | 'too-small';
export interface Limits { maxBytes?: number; minBytes?: number }
export interface Encoded { bytes: Uint8Array<ArrayBuffer>; quality: number; status: LimitStatus }

export const checkLimits = (size: number, { maxBytes, minBytes }: Limits): LimitStatus =>
  maxBytes !== undefined && size > maxBytes ? 'too-big' : minBytes !== undefined && size < minBytes ? 'too-small' : 'ok';

/** Highest quality that fits, aiming a little under the limit. Never pads a file to reach a minimum. */
export async function encodeToLimits(encode: (quality: number) => Promise<Uint8Array<ArrayBuffer>>, limits: Limits): Promise<Encoded> {
  const goal = limits.maxBytes === undefined ? Infinity : Math.floor(limits.maxBytes * SIZE_SAFETY);
  const done = (bytes: Uint8Array<ArrayBuffer>, quality: number): Encoded => ({ bytes, quality, status: checkLimits(bytes.length, limits) });

  const top = await encode(MAX_JPEG_QUALITY);
  if (top.length <= goal) {
    if (limits.minBytes === undefined || top.length >= limits.minBytes) return done(top, MAX_JPEG_QUALITY);
    const full = await encode(100);
    return full.length <= goal ? done(full, 100) : done(top, MAX_JPEG_QUALITY);
  }
  let lo = 1, hi = MAX_JPEG_QUALITY - 1;
  let best: Encoded | undefined, smallest = done(top, MAX_JPEG_QUALITY);
  while (lo <= hi) {
    const q = (lo + hi) >> 1;
    const bytes = await encode(q);
    if (bytes.length < smallest.bytes.length) smallest = done(bytes, q);
    if (bytes.length <= goal) { best = done(bytes, q); lo = q + 1; } else hi = q - 1;
  }
  return best ?? smallest;
}
