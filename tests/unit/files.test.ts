import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join as path } from 'node:path';
import { describe, expect, it } from 'vitest';
import { runChecks, type Check, type Measured } from '../../src/engine/checks/checks';
import { makePdf } from '../../src/engine/encode/pdf';
import { lowestGoodQuality, pickTiles, ssim } from '../../src/engine/encode/similarity';
import { encodeToLimitsFast } from '../../src/engine/encode/target';
import { cleanJpeg, cleanPng, cleanWebp, join, pngChunk, readWebp } from '../../src/engine/metadata/clean';
import { readJpeg } from '../../src/engine/metadata/jpeg';
import { readPng } from '../../src/engine/metadata/png';
import { orientationTiff, readOrientation } from '../../src/engine/metadata/tiff';
import { layoutSheet, rulerLines } from '../../src/engine/print/layout';
import { cleanSignature, DEFAULT_LOOK, inkBounds, inkMask } from '../../src/engine/signature/clean';
import { NO_ADJUST, type EditState, type Face } from '../../src/engine/types';
import { CLEAR, newBackdrop } from '../../src/engine/cutout/mask';

const fixture = (n: string) => new Uint8Array(readFileSync(path(import.meta.dirname, '../fixtures', n)));
const has = (b: Uint8Array, s: string) => Buffer.from(b).includes(s);

describe('cleaning without re-encoding', () => {
  /** Everything from the first scan onwards: the compressed picture. */
  const picture = (b: Uint8Array) => Buffer.from(b).subarray(Buffer.from(b).indexOf(Buffer.from([0xff, 0xda])));
  it('JPEG: same picture data, only the orientation left of the EXIF', () => {
    const before = fixture('sideways-gps.jpg'), after = cleanJpeg(before);
    expect(picture(after).equals(picture(before))).toBe(true);
    expect(has(before, 'TestCam')).toBe(true); expect(has(after, 'TestCam')).toBe(false);
    expect(after.length).toBeLessThan(before.length);
    const exif = Buffer.from(after).indexOf('Exif');
    expect(readOrientation(after.subarray(exif + 6))).toBe(6);
  });
  it('JPEG: drops clips stuck on the end, thumbnails and comments, keeps colour profiles', () => {
    const before = fixture('two-faces.jpg'), segment = (m: number, s: string) => new Uint8Array([0xff, m, 0, s.length + 2, ...Buffer.from(s, 'latin1')]);
    const messy = join([before.subarray(0, 2), segment(0xe2, 'ICC_PROFILE\x00\x01\x01abc'), segment(0xe2, 'MPF\0secret'), segment(0xfe, 'comment'), before.subarray(2), new TextEncoder().encode('ftypmp42 motion clip')]);
    const after = cleanJpeg(messy);
    expect(has(after, 'ICC_PROFILE')).toBe(true);
    for (const s of ['MPF', 'comment', 'motion clip']) expect(has(after, s)).toBe(false);
    expect(picture(after).equals(picture(before))).toBe(true);
    expect(readJpeg(after)).toMatchObject({ width: 1024, height: 512, extras: ['e2:ICC_'] });
    expect(() => cleanJpeg(before.slice(0, 40))).toThrow();
  });
  it('PNG: drops text, keeps the profile', () => {
    const p3 = fixture('display-p3.png'), noted = join([p3.subarray(0, 33), pngChunk('tEXt', new TextEncoder().encode('Author\0me')), p3.subarray(33)]);
    const after = cleanPng(noted);
    expect(readPng(after).chunks).toEqual(readPng(p3).chunks); expect(readPng(after).chunks).toContain('iCCP');
  });
  it('WebP: drops EXIF and XMP and fixes the flags', () => {
    const chunk = (t: string, d: Uint8Array) => { const b = new Uint8Array(8 + d.length + (d.length & 1)); b.set(Buffer.from(t)); new DataView(b.buffer).setUint32(4, d.length, true); b.set(d, 8); return b; };
    const file = (...c: Uint8Array[]) => { const body = join(c), h = new Uint8Array(12); h.set(Buffer.from('RIFF')); new DataView(h.buffer).setUint32(4, body.length + 4, true); h.set(Buffer.from('WEBP'), 8); return join([h, body]); };
    const vp8x = (f: number) => new Uint8Array([f, 0, 0, 0, 9, 0, 0, 9, 0, 0]), image = new Uint8Array(12);
    const after = cleanWebp(file(chunk('VP8X', vp8x(0x2c)), chunk('ICCP', new Uint8Array(4)), chunk('VP8 ', image), chunk('EXIF', orientationTiff(1)), chunk('XMP ', new Uint8Array(5))));
    expect(readWebp(after).chunks).toEqual(['VP8X', 'ICCP', 'VP8 ']); expect(after[20]).toBe(0x20);
    expect(readWebp(cleanWebp(file(chunk('VP8X', vp8x(0x0c)), chunk('VP8 ', image), chunk('EXIF', orientationTiff(8))))).chunks).toEqual(['VP8X', 'VP8 ', 'EXIF']);
  });
});

describe('smaller files', () => {
  it('scores identical pictures 1 and damaged ones less', () => {
    const size = { width: 64, height: 64 }, a = new Float32Array(4096).map((_, i) => 128 + 80 * Math.sin(i / 5)), noisy = a.map((v, i) => v + (i % 3) * 12);
    expect(ssim(a, a, size)).toBeCloseTo(1); expect(ssim(a, noisy, size)).toBeLessThan(0.97);
  });
  it('finds the lowest quality that is good enough, or the top one', async () => {
    expect(await lowestGoodQuality(async (q) => q / 100, 0.8, 40, 95)).toBe(80);
    expect(await lowestGoodQuality(async () => 0, 0.8, 40, 95)).toBe(95);
  });
  it('picks squares inside the picture, including the busiest', () => {
    const size = { width: 1000, height: 700 }, y = new Float32Array(700_000);
    for (let r = 0; r < 100; r++) for (let c = 800; c < 900; c++) y[r * 1000 + c] = (c % 2) * 255;
    const t = pickTiles(y, size, 200);
    expect(t).toContainEqual({ x: 800, y: 0, size: 200 });
    expect(t.every((s) => s.x + 200 <= 1000 && s.y + 200 <= 700)).toBe(true);
  });
  it('meets a limit in few encodes, even when the sample misleads', async () => {
    for (const off of [0.4, 1, 2.5]) for (const max of [300_000, 900_000, 2_500_000]) {
      let calls = 0;
      const real = (q: number) => Math.round(40_000 * Math.exp(q / 21));
      const r = await encodeToLimitsFast(async (q) => { calls++; return new Uint8Array(real(q)); }, async (q) => (real(q) / 20) * off * (1 + q / 400), 20, { maxBytes: max });
      expect(r.status).toBe('ok'); expect(calls).toBeLessThanOrEqual(7);
      expect(r.bytes.length).toBeGreaterThan(Math.min(max * 0.85, real(95) * 0.99));
    }
    const never = await encodeToLimitsFast(async () => new Uint8Array(5000), async () => 250, 20, { maxBytes: 100 });
    expect(never.status).toBe('too-big');
  });
});

describe('print sheet', () => {
  const four = { width: 101.6, height: 152.4 }, a4 = { width: 210, height: 297 };
  // The table in PRD 8.6
  it.each([[35, 45, 8, 'landscape', 4, 2, 30, 'portrait', 5, 6], [40, 50, 4, 'portrait', 2, 2, 20, 'portrait', 4, 5], [40, 60, 4, 'portrait', 2, 2, 18, 'landscape', 6, 3]] as const)(
    '%i × %i mm', (width, height, n4, way4, cols4, rows4, nA, wayA, colsA, rowsA) => {
      const check = (paper: typeof a4, margin: number, max: number, way: string, perRow: number, rows: number, ruler: boolean) => {
        const s = layoutSheet({ paper, photo: { width, height }, margin, gap: 2, ruler });
        expect(s).toMatchObject({ max, perRow, rows }); expect(s.page.width > s.page.height ? 'landscape' : 'portrait').toBe(way); expect(s.places).toHaveLength(max);
        for (const p of s.places) { expect(p.x).toBeGreaterThanOrEqual(margin - 1e-6); expect(p.y).toBeGreaterThanOrEqual(margin - 1e-6); expect(p.x + width).toBeLessThanOrEqual(s.page.width - margin + 1e-6); expect(p.y + height).toBeLessThanOrEqual(s.page.height - margin + 1e-6); }
        if (ruler) { expect(s.ruler).toBeDefined(); expect(Math.min(...rulerLines(s).map((l) => l.y2))).toBeGreaterThan(Math.max(...s.places.map((p) => p.y)) + height); }
      };
      check(four, 3, n4, way4, cols4, rows4, false); check(a4, 5, nA, wayA, colsA, rowsA, true);
    });
  it('fewer copies, and photos that do not fit', () => {
    expect(layoutSheet({ paper: a4, photo: { width: 35, height: 45 }, margin: 5, gap: 2, copies: 7, ruler: true }).places).toHaveLength(7);
    expect(layoutSheet({ paper: four, photo: { width: 200, height: 200 }, margin: 3, gap: 2, ruler: false }).places).toHaveLength(0);
  });
  it('makes a PDF that other software opens at the right size', () => {
    const jpeg = fixture('two-faces.jpg'), dir = mkdtempSync(path(tmpdir(), 'idsnip-')), file = path(dir, 'a.pdf');
    const pdf = makePdf({ width: 100, height: 150, image: { jpeg, width: 1024, height: 512 }, places: [{ x: 10, y: 20, width: 40, height: 20 }], texts: [{ x: 5, y: 145, size: 3, text: 'a (b)' }] });
    expect(Buffer.from(pdf).includes(Buffer.from(jpeg))).toBe(true);
    const text = Buffer.from(pdf).toString('latin1'), at = Number(/startxref\n(\d+)/.exec(text)![1]);
    expect(text.slice(at, at + 4)).toBe('xref');
    [...text.slice(at).matchAll(/(\d{10}) 00000 n/g)].forEach((m, i) => expect(text.slice(Number(m[1])).startsWith(`${i + 1} 0 obj`)).toBe(true));
    writeFileSync(file, pdf);
    let info = '';
    try { info = execFileSync('pdfinfo', [file], { encoding: 'utf8' }); } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e; }
    if (info) expect(info).toMatch(/Page size:\s+283\.4\d* x 425\.1\d* pts/);
  });
});

describe('signature', () => {
  const size = { width: 300, height: 120 };
  /** Paper in a shadow that halves the light from left to right, a pen line, and a speck of dust. */
  const paper = () => {
    const px = new Uint8ClampedArray(300 * 120 * 4);
    for (let y = 0; y < 120; y++) for (let x = 0; x < 300; x++) {
      const light = 235 - (x / 300) * 120, ink = x > 60 && x < 240 && Math.abs(y - 60 - 20 * Math.sin(x / 15)) < 2.5, dust = x === 20 && y === 20;
      const v = ink ? light * 0.35 : dust ? light * 0.4 : light, i = (y * 300 + x) * 4;
      px[i] = v; px[i + 1] = v; px[i + 2] = ink ? v * 1.6 : v; px[i + 3] = 255;
    }
    return px;
  };
  it('keeps the ink and loses shadow and dust', () => {
    const px = paper();
    cleanSignature(px, size, DEFAULT_LOOK);
    const at = (x: number, y: number) => px[(y * 300 + x) * 4]!;
    expect([at(5, 5), at(295, 5), at(20, 20), at(295, 115)]).toEqual([255, 255, 255, 255]);
    for (const x of [80, 150, 230]) expect(at(x, Math.round(60 + 20 * Math.sin(x / 15)))).toBeLessThan(70);
  });
  it('can be transparent, and finds where the ink is', () => {
    const px = paper(), b = inkBounds(inkMask(px, size, 50), size)!;
    expect(b.x).toBeGreaterThan(0.12); expect(b.x).toBeLessThan(0.21); expect(b.x + b.width).toBeGreaterThan(0.79); expect(b.x + b.width).toBeLessThan(0.88);
    cleanSignature(px, size, { ...DEFAULT_LOOK, transparent: true });
    expect(px[3]).toBe(0);
    expect(inkBounds(new Float32Array(36_000), size)).toBeUndefined();
  });
});

describe('checks', () => {
  const src = { width: 1000, height: 1250 }, out = { width: 800, height: 1000 };
  const face: Face = { eyes: [{ x: 0.4, y: 0.42 }, { x: 0.6, y: 0.42 }], chin: { x: 0.5, y: 0.85 }, forehead: { x: 0.5, y: 0.25 }, box: { x: 0.3, y: 0.2, width: 0.4, height: 0.65 }, look: { blink: 0.1, open: 0.01, smile: 0.1 }, turn: { yaw: 2, pitch: 3 } };
  const state: EditState = { adjust: NO_ADJUST, geometry: { rotateQuarter: 0, straightenDeg: 0, flipX: false, crop: { cx: 0.5, cy: 0.5, height: 1 } }, head: { crown: { x: 0.5, y: 0.1 }, chin: { x: 0.5, y: 0.85 }, source: 'manual' } };
  const measured: Measured = { sharpness: 100, sides: 1.1, glare: 0, shadow: 0, backdrop: { distance: 10, spread: 4 } };
  const run = (over: { state?: Partial<EditState>; face?: Face | null; measured?: Measured; rule?: boolean; seeThrough?: boolean } = {}) =>
    Object.fromEntries(list(over).map((c) => [c.id, c.why ?? c.verdict]));
  const list = (over: Parameters<typeof run>[0] = {}): Check[] => (runChecks({ state: { ...state, ...over.state }, src, out, face: over.face === null ? undefined : (over.face ?? face), measured: over.measured ?? measured, head: { min: 0.7, max: 0.8 }, official: true, anyBackground: false, rules: { head: true, background: over.rule ?? true }, seeThrough: over.seeThrough }));
  it('is happy with a good photo', () => { expect(new Set(Object.values(run()))).toEqual(new Set(['ok'])); });
  it('says so when it can’t tell', () => { expect(run({ face: null, measured: {}, state: { head: undefined } })).toMatchObject({ head: 'unknown', eyes: 'unknown', blur: 'unknown', background: 'unknown', resolution: 'ok' }); });
  it('notices what is wrong', () => {
    expect(run({ face: { ...face, look: { blink: 0.8, open: 0.4, smile: 0 }, turn: { yaw: -25, pitch: 0 } } })).toMatchObject({ eyes: 'closed', mouth: 'open', tilt: 'turned' });
    expect(run({ state: { geometry: { ...state.geometry, straightenDeg: 6 } } }).tilt).toBe('lean');
    expect(run({ state: { geometry: { ...state.geometry, flipX: true } } })).toMatchObject({ edits: 'flipped', tilt: 'ok', centre: 'ok' });
    expect(run({ measured: { sharpness: 1, sides: 3, glare: 0, shadow: 0, backdrop: { distance: 200, spread: 3 } } })).toMatchObject({ blur: 'soft', light: 'uneven', background: 'colour' });
    expect(run({ state: { geometry: { ...state.geometry, crop: { cx: 0.6, cy: 0.5, height: 0.3 } } } })).toMatchObject({ centre: 'off', resolution: 'small', head: 'big' });
  });
  it('mentions a coat before anything else that was changed', () => {
    const coat = { id: 'suit-navy', x: 0.5, y: 0.9, scale: 0.2, rotation: 0, widthScale: 1 };
    expect(run({ state: { backdrop: newBackdrop('#FFFFFF'), coat } }).edits).toBe('coat');
  });
  it('tells a broken rule from a hint', () => {
    const verdict = (id: string, over: Parameters<typeof run>[0]) => list(over).find((c) => c.id === id)?.verdict;
    const wall = { ...measured, backdrop: { distance: 200, spread: 3 } }, tight = { geometry: { ...state.geometry, crop: { cx: 0.5, cy: 0.5, height: 0.8 } } }, wide = { geometry: { ...state.geometry, crop: { cx: 0.5, cy: 0.4, height: 1 } } };
    expect(verdict('background', { measured: wall })).toBe('off');
    expect(verdict('background', { measured: wall, rule: false })).toBe('look');
    expect(verdict('head', { state: tight })).toBe('off');
    expect(verdict('eyes', { face: { ...face, look: { blink: 0.9, open: 0, smile: 0 } } })).toBe('look');
    expect(verdict('blank', { state: wide })).toBe('off');
    // A new background fills the space above the head.
    expect(verdict('blank', { state: { ...wide, backdrop: newBackdrop('#FFFFFF') } })).toBeUndefined();
    expect(verdict('background', { seeThrough: true, state: { backdrop: newBackdrop(CLEAR) } })).toBe('off');
    expect(verdict('background', { seeThrough: false, state: { backdrop: newBackdrop(CLEAR) } })).toBe('ok');
  });
});
