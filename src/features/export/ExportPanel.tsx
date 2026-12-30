import { useState } from 'react';
import { InstallGuide } from '../../app/InstallGuide';
import { isInstalled } from '../../app/pwa';
import { go, useApp } from '../../app/store';
import { LOW_QUALITY } from '../../config/thresholds';
import { formatBytes, formatMin } from '../../engine/geometry/units';
import type { FileFormat } from '../../engine/types';
import { Heading } from '../../ui/controls';
import { text } from '../../ui/text';
import css from '../crop/Editor.module.css';
import { SaveButtons } from './SaveButtons';
import type { Made } from './useMade';

const FORMATS: FileFormat[] = ['jpg', 'png', 'webp', 'pdf'];

export function ExportPanel({ made, format, setFormat, worth, openChecks }: { made: Made; format: FileFormat; setFormat: (f: FileFormat) => void; worth?: number; openChecks: () => void }) {
  const preset = useApp((s) => s.preset)!, saved = useApp((s) => s.saved && s.exportedOnce), t = text.export;
  const [ask, setAsk] = useState<FileFormat>();
  const max = preset.maxBytes?.value, min = preset.minBytes?.value;
  const r = made.is === 'done' ? made.result : undefined, kb = r ? formatBytes(r.bytes.length) : '';
  return (
    <div className="stack">
      <Heading title={t.title} />
      <div role="status" className="stack">
        {made.is === 'working' && <p>{t.making}</p>}
        {made.is === 'failed' && <p className="notice">{text.errors.exportFailed}</p>}
        {made.is === 'blank' && <p className="notice">{text.crop.blank}</p>}
        {r?.status === 'ok' && <p><strong>{t.size(kb, max === undefined ? undefined : formatBytes(max))}</strong></p>}
        {r?.status === 'too-big' && <p className="notice">{(r.format === 'png' ? t.tooBigPng : t.tooBig)(kb, formatBytes(max!))}</p>}
        {r?.status === 'too-small' && <p className="notice">{t.tooSmall(kb, formatMin(min!))}</p>}
        {r?.quality !== undefined && r.quality < LOW_QUALITY && <p className="notice">{t.low}</p>}
        {r && <p className="muted small">{t.facts(r.width, r.height, r.dpi)}</p>}
      </div>
      <SaveButtons made={made} risky={r && r.status !== 'ok'} />
      {!!worth && <p>{text.checks.summary(worth)}. <button className="link" onClick={openChecks}>{text.checks.see}</button></p>}
      <fieldset className={css.formats}>
        <legend>{t.format}</legend>
        {FORMATS.map((f) => (
          <label key={f}><input type="radio" name="format" checked={format === f} onChange={() => (preset.formats.value.includes(f) ? (setAsk(undefined), setFormat(f)) : setAsk(f))} />{f === 'webp' ? 'WebP' : f.toUpperCase()}</label>
        ))}
      </fieldset>
      {ask && ask !== format && <p className="notice" role="status">{t.notListed(ask === 'webp' ? 'WebP' : ask.toUpperCase(), preset.label)} <button className="link" onClick={() => { setFormat(ask); setAsk(undefined); }}>{t.anyway}</button></p>}
      {format === 'webp' && <p className="notice">{t.webp}</p>}
      <button className="secondary" disabled={made.is === 'blank'} onClick={() => go('print')}>{t.print}</button>
      {preset.isOfficialDocument && <p className="muted small">{t.disclaimer}</p>}
      {saved && !isInstalled() && <InstallGuide />}
    </div>
  );
}
