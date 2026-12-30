import { create } from 'zustand';
import { HISTORY_LIMIT } from '../config/thresholds';
import type { SniffedType } from '../engine/decode/sniff';
import { autoAlign, fitCentred, fitHead } from '../engine/geometry/crop';
import { NO_ADJUST, type EditState, type Face, type HeadTarget, type Size } from '../engine/types';
import type { PhotoPreset } from '../presets/types';
import { DEFAULT_SETTINGS, type Settings } from '../storage/db';

export type Screen = 'home' | 'custom' | 'add' | 'paste' | 'editor' | 'print' | 'compress' | 'signature' | 'settings';
export type Task = 'id' | 'compress' | 'signature';
/** The file as it arrived, for jobs that must not re-encode it. */
export interface Original extends Size { file: Blob; type: SniffedType; animated: boolean }
export type FaceStatus = { is: 'idle' | 'ask' | 'finding' | 'found' | 'several' | 'none' | 'failed' | 'manual' } | { is: 'downloading'; share: number };
export interface Photo extends Size { id: number; preview: HTMLCanvasElement }

interface State {
  screen: Screen; task: Task; preset?: PhotoPreset; photo?: Photo; original?: Original; faces: Face[]; faceIndex: number; face: FaceStatus;
  edit: EditState; past: EditState[]; future: EditState[]; saved: boolean; exportedOnce: boolean;
  notices: string[]; error?: string; loading: boolean; settings: Settings;
}
const blank: EditState = { geometry: { rotateQuarter: 0, straightenDeg: 0, flipX: false, crop: { cx: 0.5, cy: 0.5, height: 1 } }, adjust: NO_ADJUST };
export const useApp = create<State>(() => ({
  screen: 'home', task: 'id', faces: [], faceIndex: 0, face: { is: 'idle' }, edit: blank, past: [], future: [], saved: true, exportedOnce: false, notices: [], loading: false, settings: DEFAULT_SETTINGS,
}));
const { getState: get, setState: set } = useApp;

export const targetOf = (p: PhotoPreset): HeadTarget => ({ headHeight: p.headHeightRatio.value.target, topMargin: p.topMarginRatio });
export const aspectOf = (p: PhotoPreset) => p.outputPx.value.width / p.outputPx.value.height;

export function go(screen: Screen, replace = false) {
  if (get().screen === screen) return;
  history[replace ? 'replaceState' : 'pushState']({ screen }, '', '/');
  set({ screen, error: undefined });
}

// Slider drags and pans arrive as many small changes. Same key in quick succession is one undo step.
let lastKey = '', lastAt = 0;
export function change(edit: Partial<EditState>, key: string) {
  const s = get(), now = Date.now(), merge = key === lastKey && now - lastAt < 800;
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
export function alignedEdit(): EditState {
  const { photo, preset, faces, faceIndex, edit } = get();
  if (!photo || !preset) return edit;
  const face = faces[faceIndex], flipX = edit.geometry.flipX;
  if (face) return { ...edit, ...autoAlign(face, photo, targetOf(preset), flipX) };
  return { ...edit, head: undefined, geometry: fitCentred({ ...blank.geometry, flipX }, photo, aspectOf(preset)) };
}
export function startEditing(photo: Photo, original: Original, notices: string[]) {
  set({ photo, original, notices, faces: [], faceIndex: 0, face: { is: 'idle' }, edit: blank, past: [], future: [], saved: true, loading: false, error: undefined });
  set({ edit: alignedEdit() });
}
export function removePhoto() {
  set({ photo: undefined, original: undefined, preset: undefined, faces: [], face: { is: 'idle' }, edit: blank, past: [], future: [], saved: true, notices: [] });
}
export function chooseTask(task: 'compress' | 'signature') {
  set({ task, preset: undefined });
  go(get().photo ? task : 'add');
}
/** Screens that need a photo, or a size as well, can't be reopened without them. */
export const canShow = (screen: Screen) => (!['editor', 'print', 'compress', 'signature'].includes(screen) || !!get().photo) && (!['editor', 'print'].includes(screen) || !!get().preset);
export function choosePreset(preset: PhotoPreset) {
  const { photo, edit } = get();
  set({ preset, task: 'id' });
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
  set({ faceIndex, face: { is: 'found' } });
  change(alignedEdit(), 'face');
}
