import { CLEAR, finishMask, maskPicture, placeOn, removeSpill, rgb, type Cutout } from '../cutout/mask';
import { angleOf, frameToSource } from '../geometry/crop';
import type { EditState, Size } from '../types';
import { enlarge } from './enlarge';
import { applyTone, sharpen } from './tone';

const canvas = (w: number, h: number) => {
  const c = new OffscreenCanvas(w, h);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('no-canvas');
  return { c, ctx };
};

/**
 * Crop, resize, tone, sharpen, then swap the background. Shrinks by repeated halving, because browsers
 * other than Chrome skip pixels when shrinking a lot in one step.
 */
export function render(photo: CanvasImageSource, src: Size, state: EditState, out: Size, background: string | null, cutout?: Cutout): ImageData {
  const scale = out.height / (state.geometry.crop.height * src.height);
  const image = scale > 1.01 ? bigger(photo, src, state, out) : smaller(photo, src, state, out, scale);
  applyTone(image.data, state.adjust);
  // Enlarged pictures start out a little soft.
  sharpen(image.data, out.width, out.height, Math.min(100, state.adjust.sharpen + (scale > 1.01 ? Math.min(35, (scale - 1) * 50) : 0)));
  const b = state.backdrop;
  if (b && cutout) {
    const { image: picture, area } = maskPicture(finishMask(cutout, b, src), cutout), mask = canvas(picture.width, picture.height), { c, ctx } = canvas(out.width, out.height);
    mask.ctx.putImageData(picture, 0, 0);
    place(ctx, src, state, out, scale);
    ctx.drawImage(mask.c, area.x * src.width, area.y * src.height, area.width * src.width, area.height * src.height);
    const { data } = ctx.getImageData(0, 0, out.width, out.height), alpha = new Uint8Array(out.width * out.height);
    for (let i = 0; i < alpha.length; i++) alpha[i] = data[i * 4 + 3]!;
    c.width = c.height = mask.c.width = mask.c.height = 0;
    removeSpill(image.data, alpha, out.width, out.height, out.height);
    placeOn(image.data, alpha, b.colour === CLEAR ? (background ? rgb(background) : null) : rgb(b.colour));
  } else if (background) placeOn(image.data, [], rgb(background));
  return image;
}
function place(ctx: OffscreenCanvasRenderingContext2D, src: Size, { geometry: g }: EditState, out: Size, scale: number) {
  ctx.imageSmoothingQuality = 'high';
  ctx.translate(out.width / 2, out.height / 2);
  ctx.scale((g.flipX ? -1 : 1) * scale, scale);
  ctx.rotate(angleOf(g));
  ctx.translate(-g.crop.cx * src.width, -g.crop.cy * src.height);
}
function smaller(photo: CanvasImageSource, src: Size, state: EditState, out: Size, scale: number): ImageData {
  let steps = Math.max(0, Math.floor(Math.log2(1 / scale)));
  while (steps > 0 && out.width * out.height * 4 ** steps > 16_000_000) steps--;
  const k = 2 ** steps;
  let { c, ctx } = canvas(out.width * k, out.height * k);
  place(ctx, src, state, { width: c.width, height: c.height }, scale * k);
  ctx.drawImage(photo, 0, 0, src.width, src.height);
  for (; steps > 0; steps--) {
    const next = canvas(c.width / 2, c.height / 2);
    next.ctx.drawImage(c, 0, 0, next.c.width, next.c.height);
    c.width = c.height = 0;
    ({ c, ctx } = next);
  }
  const image = ctx.getImageData(0, 0, out.width, out.height);
  c.width = c.height = 0;
  return image;
}
function bigger(photo: CanvasImageSource, src: Size, state: EditState, out: Size): ImageData {
  // Only the part under the crop, with a few pixels around it for the filter.
  const at = [0, 1].flatMap((x) => [0, 1].map((y) => frameToSource(state.geometry, src, out.width / out.height, { x, y })));
  const edge = (v: number[], size: number) => { const lo = Math.max(0, Math.floor(Math.min(...v) * size) - 4), hi = Math.min(size, Math.ceil(Math.max(...v) * size) + 4); return [lo, Math.max(1, hi - lo)] as const; };
  const [x, w] = edge(at.map((p) => p.x), src.width), [y, h] = edge(at.map((p) => p.y), src.height), { c, ctx } = canvas(w, h);
  ctx.drawImage(photo, -x, -y);
  const px = ctx.getImageData(0, 0, w, h);
  c.width = c.height = 0;
  return enlarge(px, { x, y }, src, state, out);
}
