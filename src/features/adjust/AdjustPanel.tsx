import { useState } from 'react';
import { change, useApp } from '../../app/store';
import { NO_ADJUST, type Adjust } from '../../engine/types';
import { text } from '../../ui/text';
import css from '../crop/Editor.module.css';

let noted = false; // the note shows once, not on every slider

export function AdjustPanel({ picking, setPicking, setCompare }: { picking: boolean; setPicking: (v: boolean) => void; setCompare: (v: boolean) => void }) {
  const adjust = useApp((s) => s.edit.adjust), official = useApp((s) => s.preset!.isOfficialDocument), t = text.adjust;
  const [showNote, setShowNote] = useState(false);
  const changed = Object.values(adjust).some((v) => v !== 0);
  if (changed && official && !noted) { noted = true; setShowNote(true); }
  const hold = { onPointerDown: () => setCompare(true), onPointerUp: () => setCompare(false), onPointerLeave: () => setCompare(false), onPointerCancel: () => setCompare(false),
    onKeyDown: (e: { key: string }) => { if (e.key === ' ' || e.key === 'Enter') setCompare(true); }, onKeyUp: () => setCompare(false), onBlur: () => setCompare(false) };
  return (
    <div className="stack">
      {showNote && <p className="notice" role="status">{t.official}</p>}
      <div className="row">
        <button className="secondary" disabled={!changed} onContextMenu={(e) => e.preventDefault()} style={{ userSelect: 'none', WebkitUserSelect: 'none' }} {...hold}>{t.compare}</button>
        <button className="secondary" disabled={!changed} onClick={() => change({ adjust: NO_ADJUST }, 'reset')}>{t.reset}</button>
        <button className="secondary" aria-pressed={picking} onClick={() => setPicking(!picking)}>{t.pick}</button>
      </div>
      {picking && <p role="status">{t.picking}</p>}
      {(Object.keys(NO_ADJUST) as (keyof Adjust)[]).map((k) => (
        <label key={k} className={css.slider}><span>{t[k]}</span><span className={css.value} aria-hidden="true">{adjust[k]}</span>
          <input type="range" min={k === 'sharpen' ? 0 : -100} max={100} value={adjust[k]} onChange={(e) => change({ adjust: { ...adjust, [k]: Number(e.target.value) } }, k)} />
        </label>
      ))}
    </div>
  );
}
