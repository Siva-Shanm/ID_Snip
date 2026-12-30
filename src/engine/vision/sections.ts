import type { Face, Point, Size } from '../types';

export interface Area extends Size { x: number; y: number }

/** Overlapping squares covering the photo. Half overlap, so a face is whole in at least one. */
export function sections(src: Size, share: number): Area[] {
  const side = Math.round(Math.min(src.width, src.height) * share);
  const starts = (length: number) => {
    const n = Math.ceil((length - side) / (side / 2)) + 1;
    return Array.from({ length: n }, (_, i) => Math.round(((length - side) * i) / Math.max(1, n - 1)));
  };
  return starts(src.height).flatMap((y) => starts(src.width).map((x) => ({ x, y, width: side, height: side })));
}
export function fromSection(f: Face, a: Area, src: Size): Face {
  const p = (q: Point): Point => ({ x: (a.x + q.x * a.width) / src.width, y: (a.y + q.y * a.height) / src.height });
  return {
    ...f, eyes: [p(f.eyes[0]), p(f.eyes[1])], chin: p(f.chin), forehead: p(f.forehead),
    box: { ...p(f.box), width: (f.box.width * a.width) / src.width, height: (f.box.height * a.height) / src.height },
  };
}
const centre = ({ box }: Face) => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
/** The same face turns up in neighbouring sections. Keeps the first of each. */
export const distinct = (faces: Face[]) => faces.filter((f, i) => !faces.slice(0, i).some((g) => {
  const a = centre(f), b = centre(g);
  return Math.abs(a.x - b.x) < Math.max(f.box.width, g.box.width) / 2 && Math.abs(a.y - b.y) < Math.max(f.box.height, g.box.height) / 2;
}));
