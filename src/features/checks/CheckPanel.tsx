import { useApp } from '../../app/store';
import { Heading } from '../../ui/controls';
import { text } from '../../ui/text';
import css from './CheckPanel.module.css';
import { CoatWarning } from '../coat/CoatPanel';
import type { Checked, Row } from './rows';

const MARK = { ok: 'M3 8.5l3.2 3.2L13 5', off: 'M4 4l8 8M12 4l-8 8', look: 'M8 2.5v7M8 13v.2', unknown: 'M5.5 6a2.5 2.5 0 113.8 2.1C8.4 8.7 8 9.2 8 10M8 13v.2' };

export const Rows = ({ rows }: { rows: Row[] }) => (
  <ul className={css.list}>
    {rows.map((r) => (
      <li key={r.id} className={css[r.verdict]}>
        <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={MARK[r.verdict]} /></svg>
        <span className={css.name}>{r.name}</span><span className={css.verdict}>{text.checks.verdict[r.verdict]}</span>
        {r.note && <span className={css.note}>{r.note}{r.fix && <> <button className="link" onClick={r.fix.run}>{r.fix.label}</button></>}{r.also && <> or <button className="link" onClick={r.also.run}>{r.also.label}</button></>}</span>}
      </li>
    ))}
  </ul>
);

export function CheckPanel({ checked: { rows, off, look, fix } }: { checked: Checked }) {
  const preset = useApp((s) => s.preset)!, cutting = useApp((s) => s.cutting.is), coat = useApp((s) => !!s.edit.coat), t = text.checks;
  return (
    <div className="stack">
      <Heading title={t.title} how={t.how} />
      <div role="status">{!rows ? <p>{t.working}</p> : off.length ? <p className="alert"><strong>{t.offCount(off.length, preset.label)}</strong> {t.offMeans}</p> : <p><strong>{t.summary(look.length)}</strong></p>}</div>
      {coat && preset.isOfficialDocument && <CoatWarning />}
      {fix && <button className="primary" disabled={cutting === 'working' || cutting === 'downloading'} onClick={fix.run}>{fix.label}</button>}
      {fix?.warn && <p className="small"><strong>{text.backdrop.warnTitle}</strong> {text.backdrop.warn}</p>}
      {rows && <Rows rows={rows} />}
      {preset.notes.length > 0 && <div className="small"><h3>{t.remember}</h3><ul className="plain">{preset.notes.map((n) => <li key={n}>{n}</li>)}</ul></div>}
    </div>
  );
}
