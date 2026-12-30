import { TIGHT } from '../../config/thresholds';
import type { Point, Size } from '../types';

/** Shares of the photo, before any rotation. */
export interface Area { x: number; y: number; width: number; height: number }
/** How much of each pixel belongs to the person, for one part of the photo. */
export interface Cutout extends Size { alpha: Uint8Array<ArrayBuffer>; area: Area }
/** Points are shares of the photo. The radius is a share of its height. */
export interface Stroke { points: Point[]; radius: number; soft: number; keep: boolean }
export interface Backdrop {
  /** Hex colour, or see-through. */
  colour: string;
  /** 0 to 100. */
  feather: number;
  /** -100 to 100. Above 0 keeps more of the old edge. */
  shift: number;
  strokes: Stroke[];
}
export const CLEAR = 'clear';
export const newBackdrop = (colour: string): Backdrop => ({ colour, feather: 0, shift: 0, strokes: [] });

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Running-sum box blur, `n` values per pixel. Edges repeat. */
export function boxBlur(src: Float32Array, w: number, h: number, n: number, r: number): Float32Array {
  if (r < 1) return src;
  const tmp = new Float32Array(src.length), out = new Float32Array(src.length), k = 1 / (2 * r + 1);
  const pass = (from: Float32Array, to: Float32Array, lines: number, length: number, line: number, step: number) => {
    for (let l = 0; l < lines; l++) for (let c = 0; c < n; c++) {
      const o = l * line + c, end = o + (length - 1) * step;
      let sum = from[o]! * (r + 1);
      for (let i = 1; i <= r; i++) sum += from[Math.min(end, o + i * step)]!;
      for (let i = 0, p = o; i < length; i++, p += step) {
        to[p] = sum * k;
        sum += from[Math.min(end, p + (r + 1) * step)]! - from[Math.max(o, p - r * step)]!;
      }
    }
  };
  pass(src, tmp, h, w, w * n, n);
  pass(tmp, out, w, h, n, w * n);
  return out;
}

/** The model leaves a faint haze in both directions. This pushes nearly-empty to empty and nearly-full to full. */
export const tighten = (v: number) => clamp((v - TIGHT) / (1 - 2 * TIGHT), 0, 1);

export function turnBack(a: Float32Array, w: number, h: number, quarter: number): { data: Float32Array } & Size {
  if (!quarter) return { data: a, width: w, height: h };
  const size = quarter % 2 ? { width: h, height: w } : { width: w, height: h }, data = new Float32Array(a.length);
  for (let y = 0; y < size.height; y++) for (let x = 0; x < size.width; x++) {
    // Where this pixel of the unturned picture ended up after the turn.
    const [X, Y] = quarter === 1 ? [w - 1 - y, x] : quarter === 2 ? [w - 1 - x, h - 1 - y] : [y, h - 1 - x];
    data[y * size.width + x] = a[Y * w + X]!;
  }
  return { data, ...size };
}

/** Doubles the size, smoothly, so brush strokes and edges have room for detail. */
export function double(a: Float32Array, w: number, h: number): { alpha: Uint8Array<ArrayBuffer> } & Size {
  const W = w * 2, H = h * 2, alpha = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    const v = clamp((y + 0.5) / 2 - 0.5, 0, h - 1), y0 = Math.floor(v), y1 = Math.min(h - 1, y0 + 1), fy = v - y0;
    for (let x = 0; x < W; x++) {
      const u = clamp((x + 0.5) / 2 - 0.5, 0, w - 1), x0 = Math.floor(u), x1 = Math.min(w - 1, x0 + 1), fx = u - x0;
      const top = a[y0 * w + x0]! * (1 - fx) + a[y0 * w + x1]! * fx, low = a[y1 * w + x0]! * (1 - fx) + a[y1 * w + x1]! * fx;
      alpha[y * W + x] = Math.round(tighten(top * (1 - fy) + low * fy) * 255);
    }
  }
  return { alpha, width: W, height: H };
}

/** Edge sliders first, then the brush, so touch-ups always win. */
export function finishMask(c: Cutout, b: Backdrop, src: Size): Uint8Array<ArrayBuffer> {
  const mask = edgesOf(c, b);
  for (const s of b.strokes) touchUp(mask, c, s, src);
  return mask;
}
export function edgesOf(c: Cutout, b: Backdrop): Uint8Array<ArrayBuffer> {
  const { width: w, height: h } = c, out = new Uint8Array(c.alpha), unit = Math.max(w, h) / 1000;
  if (b.shift || b.feather) {
    const reach = Math.round((Math.abs(b.shift) / 100) * 10 * unit), soft = Math.round((b.feather / 100) * 8 * unit);
    let v: Float32Array = Float32Array.from(out, (x) => x / 255);
    if (reach) {
      const near = boxBlur(v, w, h, 1, reach);
      // The blur falls off evenly across the outline, so a cut-off to one side of the middle moves it.
      const k = reach + 0.5, move = b.shift > 0 ? 0.35 : -0.35;
      v = v.map((x, i) => { const moved = clamp(0.5 + (near[i]! - 0.5 + move) * k, 0, 1); return b.shift > 0 ? Math.max(x, moved) : Math.min(x, moved); });
    }
    if (soft) v = boxBlur(boxBlur(v, w, h, 1, soft), w, h, 1, soft);
    for (let i = 0; i < out.length; i++) out[i] = Math.round(v[i]! * 255);
  }
  return out;
}
export function touchUp(out: Uint8Array, { width: w, height: h, area }: Cutout, s: Stroke, src: Size): void {
  const kx = w / (area.width * src.width), ky = h / (area.height * src.height);
  paint(out, w, h, s.points.map((p) => ({ x: (p.x - area.x) * src.width * kx, y: (p.y - area.y) * src.height * ky })), s.radius * src.height * Math.sqrt(kx * ky), s.soft, s.keep);
}
/** Hard in the middle, fading over the soft part. Overlapping dabs of one stroke don't build up. */
function paint(out: Uint8Array, w: number, h: number, points: Point[], radius: number, soft: number, keep: boolean) {
  const r = Math.max(0.75, radius), core = r * (1 - clamp(soft, 0, 1)), fade = Math.max(0.5, r - core);
  points.forEach((b, i) => {
    const a = points[Math.max(0, i - 1)]!, dx = b.x - a.x, dy = b.y - a.y, len = dx * dx + dy * dy;
    for (let y = Math.max(0, Math.floor(Math.min(a.y, b.y) - r)); y <= Math.min(h - 1, Math.max(a.y, b.y) + r); y++) for (let x = Math.max(0, Math.floor(Math.min(a.x, b.x) - r)); x <= Math.min(w - 1, Math.max(a.x, b.x) + r); x++) {
      const px = x + 0.5 - a.x, py = y + 0.5 - a.y, t = len ? clamp((px * dx + py * dy) / len, 0, 1) : 0;
      const cover = clamp((r - Math.hypot(px - t * dx, py - t * dy)) / fade, 0, 1) * 255, j = y * w + x;
      out[j] = keep ? Math.max(out[j]!, cover) : Math.min(out[j]!, 255 - cover);
    }
  });
}

/** The mask as a picture whose transparency is the mask. One extra pixel all round keeps shoulders solid at the photo's edge. */
export function maskPicture(mask: Uint8Array, c: Cutout): { image: ImageData; area: Area } {
  const { width: w, height: h, area } = c, image = new ImageData(w + 2, h + 2);
  for (let y = 0; y < h + 2; y++) for (let x = 0; x < w + 2; x++) image.data[(y * (w + 2) + x) * 4 + 3] = mask[clamp(y - 1, 0, h - 1) * w + clamp(x - 1, 0, w - 1)]!;
  const px = area.width / w, py = area.height / h;
  return { image, area: { x: area.x - px, y: area.y - py, width: area.width + 2 * px, height: area.height + 2 * py } };
}

/**
 * Takes the old background's colour out of hair and soft edges. A pixel there is a mix of person and
 * wall, so this estimates both from their surroundings and keeps only the person's share.
 * After Forte's "Approximate Fast Foreground Colour Estimation" (2021).
 */
export function removeSpill(px: Uint8ClampedArray, mask: Uint8Array | Uint8ClampedArray, w: number, h: number, scale: number): void {
  const n = w * h;
  let any = false;
  for (let i = 0; i < n && !any; i++) any = mask[i]! > 0 && mask[i]! < 255;
  if (!any) return;
  let person = new Float32Array(n * 4), wall = new Float32Array(n * 4);
  const weigh = (from: (i: number, c: number) => number, into: Float32Array, share: (a: number) => number) => {
    for (let i = 0; i < n; i++) { const s = share(mask[i]! / 255); for (let c = 0; c < 3; c++) into[i * 4 + c] = from(i, c) * s; into[i * 4 + 3] = s; }
  };
  const own = (i: number, c: number) => px[i * 4 + c]!;
  weigh(own, person, (a) => a); weigh(own, wall, (a) => 1 - a);
  const guess = new Float32Array(n * 3), behind = new Float32Array(n * 3);
  const rounds = [Math.max(6, Math.round(scale * 0.045)), Math.max(2, Math.round(scale * 0.004))];
  rounds.forEach((r, round) => {
    const F = boxBlur(person, w, h, 4, r), B = boxBlur(wall, w, h, 4, r);
    for (let i = 0; i < n; i++) {
      const a = mask[i]! / 255;
      for (let c = 0; c < 3; c++) {
        const f = F[i * 4 + c]! / (F[i * 4 + 3]! + 1e-4), b = B[i * 4 + c]! / (B[i * 4 + 3]! + 1e-4);
        guess[i * 3 + c] = clamp(f + a * (own(i, c) - a * f - (1 - a) * b), 0, 255); behind[i * 3 + c] = b;
      }
    }
    if (round === rounds.length - 1) return;
    person = new Float32Array(n * 4); wall = new Float32Array(n * 4);
    weigh((i, c) => guess[i * 3 + c]!, person, (a) => a); weigh((i, c) => behind[i * 3 + c]!, wall, (a) => 1 - a);
  });
  for (let i = 0; i < n; i++) if (mask[i]! > 0 && mask[i]! < 255) for (let c = 0; c < 3; c++) px[i * 4 + c] = guess[i * 3 + c]!;
}

/** Puts the person on a colour, or on nothing. An empty mask keeps everything. */
export function placeOn(px: Uint8ClampedArray, mask: ArrayLike<number>, colour: [number, number, number] | null): void {
  for (let i = 0, j = 0; j < px.length; i++, j += 4) {
    const a = ((mask[i] ?? 255) / 255) * (px[j + 3]! / 255);
    if (colour) { for (let c = 0; c < 3; c++) px[j + c] = px[j + c]! * a + colour[c]! * (1 - a); px[j + 3] = 255; } else px[j + 3] = a * 255;
  }
}
export const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
