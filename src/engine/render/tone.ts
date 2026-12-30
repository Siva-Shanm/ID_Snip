import type { Adjust } from '../types';

// White balance gains in linear light. The neutral picker below inverts exactly this.
const TEMP = 0.35, TINT = 0.25;
const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toSrgb = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

function curve(a: Adjust, gain: number): Uint8ClampedArray {
  const lut = new Uint8ClampedArray(256);
  const linearGain = gain * 2 ** ((a.exposure / 100) * 1.5);
  const c = a.contrast / 100;
  for (let i = 0; i < 256; i++) {
    let v = Math.min(1, toSrgb(toLinear(i / 255) * linearGain));
    v = v ** (2 ** (-a.brightness / 100));
    v = c >= 0 ? v + (v * v * (3 - 2 * v) - v) * c : v + (0.5 - v) * -c * 0.5;
    v += (a.shadows / 100) * 0.9 * v * (1 - v) ** 3 + (a.highlights / 100) * 0.9 * v ** 3 * (1 - v);
    lut[i] = v * 255;
  }
  return lut;
}

const isNeutral = (a: Adjust) => Object.entries(a).every(([k, v]) => k === 'sharpen' || v === 0);

/** Colour and light, in place. Used by both the preview and the export. */
export function applyTone(px: Uint8ClampedArray, a: Adjust): void {
  if (isNeutral(a)) return;
  const t = (a.temperature / 100) * TEMP;
  const r = curve(a, Math.exp(t)), g = curve(a, Math.exp((-a.tint / 100) * TINT)), b = curve(a, Math.exp(-t));
  const sat = 1 + (a.saturation / 100) * 0.4; // small range on purpose
  for (let i = 0; i < px.length; i += 4) {
    const R = r[px[i]!]!, G = g[px[i + 1]!]!, B = b[px[i + 2]!]!;
    if (sat === 1) { px[i] = R; px[i + 1] = G; px[i + 2] = B; continue; }
    const y = 0.2126 * R + 0.7152 * G + 0.0722 * B;
    px[i] = y + (R - y) * sat; px[i + 1] = y + (G - y) * sat; px[i + 2] = y + (B - y) * sat;
  }
}

/** Temperature and tint that turn the given colour grey. */
export function neutralise(r: number, g: number, b: number): Pick<Adjust, 'temperature' | 'tint'> {
  const [R, G, B] = [r, g, b].map((v) => toLinear(Math.min(254, Math.max(2, v)) / 255)) as [number, number, number];
  const clamp = (v: number) => Math.round(Math.min(100, Math.max(-100, v * 100)));
  return { temperature: clamp(Math.log(B / R) / (2 * TEMP)), tint: clamp(Math.log(G / Math.sqrt(R * B)) / TINT) };
}

/** Unsharp mask on brightness only, with the change capped so edges don't grow halos. */
export function sharpen(px: Uint8ClampedArray, w: number, h: number, amount: number): void {
  if (amount <= 0 || w < 3 || h < 3) return;
  const y = new Float32Array(w * h), tmp = new Float32Array(w * h);
  for (let i = 0, j = 0; i < y.length; i++, j += 4) y[i] = 0.2126 * px[j]! + 0.7152 * px[j + 1]! + 0.0722 * px[j + 2]!;
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
    const i = r * w + c;
    tmp[i] = (y[c ? i - 1 : i]! + 2 * y[i]! + y[c < w - 1 ? i + 1 : i]!) / 4;
  }
  const k = (amount / 100) * 1.2, cap = 14;
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
    const i = r * w + c, j = i * 4;
    const blur = (tmp[r ? i - w : i]! + 2 * tmp[i]! + tmp[r < h - 1 ? i + w : i]!) / 4;
    const d = Math.min(cap, Math.max(-cap, (y[i]! - blur) * k));
    px[j] = px[j]! + d; px[j + 1] = px[j + 1]! + d; px[j + 2] = px[j + 2]! + d;
  }
}
