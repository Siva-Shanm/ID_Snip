// Shared by every M0 page. Results live in localStorage only; photos are never stored here.
export const $ = (id) => document.getElementById(id);
const KEY = 'm0-log', RUN = 'm0-running';

export function log(line) {
  const text = `${localStorage.getItem(KEY) ?? ''}${line}\n`;
  localStorage.setItem(KEY, text);
  $('log').textContent = text;
}
// If iOS kills the page mid-run the marker survives, and the next load reports it.
export const begin = (what) => localStorage.setItem(RUN, what);
export const end = () => localStorage.removeItem(RUN);

export const mode = () =>
  matchMedia('(display-mode: standalone)').matches || navigator.standalone ? 'installed app' : 'browser tab';

export function header(name) {
  log(`\n## ${name}\ndevice: ${localStorage.getItem('m0-device') || 'not typed in'} | ${mode()} | online: ${navigator.onLine}\n${navigator.userAgent}`);
}

// Safari and Chrome both rotate by EXIF here and convert to the canvas's sRGB.
export async function toCanvas(file, maxPixels = 12e6) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const { naturalWidth: w, naturalHeight: h } = img;
    const s = Math.min(1, Math.sqrt(maxPixels / (w * h)));
    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(w * s);
    canvas.height = Math.floor(h * s);
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    return { canvas, w, h };
  } finally { URL.revokeObjectURL(url); }
}

document.addEventListener('securitypolicyviolation', (e) =>
  log(`BLOCKED by CSP: ${e.effectiveDirective} ${e.blockedURI}`));
addEventListener('error', (e) => log(`ERROR: ${e.message}`));
addEventListener('unhandledrejection', (e) => log(`ERROR: ${e.reason?.message ?? e.reason}`));

$('log').textContent = localStorage.getItem(KEY) ?? '';
const died = localStorage.getItem(RUN);
if (died) { log(`PAGE DIED during: ${died}`); $('previous').textContent = `The page died during: ${died}`; end(); }
$('clear').onclick = () => { localStorage.removeItem(KEY); $('log').textContent = ''; };
$('copy').onclick = async () => {
  await navigator.clipboard.writeText($('log').textContent);
  $('copy').textContent = 'Copied';
};
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js', { type: 'module' });
