/** Runs the cutout model. It gets its own worker so its memory is freed after each photo, and so Cancel can simply stop it. */
import { modelInput } from '../engine/cutout/input';

const BASE = '/vendor/onnxruntime-web-1.31.1';
self.onmessage = async ({ data }: MessageEvent<{ looks: ImageData[] }>) => {
  try {
    const ort = (await import(/* @vite-ignore */ `${BASE}/ort.wasm.bundle.min.mjs`)) as typeof import('onnxruntime-web/wasm');
    ort.env.wasm.numThreads = 1; // more would need headers that break other things
    ort.env.wasm.wasmPaths = { wasm: `${BASE}/ort-wasm-simd-threaded.wasm` };
    const session = await ort.InferenceSession.create('/models/modnet-fp16-1.onnx', { executionProviders: ['wasm'] });
    const mattes: Float32Array<ArrayBuffer>[] = [];
    // One after the other, so a phone never holds both at once.
    for (const px of data.looks) {
      const input = new ort.Tensor('float32', modelInput(px), [1, 3, px.height, px.width]), out = (await session.run({ [session.inputNames[0]!]: input }))[session.outputNames[0]!]!;
      mattes.push(new Float32Array(out.data as Float32Array));
      input.dispose(); out.dispose();
    }
    self.postMessage({ mattes }, { transfer: mattes.map((m) => m.buffer) });
  } catch (e) { self.postMessage({ error: String((e as Error)?.message ?? e) }); }
};
