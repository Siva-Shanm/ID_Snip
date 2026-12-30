import type { Photo } from '../../app/store';
import { edgesOf, maskPicture, removeSpill, touchUp, type Backdrop, type Cutout } from '../../engine/cutout/mask';
import { applyTone, sharpen } from '../../engine/render/tone';
import type { Adjust, Point } from '../../engine/types';

/** `photo` never changes. `base` is the same with the background taken out. `work` has the light and colour applied. */
interface Layer { canvas: HTMLCanvasElement; photo: ImageData; base: ImageData; work: ImageData;
  /** The mask with everything but the newest stroke, so drawing doesn't redo all of them on every move. */
  settled?: { c: Cutout; feather: number; shift: number; strokes: Backdrop['strokes']; mask: Uint8Array<ArrayBuffer> };
}
/** Half the size each way, for the draft. */
function halve(c: Cutout): Cutout {
  const width = c.width >> 1, height = c.height >> 1, alpha = new Uint8Array(width * height), a = c.alpha, w = c.width;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) { const i = y * 2 * w + x * 2; alpha[y * width + x] = (a[i]! + a[i + 1]! + a[i + w]! + a[i + w + 1]!) / 4; }
  return { width, height, alpha, area: c.area };
}
const canvasOf = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return { c, ctx: c.getContext('2d', { willReadFrequently: true })! }; };

/**
 * The same tone and mask code as the export, run on the small preview copy. While something moves it
 * works on a half-size draft to keep up on phones, then redraws at full preview size.
 */
export class TonedPreview {
  private full: Layer; private draft: Layer;
  private small?: { of: Cutout; c: Cutout };
  private last?: { a: Adjust; b?: Backdrop; c?: Cutout }; private timer = 0;
  canvas: HTMLCanvasElement;
  constructor(readonly photo: Photo, private redraw: () => void) {
    const layer = (scale: number): Layer => {
      const { c: canvas, ctx } = canvasOf(Math.max(1, Math.round(photo.preview.width * scale)), Math.max(1, Math.round(photo.preview.height * scale)));
      ctx.drawImage(photo.preview, 0, 0, canvas.width, canvas.height);
      const px = ctx.getImageData(0, 0, canvas.width, canvas.height);
      return { canvas, photo: px, base: px, work: ctx.createImageData(canvas.width, canvas.height) };
    };
    this.full = layer(1); this.draft = layer(0.5);
    this.canvas = this.full.canvas;
  }
  private mask(l: Layer, c: Cutout, b: Backdrop): Uint8Array {
    const before = b.strokes.slice(0, -1), s = l.settled;
    if (!s || s.c !== c || s.feather !== b.feather || s.shift !== b.shift || s.strokes.length !== before.length || s.strokes.some((x, i) => x !== before[i])) {
      const mask = edgesOf(c, b);
      for (const stroke of before) touchUp(mask, c, stroke, this.photo);
      l.settled = { c, feather: b.feather, shift: b.shift, strokes: before, mask };
    }
    const mask = new Uint8Array(l.settled!.mask), newest = b.strokes.at(-1);
    if (newest) touchUp(mask, c, newest, this.photo);
    return mask;
  }
  private cut(l: Layer, c: Cutout | undefined, b: Backdrop | undefined, careful: boolean) {
    if (!b || !c) { l.base = l.photo; return; }
    const { width: w, height: h } = l.photo, { image, area } = maskPicture(this.mask(l, c, b), c), small = canvasOf(image.width, image.height), { ctx } = canvasOf(w, h);
    small.ctx.putImageData(image, 0, 0);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(small.c, area.x * w, area.y * h, area.width * w, area.height * h);
    const m = ctx.getImageData(0, 0, w, h).data, alpha = new Uint8Array(w * h);
    for (let i = 0; i < alpha.length; i++) alpha[i] = m[i * 4 + 3]!;
    if (l.base === l.photo) l.base = new ImageData(w, h);
    l.base.data.set(l.photo.data);
    if (careful) removeSpill(l.base.data, alpha, w, h, h * c.area.height * 0.6);
    for (let i = 0; i < alpha.length; i++) l.base.data[i * 4 + 3] = (l.base.data[i * 4 + 3]! * alpha[i]!) / 255;
  }
  private paint({ canvas, base, work }: Layer, a: Adjust) {
    work.data.set(base.data);
    applyTone(work.data, a);
    sharpen(work.data, work.width, work.height, a.sharpen);
    canvas.getContext('2d')!.putImageData(work, 0, 0);
    this.canvas = canvas;
  }
  update(a: Adjust, b?: Backdrop, c?: Cutout) {
    const was = this.last;
    // The colour behind the person is drawn by the stage, so changing it costs nothing here.
    const same = was && was.c === c && !was.b === !b && was.b?.feather === b?.feather && was.b?.shift === b?.shift && was.b?.strokes === b?.strokes;
    if (same && was.a === a) return;
    this.last = { a, b, c };
    clearTimeout(this.timer);
    if (!was && !b) return this.paint(this.full, a);
    if (c && this.small?.of !== c) this.small = { of: c, c: halve(c) };
    if (!same) this.cut(this.draft, this.small?.c, b, false);
    this.paint(this.draft, a);
    this.stale ||= !same;
    this.timer = window.setTimeout(() => {
      if (this.stale) this.cut(this.full, c, b, true);
      this.stale = false;
      this.paint(this.full, a); this.redraw();
    }, 150);
  }
  private stale = false;
  stop() { clearTimeout(this.timer); }
  colourAt(p: Point): [number, number, number] {
    const { data, width, height } = this.full.photo, sum = [0, 0, 0];
    let n = 0;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const x = Math.round(p.x * width) + dx, y = Math.round(p.y * height) + dy;
      if (x < 0 || y < 0 || x >= width || y >= height) continue;
      for (let c = 0; c < 3; c++) sum[c]! += data[(y * width + x) * 4 + c]!;
      n++;
    }
    return sum.map((v) => v / Math.max(1, n)) as [number, number, number];
  }
}
