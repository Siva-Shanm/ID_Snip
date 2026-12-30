import { alignedEdit, change, useApp } from '../../app/store';
import type { Check, CheckId, Verdict } from '../../engine/checks/checks';
import { formatBytes } from '../../engine/geometry/units';
import type { FileFormat } from '../../engine/types';
import { Heading } from '../../ui/controls';
import { text } from '../../ui/text';
import type { Made } from '../export/useMade';
import css from './CheckPanel.module.css';

export type FixTab = 'size' | 'adjust' | 'export';
const FIX: Partial<Record<CheckId, FixTab>> = { head: 'size', centre: 'size', resolution: 'size', light: 'adjust' };
interface Row { id: string; name: string; verdict: Verdict; note?: string; fix?: { label: string; run: () => void }; also?: { label: string; run: () => void } }
const ORDER: Verdict[] = ['look', 'unknown', 'ok'];
const MARK = { ok: 'M3 8.5l3.2 3.2L13 5', look: 'M8 2.5v7M8 13v.2', unknown: 'M5.5 6a2.5 2.5 0 113.8 2.1C8.4 8.7 8 9.200 8 10M8 13v.2' };

export function CheckPanel({ checks, made, format, open }: { checks?: Check[]; made: Made; format: FileFormat; open: (t: FixTab) => void }) {
  const preset = useApp((s) => s.preset)!, faces = useApp((s) => s.faces), t = text.checks;
  const confirm = () => { const { edit } = useApp.getState(); if (edit.head) change({ head: { ...edit.head, source: 'manual' } }, 'confirm'); };
  const row = (c: Check): Row => {
    const base = { id: c.id, name: t.name[c.id], verdict: c.verdict };
    if (c.verdict === 'unknown') return { ...base, note: c.id === 'head' ? t.unknownHead : t.noFace };
    if (!c.why) return base;
    const to = c.why === 'flipped' ? 'size' : c.id === 'edits' ? 'adjust' : FIX[c.id];
    const fix = c.why === 'lean' && faces.length ? { label: t.fix.level, run: () => change(alignedEdit(), `level${Date.now()}`) } : to && { label: t.fix[to], run: () => open(to) };
    return { ...base, note: t.why[`${c.id}.${c.why}`]!(c.value ?? 0), fix: fix || undefined, also: c.why === 'guess' ? { label: t.right, run: confirm } : undefined };
  };
  const file = (): Row | undefined => {
    const base = { id: 'file', name: t.name.file };
    if (made.is === 'blank') return { ...base, verdict: 'look', note: t.fileBlank, fix: { label: t.fix.size, run: () => open('size') } };
    if (made.is !== 'done') return undefined;
    const { result: r } = made, listed = preset.formats.value.includes(format), type = format === 'webp' ? 'WebP' : format.toUpperCase();
    if (r.status !== 'ok' || !listed) return { ...base, verdict: 'look', note: r.status !== 'ok' ? t.fileOver : t.fileFormat(type), fix: { label: t.fix.export, run: () => open('export') } };
    return { ...base, verdict: 'ok', note: `${type}, ${r.width} × ${r.height} px, ${formatBytes(r.bytes.length)}` };
  };
  const rows = checks && [file(), ...checks.map(row)].filter((r) => !!r).sort((a, b) => ORDER.indexOf(a.verdict) - ORDER.indexOf(b.verdict));
  return (
    <div className="stack">
      <Heading title={t.title} how={t.how} />
      <p role="status">{rows ? <strong>{t.summary(rows.filter((r) => r.verdict === 'look').length)}</strong> : t.working}</p>
      {rows && (
        <ul className={css.list}>
          {rows.map((r) => (
            <li key={r.id} className={css[r.verdict]}>
              <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={MARK[r.verdict]} /></svg>
              <span className={css.name}>{r.name}</span><span className={css.verdict}>{t.verdict[r.verdict]}</span>
              {r.note && <span className={css.note}>{r.note}{r.fix && <> <button className="link" onClick={r.fix.run}>{r.fix.label}</button></>}{r.also && <> or <button className="link" onClick={r.also.run}>{r.also.label}</button></>}</span>}
            </li>
          ))}
        </ul>
      )}
      {preset.notes.length > 0 && <div className="small"><h3>{t.remember}</h3><ul className="plain">{preset.notes.map((n) => <li key={n}>{n}</li>)}</ul></div>}
    </div>
  );
}
