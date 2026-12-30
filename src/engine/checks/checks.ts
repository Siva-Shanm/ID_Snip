import * as T from '../../config/thresholds';
import { enlargement, headRatio, sourceToFrame } from '../geometry/crop';
import type { EditState, Face, Point, Size } from '../types';
import type { Pixels } from '../encode/similarity';
import { luminance } from '../encode/similarity';

/** Never "pass" or "fail": nobody but the office can decide that. */
export type Verdict = 'ok' | 'look' | 'unknown';
export type CheckId = 'resolution' | 'head' | 'tilt' | 'centre' | 'eyes' | 'mouth' | 'blur' | 'light' | 'background' | 'edits';
export interface Check { id: CheckId; verdict: Verdict; /** Picks the sentence shown. */ why?: string; value?: number }

export interface Rect { x: number; y: number; width: number; height: number }
/** Everything that has to be read from the pixels. Measured on the finished picture, before it's compressed. */
export interface Measured { sharpness?: number; sides?: number; glare?: number; shadow?: number; backdrop?: { distance: number; spread: number } }

const toLinear = (v: number) => (v / 255) ** 2.2;

/** Variance of the Laplacian over the face, at a fixed size so big and small photos score alike. */
export function sharpness(p: Pixels, r: Rect): number {
  const size = T.BLUR_FACE_SIZE, y = luminance(p), out = new Float32Array(size * size);
  const step = Math.max(r.width, r.height) / size;
  // Averages when shrinking. Otherwise a detailed photo would look like noise.
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x0 = Math.max(0, Math.floor(r.x + i * step)), y0 = Math.max(0, Math.floor(r.y + j * step)), x1 = Math.max(x0 + 1, Math.floor(r.x + (i + 1) * step)), y1 = Math.max(y0 + 1, Math.floor(r.y + (j + 1) * step));
    let s = 0, n = 0;
    for (let Y = y0; Y < Math.min(y1, p.height); Y++) for (let X = x0; X < Math.min(x1, p.width); X++) { s += y[Y * p.width + X]!; n++; }
    out[j * size + i] = n ? s / n : 0;
  }
  let sum = 0, sq = 0, n = 0, mean = 0;
  for (const v of out) mean += v / out.length;
  for (let j = 1; j < size - 1; j++) for (let i = 1; i < size - 1; i++) {
    const k = j * size + i, l = 4 * out[k]! - out[k - 1]! - out[k + 1]! - out[k - size]! - out[k + size]!;
    sum += l; sq += l * l; n++;
  }
  // Relative to brightness, so darker skin or a darker room doesn't read as blur.
  return ((sq / n - (sum / n) ** 2) / Math.max(20, mean) ** 2) * 10_000;
}

export function lighting(p: Pixels, r: Rect): { sides: number; glare: number; shadow: number } {
  const y = luminance(p), sum = [0, 0], n = [0, 0];
  let glare = 0, shadow = 0;
  for (let j = Math.max(0, Math.floor(r.y)); j < Math.min(p.height, r.y + r.height); j++) for (let i = Math.max(0, Math.floor(r.x)); i < Math.min(p.width, r.x + r.width); i++) {
    const v = y[j * p.width + i]!, side = i < r.x + r.width / 2 ? 0 : 1;
    sum[side]! += toLinear(v); n[side]!++;
    if (v >= 250) glare++; else if (v <= 6) shadow++;
  }
  const [a, b] = [0, 1].map((s) => sum[s]! / Math.max(1, n[s]!) + 0.002) as [number, number], all = Math.max(1, n[0]! + n[1]!);
  return { sides: Math.max(a, b) / Math.min(a, b), glare: glare / all, shadow: shadow / all };
}

/** Looks at the strips beside the head, above the chin. Without a cutout that's the only part sure to be wall. */
export function backdrop(p: Pixels, wanted: [number, number, number], chinY: number): { distance: number; spread: number } {
  const strip = Math.round(p.width * 0.08), bottom = Math.max(8, Math.round(Math.min(chinY, p.height) * 0.75));
  const m = [0, 0, 0], sq = [0, 0, 0];
  let n = 0;
  for (let y = 0; y < bottom; y += 2) for (let x = 0; x < strip; x += 2) for (const X of [x, p.width - 1 - x]) {
    for (let c = 0; c < 3; c++) { const v = p.data[(y * p.width + X) * 4 + c]!; m[c]! += v; sq[c]! += v * v; }
    n++;
  }
  const mean = m.map((v) => v / n), sd = sq.map((v, c) => Math.sqrt(Math.max(0, v / n - mean[c]! ** 2)));
  // The rules just say "blue", so any clear blue counts. White has to be close to white.
  const [r, g, b] = mean as [number, number, number], wantsBlue = wanted[2] - wanted[0] > 60;
  const clearlyBlue = b - r > 35 && b >= g;
  return { distance: wantsBlue && clearlyBlue ? 0 : Math.hypot(...mean.map((v, c) => v - wanted[c]!)), spread: Math.max(...sd) };
}

export const faceRect = (face: Face, state: EditState, src: Size, out: Size): Rect => {
  const at = (p: Point) => { const q = sourceToFrame(state.geometry, src, out.width / out.height, p); return { x: q.x * out.width, y: q.y * out.height }; };
  const [l, r] = face.eyes.map(at) as [Point, Point], chin = at(face.chin), eyes = { x: (l.x + r.x) / 2, y: (l.y + r.y) / 2 }, gap = Math.hypot(r.x - l.x, r.y - l.y);
  // Brows to just above the chin, inside the cheeks: skin, not hair or wall.
  return { x: eyes.x - gap, y: eyes.y - gap * 0.35, width: gap * 2, height: Math.max(4, (chin.y - eyes.y) * 0.9 + gap * 0.35) };
};

export interface CheckInput {
  state: EditState; src: Size; out: Size; face?: Face; measured: Measured;
  head: { min: number; max: number }; official: boolean; anyBackground: boolean;
}
export function runChecks({ state, src, out, face, measured: m, head, official, anyBackground }: CheckInput): Check[] {
  const aspect = out.width / out.height, g = state.geometry, list: Check[] = [];
  const add = (id: CheckId, why?: string | false, value?: number) => list.push({ id, verdict: why ? 'look' : 'ok', why: why || undefined, value });
  const unknown = (id: CheckId) => list.push({ id, verdict: 'unknown' });

  if (state.head) {
    const pct = Math.round(headRatio(g, src, aspect, state.head) * 100);
    add('head', pct < Math.round(head.min * 100) ? 'small' : pct > Math.round(head.max * 100) ? 'big' : state.head.source === 'auto' && 'guess', pct);
  } else unknown('head');
  if (face) {
    const [l, r] = face.eyes.map((e) => sourceToFrame(g, src, aspect, e)) as [Point, Point];
    const lean = Math.abs((Math.atan2(r.y - l.y, (r.x - l.x) * aspect) * 180) / Math.PI), roll = Math.min(lean, Math.abs(180 - lean));
    add('tilt', roll > T.MAX_LEAN ? 'lean' : face.turn && (Math.abs(face.turn.yaw) > T.MAX_YAW ? 'turned' : Math.abs(face.turn.pitch) > T.MAX_PITCH && 'nod'));
    const mid = (l.x + r.x + sourceToFrame(g, src, aspect, face.chin).x) / 3;
    add('centre', Math.abs(mid - 0.5) > T.MAX_OFF_CENTRE && 'off');
    if (face.look) {
      add('eyes', face.look.blink > T.BLINK && 'closed');
      add('mouth', face.look.open > T.MOUTH_OPEN ? 'open' : face.look.smile > T.SMILE && 'smile');
    } else { unknown('eyes'); unknown('mouth'); }
  } else for (const id of ['tilt', 'centre', 'eyes', 'mouth'] as const) unknown(id);
  if (m.sharpness === undefined) unknown('blur'); else add('blur', m.sharpness < T.MIN_SHARPNESS && 'soft');
  if (m.sides === undefined) unknown('light'); else add('light', m.sides > T.MAX_SIDE_RATIO ? 'uneven' : m.glare! > T.MAX_GLARE ? 'glare' : m.shadow! > T.MAX_SHADOW && 'dark');
  if (!anyBackground) { if (!m.backdrop) unknown('background'); else add('background', m.backdrop.spread > T.MAX_BACKDROP_SPREAD ? 'busy' : m.backdrop.distance > T.MAX_BACKDROP_DISTANCE && 'colour'); }
  const bigger = enlargement(g, src, out);
  add('resolution', bigger > 1.01 && 'small', Math.round(bigger * 100));
  if (official) add('edits', g.flipX ? 'flipped' : Object.values(state.adjust).some((v) => v !== 0) && 'colour');
  return list;
}
