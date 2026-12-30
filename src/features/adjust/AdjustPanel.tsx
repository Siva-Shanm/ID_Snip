import { useState } from 'react';
import { change, useApp } from '../../app/store';
import { NO_ADJUST, type Adjust } from '../../engine/types';
import { Heading, Tool, Tools } from '../../ui/controls';
import { text } from '../../ui/text';
import css from '../crop/Editor.module.css';

const GROUPS = { light: ['exposure', 'brightness', 'contrast', 'shadows', 'highlights'], colour: ['temperature', 'tint', 'saturation'], detail: ['sharpen'] } satisfies Record<string, (keyof Adjust)[]>;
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
      <Heading title={t.title} how={t.how} />
      {showNote && <p className="notice" role="status">{t.official}</p>}
      <Tools>
        <Tool icon="pick" label={t.pick} aria-pressed={picking} onClick={() => setPicking(!picking)} />
        <Tool icon="compare" label={t.compare} disabled={!changed} onContextMenu={(e) => e.preventDefault()} style={{ userSelect: 'none', WebkitUserSelect: 'none' }} {...hold} />
        <Tool icon="reset" label={t.reset} long={t.resetLabel} disabled={!changed} onClick={() => change({ adjust: NO_ADJUST }, 'reset')} />
      </Tools>
      {picking && <p role="status">{t.picking}</p>}
      {(Object.keys(GROUPS) as (keyof typeof GROUPS)[]).map((group) => (
        <section key={group}>
          <h3>{t.groups[group]}</h3>
          {GROUPS[group].map((k) => (
            <label key={k} className={css.slider}><span>{t[k]}</span><span className={css.value} aria-hidden="true">{adjust[k]}</span>
              <input type="range" min={k === 'sharpen' ? 0 : -100} max={100} value={adjust[k]} onChange={(e) => change({ adjust: { ...adjust, [k]: Number(e.target.value) } }, k)} />
            </label>
          ))}
        </section>
      ))}
    </div>
  );
}
