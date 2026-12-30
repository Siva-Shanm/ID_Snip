import * as Comlink from 'comlink';
import { engine } from '../../app/engine';
import { aspectOf, change, straightenOut, useApp, useMeasured } from '../../app/store';
import { covers } from '../../engine/cutout/area';
import { newBackdrop } from '../../engine/cutout/mask';
import { downloadPack, isPackReady, onMobileData, surelyNotMobileData } from '../../storage/packs';

const { getState: get, setState: set } = useApp;
let worker: Worker | undefined, stop: (() => void) | undefined, job = 0;

// iPhones close a page that uses too much memory. If that happened, don't walk into it again without being asked.
const FLAG = 'cutout-running';
const flag = (on: boolean) => { try { if (on) localStorage.setItem(FLAG, '1'); else localStorage.removeItem(FLAG); } catch { /* private window */ } };
// Leaving on purpose isn't a crash.
addEventListener('pagehide', () => flag(false));
const died = () => { try { return localStorage.getItem(FLAG) === '1'; } catch { return false; } };

const runModel = (looks: ImageData[]) => new Promise<Float32Array[]>((ok, no) => {
  worker = new Worker(new URL('../../workers/cutout.worker.ts', import.meta.url), { type: 'module' });
  stop = () => no(new Error('cancelled'));
  worker.onmessage = ({ data }: MessageEvent<{ mattes?: Float32Array[]; error?: string }>) => (data.mattes ? ok(data.mattes) : no(new Error(data.error)));
  worker.onerror = (e) => no(new Error(e.message || 'worker'));
  worker.postMessage({ looks }, looks.map((px) => px.data.buffer));
}).finally(() => { worker?.terminate(); worker = stop = undefined; });

/** Cuts the person out for the current crop. True once the cutout is ready. */
async function cut(agreed: boolean): Promise<boolean> {
  cancelCutout();
  const mine = ++job, id = get().photo?.id, current = () => mine === job && get().photo?.id === id;
  try {
    if (!(await isPackReady('cutout').catch(() => false))) {
      if (!current()) return false;
      if (!agreed && onMobileData()) { set({ cutting: { is: 'ask' } }); return false; }
      set({ cutting: { is: 'downloading', share: 0 } });
      // If the browser won't store it, it can still load straight from the site.
      await downloadPack('cutout', (share) => { if (current()) set({ cutting: { is: 'downloading', share } }); }, current).catch(() => undefined);
    }
    if (!current()) return false;
    set({ cutting: { is: 'working' } });
    const { preset, edit, faces, faceIndex, face: status } = get(), face = status.is === 'several' ? undefined : faces[faceIndex], quarter = edit.geometry.rotateQuarter;
    const looks = await engine().cutoutInput({ geometry: edit.geometry, aspect: aspectOf(preset!), head: edit.head });
    if (!current()) return false;
    flag(true);
    const sizes = looks.map(({ kind, area, px: { width, height } }) => ({ kind, area, width, height })), mattes = await runModel(looks.map((l) => l.px));
    if (!current()) return false;
    const { cutout, head } = await engine().keepCutout(Comlink.transfer({ looks: mattes.map((data, i) => ({ data, ...sizes[i]! })), quarter, head: edit.head, face }, mattes.map((m) => m.buffer as ArrayBuffer)));
    if (!current()) return false;
    set({ cutout, cutting: { is: 'idle' } });
    if (head) useMeasured(head);
    return true;
  } catch (e) {
    if (current()) { console.warn('Could not cut out the person:', String(e)); set({ cutting: { is: 'failed' } }); }
    return false;
  } finally { if (mine === job) flag(false); }
}
function cancelCutout() {
  job++;
  stop?.();
  flag(false);
  set({ cutting: { is: 'idle' } });
}

/** The Cancel button. A background that has no cutout to go with it goes too. */
export function stopCutout() {
  cancelCutout();
  if (get().edit.backdrop && !cutoutFits()) change({ backdrop: undefined, coat: undefined }, `stop${Date.now()}`);
}

/** True when the cutout reaches everywhere the crop does. */
export function cutoutFits(s = get()): boolean {
  return !!s.cutout && !!s.photo && !!s.preset && covers(s.cutout.area, s.edit.geometry, s.photo, aspectOf(s.preset));
}
let asked: string | undefined;
/** The Download button: carries on with whatever was asked for. */
export const agree = () => (asked ? void setColour(asked, true) : void cut(true));
export async function setColour(colour: string | undefined, agreed = false) {
  asked = colour;
  if (!colour) return change({ backdrop: undefined, coat: undefined }, 'backdrop');
  if (!cutoutFits() && !(await cut(agreed))) return;
  const now = get().edit.backdrop;
  change({ backdrop: now ? { ...now, colour } : newBackdrop(colour) }, 'backdrop');
}
/** After the crop moved past the edge of the cutout. */
export const recut = () => void cut(true);

/** Finds the real top of the head without being asked, when that costs the person nothing they didn't agree to. */
export async function findCrownQuietly() {
  if (died()) { flag(false); return set({ cutting: { is: 'crashed' } }); }
  const id = get().photo?.id;
  if (!(await isPackReady('cutout').catch(() => false)) && !surelyNotMobileData()) return;
  if (get().photo?.id !== id || get().cutout || get().cutting.is !== 'idle') return;
  await cut(false);
  if (get().cutting.is === 'failed') set({ cutting: { is: 'idle' } }); // nobody asked for it, so don't complain
}
export const findCrownNow = () => { asked = undefined; void cut(true); };

/** Puts right whatever can be put right. */
export async function fixAll(fix: { place: boolean; background: boolean }) {
  if (fix.place) change(straightenOut(), `fix${Date.now()}`);
  if (fix.background) await setColour(get().preset!.background.value.hex);
}
