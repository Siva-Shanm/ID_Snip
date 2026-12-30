import { AGREE_BEYOND, CLOSE_REACH, LOOSE_PIECE, STRAY_REACH, TIGHT } from '../../config/thresholds';
import type { Head, Point, Size } from '../types';
import { boxBlur, type Area, type Cutout } from './mask';

/** What the model said about one part of the photo, already turned back. */
export interface Matte extends Size { data: Float32Array; area: Area }
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** The square around the head for the second, closer look. Undefined when the first look was already about that close. */
export function closeArea(wide: Area, src: Size, head: Head): Area | undefined {
  const r = Math.hypot((head.crown.x - head.chin.x) * src.width, (head.crown.y - head.chin.y) * src.height) * CLOSE_REACH, rx = r / src.width, ry = r / src.height;
  const c = middle(head), x = clamp(c.x - rx, wide.x, wide.x + wide.width), y = clamp(c.y - ry, wide.y, wide.y + wide.height);
  const area = { x, y, width: clamp(c.x + rx, x, wide.x + wide.width) - x, height: clamp(c.y + ry, y, wide.y + wide.height) - y }, share = (area.width * area.height) / (wide.width * wide.height);
  return share > 0.02 && share < 0.75 ? area : undefined;
}
const middle = (h: Head): Point => ({ x: (h.crown.x + h.chin.x) / 2, y: (h.crown.y + h.chin.y) / 2 });

/** A slightly blurred copy, in plain code because Safari can't blur on a canvas. */
export function soften({ data, width, height }: { data: Uint8ClampedArray; width: number; height: number }): Uint8ClampedArray<ArrayBuffer> {
  let f = Float32Array.from(data);
  for (let i = 0; i < 3; i++) f = Float32Array.from(boxBlur(f, width, height, 4, 1));
  return Uint8ClampedArray.from(f);
}

/** Reads a matte at grid positions, smoothly. */
function sample(m: Matte, to: Size, area: Area, each: (i: number, v: number, u: number, w: number) => void) {
  for (let y = 0; y < to.height; y++) {
    const w = (area.y + ((y + 0.5) / to.height) * area.height - m.area.y) / m.area.height;
    if (w < 0 || w > 1) continue;
    const v = clamp(w * m.height - 0.5, 0, m.height - 1), y0 = Math.floor(v), y1 = Math.min(m.height - 1, y0 + 1), fy = v - y0;
    for (let x = 0; x < to.width; x++) {
      const u = (area.x + ((x + 0.5) / to.width) * area.width - m.area.x) / m.area.width;
      if (u < 0 || u > 1) continue;
      const t = clamp(u * m.width - 0.5, 0, m.width - 1), x0 = Math.floor(t), x1 = Math.min(m.width - 1, x0 + 1), fx = t - x0, d = m.data;
      each(y * to.width + x, (d[y0 * m.width + x0]! * (1 - fx) + d[y0 * m.width + x1]! * fx) * (1 - fy) + (d[y1 * m.width + x0]! * (1 - fx) + d[y1 * m.width + x1]! * fx) * fy, u, w);
    }
  }
}

/** Steps to the nearest marked pixel. Close enough to the real distance for this. */
export function distance(on: Uint8Array, w: number, h: number): Float32Array {
  const d = new Float32Array(w * h), D = Math.SQRT2;
  for (let i = 0; i < d.length; i++) d[i] = on[i] ? 0 : 1e6;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (x) d[i] = Math.min(d[i]!, d[i - 1]! + 1);
    if (y) { d[i] = Math.min(d[i]!, d[i - w]! + 1); if (x) d[i] = Math.min(d[i]!, d[i - w - 1]! + D); if (x < w - 1) d[i] = Math.min(d[i]!, d[i - w + 1]! + D); }
  }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
    const i = y * w + x;
    if (x < w - 1) d[i] = Math.min(d[i]!, d[i + 1]! + 1);
    if (y < h - 1) { d[i] = Math.min(d[i]!, d[i + w]! + 1); if (x < w - 1) d[i] = Math.min(d[i]!, d[i + w + 1]! + D); if (x) d[i] = Math.min(d[i]!, d[i + w - 1]! + D); }
  }
  return d;
}
/** Everything joined to the seeds. */
function joined(open: (i: number) => boolean, seeds: number[], w: number, h: number): Uint8Array {
  const seen = new Uint8Array(w * h), todo = seeds.filter((i) => open(i));
  for (const i of todo) seen[i] = 1;
  const visit = (i: number) => { if (!seen[i] && open(i)) { seen[i] = 1; todo.push(i); } };
  while (todo.length) {
    const i = todo.pop()!, x = i % w;
    if (x) visit(i - 1);
    if (x < w - 1) visit(i + 1);
    if (i >= w) visit(i - w);
    if (i < w * (h - 1)) visit(i + w);
  }
  return seen;
}

/**
 * Two looks make one cutout. The wide one knows where the person ends, the close one is better at hair and ears but
 * likes to grab bright blobs behind them. So the close one is trusted right along the person's outline, and further
 * out both have to agree. In small, compressed copies both can fall for the same blob, so those get a third look at a
 * softened copy, which only gets a vote. Pieces that aren't joined to the person are dropped.
 */
export function combine({ wide, close, soft }: { wide: Matte; close?: Matte; soft?: Matte }, head: Head | undefined, src: Size): Cutout {
  const width = wide.width * 2, height = wide.height * 2, n = width * height, { area } = wide, fine = new Float32Array(n), both = new Float32Array(n);
  sample(wide, { width, height }, area, (i, v) => { fine[i] = both[i] = v; });
  if (close) {
    // Fades in from the sides of the close look, except where that's also the side of the wide one.
    const c = close.area, e = 0.004, side = (at: number, start: boolean, end: boolean) => Math.min(start ? 1 : at * 10, end ? 1 : (1 - at) * 10, 1);
    const left = c.x <= area.x + e, right = c.x + c.width >= area.x + area.width - e, top = c.y <= area.y + e, bottom = c.y + c.height >= area.y + area.height - e;
    sample(close, { width, height }, area, (i, v, u, w) => { const k = side(u, left, right) * side(w, top, bottom), a = both[i]!, t = a + (v - a) * k; fine[i] = t; both[i] = Math.min(a, t); });
  }
  if (soft) sample(soft, { width, height }, area, (i, v) => { both[i] = Math.min(both[i]!, v); });
  const alpha = new Uint8Array(n), out = (i: number, v: number) => { alpha[i] = Math.round(clamp((v - TIGHT.from) / (TIGHT.to - TIGHT.from), 0, 1) * 255); };
  const plain = () => { for (let i = 0; i < n; i++) out(i, fine[i]!); return { width, height, alpha, area }; };
  if (!head) return plain();

  const size = (Math.hypot((head.crown.x - head.chin.x) * src.width, (head.crown.y - head.chin.y) * src.height) / (area.width * src.width)) * width, r = Math.max(1, Math.round(size * 0.02));
  const solid = boxBlur(Float32Array.from(both, (v) => (v > 0.5 ? 1 : 0)), width, height, 1, r), m = middle(head), seeds: number[] = [];
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
    const x = Math.floor(((m.x - area.x) / area.width) * width + dx * size * 0.08), y = Math.floor(((m.y - area.y) / area.height) * height + dy * size * 0.08);
    if (x >= 0 && y >= 0 && x < width && y < height) seeds.push(y * width + x);
  }
  const body = joined((i) => solid[i]! > 0.95, seeds, width, height);
  if (!body.includes(1)) return plain(); // the face itself was missed, so there's nothing to go by
  const away = distance(body, width, height);
  for (let i = 0; i < n; i++) {
    const d = Math.max(0, away[i]! - r) / size, near = clamp(2 - d / AGREE_BEYOND, 0, 1);
    fine[i] = (fine[i]! * near + both[i]! * (1 - near)) * clamp((STRAY_REACH - d) / 0.05, 0, 1);
  }
  const start: number[] = [];
  body.forEach((v, i) => { if (v) start.push(i); });
  const person = joined((i) => fine[i]! > LOOSE_PIECE, start, width, height), gap = distance(person, width, height);
  for (let i = 0; i < n; i++) out(i, person[i] ? fine[i]! : fine[i]! > LOOSE_PIECE ? 0 : fine[i]! * clamp(2 - gap[i]! / size / 0.01, 0, 1));
  return { width, height, alpha, area };
}
