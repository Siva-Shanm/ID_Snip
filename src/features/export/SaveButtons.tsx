import { useRef } from 'react';
import { isIos } from '../../app/pwa';
import { useApp } from '../../app/store';
import { text } from '../../ui/text';
import type { Made } from './useMade';

export interface Problems { title: string; list: { id: string; name: string; note?: string }[]; fix?: { label: string; run: () => void } }

/** On iPhone a download lands in Files, where people lose it. Sharing leads to Photos, so that goes first there. */
export function SaveButtons({ made, risky, wait, problems }: {
  made: Made; /** The file misses a limit, so saving it is a deliberate choice. */ risky?: boolean; /** Still checking. */ wait?: boolean;
  /** Rules the photo doesn't meet. Asks once more before saving, but never refuses. */ problems?: Problems;
}) {
  const t = text.export, saved = useApp((s) => s.saved && s.exportedOnce), done = made.is === 'done' ? made : undefined;
  const box = useRef<HTMLDialogElement>(null), next = useRef<() => void>(() => undefined);
  const canShare = !!done && !!navigator.canShare?.({ files: [done.file] });
  const finish = () => useApp.setState({ saved: true, exportedOnce: true });
  const share = async () => { try { await navigator.share({ files: [done!.file] }); finish(); } catch { /* closed without sharing */ } };
  const download = () => {
    const a = document.createElement('a');
    a.href = done!.url; a.download = done!.file.name; a.click();
    finish();
  };
  const actions = [canShare && { label: t.share, run: () => void share() }, { label: t.download, run: download }].filter((a) => !!a);
  const shareFirst = canShare && isIos(), ask = !!problems?.list.length;
  if (!shareFirst) actions.reverse();
  const press = (run: () => void) => { if (!ask) return run(); next.current = run; box.current!.showModal(); };
  return (
    <div className="stack">
      <div className="row">
        {actions.map((a, i) => <button key={a.label} className={i === 0 && !risky && !ask ? 'primary' : 'secondary'} disabled={!done || wait} onClick={() => press(a.run)}>{i === 0 && risky ? t.override : a.label}</button>)}
        {saved && <span role="status">{ask ? t.savedBut(problems.list.map((p) => p.name.toLowerCase()).join(', ')) : t.saved}</span>}
      </div>
      {shareFirst && !risky && done.result.format !== 'pdf' && <p className="muted small">{t.shareHelp}</p>}
      {problems && (
        <dialog ref={box} aria-labelledby="save-anyway">
          <div className="stack">
            <h2 id="save-anyway">{problems.title}</h2>
            <ul className="plain">{problems.list.map((p) => <li key={p.id}><strong>{p.name}.</strong> {p.note}</li>)}</ul>
            <p>{t.refused}</p>
            {problems.fix ? <button className="primary" onClick={() => { box.current!.close(); problems.fix!.run(); }}>{problems.fix.label}</button> : <button className="primary" onClick={() => box.current!.close()}>{t.goBack}</button>}
            <button className="secondary" onClick={() => { box.current!.close(); next.current(); }}>{t.anywaySave}</button>
            {problems.fix && <button className="link" onClick={() => box.current!.close()}>{text.cancel}</button>}
          </div>
        </dialog>
      )}
    </div>
  );
}
