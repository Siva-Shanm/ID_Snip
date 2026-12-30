import { useEffect, useState } from 'react';
import { engine } from '../../app/engine';
import { useApp } from '../../app/store';
import { runChecks, type Check, type Measured } from '../../engine/checks/checks';

/** Undefined while measuring. */
export function useChecks(active: boolean): Check[] | undefined {
  const { edit, preset, photo, faces, faceIndex, face: status } = useApp();
  const face = status.is === 'several' ? undefined : faces[faceIndex];
  const [measured, setMeasured] = useState<{ of: unknown; m: Measured }>();
  const waiting = status.is === 'finding' || status.is === 'downloading';
  useEffect(() => {
    if (!active || !preset || !photo || waiting) return;
    let live = true;
    engine().measure({ state: edit, out: preset.outputPx.value, background: preset.background.value.hex, face })
      .catch((e): Measured => { console.warn('Could not measure the photo:', String(e)); return {}; })
      .then((m) => { if (live) setMeasured({ of: edit, m }); });
    return () => { live = false; };
  }, [active, edit, preset, photo, face, waiting]);
  if (!active || !preset || !photo || !measured || measured.of !== edit) return undefined;
  return runChecks({ state: edit, src: photo, out: preset.outputPx.value, face, measured: measured.m, head: preset.headHeightRatio.value, official: preset.isOfficialDocument, anyBackground: preset.country === 'XX' });
}
