import { engine } from '../../app/engine';
import { change, useApp } from '../../app/store';
import { MAX_YAW } from '../../config/thresholds';
import { coatOf, coatUrl } from '../../engine/coat/coats';
import type { Parts } from '../../engine/coat/parts';
import { placeCoat, swapCoat } from '../../engine/coat/wear';
import type { Coat } from '../../engine/types';
import { downloadPack, isPackReady, onMobileData, packBytes } from '../../storage/packs';
import { cutoutFits, setColour } from '../backdrop/cutout';

const { getState: get, setState: set } = useApp;
let job = 0, asked: string | undefined;

export function stopCoat() { job++; set({ coating: { is: 'idle' } }); }
/** The Cancel button. A coat that never got ready goes too, or it would start again by itself. */
export const cancelCoat = () => (coatReady() ? stopCoat() : dropCoat());
export const agreeCoat = () => { if (asked) void wearCoat(asked, true); };
export const retryCoat = () => { if (get().edit.coat) void keepUp(); else if (asked) void wearCoat(asked, true); };

const ready = (id: 'cutout' | 'coat') => isPackReady(id).catch(() => false);
/** The download still to come, for asking first on mobile data. */
async function missing(): Promise<number> {
  const [coat, cutout] = await Promise.all([ready('coat'), ready('cutout')]);
  return (coat ? 0 : packBytes('coat')) + (cutout || cutoutFits() ? 0 : packBytes('cutout'));
}
export function dropCoat() { stopCoat(); if (get().edit.coat) change({ coat: undefined }, 'coat'); }

/** Puts a coat on. Does everything it needs on the way: the background, the download, finding the neck. */
export async function wearCoat(id: string, agreed = false) {
  const template = coatOf(id);
  if (!template) return;
  asked = id;
  const mine = ++job, photo = get().photo?.id, current = () => mine === job && get().photo?.id === photo;
  if (!get().edit.head) return set({ coating: { is: 'head' } });
  set({ coating: { is: 'working' } });
  try {
    if (!agreed && onMobileData()) {
      const bytes = await missing();
      if (!current()) return;
      if (bytes) return set({ coating: { is: 'ask', bytes } });
    }
    if (!get().edit.backdrop || !cutoutFits()) {
      set({ coating: { is: 'idle' } }); // the cutout shows its own progress
      const { edit, preset } = get();
      await setColour(edit.backdrop?.colour ?? preset!.background.value.hex, true);
      if (!current() || !get().edit.backdrop || !cutoutFits()) return;
    }
    if (!(await prepare(id, current))) return;
    const { edit, parts } = get(), src = get().photo!;
    if (!edit.head) return stopCoat();
    change({ coat: edit.coat ? swapCoat(edit.coat, template, src) : placeCoat(template, parts!, edit.head.chin, edit.geometry, src) }, 'coat');
    set({ coating: { is: 'idle' } });
  } catch (e) { fail(e, current); }
}
function fail(e: unknown, current: () => boolean) {
  if (!current()) return;
  console.warn('Could not put the coat on:', String(e));
  set({ coating: { is: 'failed' } });
}
/** Undo can bring back a coat whose picture isn't loaded, or one for someone else's neck. */
export async function keepUp() {
  const mine = ++job, photo = get().photo?.id, current = () => mine === job && get().photo?.id === photo, id = get().edit.coat?.id;
  if (!id) return;
  try { if (await prepare(id, current)) set({ coating: { is: 'idle' } }); } catch (e) { fail(e, current); }
}

/** Loads the picture and finds the person's parts. True once both are there. */
async function prepare(id: string, current: () => boolean): Promise<boolean> {
  if (!(await ready('coat'))) {
    if (!current()) return false;
    set({ coating: { is: 'downloading', share: 0 } });
    // If the browser won't store it, it can still load straight from the site.
    await downloadPack('coat', (share) => { if (current()) set({ coating: { is: 'downloading', share } }); }, current).catch(() => undefined);
  }
  if (!current()) return false;
  set({ coating: { is: 'working' } });
  const [parts, picture] = await Promise.all([get().parts ?? findParts(), get().coatPicture?.id === id ? get().coatPicture!.picture : load(id)]);
  if (!current()) return false;
  set({ parts, coatPicture: { id, picture } });
  return true;
}
async function load(id: string) {
  const res = await fetch(coatUrl(id));
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return createImageBitmap(await res.blob());
}
async function findParts(): Promise<Parts> {
  const { edit, faces, faceIndex, face: status, photo } = get(), face = status.is === 'several' ? undefined : faces[faceIndex];
  if (!edit.head || !photo) throw new Error('no-head');
  const want = { head: edit.head, quarter: edit.geometry.rotateQuarter, faceWidth: face && (edit.geometry.rotateQuarter % 2 ? face.box.height : (face.box.width * photo.width) / photo.height) };
  try { return await engine().findParts(want); } catch (e) {
    // Some browsers can't run the model in a worker.
    console.warn('Trying the coat on the page instead:', String(e));
    const { px } = await engine().partsInput(want), { segment } = await import('../../engine/vision/segment');
    return engine().findParts({ ...want, classes: await segment(px) });
  }
}

export const adjustCoat = (patch: Partial<Coat>, key: string) => { const { coat } = get().edit; if (coat) change({ coat: { ...coat, ...patch } }, key); };
export function resetCoat() {
  const { edit, parts, photo } = get(), t = edit.coat && coatOf(edit.coat.id);
  if (t && parts && photo && edit.head) change({ coat: placeCoat(t, parts, edit.head.chin, edit.geometry, photo) }, `coat${Date.now()}`);
}
/** Why the automatic fit might be off. */
export function doubtOf(s = get()): 'covered' | 'hidden' | 'turned' | undefined {
  const face = s.faces[s.faceIndex];
  return s.parts?.doubt ?? (Math.abs(face?.turn?.yaw ?? 0) > MAX_YAW ? 'turned' : undefined);
}
/** True when everything the chosen coat needs is loaded, or there's no coat. */
export const coatReady = (s = get()) => !s.edit.coat || (!!s.parts && s.coatPicture?.id === s.edit.coat.id);
