import { CROWN_ABOVE_FOREHEAD, MAX_STRAIGHTEN } from '../../config/thresholds';
import type { Face, Geometry, Head, HeadTarget, Point, Size } from '../types';

export const angleOf = (g: Geometry) => ((g.rotateQuarter * 90 + g.straightenDeg) * Math.PI) / 180;
const rotate = (p: Point, a: number): Point => ({
  x: Math.cos(a) * p.x - Math.sin(a) * p.y, y: Math.sin(a) * p.x + Math.cos(a) * p.y,
});
const scaleTo = (p: Point, s: Size): Point => ({ x: p.x * s.width, y: p.y * s.height });
const mid = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/** Frame position (0 to 1 each way) to normalised source position. */
export function frameToSource(g: Geometry, src: Size, aspect: number, p: Point): Point {
  const h = g.crop.height * src.height;
  const dx = (p.x - 0.5) * h * aspect;
  const d = rotate({ x: g.flipX ? -dx : dx, y: (p.y - 0.5) * h }, -angleOf(g));
  return { x: g.crop.cx + d.x / src.width, y: g.crop.cy + d.y / src.height };
}
export function sourceToFrame(g: Geometry, src: Size, aspect: number, p: Point): Point {
  const h = g.crop.height * src.height;
  const d = rotate({ x: (p.x - g.crop.cx) * src.width, y: (p.y - g.crop.cy) * src.height }, angleOf(g));
  return { x: (g.flipX ? -d.x : d.x) / (h * aspect) + 0.5, y: d.y / h + 0.5 };
}

/** True when part of the crop lies outside the photo. Half a pixel of slack covers rounding. */
export function hasBlank(g: Geometry, src: Size, aspect: number): boolean {
  const ex = 0.5 / src.width, ey = 0.5 / src.height;
  return [0, 1].some((x) => [0, 1].some((y) => {
    const p = frameToSource(g, src, aspect, { x, y });
    return p.x < -ex || p.x > 1 + ex || p.y < -ey || p.y > 1 + ey;
  }));
}

/** Largest crop centred on the photo, keeping rotation and flip. */
export function fitCentred(g: Geometry, src: Size, aspect: number): Geometry {
  const at = (height: number): Geometry => ({ ...g, crop: { cx: 0.5, cy: 0.5, height } });
  let lo = 0, hi = 4 * Math.max(1, src.width / src.height);
  for (let i = 0; i < 40; i++) {
    const m = (lo + hi) / 2;
    if (hasBlank(at(m), src, aspect)) hi = m; else lo = m;
  }
  return at(lo);
}

export const pan = (g: Geometry, src: Size, aspect: number, dx: number, dy: number): Geometry => {
  const c = frameToSource(g, src, aspect, { x: 0.5 - dx, y: 0.5 - dy });
  return { ...g, crop: { ...g.crop, cx: Math.min(1, Math.max(0, c.x)), cy: Math.min(1, Math.max(0, c.y)) } };
};
/** Zoom by `factor` (over 1 enlarges the photo), keeping the point under `at` still. */
export function zoom(g: Geometry, src: Size, aspect: number, factor: number, at: Point = { x: 0.5, y: 0.5 }): Geometry {
  const height = Math.min(4, Math.max(0.03, g.crop.height / factor));
  const next = { ...g, crop: { ...g.crop, height } };
  const before = frameToSource(g, src, aspect, at), after = frameToSource(next, src, aspect, at);
  return { ...next, crop: { height, cx: g.crop.cx + before.x - after.x, cy: g.crop.cy + before.y - after.y } };
}

/** Crown is an estimate: landmark models stop at the forehead and can't see the top of the hair. */
export function headFromFace(face: Face, src: Size): Head {
  const f = scaleTo(face.forehead, src), c = scaleTo(face.chin, src), k = CROWN_ABOVE_FOREHEAD;
  return {
    chin: face.chin, source: 'auto',
    crown: { x: (f.x + (f.x - c.x) * k) / src.width, y: (f.y + (f.y - c.y) * k) / src.height },
  };
}

export const headRatio = (g: Geometry, src: Size, aspect: number, head: Head) =>
  sourceToFrame(g, src, aspect, head.chin).y - sourceToFrame(g, src, aspect, head.crown).y;

/** Scale and place the crop so the head meets the target, keeping the current rotation. */
export function fitHead(g: Geometry, src: Size, head: Head, target: HeadTarget, midline?: Point): Geometry {
  const a = angleOf(g);
  const crown = rotate(scaleTo(head.crown, src), a), chin = rotate(scaleTo(head.chin, src), a);
  const headHeight = chin.y - crown.y;
  if (headHeight <= 1) return g;
  const height = headHeight / target.headHeight;
  const x = midline ? rotate(scaleTo(midline, src), a).x : mid(crown, chin).x;
  const c = rotate({ x, y: crown.y + (0.5 - target.topMargin) * height }, -a);
  return { ...g, crop: { cx: c.x / src.width, cy: c.y / src.height, height: height / src.height } };
}

/** Level the eyes, then size and centre the head. */
export function autoAlign(face: Face, src: Size, target: HeadTarget, flipX = false, known?: Head): { geometry: Geometry; head: Head } {
  const [l, r] = face.eyes.map((e) => scaleTo(e, src)) as [Point, Point];
  const deg = (-Math.atan2(r.y - l.y, r.x - l.x) * 180) / Math.PI;
  const quarter = Math.round(deg / 90);
  const straightenDeg = Math.min(MAX_STRAIGHTEN, Math.max(-MAX_STRAIGHTEN, Math.round((deg - quarter * 90) * 10) / 10));
  const base: Geometry = {
    rotateQuarter: (((quarter % 4) + 4) % 4) as Geometry['rotateQuarter'], straightenDeg, flipX,
    crop: { cx: 0.5, cy: 0.5, height: 1 },
  };
  const head = known ?? headFromFace(face, src);
  return { head, geometry: fitHead(base, src, head, target, mid(mid(...face.eyes), face.chin)) };
}

/** Over 1 means the export would have to invent pixels. */
export const enlargement = (g: Geometry, src: Size, out: Size) => out.height / (g.crop.height * src.height);
