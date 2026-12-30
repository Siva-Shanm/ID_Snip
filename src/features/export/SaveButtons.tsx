import { isIos } from '../../app/pwa';
import { useApp } from '../../app/store';
import { text } from '../../ui/text';
import type { Made } from './useMade';

/** On iPhone a download lands in Files, where people lose it. Sharing leads to Photos, so that goes first there. */
export function SaveButtons({ made, risky }: { made: Made; /** The file misses a limit, so saving it is a deliberate choice. */ risky?: boolean }) {
  const t = text.export, saved = useApp((s) => s.saved && s.exportedOnce), done = made.is === 'done' ? made : undefined;
  const canShare = !!done && !!navigator.canShare?.({ files: [done.file] });
  const finish = () => useApp.setState({ saved: true, exportedOnce: true });
  const share = async () => { try { await navigator.share({ files: [done!.file] }); finish(); } catch { /* closed without sharing */ } };
  const download = () => {
    const a = document.createElement('a');
    a.href = done!.url; a.download = done!.file.name; a.click();
    finish();
  };
  const actions = [canShare && { label: t.share, run: () => void share() }, { label: t.download, run: download }].filter((a) => !!a);
  const shareFirst = canShare && isIos();
  if (!shareFirst) actions.reverse();
  return (
    <div className="stack">
      <div className="row">
        {actions.map((a, i) => <button key={a.label} className={i === 0 && !risky ? 'primary' : 'secondary'} disabled={!done} onClick={a.run}>{i === 0 && risky ? t.override : a.label}</button>)}
        {saved && <span role="status">{t.saved}</span>}
      </div>
      {shareFirst && !risky && done.result.format !== 'pdf' && <p className="muted small">{t.shareHelp}</p>}
    </div>
  );
}
