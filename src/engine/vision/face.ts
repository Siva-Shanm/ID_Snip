import type { FaceLandmarker } from '@mediapipe/tasks-vision';
import { FACE_INPUT_LONG_EDGE, FACE_SECTIONS } from '../../config/thresholds';
import type { Face, Point, Size } from '../types';
import { distinct, fromSection, sections, type Area } from './sections';

export interface FaceFinder { find(photo: CanvasImageSource, src: Size): Face[] }

const BASE = '/vendor/mediapipe-0.10.35';
let attempt = 0;

/** Works in a worker or on the page. Every path is ours, so the library never reaches for its default CDN. */
export async function loadVision(): Promise<typeof import('@mediapipe/tasks-vision')> {
  // Browsers remember a failed import, so a retry needs a new address.
  const again = attempt ? `?try=${attempt}` : '';
  const load = (file: string) => import(/* @vite-ignore */ `${BASE}/${file}${again}`).catch((e) => { attempt++; throw e; });
  const vision = (await load('vision_bundle.mjs')) as typeof import('@mediapipe/tasks-vision');
  // The library uses this factory once and then forgets it. Setting it ourselves lets the same
  // file work on the page too, where the library would load it as a classic script and fail.
  (globalThis as { ModuleFactory?: unknown }).ModuleFactory = ((await load('vision_wasm_module_internal.js')) as { default: unknown }).default;
  return vision;
}
export const WASM = { wasmLoaderPath: '', wasmBinaryPath: `${BASE}/vision_wasm_module_internal.wasm` };

export async function createFaceFinder(): Promise<FaceFinder> {
  const vision = await loadVision();
  const landmarker: FaceLandmarker = await vision.FaceLandmarker.createFromOptions(
    WASM,
    { baseOptions: { modelAssetPath: '/models/face_landmarker-float16-1.task', delegate: 'CPU' }, runningMode: 'IMAGE', numFaces: 6, outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true },
  );
  const look = (photo: CanvasImageSource, area: Area): Face[] => {
    const k = Math.min(1, FACE_INPUT_LONG_EDGE / Math.max(area.width, area.height));
    const c = new OffscreenCanvas(Math.round(area.width * k), Math.round(area.height * k));
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(photo, area.x, area.y, area.width, area.height, 0, 0, c.width, c.height);
    const { faceLandmarks, faceBlendshapes, facialTransformationMatrixes } = landmarker.detect(ctx.getImageData(0, 0, c.width, c.height));
    c.width = c.height = 0;
    return faceLandmarks.map((l, i) => ({ ...toFace(l), look: toLook(faceBlendshapes[i]?.categories), turn: toTurn(facialTransformationMatrixes[i]?.data) }));
  };
  return {
    find(photo, src) {
      let faces = look(photo, { x: 0, y: 0, width: src.width, height: src.height });
      // The model misses faces that are small in the picture, so look again in sections.
      for (const share of FACE_SECTIONS) {
        if (faces.length) break;
        faces = distinct(sections(src, share).flatMap((a) => look(photo, a).map((f) => fromSection(f, a, src))));
      }
      return faces.sort((a, b) => a.box.x - b.box.x);
    },
  };
}

function toLook(scores?: { categoryName: string; score: number }[]): Face['look'] {
  if (!scores?.length) return undefined;
  const s = (name: string) => scores.find((c) => c.categoryName === name)?.score ?? 0;
  // One closed eye is enough to spoil the photo, so the higher one counts.
  return { blink: Math.max(s('eyeBlinkLeft'), s('eyeBlinkRight')), open: s('jawOpen'), smile: (s('mouthSmileLeft') + s('mouthSmileRight')) / 2 };
}
/** The matrix is 4 × 4, stored column by column. The third column is where the face points. */
function toTurn(m?: number[]): Face['turn'] {
  if (!m || m.length < 11) return undefined;
  const deg = 180 / Math.PI;
  return { yaw: Math.atan2(m[8]!, m[10]!) * deg, pitch: Math.atan2(-m[9]!, Math.hypot(m[8]!, m[10]!)) * deg };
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
