/** Runs the cutout model. It gets its own worker so its memory is freed after each photo, and so Cancel can simply stop it. */
import { modelInput } from '../engine/cutout/input';

const BASE = '/vendor/onnxruntime-web-1.31.1';
self.onmessage = async ({ data }: MessageEvent<{ px: ImageData }>) => {
  try {
    const { width, height } = data.px;
    const ort = (await import(/* @vite-ignore */ `${BASE}/ort.wasm.bundle.min.mjs`)) as typeof import('onnxruntime-web/wasm');
    ort.env.wasm.numThreads = 1; // more would need headers that break other things
    ort.env.wasm.wasmPaths = { wasm: `${BASE}/ort-wasm-simd-threaded.wasm` };
    const session = await ort.InferenceSession.create('/models/modnet-fp16-1.onnx', { executionProviders: ['wasm'] });
    const out = await session.run({ [session.inputNames[0]!]: new ort.Tensor('float32', modelInput(data.px), [1, 3, height, width]) });
    const matte = new Float32Array(out[session.outputNames[0]!]!.data as Float32Array);
    self.postMessage({ matte }, { transfer: [matte.buffer] });
  } catch (e) { self.postMessage({ error: String((e as Error)?.message ?? e) }); }
};
