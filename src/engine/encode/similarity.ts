import type { Size } from '../types';

export interface Pixels extends Size { data: Uint8ClampedArray }
export const luminance = ({ data, width, height }: Pixels): Float32Array => {
  const y = new Float32Array(width * height);
  for (let i = 0, j = 0; i < y.length; i++, j += 4) y[i] = 0.2126 * data[j]! + 0.7152 * data[j + 1]! + 0.0722 * data[j + 2]!;
  return y;
};

/** SSIM on brightness over 8 × 8 windows, overlapping by half. 1 means identical. */
export function ssim(a: Float32Array, b: Float32Array, { width, height }: Size): number {
  const N = 8, C1 = (0.01 * 255) ** 2, C2 = (0.03 * 255) ** 2;
  let total = 0, windows = 0;
  for (let y = 0; y + N <= height; y += N / 2) for (let x = 0; x + N <= width; x += N / 2) {
    let sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0;
    for (let r = 0; r < N; r++) for (let i = (y + r) * width + x, end = i + N; i < end; i++) {
      const p = a[i]!, q = b[i]!;
      sa += p; sb += q; saa += p * p; sbb += q * q; sab += p * q;
    }
    const n = N * N, ma = sa / n, mb = sb / n, va = saa / n - ma * ma, vb = sbb / n - mb * mb, cov = sab / n - ma * mb;
    total += ((2 * ma * mb + C1) * (2 * cov + C2)) / ((ma * ma + mb * mb + C1) * (va + vb + C2));
    windows++;
  }
  return windows ? total / windows : 1;
}

export interface Tile { x: number; y: number; size: number }
/**
 * Squares that stand in for the whole photo, so a 12 MP picture isn't encoded a dozen times.
 * Takes the centre, plus the most detailed and the typical square.
 */
export function pickTiles(y: Float32Array, { width, height }: Size, size: number): Tile[] {
  const cols = Math.floor(width / size), rows = Math.floor(height / size), all: (Tile & { detail: number })[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    let detail = 0;
    for (let j = 0; j < size; j += 4) for (let i = 1; i < size; i += 4) { const k = (r * size + j) * width + c * size + i; detail += Math.abs(y[k]! - y[k - 1]!); }
    all.push({ x: c * size, y: r * size, size, detail });
  }
  const sorted = [...all].sort((p, q) => q.detail - p.detail), centre = all[Math.floor(rows / 2) * cols + Math.floor(cols / 2)]!;
  return [...new Set([centre, sorted[0]!, sorted[sorted.length >> 1]!])].map(({ x, y, size }) => ({ x, y, size }));
}
/** Stacks the squares into one narrow picture. */
export function cutTiles(p: Pixels, tiles: Tile[]): { data: Uint8ClampedArray<ArrayBuffer>; width: number; height: number } {
  const size = tiles[0]!.size, data = new Uint8ClampedArray(size * size * 4 * tiles.length);
  tiles.forEach((t, n) => { for (let r = 0; r < size; r++) data.set(p.data.subarray(((t.y + r) * p.width + t.x) * 4, ((t.y + r) * p.width + t.x + size) * 4), (n * size + r) * size * 4); });
  return { data, width: size, height: size * tiles.length };
}

/** Lowest quality from `lo` to `hi` that still scores high enough. Falls back to `hi`. */
export async function lowestGoodQuality(score: (quality: number) => Promise<number>, threshold: number, lo: number, hi: number): Promise<number> {
  let best = hi;
  while (lo <= hi) {
    const q = (lo + hi) >> 1;
    if ((await score(q)) >= threshold) { best = q; hi = q - 1; } else lo = q + 1;
  }
  return best;
}
