import { CROWN_COVER, CUTOUT_REACH } from '../../config/thresholds';
import { frameToSource } from '../geometry/crop';
import type { Face, Geometry, Head, Point, Size } from '../types';
import type { Area, Cutout } from './mask';

const around = (points: Point[]): Area => {
  const xs = points.map((p) => Math.min(1, Math.max(0, p.x))), ys = points.map((p) => Math.min(1, Math.max(0, p.y))), x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
};
const corners = (g: Geometry, src: Size, aspect: number) => [0, 1].flatMap((x) => [0, 1].map((y) => frameToSource(g, src, aspect, { x, y })));

/** The part of the photo to cut out: the head with room to move, plus the crop. Smaller than the whole photo, so hair gets more detail. */
export function cutoutArea(g: Geometry, src: Size, aspect: number, head?: Head): Area {
  const points = corners(g, src, aspect);
  if (head) {
    const dx = (head.crown.x - head.chin.x) * src.width, dy = (head.crown.y - head.chin.y) * src.height, r = Math.hypot(dx, dy) * CUTOUT_REACH;
    const c = { x: (head.crown.x + head.chin.x) / 2, y: (head.crown.y + head.chin.y) / 2 };
    for (const s of [-1, 1]) points.push({ x: c.x + (s * r) / src.width, y: c.y + (s * r) / src.height });
  }
  return around(points);
}
export function covers(area: Area, g: Geometry, src: Size, aspect: number): boolean {
  const need = around(corners(g, src, aspect)), e = 0.002;
  return need.x >= area.x - e && need.y >= area.y - e && need.x + need.width <= area.x + area.width + e && need.y + need.height <= area.y + area.height + e;
}
/** Pixels to give the model: short side near 512 and both sides a multiple of 32, as it was trained. */
export function modelSize(area: Area, src: Size, quarter: number): Size {
  let w = area.width * src.width, h = area.height * src.height;
  if (quarter % 2) [w, h] = [h, w];
  const k = Math.min(512 / Math.min(w, h), 1024 / Math.max(w, h)), fit = (v: number) => Math.max(32, Math.round((v * k) / 32) * 32);
  return { width: fit(w), height: fit(h) };
}

/** The real top of the hair or head covering, read from the cutout by walking up from the forehead. */
export function findCrown(c: Cutout, face: Face, src: Size): Head | undefined {
  const chin = { x: face.chin.x * src.width, y: face.chin.y * src.height }, brow = { x: face.forehead.x * src.width, y: face.forehead.y * src.height };
  const up = { x: brow.x - chin.x, y: brow.y - chin.y }; // one step of 1 is chin to upper forehead
  const inside = (t: number, s: number) => {
    const x = ((chin.x + up.x * t - up.y * s) / src.width - c.area.x) / c.area.width, y = ((chin.y + up.y * t + up.x * s) / src.height - c.area.y) / c.area.height;
    if (x < 0 || y < 0 || x >= 1 || y >= 1) return undefined;
    return c.alpha[Math.floor(y * c.height) * c.width + Math.floor(x * c.width)]! > 127;
  };
  for (let t = 1; t < 2.6; t += 0.005) {
    let filled = 0, seen = 0;
    for (let s = -0.45; s <= 0.45; s += 0.03) { const v = inside(t, s); if (v === undefined) continue; seen++; if (v) filled++; }
    if (seen < 10) return undefined; // the photo ends before the head does
    if (filled / seen >= CROWN_COVER) continue;
    if (t < 1.08) return undefined; // the cutout missed the forehead, so it can't be trusted
    return { source: 'measured', chin: face.chin, crown: { x: (chin.x + up.x * t) / src.width, y: (chin.y + up.y * t) / src.height } };
  }
  return undefined;
}
