import { useEffect, useRef, useState } from 'react';
import { Header } from '../../app/App';
import { engine } from '../../app/engine';
import { redo, undo, useApp } from '../../app/store';
import type { FileFormat } from '../../engine/types';
import { Icon } from '../../ui/icons';
import { text } from '../../ui/text';
import { AdjustPanel } from '../adjust/AdjustPanel';
import { CheckPanel } from '../checks/CheckPanel';
import { RuleStrip, useRows } from '../checks/rows';
import { BackdropPanel, type Brush } from '../backdrop/BackdropPanel';
import { cutoutFits, findCrownQuietly, recut } from '../backdrop/cutout';
import { CutoutStatus } from '../backdrop/CutoutStatus';
import { CoatPanel, CoatStatus } from '../coat/CoatPanel';
import { coatReady, keepUp } from '../coat/coat';
import { outputFor } from '../../presets/presets';
import { ExportPanel } from '../export/ExportPanel';
import { shown, useMade } from '../export/useMade';
import { findFaces } from '../import/importPhoto';
import css from './Editor.module.css';
import { SizePanel } from './SizePanel';
import { Stage } from './Stage';

const TABS = ['size', 'adjust', 'backdrop', 'coat', 'check', 'export'] as const;
type Tab = (typeof TABS)[number];
let edits = 0;
const editIds = new WeakMap<object, number>();
/** Where to land when coming back from the print sheet. */
export const returnTo = (tab: Tab) => { left = { photo: useApp.getState().photo?.id, tab }; };
/** A short stand-in for an edit, for telling when the file has to be made again. */
export const idOf = (o: object) => { if (!editIds.has(o)) editIds.set(o, ++edits); return editIds.get(o)!; };
let left: { photo?: number; tab: Tab } = { tab: 'size' }; // so coming back from the print sheet lands on Save again

export function Editor() {
  const { photo, preset, edit, past, future, notices, face, cutting, cutout, coating } = useApp();
  const [tab, setTabState] = useState<Tab>(photo && left.photo === photo.id ? left.tab : 'size');
  const [picking, setPicking] = useState(false), [compare, setCompare] = useState(false);
  const [format, setFormat] = useState<FileFormat>(preset?.formats.value[0] ?? 'jpg');
  const [brush, setBrush] = useState<Brush>(), [view, setView] = useState(1);
  const panel = useRef<HTMLDivElement>(null);
  const setTab = (t: Tab) => { left = { photo: photo?.id, tab: t }; setTabState(t); setPicking(false); setCompare(false); setBrush(undefined); setView(1); if (panel.current) panel.current.scrollTop = 0; };
  useEffect(() => { if (face.is === 'idle') void findFaces(); }, [photo, face.is]);
  // The top of the hair can only be seen once the person is cut out.
  useEffect(() => { if (face.is === 'found' && edit.head?.source === 'auto') void findCrownQuietly(); }, [photo, face.is]);
  const uncut = !!edit.backdrop && !cutoutFits();
  useEffect(() => {
    if (!uncut || cutting.is !== 'idle') return;
    const timer = setTimeout(recut, 500); // the crop moved past what was cut out
    return () => clearTimeout(timer);
  }, [uncut, edit, cutting.is, cutout]);
  const ready = coatReady();
  useEffect(() => { if (!ready && !uncut && coating.is === 'idle') void keepUp(); }, [ready, uncut, coating.is]);
  const last = tab === 'export' || tab === 'check', size = photo && preset && outputFor(preset, edit.geometry.crop.height * photo.height);
  const made = useMade(last && photo && preset && !uncut && ready ? `${cutout ? idOf(cutout) : 0}-${photo.id}-${preset.id}-${idOf(edit)}-${format}` : undefined, () => engine().exportPhoto({
    state: edit, out: size!.out, dpi: size!.dpi, format, background: preset!.background.value.hex, limits: { maxBytes: preset!.maxBytes?.value, minBytes: preset!.minBytes?.value },
  }), (r) => `idsnip-${preset!.country === 'XX' ? 'custom' : preset!.id}-${r.width}x${r.height}`);
  const checked = useRows(made, format, setTab);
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
        : <Stage guides={tab === 'size'} compare={compare} picking={picking} onPicked={() => setPicking(false)} brush={tab === 'backdrop' && edit.backdrop && !uncut ? brush : undefined} coat={tab === 'coat'} view={view} setView={setView} />}
      <div className={css.panel} ref={panel}>
        {notices.map((n) => <p key={n} className="notice" style={{ marginBottom: 12 }}>{n}</p>)}
        {!last && !brush && <RuleStrip checked={checked} open={() => setTab('check')} />}
        {cutting.is !== 'idle' && <div role="status" className={css.busy}><CutoutStatus /></div>}
        {coating.is !== 'idle' && <div role="status" className={css.busy}><CoatStatus /></div>}
        {tab === 'size' && <SizePanel />}
        {tab === 'adjust' && <AdjustPanel picking={picking} setPicking={setPicking} setCompare={setCompare} />}
        {tab === 'backdrop' && <BackdropPanel brush={brush} setBrush={setBrush} zoom={view} setZoom={setView} />}
        {tab === 'coat' && <CoatPanel />}
        {tab === 'check' && <CheckPanel checked={checked} />}
        {tab === 'export' && <ExportPanel made={made} format={format} setFormat={setFormat} checked={checked} openChecks={() => setTab('check')} />}
      </div>
      <nav className={css.tabs}>
        {TABS.map((t) => <button key={t} className={t === 'export' ? css.save : undefined} aria-current={tab === t ? 'page' : undefined} onClick={() => setTab(t)}><Icon name={t} />{e.tabs[t]}</button>)}
      </nav>
    </div>
  );
}
