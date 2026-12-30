import type { Size } from '../types';

export type Ink = 'original' | 'black' | 'blue';
export interface SignatureLook {
  ink: Ink;
  /** 0 to 100. Higher picks up fainter strokes, and more paper with them. */
  threshold: number;
  /** 0 to 100. */
  darkness: number;
  transparent: boolean;
}
export const DEFAULT_LOOK: SignatureLook = { ink: 'black', threshold: 50, darkness: 60, transparent: false };
const COLOUR = { black: [20, 20, 22], blue: [16, 38, 120] } as const;

/** Box blur by running sums, so its cost doesn't grow with the radius. */
function blur(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const pass = (from: Float32Array, len: number, lines: number, step: number, stride: number) => {
    const to = new Float32Array(from.length);
    for (let l = 0; l < lines; l++) {
      const o = l * stride;
      let sum = 0, n = 0;
      for (let i = 0; i < Math.min(r, len); i++) { sum += from[o + i * step]!; n++; }
      for (let i = 0; i < len; i++) {
        if (i + r < len) { sum += from[o + (i + r) * step]!; n++; }
        if (i - r - 1 >= 0) { sum -= from[o + (i - r - 1) * step]!; n--; }
        to[o + i * step] = sum / n;
      }
    }
    return to;
  };
  return pass(pass(src, w, h, 1, w), h, w, w, 1);
}

/** How much ink is at each pixel, 0 to 1. Compares with the paper around it, so shadows don't count as ink. */
export function inkMask(px: Uint8ClampedArray, { width: w, height: h }: Size, threshold: number): Float32Array {
  const y = new Float32Array(w * h);
  // The darkest channel, because blue and red pens are bright in the others.
  for (let i = 0, j = 0; i < y.length; i++, j += 4) y[i] = Math.min(px[j]!, px[j + 1]!, px[j + 2]!) + 1;
  const r = Math.max(8, Math.round(Math.max(w, h) / 12));
  let paper = blur(y, w, h, r);
  // Again without the ink, which would otherwise darken the paper around thick strokes.
  for (let k = 0; k < 2; k++) paper = blur(y.map((v, i) => (v > paper[i]! * 0.93 ? v : paper[i]!)), w, h, r);
  const edge = 0.62 + (threshold / 100) * 0.32, soft = 0.13;
  const mask = y.map((v, i) => { const t = Math.min(1, Math.max(0, (edge + soft / 2 - v / paper[i]!) / soft)); return t * t * (3 - 2 * t); });
  return dropSpecks(mask, w, h, Math.max(6, Math.round((w * h) / 30_000)));
}

/** Clears marks too small to be part of a signature: dust, paper grain, sensor noise. */
function dropSpecks(mask: Float32Array, w: number, h: number, smallest: number): Float32Array {
  const seen = new Uint8Array(mask.length), stack: number[] = [];
  for (let s = 0; s < mask.length; s++) {
    if (seen[s] || mask[s]! <= 0) continue;
    const found: number[] = [];
    let ink = 0;
    stack.push(s); seen[s] = 1;
    while (stack.length) {
      const i = stack.pop()!, x = i % w, y = (i - x) / w;
      found.push(i); ink += mask[i]!;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const X = x + dx, Y = y + dy, k = Y * w + X;
        if (X >= 0 && Y >= 0 && X < w && Y < h && !seen[k] && mask[k]! > 0) { seen[k] = 1; stack.push(k); }
      }
    }
    if (ink < smallest) for (const i of found) mask[i] = 0;
  }
  return mask;
}

/** Straightening can bring in corners from outside the photo. Fills them like paper so their edge isn't taken for ink. */
function fillOutside(px: Uint8ClampedArray): void {
  const sum = [0, 0, 0];
  let n = 0;
  for (let j = 0; j < px.length; j += 4) if (px[j + 3] === 255) { for (let c = 0; c < 3; c++) sum[c]! += px[j + c]!; n++; }
  if (n * 4 === px.length) return;
  for (let j = 0; j < px.length; j += 4) if (px[j + 3] !== 255) { for (let c = 0; c < 3; c++) px[j + c] = n ? sum[c]! / n : 255; }
}

/** Cleans the paper away, in place. */
export function cleanSignature(px: Uint8ClampedArray, size: Size, look: SignatureLook): void {
  fillOutside(px);
  const mask = inkMask(px, size, look.threshold), power = 1 / (0.5 + (look.darkness / 100) * 1.5);
  for (let i = 0, j = 0; i < mask.length; i++, j += 4) {
    const a = mask[i]! ** power, dim = 1.15 - (look.darkness / 100) * 0.7;
    for (let c = 0; c < 3; c++) {
      const ink = look.ink === 'original' ? px[j + c]! * dim : COLOUR[look.ink][c]!;
      px[j + c] = look.transparent ? ink : 255 + (ink - 255) * a;
    }
    px[j + 3] = look.transparent ? a * 255 : 255;
  }
}

/** Box around the ink, as shares of the picture. Nothing if there's too little ink, or so much that it isn't a signature. */
export function inkBounds(mask: Float32Array, { width: w, height: h }: Size): { x: number; y: number; width: number; height: number } | undefined {
  let l = w, t = h, r = -1, b = -1, n = 0;
  for (let i = 0; i < mask.length; i++) if (mask[i]! > 0.5) { const x = i % w, y = (i - x) / w; l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y); n++; }
  if (n < mask.length * 0.0005 || n > mask.length * 0.25) return undefined;
  const pad = Math.max(r - l, b - t) * 0.06;
  l = Math.max(0, l - pad); t = Math.max(0, t - pad); r = Math.min(w, r + 1 + pad); b = Math.min(h, b + 1 + pad);
  return { x: l / w, y: t / h, width: (r - l) / w, height: (b - t) / h };
}
