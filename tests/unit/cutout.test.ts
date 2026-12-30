import { beforeAll, describe, expect, it } from 'vitest';
import { covers, cutoutArea, findCrown, modelSize } from '../../src/engine/cutout/area';
import { modelInput } from '../../src/engine/cutout/input';
import { CLEAR, double, finishMask, newBackdrop, placeOn, removeSpill, rgb, turnBack, type Cutout } from '../../src/engine/cutout/mask';
import { autoAlign } from '../../src/engine/geometry/crop';
import { enlarge } from '../../src/engine/render/enlarge';
import { NO_ADJUST, type Face } from '../../src/engine/types';
import { customPreset, outputFor, PRESETS } from '../../src/presets/presets';

beforeAll(() => {
  globalThis.ImageData ??= class { data: Uint8ClampedArray; constructor(public width: number, public height: number) { this.data = new Uint8ClampedArray(width * height * 4); } } as unknown as typeof ImageData;
});
const src = { width: 1000, height: 1250 };
const face: Face = { eyes: [{ x: 0.4, y: 0.42 }, { x: 0.6, y: 0.42 }], chin: { x: 0.5, y: 0.7 }, forehead: { x: 0.5, y: 0.35 }, box: { x: 0.3, y: 0.3, width: 0.4, height: 0.4 } };
/** A head shaped like an ellipse whose top is at `top`, over the whole photo. */
const headAt = (top: number): Cutout => {
  const width = 200, height = 250, alpha = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) { const cy = (top + 0.75) / 2, ry = cy - 0.0 - top; if (((x + 0.5) / width - 0.5) ** 2 / 0.25 ** 2 + ((y + 0.5) / height - cy) ** 2 / ry ** 2 < 1) alpha[y * width + x] = 255; }
  return { width, height, alpha, area: { x: 0, y: 0, width: 1, height: 1 } };
};

describe('mask', () => {
  const square = (): Cutout => { const alpha = new Uint8Array(100 * 100); for (let y = 30; y < 70; y++) alpha.fill(255, y * 100 + 30, y * 100 + 70); return { width: 100, height: 100, alpha, area: { x: 0, y: 0, width: 1, height: 1 } }; };
  const at = (m: Uint8Array, x: number, y: number) => m[y * 100 + x]!, big = { width: 1000, height: 1000 };
  it('is left alone without touch-ups', () => { const c = square(); expect(finishMask(c, newBackdrop('#FFFFFF'), big)).toEqual(c.alpha); });
  it('paints and erases where the finger went, in order', () => {
    const add = { points: [{ x: 0.1, y: 0.1 }, { x: 0.2, y: 0.1 }], radius: 0.03, soft: 0, keep: true }, wipe = { points: [{ x: 0.15, y: 0.1 }], radius: 0.02, soft: 0, keep: false };
    const m = finishMask(square(), { ...newBackdrop(CLEAR), strokes: [add, wipe] }, big);
    expect(at(m, 11, 10)).toBe(255); expect(at(m, 15, 10)).toBe(0); expect(at(m, 25, 10)).toBe(0); expect(at(m, 50, 50)).toBe(255);
  });
  it('fades a soft brush', () => {
    const m = finishMask(square(), { ...newBackdrop(CLEAR), strokes: [{ points: [{ x: 0.5, y: 0.5 }], radius: 0.1, soft: 1, keep: false }] }, big);
    expect(at(m, 50, 50)).toBeLessThan(30); expect(at(m, 55, 50)).toBeGreaterThan(80); expect(at(m, 55, 50)).toBeLessThan(200); expect(at(m, 62, 50)).toBe(255);
  });
  it('moves and softens the outline', () => {
    const c: Cutout = { width: 1000, height: 100, alpha: new Uint8Array(100_000), area: { x: 0, y: 0, width: 1, height: 1 } };
    for (let y = 0; y < 100; y++) c.alpha.fill(255, y * 1000, y * 1000 + 500);
    const row = (b: object) => { const m = finishMask(c, { ...newBackdrop(CLEAR), ...b }, { width: 1000, height: 100 }); return (x: number) => m[50 * 1000 + x]!; };
    expect(row({ shift: 100 })(503)).toBe(255); expect(row({ shift: -100 })(496)).toBe(0); expect(row({ shift: -100 })(400)).toBe(255);
    const soft = row({ feather: 100 }); expect(soft(495)).toBeLessThan(255); expect(soft(505)).toBeGreaterThan(0); expect(soft(450)).toBe(255);
  });
  it('turns back what was turned for the model', () => {
    const w = 3, h = 2, a = Float32Array.from([1, 2, 3, 4, 5, 6]);
    // Turned clockwise, the bottom-left corner comes first.
    expect([...turnBack(Float32Array.from([4, 1, 5, 2, 6, 3]), h, w, 1).data]).toEqual([...a]);
    expect([...turnBack(Float32Array.from([6, 5, 4, 3, 2, 1]), w, h, 2).data]).toEqual([...a]);
    expect([...turnBack(Float32Array.from([3, 6, 2, 5, 1, 4]), h, w, 3).data]).toEqual([...a]);
  });
  it('drops the model’s haze when doubling', () => { const d = double(Float32Array.from([0.04, 0.04, 0.97, 0.97]), 2, 2); expect(d).toMatchObject({ width: 4, height: 4 }); expect(d.alpha[0]).toBe(0); expect(d.alpha[15]).toBe(255); });
});

describe('new background', () => {
  it('is exactly the colour asked for', () => {
    const px = new Uint8ClampedArray([9, 9, 9, 255, 200, 100, 50, 255, 9, 9, 9, 0]);
    placeOn(px, [0, 255, 255], rgb('#4A90D9'));
    expect([...px]).toEqual([74, 144, 217, 255, 200, 100, 50, 255, 74, 144, 217, 255]);
  });
  it('is see-through when asked', () => { const px = new Uint8ClampedArray([9, 9, 9, 255, 1, 2, 3, 255]); placeOn(px, [0, 128], null); expect([px[3], px[7]]).toEqual([0, 128]); });
  it('takes the old wall out of blended edges', () => {
    // Dark hair fading into a white wall. Whatever's left at half strength should be dark, not grey.
    const w = 60, h = 20, px = new Uint8ClampedArray(w * h * 4), mask = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) { const x = i % w, a = Math.min(1, Math.max(0, (40 - x) / 20)); mask[i] = Math.round(a * 255); const v = 30 * a + 245 * (1 - a); px.set([v, v, v, 255], i * 4); }
    removeSpill(px, mask, w, h, 1000);
    expect(px[(10 * w + 30) * 4]).toBeLessThan(60); expect(px[(10 * w + 10) * 4]).toBe(30);
  });
});

describe('where to cut', () => {
  const target = { headHeight: 0.75, topMargin: 0.1 }, { geometry, head } = autoAlign(face, src, target);
  it('covers the crop with room to move', () => {
    const area = cutoutArea(geometry, src, 0.8, head);
    expect(covers(area, geometry, src, 0.8)).toBe(true);
    expect(covers(area, { ...geometry, crop: { ...geometry.crop, cx: geometry.crop.cx + 0.05 } }, src, 0.8)).toBe(true);
    expect(covers({ x: 0.3, y: 0.3, width: 0.2, height: 0.2 }, geometry, src, 0.8)).toBe(false);
    expect(area.x).toBeGreaterThanOrEqual(0); expect(area.y + area.height).toBeLessThanOrEqual(1);
  });
  it('feeds the model a size it can take', () => {
    expect(modelSize({ x: 0, y: 0, width: 1, height: 1 }, src, 0)).toEqual({ width: 512, height: 640 });
    expect(modelSize({ x: 0, y: 0, width: 1, height: 1 }, src, 1)).toEqual({ width: 640, height: 512 });
    const thin = modelSize({ x: 0, y: 0, width: 0.1, height: 1 }, src, 0); expect(thin.height).toBeLessThanOrEqual(1024); expect(thin.width % 32).toBe(0);
    const px = new ImageData(2, 1); px.data.set([255, 0, 0, 255, 0, 0, 0, 0]);
    expect([...modelInput(px)].map(Math.round)).toEqual([1, 1, -1, 1, -1, 1]);
  });
  it('finds the top of the hair', () => {
    for (const top of [0.18, 0.28]) { const found = findCrown(headAt(top), face, src)!; expect(found.source).toBe('measured'); expect(Math.abs(found.crown.y - top)).toBeLessThan(0.02); expect(found.crown.x).toBeCloseTo(0.5); }
  });
  it('gives up when the head runs off the photo or was missed', () => {
    const cut = headAt(0.18); cut.area = { x: 0, y: 0.25, width: 1, height: 0.75 }; cut.alpha.fill(255);
    expect(findCrown(cut, face, src)).toBeUndefined();
    expect(findCrown({ ...headAt(0.2), alpha: new Uint8Array(50_000) }, face, src)).toBeUndefined();
  });
});

describe('small photos', () => {
  const [india, passport, civil] = ['in-passport-upload', 'kw-passport', 'kw-civil-id'].map((id) => PRESETS.find((p) => p.id === id)!);
  it('uses fewer pixels where the rules allow it, and keeps the shape exact', () => {
    expect(outputFor(passport!, 5000)).toEqual({ out: { width: 800, height: 1000 }, dpi: 508 });
    const mid = outputFor(passport!, 743); expect(mid.out).toEqual({ width: 592, height: 740 }); expect(mid.dpi).toBeCloseTo(375.92);
    expect(outputFor(passport!, 100)).toEqual({ out: { width: 480, height: 600 }, dpi: 304.8 });
    expect(outputFor(civil!, 100).out).toEqual({ width: 500, height: 750 });
    expect(outputFor(india!, 100).out).toEqual({ width: 630, height: 810 });
    expect(outputFor(customPreset({ id: 'x', name: 'x', width: 413, height: 531, dpi: 300 } as never), 50).out).toEqual({ width: 413, height: 531 });
  });
  it('enlarges without shifting, darkening or ringing', () => {
    const px = new ImageData(40, 50); for (let i = 0; i < 2000; i++) px.data.set(i % 40 < 20 ? [40, 80, 120, 255] : [200, 180, 160, 255], i * 4);
    const s = { width: 40, height: 50 }, state = { adjust: NO_ADJUST, geometry: { rotateQuarter: 0 as const, straightenDeg: 0, flipX: false, crop: { cx: 0.5, cy: 0.5, height: 1 } } };
    const big = enlarge(px, { x: 0, y: 0 }, s, state, { width: 120, height: 150 }), p = (x: number, y: number) => [...big.data.slice((y * 120 + x) * 4, (y * 120 + x) * 4 + 4)];
    expect(p(10, 75)).toEqual([40, 80, 120, 255]); expect(p(110, 75)).toEqual([200, 180, 160, 255]); expect(p(0, 0)[3]).toBe(255);
    expect(Math.abs((p(59, 75)[0]! + p(60, 75)[0]!) / 2 - 120)).toBeLessThan(6);
    for (let x = 0; x < 120; x++) { expect(p(x, 75)[0]).toBeGreaterThanOrEqual(38 - 26); expect(p(x, 75)[0]).toBeLessThanOrEqual(228); }
    const flipped = enlarge(px, { x: 0, y: 0 }, s, { ...state, geometry: { ...state.geometry, flipX: true } }, { width: 120, height: 150 });
    expect(flipped.data[(75 * 120 + 10) * 4]).toBe(200);
  });
});
