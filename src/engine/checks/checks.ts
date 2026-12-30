import { CLEAR } from '../cutout/mask';
import * as T from '../../config/thresholds';
import { enlargement, hasBlank, headRatio, frameToSource, sourceToFrame } from '../geometry/crop';
import type { EditState, Face, Point, Size } from '../types';
import type { Pixels } from '../encode/similarity';
import { luminance } from '../encode/similarity';

/** Never "pass" or "fail": nobody but the office can decide that. 'off' means a published rule isn't met, 'look' is our own hint. */
export type Verdict = 'ok' | 'off' | 'look' | 'unknown';
export type CheckId = 'blank' | 'resolution' | 'head' | 'tilt' | 'centre' | 'eyes' | 'mouth' | 'blur' | 'light' | 'background' | 'edge' | 'edits';
export interface Check { id: CheckId; verdict: Verdict; /** Picks the sentence shown. */ why?: string; value?: number }

export interface Rect { x: number; y: number; width: number; height: number }
/** Everything that has to be read from the pixels. Measured on the finished picture, before it's compressed. */
export interface Measured { sharpness?: number; sides?: number; glare?: number; shadow?: number; backdrop?: { distance: number; spread: number }; /** Share of the cut outline that nearly matches the new background. */ outline?: number }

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

/** Looks at the strips beside the head, above the chin. With a cutout it also skips hair and shoulders that reach into them. */
export function backdrop(p: Pixels, wanted: [number, number, number], chinY: number, cut?: Pixels): { distance: number; spread: number } | undefined {
  const strip = Math.round(p.width * 0.08), bottom = Math.max(8, Math.round(Math.min(chinY, p.height) * 0.75));
  const m = [0, 0, 0], sq = [0, 0, 0];
  let n = 0;
  for (let y = 0; y < bottom; y += 2) for (let x = 0; x < strip; x += 2) for (const X of [x, p.width - 1 - x]) {
    if (cut && cut.data[(y * p.width + X) * 4 + 3]! > 5) continue;
    for (let c = 0; c < 3; c++) { const v = p.data[(y * p.width + X) * 4 + c]!; m[c]! += v; sq[c]! += v * v; }
    n++;
  }
  if (n < 50) return undefined;
  const mean = m.map((v) => v / n), sd = sq.map((v, c) => Math.sqrt(Math.max(0, v / n - mean[c]! ** 2)));
  // The rules just say "blue", so any clear blue counts. White has to be close to white.
  const [r, g, b] = mean as [number, number, number], wantsBlue = wanted[2] - wanted[0] > 60;
  const clearlyBlue = b - r > 35 && b >= g;
  return { distance: wantsBlue && clearlyBlue ? 0 : Math.hypot(...mean.map((v, c) => v - wanted[c]!)), spread: Math.max(...sd) };
}

/** How much of the person's outline has almost the same colour as what's behind it. `cut` is see-through, `done` has the background. */
export function edge(cut: Pixels, done: Pixels): number {
  const { width: w, height: h, data } = cut;
  let n = 0, faint = 0;
  for (let y = 2; y < h - 2; y += 2) for (let x = 3; x < w - 3; x += 2) {
    const a = data[(y * w + x) * 4 + 3]!;
    if (a < 60 || a > 195) continue;
    // One step in and one step out, along whichever way the edge runs.
    let best = 0, at = 0, off = 0;
    for (const [dx, dy] of [[3, 0], [-3, 0], [0, 2], [0, -2]] as const) {
      const i = ((y + dy) * w + x + dx) * 4, j = ((y - dy) * w + x - dx) * 4, d = data[i + 3]! - data[j + 3]!;
      if (d > best) { best = d; at = i; off = j; }
    }
    if (best < 100) continue;
    n++;
    if (Math.hypot(...[0, 1, 2].map((c) => done.data[at + c]! - done.data[off + c]!)) < 28) faint++;
  }
  return n < 40 ? 0 : faint / n;
}

export const faceRect = (face: Face, state: EditState, src: Size, out: Size): Rect => {
  const at = (p: Point) => { const q = sourceToFrame(state.geometry, src, out.width / out.height, p); return { x: q.x * out.width, y: q.y * out.height }; };
  const [l, r] = face.eyes.map(at) as [Point, Point], chin = at(face.chin), eyes = { x: (l.x + r.x) / 2, y: (l.y + r.y) / 2 }, gap = Math.hypot(r.x - l.x, r.y - l.y);
  // Brows to just above the chin, inside the cheeks: skin, not hair or wall.
  return { x: eyes.x - gap, y: eyes.y - gap * 0.35, width: gap * 2, height: Math.max(4, (chin.y - eyes.y) * 0.9 + gap * 0.35) };
};

/** Empty space above the head is fine once a new background fills it. Beside the shoulders it would look cut off. */
export function blankShows(state: EditState, src: Size, aspect: number): boolean {
  if (!hasBlank(state.geometry, src, aspect)) return false;
  return !state.backdrop || [0, 1].some((x) => { const p = frameToSource(state.geometry, src, aspect, { x, y: 1 }); return p.x < 0 || p.x > 1 || p.y > 1.002; });
}

export interface CheckInput {
  state: EditState; src: Size; out: Size; face?: Face; measured: Measured;
  head: { min: number; max: number }; official: boolean; anyBackground: boolean; /** The file being saved keeps its transparency. */ seeThrough?: boolean;
  /** Which limits come from a source, and aren't just our choice. */
  rules: { head: boolean; background: boolean };
}
export function runChecks({ state, src, out, face, measured: m, head, official, anyBackground, seeThrough, rules }: CheckInput): Check[] {
  const aspect = out.width / out.height, g = state.geometry, list: Check[] = [];
  const add = (id: CheckId, why?: string | false, value?: number, rule = false) => list.push({ id, verdict: why ? (rule ? 'off' : 'look') : 'ok', why: why || undefined, value });
  const unknown = (id: CheckId) => list.push({ id, verdict: 'unknown' });

  if (blankShows(state, src, aspect)) add('blank', 'empty', 0, true);
  if (state.head) {
    const pct = Math.round(headRatio(g, src, aspect, state.head) * 100);
    add('head', pct < Math.round(head.min * 100) ? 'small' : pct > Math.round(head.max * 100) ? 'big' : state.head.source === 'auto' && 'guess', pct, rules.head && (pct < Math.round(head.min * 100) || pct > Math.round(head.max * 100)));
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
  const clear = seeThrough && state.backdrop?.colour === CLEAR;
  if (!anyBackground) { if (clear) add('background', 'clear', 0, true); else if (!m.backdrop) unknown('background'); else add('background', m.backdrop.spread > T.MAX_BACKDROP_SPREAD ? 'busy' : m.backdrop.distance > T.MAX_BACKDROP_DISTANCE && 'colour', 0, rules.background); }
  if (state.backdrop && !clear && m.outline !== undefined) add('edge', m.outline > T.MAX_FAINT_EDGE && 'faint');
  const bigger = enlargement(g, src, out);
  add('resolution', bigger > T.MAX_ENLARGE && 'small', Math.round(bigger * 100));
  if (official) add('edits', g.flipX ? 'flipped' : state.coat ? 'coat' : state.backdrop ? 'background' : Object.values(state.adjust).some((v) => v !== 0) && 'colour');
  return list;
}
