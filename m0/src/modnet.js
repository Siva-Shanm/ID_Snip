import { $, begin, end, header, log, toCanvas } from './common.js';

const worker = new Worker('/modnet-worker.js', { type: 'module' });
let pending;
worker.onmessage = ({ data }) => {
  if (data.blocked) return log(`BLOCKED by CSP in worker: ${data.blocked}`);
  data.error ? pending.no(new Error(data.error)) : pending.ok(data);
};
worker.onerror = (e) => pending?.no(new Error(e.message || 'worker failed to start'));
const ask = (msg, transfer) => new Promise((ok, no) => { pending = { ok, no }; worker.postMessage(msg, transfer); });

let last; // { canvas, matte }
function composite() {
  if (!last) return;
  const { canvas, matte } = last, view = $('view');
  view.width = canvas.width; view.height = canvas.height;
  const ctx = view.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(matte, 0, 0, view.width, view.height);
  ctx.globalCompositeOperation = 'source-in';
  ctx.drawImage(canvas, 0, 0);
  ctx.globalCompositeOperation = 'destination-over';
  ctx.fillStyle = $('bg').value;
  ctx.fillRect(0, 0, view.width, view.height);
}

async function run() {
  const file = $('file').files[0];
  if (!file) return;
  const model = $('model').value, repeats = Number($('repeats').value);
  $('run').disabled = $('file').disabled = true;
  header(`Background removal, MODNet ${model}, ${repeats} run(s)`);
  try {
    for (let i = 1; i <= repeats; i++) {
      begin(`MODNet ${model}, run ${i} of ${repeats}`);
      const t = performance.now();
      const { canvas, w, h } = await toCanvas(file);
      // Short edge near 512, both sides multiples of 32.
      const k = 512 / Math.min(canvas.width, canvas.height);
      const mw = Math.max(32, Math.round(canvas.width * k / 32) * 32), mh = Math.max(32, Math.round(canvas.height * k / 32) * 32);
      const small = document.createElement('canvas');
      small.width = mw; small.height = mh;
      const sctx = small.getContext('2d', { willReadFrequently: true });
      sctx.imageSmoothingQuality = 'high';
      sctx.drawImage(canvas, 0, 0, mw, mh);
      const px = sctx.getImageData(0, 0, mw, mh);
      const r = await ask({ model, width: mw, height: mh, rgba: px.data.buffer }, [px.data.buffer]);
      sctx.putImageData(new ImageData(new Uint8ClampedArray(r.rgba), mw, mh), 0, 0);
      if (last) last.canvas.width = last.canvas.height = 0;
      last = { canvas, matte: small };
      composite();
      log(`run ${i}: photo ${w} x ${h}, working ${canvas.width} x ${canvas.height}, model input ${mw} x ${mh} | load ${r.loadMs} ms | model ${r.runMs} ms | total ${Math.round(performance.now() - t)} ms`);
    }
  } catch (e) { log(`FAILED: ${e.message}`); }
  end();
  $('run').disabled = $('file').disabled = false;
}
$('file').onchange = $('run').onclick = run;
$('bg').onchange = composite;
$('zoom').onclick = () => $('stage').classList.toggle('actual');
