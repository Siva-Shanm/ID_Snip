import { $, begin, end, header, log, toCanvas } from './common.js';

let current; // { key, landmarker }
async function load(lib, delegate) {
  const key = `${lib}-${delegate}`;
  if (current?.key === key) return current.landmarker;
  current?.landmarker.close();
  current = undefined;
  const base = `/vendor/mp-${lib}`;
  const t = performance.now();
  const { FaceLandmarker } = await import(`${base}/vision_bundle.mjs`);
  // Passing explicit paths avoids the library's default CDN.
  const landmarker = await FaceLandmarker.createFromOptions(
    { wasmLoaderPath: `${base}/vision_wasm_internal.js`, wasmBinaryPath: `${base}/vision_wasm_internal.wasm` },
    { baseOptions: { modelAssetPath: '/models/face_landmarker.task', delegate }, runningMode: 'IMAGE',
      numFaces: 5, outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true });
  log(`loaded in ${Math.round(performance.now() - t)} ms`);
  current = { key, landmarker };
  return landmarker;
}

async function run() {
  const file = $('file').files[0];
  if (!file) return;
  const lib = $('lib').value, delegate = $('delegate').value;
  header(`Face detection, MediaPipe ${lib}, ${delegate}`);
  begin(`face detection ${lib} ${delegate}`);
  try {
    const { canvas } = await toCanvas(file, 2e6);
    const landmarker = await load(lib, delegate);
    const times = [];
    let r;
    for (let i = 0; i < 3; i++) {
      const t = performance.now();
      r = landmarker.detect(canvas);
      times.push(Math.round(performance.now() - t));
    }
    log(`faces: ${r.faceLandmarks.length} | detect ms: ${times.join(', ')}`);
    const view = $('view');
    view.width = canvas.width; view.height = canvas.height;
    const ctx = view.getContext('2d');
    ctx.drawImage(canvas, 0, 0);
    ctx.strokeStyle = '#00c853'; ctx.lineWidth = Math.max(2, canvas.width / 300);
    for (const f of r.faceLandmarks) {
      const p = (i) => [f[i].x * canvas.width, f[i].y * canvas.height];
      const eye = (a, b) => p(a).map((v, k) => (v + p(b)[k]) / 2);
      const [l, rr, chin] = [eye(33, 133), eye(362, 263), p(152)];
      ctx.beginPath(); ctx.moveTo(...l); ctx.lineTo(...rr);
      ctx.moveTo(chin[0] - 60, chin[1]); ctx.lineTo(chin[0] + 60, chin[1]); ctx.stroke();
    }
    const scores = r.faceBlendshapes[0]?.categories ?? [];
    const s = (n) => scores.find((c) => c.categoryName === n)?.score.toFixed(2);
    if (scores.length) log(`blink ${s('eyeBlinkLeft')}/${s('eyeBlinkRight')} | jaw open ${s('jawOpen')} | smile ${s('mouthSmileLeft')}`);
  } catch (e) { log(`FAILED: ${e.message ?? e}`); }
  end();
}
for (const id of ['file', 'lib', 'delegate']) $(id).onchange = run;
