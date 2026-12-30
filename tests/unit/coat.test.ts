import { beforeAll, describe, expect, it } from 'vitest';
import { COATS } from '../../src/engine/coat/coats';
import { findParts, lightOf, partsArea, type Classes } from '../../src/engine/coat/parts';
import { framed, gripAt, placeCoat, swapCoat, undress } from '../../src/engine/coat/wear';
import type { Geometry, Head } from '../../src/engine/types';
import manifest from '../../models/manifest.json';

beforeAll(() => {
  globalThis.ImageData ??= class { data: Uint8ClampedArray; constructor(public width: number, public height: number) { this.data = new Uint8ClampedArray(width * height * 4); } } as unknown as typeof ImageData;
});
const src = { width: 200, height: 200 }, whole = { x: 0, y: 0, width: 1, height: 1 };
const head: Head = { crown: { x: 0.5, y: 0.1 }, chin: { x: 0.5, y: 0.6 }, source: 'auto' };
const level: Geometry = { rotateQuarter: 0, straightenDeg: 0, flipX: false, crop: { cx: 0.5, cy: 0.5, height: 1 } };
/** Hair on top, a face down to the chin, a neck 40 wide, then a shirt. `hood` puts cloth where the hair is, `collar` hides the neck. */
function person(how: { hood?: boolean; collar?: boolean; sideways?: boolean } = {}) {
  const n = 200 * 200, make = () => new Float32Array(n), cls: Classes = { hair: make(), body: make(), face: make(), clothes: make(), other: make() }, px = new Uint8ClampedArray(n * 4).fill(255);
  for (let y = 0; y < 200; y++) for (let x = 0; x < 200; x++) {
    const i = y * 200 + x, side = Math.abs(x + 0.5 - 100);
    const what = y < 20 ? undefined : y < 50 && side < 32 ? (how.hood ? 'clothes' : 'hair') : y >= 50 && y < 120 && side < 32 ? 'face' : y >= 120 && y < 145 && side < 20 && !how.collar ? 'body' : y >= 120 && side < 90 && (y >= 145 || how.collar) ? 'clothes' : undefined;
    if (!what) continue;
    cls[what][i] = 1;
    px.set(what === 'hair' ? [30, 20, 10] : what === 'clothes' ? [0, 90, 200] : [200, 150, 120], i * 4);
  }
  return { cls, px };
}
const at = (p: { maps: Uint8ClampedArray; width: number }, x: number, y: number) => ({ keep: p.maps[(y * p.width + x) * 4]!, front: p.maps[(y * p.width + x) * 4 + 1]! });

describe('coat parts', () => {
  const { cls, px } = person(), parts = findParts(cls, px, src, whole, head, 0.32, src, 0);
  it('keeps the head and neck, and drops the old clothes', () => {
    expect(at(parts, 100, 30)).toEqual({ keep: 255, front: 255 });
    expect(at(parts, 100, 90)).toEqual({ keep: 255, front: 255 });
    expect(at(parts, 100, 132)).toEqual({ keep: 255, front: 0 }); // the neck goes behind the collar
    expect(at(parts, 30, 170)).toEqual({ keep: 0, front: 0 });
    expect(at(parts, 10, 90).keep).toBe(0);
  });
  it('finds the neck', () => {
    expect(parts.neck.x).toBeCloseTo(0.5, 1); expect(parts.neck.y).toBeCloseTo(0.6, 2); expect(parts.neck.width).toBeCloseTo(0.2, 1);
    expect(parts.doubt).toBeUndefined();
  });
  it('covers the old collar with neck colour', () => {
    const { cls, px } = person({ collar: true }), p = findParts(cls, px, src, whole, head, 0.32, src, 0), i = (130 * 200 + 100) * 4;
    expect(p.doubt).toBe('hidden'); expect(p.skin[i + 3]).toBeGreaterThan(240); expect(p.skin[i]).toBeGreaterThan(p.skin[i + 2]! + 40); // skin, not the blue shirt
  });
  it('leaves a head covering on, and says the fit is a guess', () => {
    const { cls, px } = person({ hood: true }), p = findParts(cls, px, src, whole, head, 0.32, src, 0);
    expect(p.doubt).toBe('covered'); expect(at(p, 100, 30).keep).toBe(255); expect(p.skin[(130 * 200 + 100) * 4 + 3]).toBe(0);
  });
  it('works on a photo stored sideways', () => {
    // Quarter 1 turns the stored photo clockwise, so upright (x, y) is stored at (y, 1 - x).
    const { cls, px } = person(), lying: Head = { crown: { x: 0.1, y: 0.5 }, chin: { x: 0.6, y: 0.5 }, source: 'auto' }, p = findParts(cls, px, src, whole, lying, 0.32, src, 1);
    expect(p.neck.x).toBeCloseTo(0.6, 2); expect(p.neck.y).toBeCloseTo(0.5, 1); expect(p.neck.width).toBeCloseTo(0.2, 1);
    expect(at(p, 30, 100).keep).toBe(255); expect(at(p, 170, 30).keep).toBe(0);
  });
  it('looks at the head and shoulders, inside the photo', () => {
    const a = partsArea(head, src);
    expect(a.x).toBeGreaterThanOrEqual(0); expect(a.y).toBeGreaterThanOrEqual(0); expect(a.x + a.width).toBeLessThanOrEqual(1); expect(a.y + a.height).toBeGreaterThan(0.8);
  });
  it('matches light within limits', () => {
    const plain = (r: number, g: number, b: number) => lightOf(new Uint8ClampedArray(400).map((_, i) => [r, g, b, 255][i % 4]!));
    expect(plain(20, 20, 20)).toEqual([0.8, 0.8, 0.8]);
    const [r, , b] = plain(255, 180, 80); expect(r / b).toBeLessThan(1.11); expect(r).toBeGreaterThan(b);
  });
});

describe('wearing it', () => {
  const { cls, px } = person(), parts = findParts(cls, px, src, whole, head, 0.32, src, 0), [suit, blazer] = [COATS[0]!, COATS.find((c) => c.cut === 'blazer')!];
  it('sits under the chin, and stays level in a tilted photo', () => {
    const c = placeCoat(suit, parts, head.chin, level, src);
    expect(c.x).toBeCloseTo(parts.neck.x, 5); expect(c.y).toBeGreaterThan(0.6); expect(c.rotation).toBeCloseTo(0);
    expect(placeCoat(suit, parts, head.chin, { ...level, straightenDeg: 5 }, src).rotation).toBeCloseTo(-5, 1);
    expect(placeCoat(suit, parts, head.chin, { ...level, rotateQuarter: 1 }, src).rotation).toBeCloseTo(-90, 1);
  });
  it('keeps the person’s own fit when changing coats', () => {
    const c = { ...placeCoat(suit, parts, head.chin, level, src), x: 0.6, scale: 0.3, widthScale: 1.2 }, there = swapCoat(c, blazer, src), back = swapCoat(there, suit, src);
    expect(there).toMatchObject({ id: blazer.id, x: 0.6, scale: 0.3, widthScale: 1.2 }); expect(there.y).toBeGreaterThan(c.y); expect(back.y).toBeCloseTo(c.y, 6);
  });
  it('puts the dots on both sides of the collar', () => {
    const c = placeCoat(suit, parts, head.chin, level, src);
    expect(gripAt(c, src, -1).x).toBeLessThan(c.x); expect(gripAt(c, src, 1).x - c.x).toBeCloseTo(c.x - gripAt(c, src, -1).x, 6);
  });
  it('takes clothes off without touching what stays', () => {
    const p = new Uint8ClampedArray([10, 20, 30, 255, 10, 20, 30, 255, 10, 20, 30, 128]), front = undress(p, new Uint8ClampedArray([255, 255, 0, 255, 0, 0, 0, 255, 255, 0, 0, 255]), new Uint8ClampedArray([0, 0, 0, 0, 0, 0, 0, 0, 200, 100, 50, 255]));
    expect([...p]).toEqual([10, 20, 30, 255, 10, 20, 30, 0, 200, 100, 50, 128]); expect([...front]).toEqual([255, 0, 0]);
  });
  it('repeats the edge so nothing fades out at the border', () => {
    const f = framed(parts.maps, parts);
    expect(f.image.width).toBe(202); expect(f.area.x).toBeCloseTo(-1 / 200); expect(f.image.data[3]).toBe(255);
  });
});

it('lists every coat in the download, with its licence', () => {
  const files = manifest.packs.coat.files;
  for (const c of COATS) expect(files.find((f) => f.url === `/models/coats-1/${c.id}.webp`)?.licence).toContain('Public domain');
  expect(COATS).toHaveLength(6);
});
