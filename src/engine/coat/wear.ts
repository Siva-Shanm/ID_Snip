import { angleOf } from '../geometry/crop';
import { applyTone } from '../render/tone';
import type { Adjust, Coat, Geometry, Point, Size } from '../types';
import { coatOf, type CoatTemplate } from './coats';
import type { Parts } from './parts';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
const turn = (p: Point, a: number): Point => ({ x: Math.cos(a) * p.x - Math.sin(a) * p.y, y: Math.sin(a) * p.x + Math.cos(a) * p.y });

/** Where the coat goes by itself: collar under the chin, level in the finished photo. */
export function placeCoat(t: CoatTemplate, parts: Parts, chin: Point, g: Geometry, src: Size): Coat {
  const a = angleOf(g), px = (p: Point) => turn({ x: p.x * src.width, y: p.y * src.height }, a), width = parts.neck.width * src.height;
  const at = turn({ x: px(parts.neck).x, y: px(chin).y + t.drop * width }, -a);
  return { id: t.id, x: at.x / src.width, y: at.y / src.height, scale: parts.neck.width, rotation: Math.round((-a * 180) / Math.PI * 10) / 10, widthScale: 1 };
}
/** Swaps to another coat in the same spot. A different cut has its collar somewhere else. */
export function swapCoat(was: Coat, t: CoatTemplate, src: Size): Coat {
  const old = coatOf(was.id);
  if (!old) return { ...was, id: t.id };
  const d = turn({ x: 0, y: (t.drop - old.drop) * was.scale * src.height }, (was.rotation * Math.PI) / 180);
  return { ...was, id: t.id, x: was.x + d.x / src.width, y: was.y + d.y / src.height };
}

function onto(ctx: Ctx, coat: Coat, src: Size, draw: (t: CoatTemplate) => void): void {
  const t = coatOf(coat.id);
  if (!t) return;
  const k = (coat.scale * src.height) / t.neckWidth;
  ctx.save();
  ctx.imageSmoothingQuality = 'high';
  ctx.translate(coat.x * src.width, coat.y * src.height);
  ctx.rotate((coat.rotation * Math.PI) / 180);
  ctx.scale(k * coat.widthScale, k);
  ctx.translate(-t.neck.x, -t.neck.y);
  draw(t);
  ctx.restore();
}
/** Draws in photo pixels, so it lines up with the photo under any crop. */
export const drawCoat = (ctx: Ctx, picture: CanvasImageSource, coat: Coat, src: Size): void => onto(ctx, coat, src, (t) => ctx.drawImage(picture, 0, 0, t.width, t.height));
/** The back of the collar. Goes behind the person, so nothing shows through between neck and collar. */
export const drawBack = (ctx: Ctx, coat: Coat, src: Size, light: Parts['light'], adjust: Adjust): void => onto(ctx, coat, src, ({ back: [l, r], neck, lining }) => {
  const px = new Uint8ClampedArray([1, 3, 5].map((i) => parseInt(lining.slice(i, i + 2), 16)).concat(255));
  litCoat(px, light, adjust);
  ctx.fillStyle = `rgb(${px[0]} ${px[1]} ${px[2]})`;
  ctx.beginPath();
  ctx.moveTo(l.x, l.y);
  ctx.quadraticCurveTo((l.x + r.x) / 2, (l.y + r.y) / 2 - (r.x - l.x) * 0.1, r.x, r.y);
  ctx.lineTo(r.x - (r.x - neck.x) * 0.2, neck.y);
  ctx.lineTo(l.x + (neck.x - l.x) * 0.2, neck.y);
  ctx.fill();
});
/** A soft shadow where the collar meets the neck. Only lands on what's already drawn. `size` is the photo's height on this canvas. */
export function shadeUnder(ctx: Ctx, picture: CanvasImageSource, coat: Coat, src: Size, size: number): void {
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  ctx.shadowColor = 'rgba(20, 10, 5, .45)'; ctx.shadowBlur = Math.max(1, coat.scale * size * 0.09);
  drawCoat(ctx, picture, coat, src);
  ctx.restore();
}
/** The coat's own pixels, matched to the photo's light and then edited along with it. */
export function litCoat(px: Uint8ClampedArray, light: Parts['light'], adjust: Adjust): void {
  for (let i = 0; i < px.length; i += 4) for (let c = 0; c < 3; c++) px[i + c] = px[i + c]! * light[c]!;
  applyTone(px, adjust);
}
/** One extra pixel all round, so nothing fades out where the photo ends. */
export function framed(data: Uint8ClampedArray, { width: w, height: h, area }: Parts) {
  const image = new ImageData(w + 2, h + 2), clamp = (v: number, hi: number) => Math.min(hi, Math.max(0, v));
  for (let y = 0; y < h + 2; y++) for (let x = 0; x < w + 2; x++) for (let c = 0, i = (clamp(y - 1, h - 1) * w + clamp(x - 1, w - 1)) * 4, j = (y * (w + 2) + x) * 4; c < 4; c++) image.data[j + c] = data[i + c]!;
  const px = area.width / w, py = area.height / h;
  return { image, area: { x: area.x - px, y: area.y - py, width: area.width + 2 * px, height: area.height + 2 * py } };
}
/** Takes off the old clothes. Both maps have the picture's size. Returns how much of each pixel goes in front of the coat. */
export function undress(px: Uint8ClampedArray, maps: Uint8ClampedArray, skin: Uint8ClampedArray): Uint8Array {
  const front = new Uint8Array(px.length / 4);
  for (let i = 0, j = 0; j < px.length; i++, j += 4) {
    const there = maps[j + 3]! / 255, k = skin[j + 3]! / 255, a = px[j + 3]! * there;
    for (let c = 0; c < 3; c++) px[j + c] = px[j + c]! * (1 - k) + skin[j + c]! * k;
    px[j + 3] = (a * maps[j]!) / 255; front[i] = (a * maps[j + 1]!) / 255;
  }
  return front;
}
/** Two spots beside the collar, for resizing by hand. Close enough to the neck to stay inside a tight crop. */
export const gripAt = (coat: Coat, src: Size, side: -1 | 1): Point => {
  const w = coat.scale * src.height, d = turn({ x: side * w * 1.1 * coat.widthScale, y: w * -0.3 }, (coat.rotation * Math.PI) / 180);
  return { x: coat.x + d.x / src.width, y: coat.y + d.y / src.height };
};
