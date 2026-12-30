import { useState } from 'react';
import { InstallGuide } from '../../app/InstallGuide';
import { isInstalled, isIos } from '../../app/pwa';
import { useApp } from '../../app/store';
import { LOW_QUALITY } from '../../config/thresholds';
import { formatBytes, formatMin } from '../../engine/geometry/units';
import type { ImageFormat } from '../../engine/types';
import { text } from '../../ui/text';
import css from '../crop/Editor.module.css';
import type { Made } from './useExport';

const FORMATS: ImageFormat[] = ['jpg', 'png'];

export function ExportPanel({ made, format, setFormat }: { made: Made; format: ImageFormat; setFormat: (f: ImageFormat) => void }) {
  const preset = useApp((s) => s.preset)!, saved = useApp((s) => s.saved && s.exportedOnce), t = text.export;
  const [ask, setAsk] = useState<ImageFormat>();
  const max = preset.maxBytes?.value, min = preset.minBytes?.value;
  const done = made.is === 'done' ? made : undefined, r = done?.result;
  const kb = r ? formatBytes(r.bytes.length) : '';
  const canShare = !!done && !!navigator.canShare?.({ files: [done.file] });
  const finish = () => useApp.setState({ saved: true, exportedOnce: true });
  const share = async () => { try { await navigator.share({ files: [done!.file] }); finish(); } catch { /* closed without sharing */ } };
  const download = () => {
    const a = document.createElement('a');
    a.href = done!.url; a.download = done!.file.name; a.click();
    finish();
  };
  const over = r?.status === 'too-big' || r?.status === 'too-small';
  // On iPhone a download lands in Files, where people lose it. Share leads to Photos.
  const shareFirst = canShare && isIos();
  const actions = [canShare && { label: t.share, run: () => void share() }, { label: t.download, run: download }].filter((a) => !!a);
  if (!shareFirst) actions.reverse();
  return (
    <div className="stack">
      <div role="status" className="stack">
        {made.is === 'working' && <p>{t.making}</p>}
        {made.is === 'failed' && <p className="notice">{text.errors.exportFailed}</p>}
        {made.is === 'blank' && <p className="notice">{text.crop.blank}</p>}
        {r?.status === 'ok' && <p><strong>{t.size(kb, max === undefined ? undefined : formatBytes(max))}</strong></p>}
        {r?.status === 'too-big' && <p className="notice">{(r.format === 'png' ? t.tooBigPng : t.tooBig)(kb, formatBytes(max!))}</p>}
        {r?.status === 'too-small' && <p className="notice">{t.tooSmall(kb, formatMin(min!))}</p>}
        {r?.quality !== undefined && r.quality < LOW_QUALITY && <p className="notice">{t.low}</p>}
        {r && <p className="muted small">{t.facts(r.width, r.height, r.dpi ?? 0)}</p>}
      </div>
      <div className="row">
        {actions.map((a, i) => <button key={a.label} className={i ? 'secondary' : 'primary'} disabled={!done} onClick={a.run}>{over && !i ? t.override : a.label}</button>)}
        {saved && <span role="status">{t.saved}</span>}
      </div>
      <fieldset className={css.formats}>
        <legend>{t.format}</legend>
        {FORMATS.map((f) => (
          <label key={f}><input type="radio" name="format" checked={format === f} onChange={() => (preset.formats.value.includes(f) ? (setAsk(undefined), setFormat(f)) : setAsk(f))} />{f.toUpperCase()}</label>
        ))}
      </fieldset>
      {ask && ask !== format && <p className="notice" role="status">{t.notListed(ask.toUpperCase(), preset.label)} <button className="link" onClick={() => { setFormat(ask); setAsk(undefined); }}>{t.anyway}</button></p>}
      {preset.isOfficialDocument && (
        <div className="stack small">
          <h2>{t.remember}</h2>
          <ul className="stack" style={{ paddingLeft: 20 }}><li>{t.background(preset.background.value.name)}</li>{preset.notes.map((n) => <li key={n}>{n}</li>)}</ul>
          <p className="muted">{t.disclaimer}</p>
        </div>
      )}
      {saved && !isInstalled() && <InstallGuide />}
    </div>
  );
}
