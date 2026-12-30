import * as Comlink from 'comlink';
import { engine } from '../../app/engine';
import { go, startEditing, useApp, useFaces } from '../../app/store';
import { MAX_WORKING_PIXELS, PREVIEW_LONG_EDGE } from '../../config/thresholds';
import { sniff } from '../../engine/decode/sniff';
import type { Size } from '../../engine/types';
import { downloadPack, isPackReady, onMobileData } from '../../storage/packs';
import { text } from '../../ui/text';

const { getState: get, setState: set } = useApp;
let latest = 0;

class ImportError extends Error {}

function draw(from: CanvasImageSource, w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  const ctx = c.getContext('2d');
  if (!ctx) throw new ImportError(text.errors.corrupt);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(from, 0, 0, c.width, c.height);
  return c;
}
const within = (s: Size, k: number) => [s.width * Math.min(1, k), s.height * Math.min(1, k)] as const;

/** The browser applies EXIF rotation and converts to the canvas's sRGB. */
async function openNative(file: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.src = url;
  try { await img.decode(); return img; } finally { URL.revokeObjectURL(url); }
}
async function open(file: Blob, type: string): Promise<{ from: HTMLImageElement | ImageBitmap; size: Size }> {
  try {
    const img = await openNative(file);
    if (img.naturalWidth) return { from: img, size: { width: img.naturalWidth, height: img.naturalHeight } };
  } catch { /* below */ }
  if (type !== 'heic') throw new ImportError(text.errors.corrupt);
  // Browsers without HEIC support need our decoder.
  if (!(await isPackReady('heic').catch(() => false))) {
    if (!navigator.onLine) throw new ImportError(text.errors.heicOffline);
    await downloadPack('heic', () => undefined).catch(() => undefined); // if it can't be saved, it still loads from the site
  }
  try {
    const bitmap = await engine().decodeHeic(file);
    return { from: bitmap, size: { width: bitmap.width, height: bitmap.height } };
  } catch { throw new ImportError(text.errors.heic); }
}

export async function importPhoto(file: Blob, extraNotices: string[] = []) {
  const id = ++latest;
  set({ loading: true, error: undefined });
  try {
    const { type, animated } = sniff(new Uint8Array(await file.slice(0, 262_144).arrayBuffer()));
    if (type === 'unsupported') throw new ImportError(text.errors.unsupported);
    const { from, size } = await open(file, type);
    // Phones run out of memory on 48 MP photos, so everything works on a smaller copy.
    const working = draw(from, ...within(size, Math.sqrt(MAX_WORKING_PIXELS / (size.width * size.height))));
    if ('close' in from) from.close();
    const preview = draw(working, ...within(working, PREVIEW_LONG_EDGE / Math.max(working.width, working.height)));
    const photo = { id, width: working.width, height: working.height, preview };
    const bitmap = await createImageBitmap(working);
    working.width = working.height = 0;
    if (id !== latest) return bitmap.close();
    await engine().setPhoto(Comlink.transfer(bitmap, [bitmap]));
    if (id !== latest) return;
    startEditing(photo, { file, type, animated, ...size }, [...extraNotices, ...(animated ? [text.notices.animated] : [])]);
    const { task, preset, screen } = get(), undecided = screen === 'home' || screen === 'paste';
    if (undecided) set({ task: 'id', preset: undefined });
    go(undecided ? 'home' : task !== 'id' ? task : preset ? 'editor' : 'home', screen === 'paste');
  } catch (e) {
    if (id === latest) set({ loading: false, error: e instanceof ImportError ? e.message : text.errors.corrupt });
  }
}

/** The editor starts this, so jobs that don't need a face never download the face finder. */
export async function findFaces(agreed = false) {
  const id = get().photo?.id;
  set({ face: { is: 'finding' } });
  const current = () => get().photo?.id === id;
  try {
    if (!(await isPackReady('face').catch(() => false))) {
      if (!agreed && onMobileData()) return set({ face: { is: 'ask' } });
      set({ face: { is: 'downloading', share: 0 } });
      // If the browser won't store it, the worker can still load the files directly.
      await downloadPack('face', (share) => { if (current()) set({ face: { is: 'downloading', share } }); }).catch(() => undefined);
    }
    if (!current()) return;
    set({ face: { is: 'finding' } });
    const faces = await engine().findFaces().catch(async (e) => {
      // Some browsers can't run the model in a worker. On the page it briefly blocks, but it works.
      console.warn('Face finder failed in the worker, trying the page:', String(e));
      const { findOnPage } = await import('./findOnPage');
      return findOnPage(get().photo!.preview);
    });
    if (current()) useFaces(faces);
  } catch (e) {
    console.warn('Face finder failed:', String(e));
    if (current()) set({ face: { is: 'failed' } });
  }
}
