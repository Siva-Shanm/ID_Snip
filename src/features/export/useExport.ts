import { useEffect, useState } from 'react';
import { engine } from '../../app/engine';
import { aspectOf, useApp } from '../../app/store';
import { hasBlank } from '../../engine/geometry/crop';
import type { ImageFormat } from '../../engine/types';
import type { ExportResult } from '../../workers/engine.worker';

export type Made = { is: 'working' | 'blank' | 'failed' } | { is: 'done'; result: ExportResult; file: File; url: string };

/** Makes the real file whenever something changes, so what's shown is exactly what gets saved. */
export function useExport(active: boolean, format: ImageFormat): Made {
  const { edit, preset, photo } = useApp();
  const [made, setMade] = useState<Made>({ is: 'working' });
  useEffect(() => {
    if (!active || !preset || !photo) return;
    if (hasBlank(edit.geometry, photo, aspectOf(preset))) return setMade({ is: 'blank' });
    setMade({ is: 'working' });
    let live = true, url = '';
    const out = preset.outputPx.value;
    engine().exportPhoto({
      state: edit, out, dpi: preset.dpi, format, background: preset.background.value.hex,
      limits: { maxBytes: preset.maxBytes?.value, minBytes: preset.minBytes?.value },
    }).then((result) => {
      if (!live) return;
      const name = `idsnip-${preset.country === 'XX' ? 'custom' : preset.id}-${result.width}x${result.height}.${format}`;
      const file = new File([result.bytes], name, { type: format === 'jpg' ? 'image/jpeg' : 'image/png' });
      url = URL.createObjectURL(file);
      setMade({ is: 'done', result, file, url });
    }).catch(() => { if (live) setMade({ is: 'failed' }); });
    return () => { live = false; if (url) URL.revokeObjectURL(url); };
  }, [active, edit, preset, photo, format]);
  return made;
}
