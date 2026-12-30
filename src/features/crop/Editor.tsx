import { useEffect, useRef, useState } from 'react';
import { Header } from '../../app/App';
import { engine } from '../../app/engine';
import { aspectOf, redo, undo, useApp } from '../../app/store';
import { hasBlank } from '../../engine/geometry/crop';
import type { FileFormat } from '../../engine/types';
import { Icon } from '../../ui/icons';
import { text } from '../../ui/text';
import { AdjustPanel } from '../adjust/AdjustPanel';
import { CheckPanel } from '../checks/CheckPanel';
import { useChecks } from '../checks/useChecks';
import { ExportPanel } from '../export/ExportPanel';
import { shown, useMade, type Made } from '../export/useMade';
import { findFaces } from '../import/importPhoto';
import css from './Editor.module.css';
import { SizePanel } from './SizePanel';
import { Stage } from './Stage';

const TABS = ['size', 'adjust', 'check', 'export'] as const;
type Tab = (typeof TABS)[number];
let edits = 0;
const editIds = new WeakMap<object, number>();
/** A short stand-in for an edit, for telling when the file has to be made again. */
export const idOf = (o: object) => { if (!editIds.has(o)) editIds.set(o, ++edits); return editIds.get(o)!; };
let left: { photo?: number; tab: Tab } = { tab: 'size' }; // so coming back from the print sheet lands on Save again

export function Editor() {
  const { photo, preset, edit, past, future, notices, face } = useApp();
  const [tab, setTabState] = useState<Tab>(photo && left.photo === photo.id ? left.tab : 'size');
  const [picking, setPicking] = useState(false), [compare, setCompare] = useState(false);
  const [format, setFormat] = useState<FileFormat>(preset?.formats.value[0] ?? 'jpg');
  const panel = useRef<HTMLDivElement>(null);
  const setTab = (t: Tab) => { left = { photo: photo?.id, tab: t }; setTabState(t); setPicking(false); setCompare(false); if (panel.current) panel.current.scrollTop = 0; };
  useEffect(() => { if (face.is === 'idle') void findFaces(); }, [photo, face.is]);
  const last = tab === 'export' || tab === 'check', blank = !!photo && !!preset && hasBlank(edit.geometry, photo, aspectOf(preset));
  const file = useMade(last && photo && preset && !blank ? `${photo.id}-${preset.id}-${idOf(edit)}-${format}` : undefined, () => engine().exportPhoto({
    state: edit, out: preset!.outputPx.value, dpi: preset!.dpi, format, background: preset!.background.value.hex, limits: { maxBytes: preset!.maxBytes?.value, minBytes: preset!.minBytes?.value },
  }), (r) => `idsnip-${preset!.country === 'XX' ? 'custom' : preset!.id}-${r.width}x${r.height}`);
  const made: Made = last && blank ? { is: 'blank' } : file, checks = useChecks(last);
  if (!photo || !preset) return null;
  const e = text.editor, picture = shown(made);
  return (
    <div className={css.editor}>
      <Header title={preset.label}>
        <button className="icon" aria-label={e.undo} disabled={!past.length} onClick={undo}><Icon name="undo" /></button>
        <button className="icon" aria-label={e.redo} disabled={!future.length} onClick={redo}><Icon name="redo" /></button>
      </Header>
      {tab === 'export'
        ? <div className={css.result}>{picture && <img src={picture.picture} alt={text.export.alt} />}</div>
        : <Stage guides={tab === 'size'} compare={compare} picking={picking} onPicked={() => setPicking(false)} />}
      <div className={css.panel} ref={panel}>
        {notices.map((n) => <p key={n} className="notice" style={{ marginBottom: 12 }}>{n}</p>)}
        {tab === 'size' && <SizePanel />}
        {tab === 'adjust' && <AdjustPanel picking={picking} setPicking={setPicking} setCompare={setCompare} />}
        {tab === 'check' && <CheckPanel checks={checks} made={made} format={format} open={setTab} />}
        {tab === 'export' && <ExportPanel made={made} format={format} setFormat={setFormat} worth={checks?.filter((c) => c.verdict === 'look').length} openChecks={() => setTab('check')} />}
      </div>
      <nav className={css.tabs}>
        {TABS.map((t) => <button key={t} className={t === 'export' ? css.save : undefined} aria-current={tab === t ? 'page' : undefined} onClick={() => setTab(t)}><Icon name={t} />{e.tabs[t]}</button>)}
      </nav>
    </div>
  );
}
