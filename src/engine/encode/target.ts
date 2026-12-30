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

/**
 * The same goal for big photos, where every encode takes seconds. A small sample predicts the
 * size at each quality, and each real encode corrects the prediction. Stops when it's close.
 */
export async function encodeToLimitsFast(
  encode: (quality: number) => Promise<Uint8Array<ArrayBuffer>>, sample: (quality: number) => Promise<number>, scale: number, limits: Limits,
): Promise<Encoded> {
  const goal = limits.maxBytes === undefined ? Infinity : Math.floor(limits.maxBytes * SIZE_SAFETY);
  const done = (bytes: Uint8Array<ArrayBuffer>, quality: number): Encoded => ({ bytes, quality, status: checkLimits(bytes.length, limits) });
  const seen = new Map<number, number>();
  const predict = async (q: number) => { if (!seen.has(q)) seen.set(q, await sample(q)); return seen.get(q)! * scale * correction; };
  let correction = 1, lo = 1, hi = MAX_JPEG_QUALITY, best: Encoded | undefined;
  for (let tries = 0; tries < 7 && lo <= hi; tries++) {
    let q = lo;
    for (let a = lo, b = hi; a <= b;) { const m = (a + b) >> 1; if ((await predict(m)) <= goal) { q = m; a = m + 1; } else b = m - 1; }
    if (tries >= 4) q = lo + ((hi - lo) >> 1); // predictions aren't settling, so just halve
    const bytes = await encode(q);
    correction *= bytes.length / (await predict(q));
    if (bytes.length > goal) { hi = q - 1; continue; }
    best = done(bytes, q);
    if (bytes.length > goal * 0.95) break;
    lo = q + 1;
  }
  return best ?? done(await encode(1), 1);
}
