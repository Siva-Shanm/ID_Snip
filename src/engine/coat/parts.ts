import { FACE_TO_NECK, NECK_RANGE } from '../../config/thresholds';
import { boxBlur, type Area } from '../cutout/mask';
import type { Head, Point, Size } from '../types';

/** What the coat needs to know about the person. All maps cover `area` of the unturned photo. */
export interface Parts extends Size {
  area: Area;
  /** Four values per pixel: how much of the person stays, how much goes in front of the coat, then 0 and 255. */
  maps: Uint8ClampedArray<ArrayBuffer>;
  /** Neck colour to paint over the old collar, with its own transparency. */
  skin: Uint8ClampedArray<ArrayBuffer>;
  /** The middle of the neck just under the chin, as a share of the photo, and its width as a share of the photo's height. */
  neck: Point & { width: number };
  /** Brightness of the photo, for matching the coat: a factor for red, green and blue. */
  light: [number, number, number];
  /** Why the coat may not sit right by itself. */
  doubt?: 'covered' | 'hidden';
}
/** The model's scores for one picture, one array per class. */
export interface Classes { hair: Float32Array; body: Float32Array; face: Float32Array; clothes: Float32Array; other: Float32Array }

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const sure = (v: number) => clamp((v - 0.3) / 0.4, 0, 1);

/** Where a point of the unturned photo part lands after quarter turns, in pixels of the turned one. And back. */
const turned = (p: Point, { width: w, height: h }: Size, quarter: number): Point => (quarter === 1 ? { x: w - p.y, y: p.x } : quarter === 2 ? { x: w - p.x, y: h - p.y } : quarter === 3 ? { x: p.y, y: h - p.x } : p);
const unturned = (p: Point, { width: w, height: h }: Size, quarter: number): Point => (quarter === 1 ? { x: p.y, y: w - p.x } : quarter === 2 ? { x: w - p.x, y: h - p.y } : quarter === 3 ? { x: h - p.y, y: p.x } : p);
function turnPixels(a: Uint8ClampedArray<ArrayBuffer>, s: Size, quarter: number): Uint8ClampedArray<ArrayBuffer> {
  if (!quarter) return a;
  const to = quarter % 2 ? { width: s.height, height: s.width } : s, out = new Uint8ClampedArray(a.length);
  for (let y = 0; y < to.height; y++) for (let x = 0; x < to.width; x++) {
    const p = turned({ x: x + 0.5, y: y + 0.5 }, s, quarter), i = (Math.floor(p.y) * s.width + Math.floor(p.x)) * 4, j = (y * to.width + x) * 4;
    for (let c = 0; c < 4; c++) out[j + c] = a[i + c]!;
  }
  return out;
}

/** The part of the photo the model should look at: the head, the neck and some of the shoulders. */
export function partsArea(head: Head, src: Size): Area {
  const chin = { x: head.chin.x * src.width, y: head.chin.y * src.height }, up = { x: head.crown.x * src.width - chin.x, y: head.crown.y * src.height - chin.y };
  const r = Math.hypot(up.x, up.y) * 1.2, c = { x: chin.x + up.x * 0.2, y: chin.y + up.y * 0.2 };
  const x = Math.max(0, c.x - r), y = Math.max(0, c.y - r), right = Math.min(src.width, c.x + r), bottom = Math.min(src.height, c.y + r);
  return { x: x / src.width, y: y / src.height, width: (right - x) / src.width, height: (bottom - y) / src.height };
}

/**
 * Turns the model's classes into the layers of the picture. `px` is the upright picture the classes belong to,
 * `faceWidth` a share of the photo's height.
 */
export function findParts(cls: Classes, px: Uint8ClampedArray, size: Size, area: Area, head: Head, faceWidth: number | undefined, src: Size, quarter: number): Parts {
  const { width: w, height: h } = size, n = w * h, flat = quarter % 2 ? { width: h, height: w } : { width: w, height: h }, unit = flat.height / (area.height * src.height);
  const here = (p: Point) => turned({ x: ((p.x - area.x) / area.width) * flat.width, y: ((p.y - area.y) / area.height) * flat.height }, size, quarter);
  const chin = here(head.chin), crown = here(head.crown), H = Math.max(8, Math.hypot(crown.x - chin.x, crown.y - chin.y));
  const face = (faceWidth ?? 0) * src.height * unit || H * 0.62, at = (x: number, y: number) => clamp(Math.round(y), 0, h - 1) * w + clamp(Math.round(x), 0, w - 1);

  // The neck: how wide the skin is, row by row, just under the chin.
  const rows: { mid: number; width: number }[] = [];
  let covered = 0, headArea = 0;
  for (let y = Math.max(0, Math.round(chin.y + H * 0.03)); y < Math.min(h, chin.y + H * 0.16); y++) {
    const skin = (x: number) => cls.body[at(x, y)]! + cls.face[at(x, y)]! > 0.5;
    if (!skin(chin.x)) continue;
    let l = Math.round(chin.x), r = l;
    while (l > 0 && skin(l - 1)) l--;
    while (r < w - 1 && skin(r + 1)) r++;
    rows.push({ mid: (l + r) / 2, width: r - l + 1 });
  }
  rows.sort((a, b) => a.width - b.width);
  const middle = rows[rows.length >> 1], usual = face * FACE_TO_NECK, seen = !!middle && rows.length >= 3 && middle.width > face * NECK_RANGE[0] && middle.width < face * NECK_RANGE[1];
  const width = seen ? Math.max(middle.width, face * 0.6) : usual, // hair can hide the sides of a neck
     nx = seen && Math.abs(middle.mid - chin.x) < H * 0.15 ? middle.mid : chin.x;

  // A scarf or hood counts as clothes to the model, so look for clothes where the hair would be.
  for (let y = Math.max(0, Math.round(crown.y)); y < chin.y - H * 0.35; y++) for (let x = Math.max(0, Math.round(chin.x - H * 0.55)); x < Math.min(w, chin.x + H * 0.55); x++) {
    const i = y * w + x, cloth = cls.clothes[i]! + cls.other[i]!, person = cloth + cls.hair[i]! + cls.face[i]! + cls.body[i]!;
    if (person > 0.5) { headArea++; if (cloth > 0.5) covered++; }
  }
  const scarf = covered > headArea * 0.2;

  // Around the hair, the cutout knows the fine strands better than these classes do. So near the head it only matters whether a spot is closer to hair or to clothes.
  const around = new Float32Array(n * 2), reach = Math.max(1, Math.round(H * 0.03));
  for (let i = 0; i < n; i++) { around[i * 2] = cls.hair[i]! + cls.face[i]! + cls.body[i]!; around[i * 2 + 1] = cls.clothes[i]!; }
  const nearby = boxBlur(boxBlur(around, w, h, 2, reach), w, h, 2, reach);

  // The old collar leaves a thin rim on the skin next to it, so the new neck reaches a little way over that.
  const bare = boxBlur(boxBlur(around, w, h, 2, Math.max(1, Math.round(H * 0.008))), w, h, 2, Math.max(1, Math.round(H * 0.008)));

  const maps = new Uint8ClampedArray(n * 4), skin = new Uint8ClampedArray(n * 4), own = new Float32Array(n * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, below = y - chin.y, side = Math.abs(x - nx), hair = cls.hair[i]!, jaw = cls.face[i]!, other = side > width * 0.6 && below < -H * 0.1 ? cls.other[i]! : 0, body = cls.body[i]!;
    // Necks get wider towards the shoulders.
    const column = (half: number, spread: number) => clamp(half + Math.max(0, below) * spread - side, 0, 1) * clamp((chin.y + width * 1.3 - y) / 4, 0, 1);
    const mine = nearby[i * 2]!, cloth = nearby[i * 2 + 1]!, fringe = clamp(mine * 12 - 0.5, 0, 1) * clamp((mine / (mine + cloth + 1e-6) - 0.62) / 0.2, 0, 1);
    let keep = Math.max(sure(hair + jaw + other + body * column(width * 0.65, 0.6)), below < 0 ? fringe : fringe * clamp(1 - below / (H * 0.1), 0, 1) * (side > width * 0.65 ? 1 : 0)), patch = 0;
    if (scarf) keep = Math.max(keep, clamp((H * 0.35 - below) / 4, 0, 1));
    else {
      patch = below > -H * 0.12 ? column(width * 0.5 * clamp(1 + below / (H * 0.12), 0, 1), 0.35) * (1 - clamp((bare[i * 2]! - 0.7) / 0.28, 0, 1)) : 0;
      keep = Math.max(keep, patch);
    }
    maps[i * 4] = keep * 255; maps[i * 4 + 1] = clamp(((scarf ? hair + jaw : hair + jaw + other) - 0.5) / 0.4, 0, 1) * 255; maps[i * 4 + 3] = 255;
    skin[i * 4 + 3] = patch * 255;
    const weight = below > -H * 0.02 && cls.body[i]! > 0.8 ? 1 : below > -H * 0.25 && cls.face[i]! > 0.8 ? 0.02 : 0;
    for (let c = 0; c < 3; c++) own[i * 4 + c] = px[i * 4 + c]! * weight;
    own[i * 4 + 3] = weight;
  }
  // Neck colour spread out from the skin that shows. Further away it settles on the average.
  const near = boxBlur(boxBlur(own, w, h, 4, Math.max(2, Math.round(H * 0.05))), w, h, 4, Math.max(2, Math.round(H * 0.05))), all = [0, 0, 0, 1e-6];
  for (let i = 0; i < own.length; i++) all[i % 4]! += own[i]!;
  for (let i = 0; i < n; i++) {
    // Darker under the chin and towards the sides, or it looks like a flat sticker.
    const below = Math.max(0, Math.floor(i / w) - chin.y), side = Math.min(1, Math.abs((i % w) - nx) / (width * 0.55)), shade = 1 - 0.16 * Math.exp(-below / (H * 0.07)) - 0.14 * side ** 3;
    for (let c = 0; c < 3; c++) skin[i * 4 + c] = ((near[i * 4 + c]! + (all[c]! / all[3]!) * 0.02) / (near[i * 4 + 3]! + 0.02)) * shade;
  }

  const back = unturned({ x: nx, y: chin.y }, size, quarter);
  return {
    ...flat, area, maps: turnPixels(maps, size, quarter), skin: turnPixels(skin, size, quarter), light: lightOf(px),
    neck: { x: area.x + (back.x / flat.width) * area.width, y: area.y + (back.y / flat.height) * area.height, width: width / unit / src.height },
    doubt: scarf ? 'covered' : seen ? undefined : 'hidden',
  };
}

/** Judged from the brightest spots, not the face, so skin tone doesn't change the coat. */
export function lightOf(px: Uint8ClampedArray): [number, number, number] {
  const count = new Uint32Array(256), y = (i: number) => Math.round(0.2126 * px[i]! + 0.7152 * px[i + 1]! + 0.0722 * px[i + 2]!);
  for (let i = 0; i < px.length; i += 4) count[y(i)]!++;
  let from = 255, seen = 0;
  while (from > 0 && (seen += count[from]!) < px.length / 4 * 0.03) from--;
  const sum = [0, 0, 0];
  let n = 0;
  for (let i = 0; i < px.length; i += 4) if (y(i) >= from) { for (let c = 0; c < 3; c++) sum[c]! += px[i + c]!; n++; }
  const mean = sum.map((v) => Math.max(1, v / Math.max(1, n))), level = (mean[0]! + mean[1]! + mean[2]!) / 3, gain = clamp(level / 225, 0.8, 1.05);
  return mean.map((v) => gain * clamp(v / level, 0.95, 1.05)) as [number, number, number];
}
