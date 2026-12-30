import type { Point, Size } from '../types';

/** Everything the app needs to know about a coat picture. Adding one means a file, an entry here and one in models/manifest.json. */
export interface CoatTemplate extends Size {
  id: string; cut: 'suit' | 'blazer'; colour: 'black' | 'charcoal' | 'navy';
  /** The middle of the neck, level with the lowest point of the collar. Picture pixels, like the rest. */
  neck: Point;
  /** How wide a neck the collar is made for. */
  neckWidth: number;
  /** How far under the chin the collar's lowest point sits, in neck widths. */
  drop: number;
  /** Where the collar's two sides stand highest. The back of the collar runs between them, behind the neck. */
  back: readonly [Point, Point];
  /** What the inside of the collar looks like. */
  lining: string;
}
const suit = { cut: 'suit', width: 1467, height: 1140, neck: { x: 736, y: 535 }, neckWidth: 272, drop: 0.42, back: [{ x: 596, y: 418 }, { x: 872, y: 372 }], lining: '#b9babf' } as const;
const blazer = { cut: 'blazer', width: 1308, height: 960, neck: { x: 654, y: 393 }, neckWidth: 330, drop: 0.62, back: [{ x: 486, y: 184 }, { x: 822, y: 184 }] } as const;
const LINING = { black: '#161618', charcoal: '#33363b', navy: '#17203d' };
export const COATS: CoatTemplate[] = [suit, blazer].flatMap((shape) => (['black', 'charcoal', 'navy'] as const).map((colour) => ({ id: `${shape.cut}-${colour}`, colour, lining: LINING[colour], ...shape })));
export const coatUrl = (id: string) => `/models/coats-1/${id}.webp`;
export const coatOf = (id: string) => COATS.find((c) => c.id === id);
