import { useApp } from '../../app/store';
import { packBytes } from '../../storage/packs';
import { text } from '../../ui/text';
import { agree, recut, stopCutout } from './cutout';

/** What the cutout is doing. On every tab, because the person can walk off while it works. */
export function CutoutStatus() {
  const s = useApp((s) => s.cutting), waiting = useApp((s) => !!s.edit.backdrop && !s.cutout), t = text.backdrop;
  if (s.is === 'idle') return null;
  if (s.is === 'ask') return <div className="stack"><p>{t.asking(`${Math.round(packBytes('cutout') / 1e6)} MB`)}</p><div className="row"><button className="primary" onClick={agree}>{text.face.get}</button><button className="secondary" onClick={stopCutout}>{text.cancel}</button></div></div>;
  if (s.is === 'failed') return <p className="notice">{t.failed}{waiting && <> <button className="link" onClick={recut}>{text.retry}</button></>}</p>;
  if (s.is === 'crashed') return <p className="notice">{t.crashed}</p>;
  return (
    <div className="row">
      {s.is === 'downloading' ? <div style={{ flex: 1 }}><p>{t.downloading(Math.round(s.share * 100))}</p><progress value={s.share} aria-hidden="true" /></div> : <p style={{ flex: 1 }}>{t.working}</p>}
      <button className="secondary" onClick={stopCutout}>{text.cancel}</button>
    </div>
  );
}
