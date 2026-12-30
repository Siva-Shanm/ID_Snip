import { angleOf } from '../geometry/crop';
import type { EditState, Size } from '../types';

const REACH = 3;
const sinc = (x: number) => (x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x));
// A table, because this runs millions of times.
const STEPS = 512, table = Float32Array.from({ length: REACH * STEPS + 2 }, (_, i) => (i >= REACH * STEPS ? 0 : sinc(i / STEPS) * sinc(i / STEPS / REACH)));

/**
 * Enlarging with a Lanczos filter keeps edges crisper than the browser's own scaling, which differs
 * between browsers. It only spreads the pixels that exist. It never makes up detail.
 */
export function enlarge(px: ImageData, origin: { x: number; y: number }, src: Size, { geometry: g }: EditState, out: Size): ImageData {
  const image = new ImageData(out.width, out.height), d = image.data, s = px.data, w = px.width, h = px.height;
  const k = (g.crop.height * src.height) / out.height, a = -angleOf(g), cos = Math.cos(a) * k, sin = Math.sin(a) * k;
  const wx = new Float32Array(6), wy = new Float32Array(6);
  for (let y = 0; y < out.height; y++) for (let x = 0; x < out.width; x++) {
    const dx = (x + 0.5 - out.width / 2) * (g.flipX ? -1 : 1), dy = y + 0.5 - out.height / 2;
    const u = g.crop.cx * src.width + cos * dx - sin * dy - origin.x - 0.5, v = g.crop.cy * src.height + sin * dx + cos * dy - origin.y - 0.5;
    if (u < -0.5 || v < -0.5 || u > w - 0.5 || v > h - 0.5) continue;
    const x0 = Math.floor(u) - 2, y0 = Math.floor(v) - 2;
    for (let i = 0; i < 6; i++) { wx[i] = table[(Math.abs(u - x0 - i) * STEPS + 0.5) | 0]!; wy[i] = table[(Math.abs(v - y0 - i) * STEPS + 0.5) | 0]!; }
    let R = 0, G = 0, B = 0, A = 0, W = 0;
    const lo = [255, 255, 255], hi = [0, 0, 0];
    for (let j = 0; j < 6; j++) {
      const Y = Math.min(h - 1, Math.max(0, y0 + j)) * w;
      for (let i = 0; i < 6; i++) {
        const p = (Y + Math.min(w - 1, Math.max(0, x0 + i))) * 4, f = wx[i]! * wy[j]!, al = s[p + 3]! * f;
        R += s[p]! * al; G += s[p + 1]! * al; B += s[p + 2]! * al; A += al; W += f;
        if ((i === 2 || i === 3) && (j === 2 || j === 3)) for (let c = 0; c < 3; c++) { const q = s[p + c]!; if (q < lo[c]!) lo[c] = q; if (q > hi[c]!) hi[c] = q; }
      }
    }
    if (A <= 0) continue;
    const o = (y * out.width + x) * 4, sum = [R, G, B];
    // Stops the ghost lines this filter can draw beside strong edges.
    for (let c = 0; c < 3; c++) { const slack = (hi[c]! - lo[c]!) * 0.15 + 2; d[o + c] = Math.min(hi[c]! + slack, Math.max(lo[c]! - slack, sum[c]! / A)); }
    d[o + 3] = A / W;
  }
  return image;
}
