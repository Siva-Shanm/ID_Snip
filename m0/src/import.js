import { $, begin, end, header, log, toCanvas } from './common.js';
import { inspect } from './inspect.js';
import { takeShared } from './share-store.js';

const source = new URLSearchParams(location.search).get('source') ?? 'direct';
let previewUrl;

async function show(blob, how) {
  header(`Import via ${how} (opened from: ${source})`);
  begin(`import via ${how}`);
  const info = inspect(await blob.arrayBuffer());
  log(`declared type: ${blob.type || 'none'} | bytes: ${blob.size}\nfrom the bytes: ${JSON.stringify(info)}`);
  try {
    const { canvas, w, h } = await toCanvas(blob);
    log(`decoded: ${w} x ${h} (${(w * h / 1e6).toFixed(1)} MP), working copy ${canvas.width} x ${canvas.height}`);
    canvas.width = canvas.height = 0;
    URL.revokeObjectURL(previewUrl);
    $('preview').src = previewUrl = URL.createObjectURL(blob);
  } catch (e) { log(`could not decode: ${e.message}`); }
  end();
}

$('paste').onclick = async () => {
  try {
    const items = await navigator.clipboard.read();
    log(`clipboard types: ${items.map((i) => i.types.join(', ')).join(' / ') || 'empty'}`);
    for (const item of items) {
      const type = item.types.find((t) => t.startsWith('image/'));
      if (type) return await show(await item.getType(type), 'Paste button');
    }
    log('No image on the clipboard.');
  } catch (e) { log(`Paste failed: ${e.name}: ${e.message}`); }
};
document.addEventListener('paste', (e) => {
  const file = [...e.clipboardData.files].find((f) => f.type.startsWith('image/'));
  if (file) { e.preventDefault(); show(file, 'paste event'); }
});
$('file').onchange = (e) => e.target.files[0] && show(e.target.files[0], 'photo picker');

const shared = await takeShared();
if (source === 'share') {
  if (shared) {
    $('shared').textContent = shared.count > 1 ? `${shared.count} photos were shared. Using the first.` : 'Photo received from the share menu.';
    await show(shared.file, `Android share, ${shared.count} file(s)`);
  } else log('Opened from share, but no photo was received.');
}
