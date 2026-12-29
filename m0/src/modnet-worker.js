import * as ort from './vendor/ort/ort.wasm.bundle.min.mjs';
ort.env.wasm.numThreads = 1; // no cross-origin isolation headers yet
ort.env.wasm.wasmPaths = { wasm: '/vendor/ort/ort-wasm-simd-threaded.wasm' };
self.addEventListener('securitypolicyviolation', (e) => postMessage({ blocked: e.blockedURI }));

let current;
self.onmessage = async ({ data: { model, width, height, rgba } }) => {
  try {
    let loadMs = 0;
    if (current?.model !== model) {
      await current?.session.release();
      current = undefined;
      const t = performance.now();
      current = { model, session: await ort.InferenceSession.create(`/models/modnet_${model}.onnx`, { executionProviders: ['wasm'] }) };
      loadMs = Math.round(performance.now() - t);
    }
    const { session } = current;
    const src = new Uint8Array(rgba), n = width * height, x = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) x[c * n + i] = src[i * 4 + c] / 127.5 - 1;
    const t = performance.now();
    const out = await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', x, [1, 3, height, width]) });
    const runMs = Math.round(performance.now() - t);
    const matte = out[session.outputNames[0]].data, px = new Uint8ClampedArray(n * 4);
    for (let i = 0; i < n; i++) px[i * 4 + 3] = matte[i] * 255;
    postMessage({ rgba: px.buffer, loadMs, runMs }, [px.buffer]);
  } catch (e) { postMessage({ error: String(e?.message ?? e) }); }
};
