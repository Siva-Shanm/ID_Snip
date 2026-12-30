import type { ImageSegmenter } from '@mediapipe/tasks-vision';
import type { Classes } from '../coat/parts';
import { loadVision, WASM } from './face';

/** Hair, skin, face and clothes, scored per pixel. Loaded for one photo and closed again, because it's big. */
export async function segment(px: ImageData): Promise<Classes> {
  const vision = await loadVision();
  const model: ImageSegmenter = await vision.ImageSegmenter.createFromOptions(WASM, {
    baseOptions: { modelAssetPath: '/models/selfie-multiclass-float32-1.tflite', delegate: 'CPU' }, runningMode: 'IMAGE', outputConfidenceMasks: true, outputCategoryMask: false,
  });
  try {
    const found = model.segment(px), masks = found.confidenceMasks ?? [];
    if (masks.length < 6) throw new Error('no-masks');
    const [, hair, body, face, clothes, other] = masks.map((m) => new Float32Array(m.getAsFloat32Array())) as Float32Array[];
    found.close();
    return { hair: hair!, body: body!, face: face!, clothes: clothes!, other: other! };
  } finally { model.close(); }
}
