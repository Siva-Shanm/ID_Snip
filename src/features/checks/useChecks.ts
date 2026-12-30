import { useEffect, useState } from 'react';
import { engine } from '../../app/engine';
import { useApp } from '../../app/store';
import { cutoutFits } from '../backdrop/cutout';
import { coatReady } from '../coat/coat';
import { runChecks, type Check, type Measured } from '../../engine/checks/checks';
import type { FileFormat } from '../../engine/types';
import { outputFor } from '../../presets/presets';

/** Undefined while measuring. Waits for a short pause, so it doesn't slow down dragging. */
export function useChecks(format: FileFormat): Check[] | undefined {
  const { edit, preset, photo, faces, faceIndex, face: status, cutout } = useApp();
  const face = status.is === 'several' ? undefined : faces[faceIndex];
  const [measured, setMeasured] = useState<{ edit: unknown; cutout: unknown; preset: unknown; face: unknown; m: Measured }>();
  const waiting = ['idle', 'finding', 'downloading'].includes(status.is), sized = preset && photo && outputFor(preset, edit.geometry.crop.height * photo.height).out;
  const uncut = (!!edit.backdrop && !cutoutFits()) || !coatReady();
  useEffect(() => {
    if (!preset || !photo || !sized || waiting || uncut) return;
    let live = true;
    const timer = setTimeout(() => {
      engine().measure({ state: edit, out: sized, background: preset.background.value.hex, face })
        .catch((e): Measured => { console.warn('Could not measure the photo:', String(e)); return {}; })
        .then((m) => { if (live) setMeasured({ edit, cutout, preset, face, m }); });
    }, 300);
    return () => { live = false; clearTimeout(timer); };
    // `sized` follows from the edit and the preset.
  }, [edit, preset, photo, face, waiting, uncut, cutout]);
  if (!preset || !photo || !sized || !measured || measured.edit !== edit || measured.cutout !== cutout || measured.preset !== preset || measured.face !== face) return undefined;
  const sourced = (c: string) => c !== 'our-default';
  return runChecks({
    state: edit, src: photo, out: sized, face, measured: measured.m, head: preset.headHeightRatio.value, seeThrough: format === 'png' || format === 'webp', official: preset.isOfficialDocument, anyBackground: preset.country === 'XX',
    rules: { head: sourced(preset.headHeightRatio.confidence), background: sourced(preset.background.confidence) },
  });
}
