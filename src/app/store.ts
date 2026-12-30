import { create } from 'zustand';
import { HISTORY_LIMIT } from '../config/thresholds';
import type { SniffedType } from '../engine/decode/sniff';
import { CLEAR, type Cutout } from '../engine/cutout/mask';
import type { Parts } from '../engine/coat/parts';
import { autoAlign, fitCentred, fitHead } from '../engine/geometry/crop';
import { NO_ADJUST, type EditState, type Face, type Head, type HeadTarget, type Size } from '../engine/types';
import type { PhotoPreset } from '../presets/types';
import { DEFAULT_SETTINGS, type Settings } from '../storage/db';

export type Screen = 'home' | 'custom' | 'add' | 'paste' | 'editor' | 'print' | 'compress' | 'signature' | 'settings';
export type Task = 'id' | 'compress' | 'signature';
/** The file as it arrived, for jobs that must not re-encode it. */
export interface Original extends Size { file: Blob; type: SniffedType; animated: boolean }
export type FaceStatus = { is: 'idle' | 'ask' | 'finding' | 'found' | 'several' | 'none' | 'failed' | 'manual' } | { is: 'downloading'; share: number };
export type CutoutStatus = { is: 'idle' | 'ask' | 'working' | 'failed' | 'crashed' } | { is: 'downloading'; share: number };
export type CoatStatus = { is: 'idle' | 'working' | 'failed' | 'head' } | { is: 'ask'; bytes: number } | { is: 'downloading'; share: number };
export interface Photo extends Size { id: number; preview: HTMLCanvasElement }

interface State {
  screen: Screen; task: Task; preset?: PhotoPreset; photo?: Photo; original?: Original; faces: Face[]; faceIndex: number; face: FaceStatus;
  cutting: CutoutStatus; cutout?: Cutout; /** The chosen person's head, once the cutout has shown where it ends. */ measured?: Head;
  coating: CoatStatus; /** Neck, hair and old clothes, found once per person. */ parts?: Parts; coatPicture?: { id: string; picture: ImageBitmap }; /** Chose to see the coats for an official photo. */ coatAgreed: boolean;
  edit: EditState; past: EditState[]; future: EditState[]; saved: boolean; exportedOnce: boolean;
  notices: string[]; error?: string; loading: boolean; settings: Settings;
}
const blank: EditState = { geometry: { rotateQuarter: 0, straightenDeg: 0, flipX: false, crop: { cx: 0.5, cy: 0.5, height: 1 } }, adjust: NO_ADJUST };
export const useApp = create<State>(() => ({
  screen: 'home', task: 'id', faces: [], faceIndex: 0, face: { is: 'idle' }, cutting: { is: 'idle' }, coating: { is: 'idle' }, coatAgreed: false, edit: blank, past: [], future: [], saved: true, exportedOnce: false, notices: [], loading: false, settings: DEFAULT_SETTINGS,
}));
const { getState: get, setState: set } = useApp;

/** Everything that was worked out about one person. */
const nobody = { cutting: { is: 'idle' }, cutout: undefined, measured: undefined, coating: { is: 'idle' }, parts: undefined } as const;

export const targetOf = (p: PhotoPreset): HeadTarget => ({ headHeight: p.headHeightRatio.value.target, topMargin: p.topMarginRatio });
export const aspectOf = (p: PhotoPreset) => p.outputPx.value.width / p.outputPx.value.height;

export function go(screen: Screen, replace = false) {
  if (get().screen === screen) return;
  history[replace ? 'replaceState' : 'pushState']({ screen }, '', '/');
  set({ screen, error: undefined });
}

// Slider drags and pans arrive as many small changes. Same key in quick succession is one undo step.
let lastKey = '', lastAt = 0;
/** `whole` is for things with a clear start and end, like a brush stroke: one undo step however long it takes. */
export function change(edit: Partial<EditState>, key: string, whole = false) {
  const s = get(), now = Date.now(), merge = key === lastKey && (whole || now - lastAt < 800);
  lastKey = key; lastAt = now;
  set({ edit: { ...s.edit, ...edit }, past: merge ? s.past : [...s.past, s.edit].slice(-HISTORY_LIMIT), future: [], saved: false });
}
export function undo() {
  const { past, edit, future } = get(), prev = past.at(-1);
  lastKey = '';
  if (prev) set({ edit: prev, past: past.slice(0, -1), future: [edit, ...future], saved: false });
}
export function redo() {
  const { past, edit, future } = get(), next = future[0];
  lastKey = '';
  if (next) set({ edit: next, past: [...past, edit], future: future.slice(1), saved: false });
}

/** Automatic line-up for the chosen face, or a centred crop when there isn't one. Keeps colour changes. */
export function alignedEdit(flipX = get().edit.geometry.flipX): EditState {
  const { photo, preset, faces, faceIndex, edit, measured } = get();
  if (!photo || !preset) return edit;
  const face = faces[faceIndex];
  if (face) return { ...edit, ...autoAlign(face, photo, targetOf(preset), flipX, measured) };
  return { ...edit, head: undefined, geometry: fitCentred({ ...blank.geometry, flipX }, photo, aspectOf(preset)) };
}
export function startEditing(photo: Photo, original: Original, notices: string[]) {
  set({ photo, original, notices, faces: [], faceIndex: 0, face: { is: 'idle' }, ...nobody, edit: blank, past: [], future: [], saved: true, loading: false, error: undefined });
  set({ edit: alignedEdit() });
}
export function removePhoto() {
  set({ photo: undefined, original: undefined, preset: undefined, faces: [], face: { is: 'idle' }, ...nobody, edit: blank, past: [], future: [], saved: true, notices: [] });
}
export function chooseTask(task: 'compress' | 'signature') {
  set({ task, preset: undefined });
  go(get().photo ? task : 'add');
}
/** Screens that need a photo, or a size as well, can't be reopened without them. */
export const canShow = (screen: Screen) => (!['editor', 'print', 'compress', 'signature'].includes(screen) || !!get().photo) && (!['editor', 'print'].includes(screen) || !!get().preset);
export function choosePreset(preset: PhotoPreset) {
  const { photo } = get();
  // A new background follows the new rules, so white for India doesn't end up on a Kuwait photo.
  const old = get().edit, was = preset.isOfficialDocument && old.coat ? { ...old, coat: undefined } : old; // a coat never follows along into a passport photo
  const edit = was.backdrop && was.backdrop.colour !== CLEAR ? { ...was, backdrop: { ...was.backdrop, colour: preset.background.value.hex } } : was;
  set({ preset, edit, task: 'id', coatAgreed: false });
  // Keep head lines the person has corrected by hand.
  if (photo && edit.head?.source === 'manual') set({ edit: { ...edit, geometry: fitHead(edit.geometry, photo, edit.head, targetOf(preset)) }, past: [], future: [] });
  else set({ edit: alignedEdit(), past: [], future: [] });
  go(photo ? 'editor' : 'add');
}
export function useFaces(faces: Face[]) {
  set({ faces, faceIndex: 0, face: { is: faces.length === 0 ? 'none' : faces.length > 1 ? 'several' : 'found' } });
  // Finding the face can take a moment. Don't undo anything the person did meanwhile.
  if (faces.length === 1 && get().past.length === 0) set({ edit: alignedEdit() });
}
export function pickFace(faceIndex: number) {
  if (faceIndex !== get().faceIndex) set(nobody);
  set({ faceIndex, face: { is: 'found' } });
  change({ ...alignedEdit(), coat: undefined }, 'face');
}
/** Where the head really ends. Moves the photo to fit only if the person hasn't started adjusting it. */
export function useMeasured(measured: Head) {
  const { edit, past, photo, preset } = get();
  set({ measured });
  if (!photo || !preset || edit.head?.source !== 'auto') return;
  set({ edit: past.length ? { ...edit, head: measured } : alignedEdit() });
}
/** Everything about size and position that can be put right without asking. */
export function straightenOut(): Partial<EditState> {
  const { edit, photo, preset } = get(), geometry = { ...edit.geometry, flipX: false };
  if (edit.head?.source === 'manual' && photo && preset) return { geometry: fitHead(geometry, photo, edit.head, targetOf(preset)) };
  const { geometry: g, head } = alignedEdit(false);
  return { geometry: g, head };
}
