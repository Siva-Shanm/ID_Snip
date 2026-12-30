import { useRef } from 'react';
import { alignedEdit, change, useApp } from '../../app/store';
import type { CheckId, Verdict } from '../../engine/checks/checks';
import { formatBytes } from '../../engine/geometry/units';
import type { FileFormat } from '../../engine/types';
import { text } from '../../ui/text';
import { fixAll, setColour } from '../backdrop/cutout';
import type { Made } from '../export/useMade';
import { useChecks } from './useChecks';

export type FixTab = 'size' | 'adjust' | 'backdrop' | 'coat' | 'export';
interface Action { label: string; run: () => void }
export interface Row { id: string; name: string; verdict: Verdict; note?: string; fix?: Action; also?: Action }
export interface Checked {
  /** Undefined until the first result. While it re-checks, the last list stays. */
  rows?: Row[]; busy: boolean;
  off: Row[]; look: Row[];
  /** Puts right what it can in one go. */
  fix?: { label: string; run: () => void; /** It would change the background of an official photo. */ warn: boolean };
}
const FIX: Partial<Record<CheckId, FixTab>> = { blank: 'size', head: 'size', centre: 'size', resolution: 'size', light: 'adjust', background: 'backdrop', edge: 'backdrop' };
const ORDER: Verdict[] = ['off', 'look', 'unknown', 'ok'];

export function useRows(made: Made, format: FileFormat, open: (t: FixTab) => void): Checked {
  const preset = useApp((s) => s.preset), faces = useApp((s) => s.faces), head = useApp((s) => s.edit.head), t = text.checks, found = useChecks(format), last = useRef<Row[]>(undefined);
  const file = (): Row | undefined => {
    const base = { id: 'file', name: t.name.file };
    if (made.is !== 'done') return undefined;
    const { result: r } = made, listed = preset!.formats.value.includes(format), type = format === 'webp' ? 'WebP' : format.toUpperCase();
    if (r.status !== 'ok' || !listed) return { ...base, verdict: 'off', note: r.status !== 'ok' ? t.fileOver : t.fileFormat(type), fix: { label: t.fix.export, run: () => open('export') } };
    return { ...base, verdict: 'ok', note: `${type}, ${r.width} × ${r.height} px, ${formatBytes(r.bytes.length)}` };
  };
  const confirm = () => { const { edit } = useApp.getState(); if (edit.head) change({ head: { ...edit.head, source: 'manual' } }, 'confirm'); };
  const rows = preset && found?.map((c): Row => {
    const base = { id: c.id, name: t.name[c.id], verdict: c.verdict };
    if (c.verdict === 'unknown') return { ...base, note: c.id === 'head' ? t.unknownHead : t.noFace };
    if (!c.why) return c.id === 'resolution' && c.value! > 101 ? { ...base, note: t.enlarged(c.value!) } : base;
    const to = c.why === 'flipped' ? 'size' : c.id === 'edits' ? (c.why === 'background' ? 'backdrop' : c.why === 'coat' ? 'coat' : 'adjust') : FIX[c.id];
    const fix = c.why === 'lean' && faces.length ? { label: t.fix.level, run: () => change(alignedEdit(), `level${Date.now()}`) }
      : c.id === 'background' ? { label: t.fix.colour(preset.background.value.name), run: () => { open('backdrop'); void setColour(preset.background.value.hex); } }
        : to && { label: t.fix[to], run: () => open(to) };
    return { ...base, note: t.why[`${c.id}.${c.why}`]!(c.value ?? 0), fix: fix || undefined, also: c.why === 'guess' ? { label: t.right, run: confirm } : undefined };
  });
  if (rows) last.current = rows;
  const extra = file(), all = last.current && [...(extra ? [extra] : []), ...last.current].sort((a, b) => ORDER.indexOf(a.verdict) - ORDER.indexOf(b.verdict));
  const bad = (id: CheckId, ...why: string[]) => found?.some((c) => c.id === id && (c.verdict === 'off' || c.verdict === 'look') && (!why.length || why.includes(c.why!))) ?? false;
  const place = (faces.length > 0 || !!head) && (bad('head', 'small', 'big') || bad('tilt', 'lean') || bad('centre') || bad('edits', 'flipped')), background = bad('background');
  const what = { place, background }, fix = place || background ? { label: t.fixAll(what), warn: background && !!preset?.isOfficialDocument, run: () => { if (background) open('backdrop'); void fixAll(what); } } : undefined;
  return { rows: all, busy: !rows, off: all?.filter((r) => r.verdict === 'off') ?? [], look: all?.filter((r) => r.verdict === 'look') ?? [], fix };
}

/** The same reminder on every tab, so nobody reaches Save without having seen it. */
export function RuleStrip({ checked, open }: { checked: Checked; open: () => void }) {
  const preset = useApp((s) => s.preset)!, t = text.checks;
  if (!checked.off.length) return null;
  return <p className="alert" role="status"><strong>{t.offRules(preset.label)}</strong> {checked.off.map((r) => r.name.toLowerCase()).join(', ')}. <button className="link" onClick={open}>{t.see}</button></p>;
}
