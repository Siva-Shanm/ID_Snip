import type { FaceLandmarker } from '@mediapipe/tasks-vision';
import { FACE_INPUT_LONG_EDGE, FACE_SECTIONS } from '../../config/thresholds';
import type { Face, Point, Size } from '../types';
import { distinct, fromSection, sections, type Area } from './sections';

export interface FaceFinder { find(photo: CanvasImageSource, src: Size): Face[] }

const BASE = '/vendor/mediapipe-0.10.35';
let attempt = 0;

/** Runs in a module worker. Every path is ours, so the library never reaches for its default CDN. */
export async function createFaceFinder(): Promise<FaceFinder> {
  // The library's loader only works the first time it's evaluated, so a retry needs a new address.
  const again = attempt++ ? `?try=${attempt}` : '';
  const url = `${BASE}/vision_bundle.mjs${again}`;
  const vision = (await import(/* @vite-ignore */ url)) as typeof import('@mediapipe/tasks-vision');
  const landmarker: FaceLandmarker = await vision.FaceLandmarker.createFromOptions(
    { wasmLoaderPath: `${BASE}/vision_wasm_module_internal.js${again}`, wasmBinaryPath: `${BASE}/vision_wasm_module_internal.wasm` },
    { baseOptions: { modelAssetPath: '/models/face_landmarker-float16-1.task', delegate: 'CPU' }, runningMode: 'IMAGE', numFaces: 6 },
  );
  const look = (photo: CanvasImageSource, area: Area): Face[] => {
    const k = Math.min(1, FACE_INPUT_LONG_EDGE / Math.max(area.width, area.height));
    const c = new OffscreenCanvas(Math.round(area.width * k), Math.round(area.height * k));
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(photo, area.x, area.y, area.width, area.height, 0, 0, c.width, c.height);
    const { faceLandmarks } = landmarker.detect(ctx.getImageData(0, 0, c.width, c.height));
    c.width = c.height = 0;
    return faceLandmarks.map(toFace);
  };
  return {
    find(photo, src) {
      let faces = look(photo, { x: 0, y: 0, ...src });
      // The model misses faces that are small in the picture, so look again in sections.
      for (const share of FACE_SECTIONS) {
        if (faces.length) break;
        faces = distinct(sections(src, share).flatMap((a) => look(photo, a).map((f) => fromSection(f, a, src))));
      }
      return faces.sort((a, b) => a.box.x - b.box.x);
    },
  };
}

function toFace(l: Point[]): Face {
  const p = (i: number): Point => ({ x: l[i]!.x, y: l[i]!.y });
  const mid = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const xs = l.map((q) => q.x), ys = l.map((q) => q.y);
  const x = Math.min(...xs), y = Math.min(...ys);
  return {
    eyes: [mid(p(33), p(133)), mid(p(362), p(263))], chin: p(152), forehead: p(10),
    box: { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y },
  };
}
