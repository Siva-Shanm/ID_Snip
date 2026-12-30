import type { Backdrop } from './cutout/mask';

export interface Size { width: number; height: number }
export interface Point { x: number; y: number }

export interface Geometry {
  rotateQuarter: 0 | 1 | 2 | 3;
  /** Clockwise, before any flip. */
  straightenDeg: number;
  flipX: boolean;
  /** Centre and height of the crop, normalised to the source. The crop turns about its centre. */
  crop: { cx: number; cy: number; height: number };
}
/** Crown and chin as normalised source points, so they survive rotation. 'auto' is a guess, 'measured' comes from the cutout. */
export interface Head { crown: Point; chin: Point; source: 'auto' | 'measured' | 'manual' }

/** All values run from -100 to 100, except sharpen: 0 to 100. */
export interface Adjust {
  exposure: number; brightness: number; contrast: number;
  temperature: number; tint: number; saturation: number;
  shadows: number; highlights: number; sharpen: number;
}
export const NO_ADJUST: Adjust = {
  exposure: 0, brightness: 0, contrast: 0, temperature: 0, tint: 0, saturation: 0, shadows: 0, highlights: 0, sharpen: 0,
};
/** The collar's lowest point as a share of the photo. `scale` is the neck width it's sized for, as a share of the photo's height. The rotation is in degrees, before the photo is turned. */
export interface Coat { id: string; x: number; y: number; scale: number; rotation: number; widthScale: number }
export interface EditState { geometry: Geometry; head?: Head; adjust: Adjust; /** Only set once the cutout is ready. */ backdrop?: Backdrop; /** Needs a backdrop. */ coat?: Coat }

/** Landmarks normalised to the source. `eyes` go left to right as seen in an upright photo. */
export interface Face {
  eyes: [Point, Point]; chin: Point; forehead: Point;
  box: { x: number; y: number; width: number; height: number };
  /** Scores from 0 to 1. */
  look?: { blink: number; open: number; smile: number };
  /** Degrees away from looking straight at the camera. */
  turn?: { yaw: number; pitch: number };
}
export interface HeadTarget { headHeight: number; topMargin: number }
export type ImageFormat = 'jpg' | 'png' | 'webp';
export type FileFormat = ImageFormat | 'pdf';
export const MIME = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', pdf: 'application/pdf' } as const;
