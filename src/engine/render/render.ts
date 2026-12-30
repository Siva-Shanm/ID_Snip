import { angleOf } from '../geometry/crop';
import type { EditState, Size } from '../types';
import { applyTone, sharpen } from './tone';

const canvas = (w: number, h: number) => {
  const c = new OffscreenCanvas(w, h);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('no-canvas');
  return { c, ctx };
};

/**
 * Crop, resize, tone, sharpen. Shrinks by repeated halving, because browsers other than
 * Chrome skip pixels when shrinking a lot in one step.
 */
export function render(photo: CanvasImageSource, src: Size, state: EditState, out: Size, background: string | null): ImageData {
  const { geometry: g } = state;
  const scale = out.height / (g.crop.height * src.height);
  let steps = Math.max(0, Math.floor(Math.log2(1 / scale)));
  while (steps > 0 && out.width * out.height * 4 ** steps > 16_000_000) steps--;
  let { c, ctx } = canvas(out.width * 2 ** steps, out.height * 2 ** steps);
  if (background) { ctx.fillStyle = background; ctx.fillRect(0, 0, c.width, c.height); }
  ctx.imageSmoothingQuality = 'high';
  ctx.translate(c.width / 2, c.height / 2);
  ctx.scale((g.flipX ? -1 : 1) * scale * 2 ** steps, scale * 2 ** steps);
  ctx.rotate(angleOf(g));
  ctx.drawImage(photo, -g.crop.cx * src.width, -g.crop.cy * src.height, src.width, src.height);
  for (; steps > 0; steps--) {
    const next = canvas(c.width / 2, c.height / 2);
    next.ctx.drawImage(c, 0, 0, next.c.width, next.c.height);
    c.width = c.height = 0;
    ({ c, ctx } = next);
  }
  const image = ctx.getImageData(0, 0, out.width, out.height);
  c.width = c.height = 0;
  applyTone(image.data, state.adjust);
  sharpen(image.data, out.width, out.height, state.adjust.sharpen);
  return image;
}
