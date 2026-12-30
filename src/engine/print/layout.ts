import type { Size } from '../types';

/** All in millimetres. */
export interface SheetOptions { paper: Size; photo: Size; margin: number; gap: number; copies?: number; ruler: boolean }
export interface Sheet { page: Size; perRow: number; rows: number; max: number; places: { x: number; y: number }[]; ruler?: { x: number; y: number } }
export const RULER_MM = 50;
const RULER_ROOM = 5; // space the check ruler needs above the bottom margin

/** The tiny allowance keeps rounding in the division from losing a photo that fits exactly. */
const fit = (space: number, size: number, gap: number) => Math.max(0, Math.floor((space + gap) / (size + gap) + 1e-6));

/** Tries the paper both ways round and keeps whichever holds more. A tie stays portrait. */
export function layoutSheet({ paper, photo, margin, gap, copies, ruler }: SheetOptions): Sheet {
  const short = Math.min(paper.width, paper.height), long = Math.max(paper.width, paper.height);
  const [portrait, landscape] = [{ width: short, height: long }, { width: long, height: short }].map((page) => {
    const perRow = fit(page.width - 2 * margin, photo.width, gap), rows = fit(page.height - 2 * margin, photo.height, gap);
    return { page, perRow, rows, max: perRow * rows };
  }) as [Pick<Sheet, 'page' | 'perRow' | 'rows' | 'max'>, Pick<Sheet, 'page' | 'perRow' | 'rows' | 'max'>];
  const best = landscape.max > portrait.max ? landscape : portrait, { page, max } = best;
  const count = Math.min(max, Math.max(1, copies ?? max));
  if (!max) return { ...best, places: [] };
  const cols = Math.min(best.perRow, count), used = Math.ceil(count / cols);
  const w = cols * (photo.width + gap) - gap, h = used * (photo.height + gap) - gap;
  const room = page.height - 2 * margin - RULER_ROOM, withRuler = ruler && h <= room && page.width >= RULER_MM + 2 * margin + 20;
  const x0 = (page.width - w) / 2, y0 = withRuler ? margin + (room - h) / 2 : (page.height - h) / 2;
  return {
    ...best, places: Array.from({ length: count }, (_, i) => ({ x: x0 + (i % cols) * (photo.width + gap), y: y0 + Math.floor(i / cols) * (photo.height + gap) })),
    ruler: withRuler ? { x: margin, y: page.height - margin } : undefined,
  };
}

export interface Line { x1: number; y1: number; x2: number; y2: number }
/** Four hairlines per photo, on its exact edge. Shared by the PDF, the JPG and the preview. */
export const cutLines = (sheet: Sheet, photo: Size): Line[] => sheet.places.flatMap(({ x, y }) => {
  const r = x + photo.width, b = y + photo.height;
  return [{ x1: x, y1: y, x2: r, y2: y }, { x1: x, y1: b, x2: r, y2: b }, { x1: x, y1: y, x2: x, y2: b }, { x1: r, y1: y, x2: r, y2: b }];
});
export const rulerLines = ({ ruler: r }: Sheet): Line[] => (r ? [
  { x1: r.x, y1: r.y, x2: r.x + RULER_MM, y2: r.y },
  ...Array.from({ length: RULER_MM + 1 }, (_, i) => ({ x1: r.x + i, y1: r.y, x2: r.x + i, y2: r.y - (i % 10 ? (i % 5 ? 1 : 1.7) : 2.5) })),
] : []);
