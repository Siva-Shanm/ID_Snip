import encodeJpeg from '@jsquash/jpeg/encode';
import initOxipng, { optimise } from '@jsquash/oxipng/codec/pkg/squoosh_oxipng.js';
import encodePng from '@jsquash/png/encode';
import encodeWebp from '@jsquash/webp/encode';
import * as Comlink from 'comlink';
import { LOW_QUALITY, MAX_JPEG_QUALITY, PRINT_DPI, PRINT_QUALITY, QUALITY_RANGE, SAME_LOOK, SAMPLE_ABOVE, SAMPLE_TILE, SUGGEST_QUALITY, SOFT_LOOK_BELOW } from '../config/thresholds';
import { covers, cutoutArea, findCrown, modelSize } from '../engine/cutout/area';
import { closeArea, combine, soften, type Matte } from '../engine/cutout/combine';
import { CLEAR, newBackdrop, placeOn, rgb, turnBack, type Area, type Cutout } from '../engine/cutout/mask';
import { backdrop, edge, faceRect, lighting, sharpness, type Measured } from '../engine/checks/checks';
import { coatUrl } from '../engine/coat/coats';
import { findParts, partsArea, type Classes, type Parts } from '../engine/coat/parts';
import type { SniffedType } from '../engine/decode/sniff';
import { makePdf } from '../engine/encode/pdf';
import { cutTiles, lowestGoodQuality, luminance, pickTiles, ssim } from '../engine/encode/similarity';
import { checkLimits, encodeToLimits, encodeToLimitsFast, type Limits, type LimitStatus } from '../engine/encode/target';
import { cleanFile, readWebp } from '../engine/metadata/clean';
import { readJpeg, setJpegDpi } from '../engine/metadata/jpeg';
import { readPng, setPngDpi } from '../engine/metadata/png';
import { cutLines, rulerLines, RULER_MM, type Sheet } from '../engine/print/layout';
import { render, type Wardrobe } from '../engine/render/render';
import { cleanSignature, inkBounds, inkMask, type SignatureLook } from '../engine/signature/clean';
import { MIME, NO_ADJUST, type EditState, type Face, type FileFormat, type Geometry, type Head, type ImageFormat, type Size } from '../engine/types';
import { createFaceFinder, type FaceFinder } from '../engine/vision/face';
import { segment } from '../engine/vision/segment';

type Bytes = Uint8Array<ArrayBuffer>;
export interface ExportRequest {
  state: EditState; out: Size; dpi: number; format: FileFormat; limits: Limits;
  /** Colour behind transparent areas. JPG and PDF always need one. */
  background: string;
}
export interface ExportResult {
  bytes: Bytes; format: FileFormat; status: LimitStatus; quality?: number;
  /** Read back from the finished file, not assumed. */
  width: number; height: number; dpi?: number;
  /** The picture inside a PDF, which browsers can't show in the page. */
  inside?: Bytes;
}
export interface CompressRequest {
  mode: 'same' | 'exact' | 'limit'; format: ImageFormat; maxBytes?: number; longest?: number;
  original: Blob; type: SniffedType; animated: boolean;
}
export interface CompressResult extends ExportResult {
  /** The picture data was kept as it was, and only hidden details came off. */
  untouched: boolean;
  /** A longest side that would meet the limit without looking bad. */
  suggest?: number;
}
export interface SheetRequest { state: EditState; photo: Size; sheet: Sheet; lines: boolean; format: 'pdf' | 'jpg'; dpi: number; background: string; note: string }
export interface SignatureRequest { geometry: Geometry; out: Size; dpi: number; look: SignatureLook; format: 'jpg' | 'png'; limits: Limits }

let photo: ImageBitmap | undefined, cutout: Cutout | undefined, parts: Parts | undefined, coat: { id: string; picture: ImageBitmap } | undefined;
let heicFailures = 0; // browsers remember a failed import, so a retry needs a new address
let finder: Promise<FaceFinder> | undefined;
const size = (b: ImageBitmap): Size => ({ width: b.width, height: b.height });
const need = () => { if (!photo) throw new Error('no-photo'); return photo; };

const engine = {
  setPhoto(bitmap: ImageBitmap) { photo?.close(); photo = bitmap; cutout = parts = undefined; },
  clearPhoto() { photo?.close(); photo = cutout = parts = undefined; },

  async findFaces(): Promise<Face[]> {
    finder ??= createFaceFinder().catch((e) => { finder = undefined; throw e; });
    const f = await finder;
    const p = need();
    return f.find(p, size(p));
  },

  /** The parts of the photo the cutout model should see, turned upright: a wide one, usually a closer one of the head, and a softened one for small photos. */
  cutoutInput({ geometry: g, aspect, head }: { geometry: Geometry; aspect: number; head?: Head }): Look[] {
    const src = size(need()), area = cutoutArea(g, src, aspect, head), close = head && closeArea(area, src, head);
    const looks: Look[] = [{ kind: 'wide', area, px: upright(area, g.rotateQuarter) }], wide = looks[0]!.px;
    if (close) looks.push({ kind: 'close', area: close, px: upright(close, g.rotateQuarter) });
    if (Math.min(area.width * src.width, area.height * src.height) < Math.min(wide.width, wide.height) * SOFT_LOOK_BELOW) looks.push({ kind: 'soft', area, px: new ImageData(soften(wide), wide.width, wide.height) });
    return looks;
  },
  /** Keeps the cutout here for exports, and hands back a copy for the preview along with the real top of the head. */
  keepCutout({ looks, quarter, head, face }: { looks: { kind: Look['kind']; data: Float32Array; width: number; height: number; area: Area }[]; quarter: number; head?: Head; face?: Face }): { cutout: Cutout; head?: Head } {
    const src = size(need()), mattes = Object.fromEntries(looks.map((l) => [l.kind, { ...turnBack(l.data, l.width, l.height, quarter), area: l.area }])) as { wide: Matte; close?: Matte; soft?: Matte };
    cutout = combine(mattes, head, src);
    return { cutout, head: face && findCrown(cutout, face, src) };
  },

  /** Finds hair, neck and clothes, for putting a coat on. `classes` is only passed when the page had to run the model instead. */
  async findParts({ head, quarter, faceWidth, classes }: { head: Head; quarter: number; faceWidth?: number; classes?: Classes }): Promise<Parts> {
    const p = need(), src = size(p), { area, px } = this.partsInput({ head, quarter }), found = classes ?? (await segment(px));
    if (photo !== p) throw new Error('no-photo');
    return (parts = findParts(found, px.data, px, area, head, faceWidth, src, quarter));
  },
  partsInput({ head, quarter }: { head: Head; quarter: number }): { area: Area; px: ImageData } {
    const area = partsArea(head, size(need()));
    return { area, px: upright(area, quarter, 448) };
  },

  async decodeHeic(file: Blob): Promise<ImageBitmap> {
    const url = `/vendor/heic-to-1.6.7/heic-to.js${heicFailures ? `?try=${heicFailures}` : ''}`;
    const { heicTo } = (await import(/* @vite-ignore */ url).catch((e) => { heicFailures++; throw e; })) as typeof import('heic-to/csp');
    const bitmap = await heicTo({ blob: file, type: 'bitmap' });
    return Comlink.transfer(bitmap, [bitmap]);
  },

  async exportPhoto({ state, out, dpi, format, limits, background }: ExportRequest): Promise<ExportResult> {
    const p = need(), worn = await wear(state);
    return send(await save(render(p, size(p), state, out, format === 'jpg' || format === 'pdf' ? background : null, cutout, worn), dpi, format, limits));
  },

  /** What the checks need to know about the picture itself. */
  async measure({ state, out, background, face }: { state: EditState; out: Size; background: string; face?: Face }): Promise<Measured> {
    const worn = await wear(state), p = need(), b = state.backdrop, known = !!cutout && (!!b || covers(cutout.area, state.geometry, size(p), out.width / out.height));
    const cut = known ? render(p, size(p), { ...state, backdrop: { ...(b ?? newBackdrop(CLEAR)), colour: CLEAR } }, out, null, cutout, worn) : undefined;
    let image: ImageData;
    if (cut && b) { image = new ImageData(new Uint8ClampedArray(cut.data), out.width, out.height); placeOn(image.data, [], rgb(b.colour === CLEAR ? background : b.colour)); } else image = render(p, size(p), state, out, background);
    const wanted = [1, 3, 5].map((i) => parseInt(background.slice(i, i + 2), 16)) as [number, number, number];
    const outline = cut && b && edge(cut, image);
    if (!face) return { outline };
    const area = faceRect(face, state, size(p), out);
    return { outline, sharpness: sharpness(image, area), ...lighting(image, area), backdrop: backdrop(image, wanted, area.y + area.height, cut) };
  },

  async compress(r: CompressRequest): Promise<CompressResult> {
    const p = need();
    // Animated files would lose their other frames, and HEIC can't be cleaned, so those two are always converted.
    const cleaned = r.type === 'heic' || r.animated ? undefined : await r.original.arrayBuffer().then((b) => cleanFile(r.type, new Uint8Array(b))).catch(() => undefined);
    const own = r.type === 'jpeg' ? 'jpg' : r.type === 'png' ? 'png' : 'webp';
    const facts = (bytes: Bytes, format: ImageFormat): Pick<CompressResult, 'width' | 'height' | 'dpi'> => {
      const { width, height, dpi } = format === 'jpg' ? readJpeg(bytes) : format === 'png' ? readPng(bytes) : { ...readWebp(bytes), dpi: undefined };
      return { width, height, dpi };
    };
    const keep = (bytes: Bytes): CompressResult => ({ bytes, format: own, untouched: true, status: checkLimits(bytes.length, { maxBytes: r.maxBytes }), ...facts(bytes, own) });

    if (r.mode === 'exact') {
      if (!cleaned) throw new Error('cannot-clean');
      if (r.type !== 'png') return send(keep(cleaned));
      await initOxipng();
      let packed: Bytes | undefined;
      try { packed = new Uint8Array(optimise(cleaned, 2, false, false)); } catch { /* unusual file. The cleaned copy is still good */ }
      return send(keep(packed && packed.length < cleaned.length ? packed : cleaned));
    }

    const k = Math.min(1, (r.longest ?? Infinity) / Math.max(p.width, p.height));
    const out = { width: Math.max(1, Math.round(p.width * k)), height: Math.max(1, Math.round(p.height * k)) };
    const limits = { maxBytes: r.mode === 'limit' ? r.maxBytes : undefined };
    const comparable = cleaned && !r.longest && own === r.format;
    // Already small enough, so there's no reason to lose anything.
    if (comparable && r.mode === 'limit' && cleaned.length <= r.maxBytes!) return send(keep(cleaned));
    const image = render(p, size(p), { adjust: NO_ADJUST, geometry: { rotateQuarter: 0, straightenDeg: 0, flipX: false, crop: { cx: 0.5, cy: 0.5, height: out.height / (p.height * k) } } }, out, r.format === 'jpg' ? '#ffffff' : null);
    const encode = async (i: ImageData, q: number): Promise<Bytes> => new Uint8Array(r.format === 'jpg' ? await encodeJpeg(i, { quality: q }) : await encodeWebp(i, { quality: q }));

    let sample = image;
    if (out.width * out.height > SAMPLE_ABOVE && Math.min(out.width, out.height) >= SAMPLE_TILE) {
      const cut = cutTiles(image, pickTiles(luminance(image), out, SAMPLE_TILE));
      sample = new ImageData(cut.data, cut.width, cut.height);
    }
    let made: { bytes: Bytes; quality: number; status: LimitStatus }, suggest: number | undefined;
    if (r.mode === 'same') {
      // Transparent areas are compared on white, the same way for both.
      const before = luminance(onWhite(sample));
      const score = async (q: number) => {
        const after = luminance(onWhite(await decode(await encode(sample, q), r.format)));
        // Every square has to hold up on its own, so a plain wall can't hide a damaged face.
        const part = sample === image ? out : { width: SAMPLE_TILE, height: SAMPLE_TILE }, n = part.width * part.height;
        let worst = 1;
        for (let o = 0; o + n <= before.length; o += n) worst = Math.min(worst, ssim(before.subarray(o, o + n), after.subarray(o, o + n), part));
        return worst;
      };
      const quality = await lowestGoodQuality(score, SAME_LOOK, ...QUALITY_RANGE);
      made = { bytes: await encode(image, quality), quality, status: 'ok' };
      if (comparable && cleaned.length <= made.bytes.length) return send(keep(cleaned));
    } else {
      const sampled = async (q: number) => (await encode(sample, q)).length, scale = (out.width * out.height) / (sample.width * sample.height);
      made = sample === image ? await encodeToLimits((q) => encode(image, q), limits) : await encodeToLimitsFast((q) => encode(image, q), sampled, scale, limits);
      if (made.quality < LOW_QUALITY || made.status === 'too-big') {
        const comfortable = sample === image ? await sampled(SUGGEST_QUALITY) : ((await sampled(SUGGEST_QUALITY)) * scale * made.bytes.length) / ((await sampled(made.quality)) * scale);
        suggest = Math.max(50, Math.floor((Math.max(out.width, out.height) * Math.sqrt(limits.maxBytes! / comfortable) * 0.95) / 10) * 10);
      }
    }
    return send({ ...made, format: r.format, untouched: false, suggest, ...facts(made.bytes, r.format) });
  },

  async printSheet({ state, photo: mm, sheet, lines, format, dpi, background, note }: SheetRequest): Promise<ExportResult> {
    const worn = await wear(state), p = need(), px = (v: number, d: number) => Math.max(1, Math.round((v / 25.4) * d));
    const cuts = lines ? cutLines(sheet, mm) : [], ruler = rulerLines(sheet);
    const label = sheet.ruler && { x: sheet.ruler.x + RULER_MM + 2, y: sheet.ruler.y, size: 2.6, text: note };
    if (format === 'pdf') {
      const out = { width: px(mm.width, PRINT_DPI), height: px(mm.height, PRINT_DPI) };
      const jpeg = new Uint8Array(await encodeJpeg(render(p, size(p), state, out, background, cutout, worn), { quality: PRINT_QUALITY }));
      const bytes = makePdf({
        ...sheet.page, image: { jpeg, ...out }, places: sheet.places.map((at) => ({ ...at, ...mm })), texts: label && [label],
        lines: [...cuts.map((l) => ({ ...l, width: 0.1, grey: 0.55 })), ...ruler.map((l) => ({ ...l, width: 0.15, grey: 0 }))],
      });
      return send({ bytes, format, status: 'ok', ...out });
    }
    const image = render(p, size(p), state, { width: px(mm.width, dpi), height: px(mm.height, dpi) }, background, cutout, worn);
    const page = new OffscreenCanvas(px(sheet.page.width, dpi), px(sheet.page.height, dpi)), ctx = page.getContext('2d')!, at = (v: number) => Math.round((v / 25.4) * dpi);
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, page.width, page.height);
    for (const { x, y } of sheet.places) ctx.putImageData(image, at(x), at(y));
    const thin = Math.max(1, Math.round(dpi / 300));
    for (const [set, colour] of [[cuts, '#8c8c8c'], [ruler, '#000']] as const) {
      ctx.fillStyle = colour;
      for (const l of set) ctx.fillRect(Math.min(at(l.x1), at(l.x2)), Math.min(at(l.y1), at(l.y2)), Math.max(thin, Math.abs(at(l.x2) - at(l.x1))), Math.max(thin, Math.abs(at(l.y2) - at(l.y1))));
    }
    if (label) { ctx.font = `${at(label.size)}px Helvetica, Arial, sans-serif`; ctx.fillText(label.text, at(label.x), at(label.y)); }
    const whole = ctx.getImageData(0, 0, page.width, page.height);
    page.width = page.height = 0;
    const bytes = setJpegDpi(new Uint8Array(await encodeJpeg(whole, { quality: PRINT_QUALITY })), dpi), info = readJpeg(bytes);
    return send({ bytes, format, status: 'ok', width: info.width, height: info.height, dpi: info.dpi });
  },

  /** Where the signature seems to be, as shares of the upright photo. */
  findInk() {
    const p = need(), k = Math.min(1, 700 / Math.max(p.width, p.height)), out = { width: Math.round(p.width * k), height: Math.round(p.height * k) };
    const image = render(p, size(p), { adjust: NO_ADJUST, geometry: { rotateQuarter: 0, straightenDeg: 0, flipX: false, crop: { cx: 0.5, cy: 0.5, height: 1 } } }, out, '#ffffff');
    return inkBounds(inkMask(image.data, out, 50), out);
  },
  async makeSignature({ geometry, out, dpi, look, format, limits }: SignatureRequest): Promise<ExportResult> {
    const p = need(), image = render(p, size(p), { geometry, adjust: NO_ADJUST }, out, null);
    cleanSignature(image.data, out, { ...look, transparent: look.transparent && format === 'png' });
    return send(await save(image, dpi, format, limits));
  },
};

/** Encodes to the limits. The DPI and any PDF wrapper go on inside the search, so the size that's checked is the size that's saved. */
export interface Look { kind: 'wide' | 'close' | 'soft'; area: Area; px: ImageData }
/** The chosen coat's picture. The browser or the offline copy keeps it, so only the last one stays in memory. */
async function wear(state: EditState): Promise<Wardrobe | undefined> {
  if (!state.coat || !parts) return undefined;
  const { id } = state.coat;
  if (coat?.id !== id) {
    const res = await fetch(coatUrl(id));
    if (!res.ok) throw new Error(`coat: HTTP ${res.status}`);
    const picture = await createImageBitmap(await res.blob());
    coat = { id, picture }; // the old one may still be drawing for someone else, so it's left to the garbage collector
    return { picture, parts };
  }
  return { picture: coat.picture, parts };
}
/** One part of the photo, turned upright, at the size the model wants. */
function upright(area: Area, quarter: number, longest?: number): ImageData {
  const p = need(), src = size(p), w = area.width * src.width, h = area.height * src.height, k = (longest ?? 0) / Math.max(w, h), flat = { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) };
  const out = !longest ? modelSize(area, src, quarter) : quarter % 2 ? { width: flat.height, height: flat.width } : flat, up = quarter % 2 ? { w: out.height, h: out.width } : { w: out.width, h: out.height };
  let from: CanvasImageSource = p, at = [area.x * src.width, area.y * src.height, w, h] as const;
  // In two steps when shrinking a lot, or fine hair turns into noise in some browsers.
  if (w > up.w * 2) {
    const half = new OffscreenCanvas(up.w * 2, up.h * 2), c = half.getContext('2d')!;
    c.imageSmoothingQuality = 'high'; c.drawImage(p, ...at, 0, 0, half.width, half.height);
    from = half; at = [0, 0, half.width, half.height];
  }
  const c = new OffscreenCanvas(out.width, out.height), ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = 'high';
  ctx.translate(out.width / 2, out.height / 2); ctx.rotate((quarter * Math.PI) / 2);
  ctx.drawImage(from, ...at, -up.w / 2, -up.h / 2, up.w, up.h);
  return ctx.getImageData(0, 0, out.width, out.height);
}
async function save(image: ImageData, dpi: number, format: FileFormat, limits: Limits): Promise<ExportResult> {
  if (format === 'png') {
    const bytes = setPngDpi(new Uint8Array(await encodePng(image)), dpi), { width, height, dpi: written } = readPng(bytes);
    return { bytes, format, status: checkLimits(bytes.length, limits), width, height, dpi: written };
  }
  let inside: Bytes | undefined;
  const { width, height } = image, page = { width: (width / dpi) * 25.4, height: (height / dpi) * 25.4 };
  const { bytes, quality, status } = await encodeToLimits(async (q) => {
    if (format === 'webp') return new Uint8Array(await encodeWebp(image, { quality: q }));
    const jpeg = setJpegDpi(new Uint8Array(await encodeJpeg(image, { quality: q })), dpi);
    return format === 'jpg' ? jpeg : makePdf({ ...page, image: { jpeg, width, height }, places: [{ x: 0, y: 0, ...page }] });
  }, limits);
  if (format === 'webp') { const w = readWebp(bytes); return { bytes, format, status, quality, width: w.width, height: w.height }; }
  if (format === 'pdf') inside = setJpegDpi(new Uint8Array(await encodeJpeg(image, { quality: Math.min(quality, MAX_JPEG_QUALITY) })), dpi);
  const info = readJpeg(inside ?? bytes);
  return { bytes, inside, format, status, quality, width: info.width, height: info.height, dpi: info.dpi };
}
const send = <T extends ExportResult>(r: T): T => Comlink.transfer(r, r.inside ? [r.bytes.buffer, r.inside.buffer] : [r.bytes.buffer]);

async function decode(bytes: Bytes, format: ImageFormat): Promise<ImageData> {
  const bitmap = await createImageBitmap(new Blob([bytes], { type: MIME[format] })), c = new OffscreenCanvas(bitmap.width, bitmap.height), ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  return ctx.getImageData(0, 0, c.width, c.height);
}
function onWhite(i: ImageData): ImageData {
  const d = new Uint8ClampedArray(i.data);
  for (let j = 0; j < d.length; j += 4) { const a = d[j + 3]! / 255; if (a < 1) for (let c = 0; c < 3; c++) d[j + c] = 255 + (d[j + c]! - 255) * a; }
  return new ImageData(d, i.width, i.height);
}
export type Engine = typeof engine;
Comlink.expose(engine);
