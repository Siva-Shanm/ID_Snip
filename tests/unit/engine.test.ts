import { describe, expect, it } from 'vitest';
import { sniff } from '../../src/engine/decode/sniff';
import { encodeToLimits } from '../../src/engine/encode/target';
import { autoAlign, fitCentred, frameToSource, hasBlank, headRatio, pan, sourceToFrame, zoom } from '../../src/engine/geometry/crop';
import { maxKb, minKb, toPx } from '../../src/engine/geometry/units';
import { readJpeg, setJpegDpi } from '../../src/engine/metadata/jpeg';
import { readPng, setPngDpi } from '../../src/engine/metadata/png';
import { applyTone, neutralise, sharpen } from '../../src/engine/render/tone';
import { distinct, fromSection, sections } from '../../src/engine/vision/sections';
import { NO_ADJUST, type Adjust, type Face, type Geometry } from '../../src/engine/types';

const src = { width: 4000, height: 3000 };
const geometry = (over: Partial<Geometry> = {}): Geometry => ({ rotateQuarter: 0, straightenDeg: 0, flipX: false, crop: { cx: 0.5, cy: 0.5, height: 0.5 }, ...over });

describe('units', () => {
  it('converts physical sizes', () => {
    expect(toPx(40, 'mm', 508)).toBe(800);
    expect(toPx(6, 'cm', 381)).toBe(900);
    expect(toPx(35, 'mm', 457)).toBe(630);
    expect(toPx(45, 'mm', 457)).toBe(810);
    expect(toPx(2, 'in', 300)).toBe(600);
    expect(toPx(123, 'px', 300)).toBe(123);
  });
  it('is strict in both directions for KB', () => { expect([maxKb(200), minKb(10)]).toEqual([200_000, 10_240]); });
});

describe('crop', () => {
  const cases = [geometry(), geometry({ rotateQuarter: 1, straightenDeg: 7 }), geometry({ flipX: true, straightenDeg: -12 }), geometry({ rotateQuarter: 3, flipX: true })];
  it('maps frame to source and back', () => {
    for (const g of cases) {
      const p = { x: 0.2, y: 0.9 }, q = sourceToFrame(g, src, 0.8, frameToSource(g, src, 0.8, p));
      expect(q.x).toBeCloseTo(p.x); expect(q.y).toBeCloseTo(p.y);
    }
  });
  it('pans with the finger and zooms about a point, whatever the rotation', () => {
    for (const g of cases) {
      const p = frameToSource(g, src, 0.8, { x: 0.5, y: 0.5 });
      const moved = sourceToFrame(pan(g, src, 0.8, 0.1, -0.05), src, 0.8, p);
      expect(moved.x).toBeCloseTo(0.6); expect(moved.y).toBeCloseTo(0.45);
      const at = { x: 0.3, y: 0.7 }, fixed = frameToSource(g, src, 0.8, at);
      const still = sourceToFrame(zoom(g, src, 0.8, 1.5, at), src, 0.8, fixed);
      expect(still.x).toBeCloseTo(at.x); expect(still.y).toBeCloseTo(at.y);
    }
  });
  it('finds the largest crop that has no blank area', () => {
    for (const g of cases) {
      const f = fitCentred(g, src, 0.8);
      expect(hasBlank(f, src, 0.8)).toBe(false);
      expect(hasBlank({ ...f, crop: { ...f.crop, height: f.crop.height * 1.01 } }, src, 0.8)).toBe(true);
    }
    expect(fitCentred(geometry(), src, 0.8).crop.height).toBeCloseTo(1, 2);
  });
  it('levels the eyes and puts the head on target, for tilted and sideways faces', () => {
    const target = { headHeight: 0.82, topMargin: 0.07 };
    for (const tilt of [0, 9, -13, 90, 180, -90]) {
      const a = (tilt * Math.PI) / 180;
      const at = (x: number, y: number) => ({ x: (2000 + Math.cos(a) * x - Math.sin(a) * y) / src.width, y: (1500 + Math.sin(a) * x + Math.cos(a) * y) / src.height });
      const face: Face = { eyes: [at(-60, 0), at(60, 0)], chin: at(0, 130), forehead: at(0, -90), box: { x: 0, y: 0, width: 1, height: 1 } };
      const { geometry: g, head } = autoAlign(face, src, target);
      const [l, r] = face.eyes.map((e) => sourceToFrame(g, src, 7 / 9, e));
      expect(l!.y).toBeCloseTo(r!.y, 2); expect(l!.x).toBeLessThan(r!.x);
      expect((l!.x + r!.x) / 2).toBeCloseTo(0.5, 2);
      expect(headRatio(g, src, 7 / 9, head)).toBeCloseTo(0.82, 2);
      expect(sourceToFrame(g, src, 7 / 9, head.crown).y).toBeCloseTo(0.07, 2);
    }
  });
});

describe('target size', () => {
  const fake = (perQuality: number, base = 0) => { const calls: number[] = []; return { calls, encode: async (q: number) => { calls.push(q); return new Uint8Array(base + q * perQuality); } }; };
  it('picks the highest quality that fits, 2% under', async () => {
    const f = fake(1000);
    const r = await encodeToLimits(f.encode, { maxBytes: 50_000 });
    expect(r).toMatchObject({ quality: 49, status: 'ok' });
    expect(f.calls.length).toBeLessThanOrEqual(8);
  });
  it('stops at the top quality when that already fits', async () => {
    expect(await encodeToLimits(fake(10).encode, { maxBytes: 50_000 })).toMatchObject({ quality: 95, status: 'ok' });
    expect(await encodeToLimits(fake(10).encode, {})).toMatchObject({ quality: 95, status: 'ok' });
  });
  it('is honest about impossible limits and never pads', async () => {
    const big = await encodeToLimits(fake(10, 90_000).encode, { maxBytes: 50_000 });
    expect(big).toMatchObject({ status: 'too-big', quality: 1 });
    const small = await encodeToLimits(fake(10).encode, { minBytes: 5000 });
    expect(small).toMatchObject({ status: 'too-small', quality: 100 }); expect(small.bytes.length).toBe(1000);
  });
});

describe('metadata', () => {
  it('writes JPEG DPI into an existing or missing JFIF header', () => {
    const frame = [0xff, 0xc0, 0, 11, 8, 3, 42, 2, 118, 1, 0, 0, 0, 0xff, 0xda, 0, 2];
    const bare = new Uint8Array([0xff, 0xd8, ...frame]);
    const once = setJpegDpi(bare, 457), twice = setJpegDpi(once, 300);
    expect(readJpeg(once)).toEqual({ width: 630, height: 810, dpi: 457, extras: [] });
    expect(readJpeg(twice).dpi).toBe(300); expect(twice.length).toBe(once.length);
  });
  it('reports extra segments', () => {
    expect(readJpeg(new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0, 8, 0x45, 0x78, 0x69, 0x66, 0, 0])).extras).toEqual(['e1:Exif']);
  });
  it('writes PNG DPI', () => {
    const png = new Uint8Array(45); png.set([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 2, 88, 0, 0, 3, 132]); png.set([73, 69, 78, 68], 37);
    expect(readPng(setPngDpi(png, 381))).toEqual({ width: 600, height: 900, dpi: 381, chunks: ['IHDR', 'pHYs', 'IEND'] });
  });
});

describe('tone', () => {
  const ramp = () => Uint8ClampedArray.from({ length: 256 * 4 }, (_, i) => (i % 4 === 3 ? 255 : i >> 2));
  it('changes nothing at zero', () => { const p = ramp(); applyTone(p, NO_ADJUST); expect(p).toEqual(ramp()); });
  it('never reverses brightness order at any extreme', () => {
    for (const k of Object.keys(NO_ADJUST) as (keyof Adjust)[]) for (const v of [-100, 100]) {
      const p = ramp(); applyTone(p, { ...NO_ADJUST, [k]: v });
      for (let i = 4; i < p.length; i += 4) expect(p[i]!, `${k} ${v}`).toBeGreaterThanOrEqual(p[i - 4]!);
    }
  });
  it('turns the picked colour grey', () => {
    const p = new Uint8ClampedArray([190, 170, 150, 255]);
    applyTone(p, { ...NO_ADJUST, ...neutralise(190, 170, 150) });
    expect(Math.max(p[0]!, p[1]!, p[2]!) - Math.min(p[0]!, p[1]!, p[2]!)).toBeLessThanOrEqual(2);
  });
  it('caps sharpening', () => {
    const p = Uint8ClampedArray.from({ length: 6 * 6 * 4 }, (_, i) => (i % 4 === 3 ? 255 : (i >> 2) % 6 < 3 ? 60 : 200)), before = p.slice();
    sharpen(p, 6, 6, 100);
    const max = Math.max(...p.map((v, i) => Math.abs(v - before[i]!)));
    expect(max).toBeGreaterThan(0); expect(max).toBeLessThanOrEqual(14);
  });
});

describe('sniff', () => {
  const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));
  it('goes by bytes', () => {
    expect(sniff(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])).type).toBe('jpeg');
    expect(sniff(new Uint8Array([0, 0, 0, 24, ...ascii('ftypmif1'), 0, 0, 0, 0, ...ascii('mif1heic')])).type).toBe('heic');
    expect(sniff(new Uint8Array([0, 0, 0, 24, ...ascii('ftypavif'), 0, 0, 0, 0, ...ascii('mif1avif')])).type).toBe('unsupported');
    expect(sniff(new Uint8Array([...ascii('RIFF'), 0, 0, 0, 0, ...ascii('WEBPVP8X'), 10, 0, 0, 0, 2])).animated).toBe(true);
    expect(sniff(new Uint8Array(ascii('GIF89a'))).type).toBe('unsupported');
    expect(sniff(new Uint8Array()).type).toBe('unsupported');
  });
});

describe('face search sections', () => {
  it('covers the whole photo with overlap', () => {
    const all = sections(src, 0.3);
    for (const p of [[0, 0], [3999, 2999], [2000, 1500], [3999, 0]] as const)
      expect(all.some((a) => p[0] >= a.x && p[0] < a.x + a.width && p[1] >= a.y && p[1] < a.y + a.height)).toBe(true);
    expect(all.length).toBeLessThan(80);
  });
  it('maps back to the photo and drops repeats', () => {
    const face = (x: number): Face => ({ eyes: [{ x, y: 0.4 }, { x: x + 0.2, y: 0.4 }], chin: { x, y: 0.7 }, forehead: { x, y: 0.2 }, box: { x, y: 0.2, width: 0.3, height: 0.5 } });
    const area = { x: 1000, y: 600, width: 900, height: 900 }, f = fromSection(face(0.5), area, src);
    expect(f.box.x).toBeCloseTo(1450 / 4000); expect(f.chin.y).toBeCloseTo(1230 / 3000); expect(f.box.width).toBeCloseTo(270 / 4000);
    expect(distinct([face(0.1), face(0.12), face(0.6)])).toHaveLength(2);
  });
});
