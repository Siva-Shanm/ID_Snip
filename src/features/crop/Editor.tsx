import { useState } from 'react';
import { Header } from '../../app/App';
import { redo, undo, useApp } from '../../app/store';
import type { ImageFormat } from '../../engine/types';
import { Icon } from '../../ui/icons';
import { text } from '../../ui/text';
import { AdjustPanel } from '../adjust/AdjustPanel';
import { ExportPanel } from '../export/ExportPanel';
import { useExport } from '../export/useExport';
import css from './Editor.module.css';
import { SizePanel } from './SizePanel';
import { Stage } from './Stage';

const TABS = ['size', 'adjust', 'export'] as const;

export function Editor() {
  const { photo, preset, past, future, notices } = useApp();
  const [tab, setTab] = useState<(typeof TABS)[number]>('size');
  const [picking, setPicking] = useState(false), [compare, setCompare] = useState(false);
  const [format, setFormat] = useState<ImageFormat>(preset?.formats.value[0] ?? 'jpg');
  const made = useExport(tab === 'export', format);
  if (!photo || !preset) return null;
  const e = text.editor;
  return (
    <div className={css.editor}>
      <Header title={preset.label}>
        <button className="icon" aria-label={e.undo} disabled={!past.length} onClick={undo}><Icon name="undo" /></button>
        <button className="icon" aria-label={e.redo} disabled={!future.length} onClick={redo}><Icon name="redo" /></button>
      </Header>
      {tab === 'export'
        ? <div className={css.result}>{made.is === 'done' && <img src={made.url} alt={text.export.alt} />}</div>
        : <Stage guides={tab === 'size'} compare={compare} picking={picking} onPicked={() => setPicking(false)} />}
      <div className={css.panel}>
        {notices.map((n) => <p key={n} className="notice" style={{ marginBottom: 12 }}>{n}</p>)}
        {tab === 'size' && <SizePanel />}
        {tab === 'adjust' && <AdjustPanel picking={picking} setPicking={setPicking} setCompare={setCompare} />}
        {tab === 'export' && <ExportPanel made={made} format={format} setFormat={setFormat} />}
      </div>
      <nav className={css.tabs}>
        {TABS.map((t) => <button key={t} aria-current={tab === t ? 'page' : undefined} onClick={() => { setTab(t); setPicking(false); setCompare(false); }}><Icon name={t} />{e.tabs[t]}</button>)}
      </nav>
    </div>
  );
}
