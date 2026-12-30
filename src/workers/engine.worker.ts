import encodeJpeg from '@jsquash/jpeg/encode';
import encodePng from '@jsquash/png/encode';
import * as Comlink from 'comlink';
import { checkLimits, encodeToLimits, type Limits, type LimitStatus } from '../engine/encode/target';
import { readJpeg, setJpegDpi } from '../engine/metadata/jpeg';
import { readPng, setPngDpi } from '../engine/metadata/png';
import { render } from '../engine/render/render';
import type { EditState, Face, ImageFormat, Size } from '../engine/types';
import { createFaceFinder, type FaceFinder } from '../engine/vision/face';

export interface ExportRequest {
  state: EditState; out: Size; dpi: number; format: ImageFormat; limits: Limits;
  /** Colour behind transparent areas. JPG always needs one. */
  background: string;
}
export interface ExportResult {
  bytes: Uint8Array<ArrayBuffer>; format: ImageFormat; status: LimitStatus; quality?: number;
  /** Read back from the finished file, not assumed. */
  width: number; height: number; dpi?: number;
}

let photo: ImageBitmap | undefined;
let heicFailures = 0; // browsers remember a failed import, so a retry needs a new address
let finder: Promise<FaceFinder> | undefined;
const size = (b: ImageBitmap): Size => ({ width: b.width, height: b.height });
const need = () => { if (!photo) throw new Error('no-photo'); return photo; };

const engine = {
  setPhoto(bitmap: ImageBitmap) { photo?.close(); photo = bitmap; },
  clearPhoto() { photo?.close(); photo = undefined; },

  async findFaces(): Promise<Face[]> {
    finder ??= createFaceFinder().catch((e) => { finder = undefined; throw e; });
    const f = await finder;
    const p = need();
    return f.find(p, size(p));
  },

  async decodeHeic(file: Blob): Promise<ImageBitmap> {
    const url = `/vendor/heic-to-1.6.7/heic-to.js${heicFailures ? `?try=${heicFailures}` : ''}`;
    const { heicTo } = (await import(/* @vite-ignore */ url).catch((e) => { heicFailures++; throw e; })) as typeof import('heic-to/csp');
    const bitmap = await heicTo({ blob: file, type: 'bitmap' });
    return Comlink.transfer(bitmap, [bitmap]);
  },

  async exportPhoto({ state, out, dpi, format, limits, background }: ExportRequest): Promise<ExportResult> {
    const p = need();
    const image = render(p, size(p), state, out, format === 'jpg' ? background : null);
    if (format === 'png') {
      const bytes = setPngDpi(new Uint8Array(await encodePng(image)), dpi);
      const info = readPng(bytes);
      return Comlink.transfer({ bytes, format, status: checkLimits(bytes.length, limits), width: info.width, height: info.height, dpi: info.dpi }, [bytes.buffer]);
    }
    // The DPI goes in inside the search, so the size that's checked is the size that's saved.
    const { bytes, quality, status } = await encodeToLimits(
      async (q) => setJpegDpi(new Uint8Array(await encodeJpeg(image, { quality: q })), dpi), limits);
    const info = readJpeg(bytes);
    return Comlink.transfer({ bytes, format, status, quality, width: info.width, height: info.height, dpi: info.dpi }, [bytes.buffer]);
  },
};
export type Engine = typeof engine;
Comlink.expose(engine);
