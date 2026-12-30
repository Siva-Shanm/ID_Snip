import { useEffect, useRef } from 'react';
import { alignedEdit, aspectOf, change, pickFace, targetOf, useApp } from '../../app/store';
import { MAX_STRAIGHTEN } from '../../config/thresholds';
import { enlargement, fitCentred, fitHead, frameToSource, hasBlank, headRatio, zoom } from '../../engine/geometry/crop';
import type { Face, Geometry } from '../../engine/types';
import { packBytes } from '../../storage/packs';
import { formatBytes } from '../../engine/geometry/units';
import { Icon } from '../../ui/icons';
import { text } from '../../ui/text';
import { findFaces } from '../import/importPhoto';
import css from './Editor.module.css';

function FaceStatusLine() {
  const face = useApp((s) => s.face), t = text.face;
  const manual = () => useApp.setState({ face: { is: 'manual' } });
  if (face.is === 'ask') return <div className="stack"><p>{t.asking(formatBytes(packBytes('face')))}</p><div className="row"><button className="primary" onClick={() => void findFaces(true)}>{t.get}</button><button className="secondary" onClick={manual}>{t.manual}</button></div></div>;
  if (face.is === 'downloading') return <div><p>{t.downloading(Math.round(face.share * 100))}</p><progress value={face.share} aria-hidden="true" /></div>;
  if (face.is === 'finding') return <p>{t.finding}</p>;
  if (face.is === 'none') return <p className="notice">{t.none}</p>;
  if (face.is === 'failed') return <p className="notice">{t.failed} <button className="link" onClick={() => void findFaces(true)}>{text.retry}</button></p>;
  if (face.is === 'several') return <FacePicker />;
  return null;
}
function FacePicker() {
  const faces = useApp((s) => s.faces);
  return <div className="stack"><p>{text.face.several}</p><div className="row">{faces.map((f, i) => <button key={i} className={css.face} aria-label={text.face.person(i + 1)} onClick={() => pickFace(i)}><FaceThumb face={f} /></button>)}</div></div>;
}
function FaceThumb({ face: { box } }: { face: Face }) {
  const ref = useRef<HTMLCanvasElement>(null), photo = useApp((s) => s.photo)!;
  useEffect(() => {
    const p = photo.preview, side = Math.max(box.width * p.width, box.height * p.height) * 1.5;
    const ctx = ref.current!.getContext('2d')!;
    ctx.drawImage(p, (box.x + box.width / 2) * p.width - side / 2, (box.y + box.height / 2) * p.height - side / 2, side, side, 0, 0, 144, 144);
  }, [box, photo]);
  return <canvas ref={ref} width={144} height={144} />;
}

export function SizePanel() {
  const { edit, photo: p, preset: pr, faces } = useApp();
  const photo = p!, preset = pr!, g = edit.geometry, aspect = aspectOf(preset), t = text.crop;
  const { min, max } = preset.headHeightRatio.value;
  const set = (geometry: Geometry, key: string) => change({ geometry }, key);
  const pct = edit.head && Math.round(headRatio(g, photo, aspect, edit.head) * 100);
  // A flip reverses which way a turn looks, so these undo that for the person.
  const way = g.flipX ? -1 : 1;
  const turn = () => {
    const rotateQuarter = ((g.rotateQuarter + way + 4) % 4) as Geometry['rotateQuarter'];
    change({ head: undefined, geometry: fitCentred({ ...g, rotateQuarter }, photo, aspect) }, `turn${Date.now()}`);
  };
  const mark = () => {
    const at = (y: number) => frameToSource(g, photo, aspect, { x: 0.5, y });
    change({ head: { source: 'manual', crown: at(preset.topMarginRatio), chin: at(preset.topMarginRatio + preset.headHeightRatio.value.target) } }, 'mark');
  };
  return (
    <div className="stack">
      <div role="status" className="stack">
        <FaceStatusLine />
        {hasBlank(g, photo, aspect) && <p className="notice">{t.blank}</p>}
        {enlargement(g, photo, preset.outputPx.value) > 1.01 && <p className="notice">{t.soft}</p>}
        {pct !== undefined && <p className={pct < min * 100 || pct > max * 100 ? 'warning' : undefined}>{t.head(pct, min * 100, max * 100)}</p>}
      </div>
      {edit.head?.source === 'auto' && <p className="muted small">{t.crownHelp}</p>}
      <div className="row">
        <button className="secondary" onClick={() => change(alignedEdit(), `auto${Date.now()}`)}>{faces.length ? t.auto : t.centre}</button>
        {edit.head
          ? <button className="secondary" onClick={() => set(fitHead(g, photo, edit.head!, targetOf(preset)), 'refit')}>{t.refit}</button>
          : <button className="secondary" onClick={mark}>{t.mark}</button>}
      </div>
      <div className="row">
        <button className="icon secondary" aria-label={t.zoomOut} onClick={() => set(zoom(g, photo, aspect, 1 / 1.03), 'move')}>−</button>
        <button className="icon secondary" aria-label={t.zoomIn} onClick={() => set(zoom(g, photo, aspect, 1.03), 'move')}>+</button>
        <button className="secondary" onClick={turn}><Icon name="turn" />&nbsp;{t.turn}</button>
        <button className="secondary" aria-pressed={g.flipX} onClick={() => set({ ...g, flipX: !g.flipX }, `flip${Date.now()}`)}><Icon name="flip" />&nbsp;{t.flip}</button>
      </div>
      {g.flipX && preset.isOfficialDocument && <p className="notice" role="status">{t.flipNote}</p>}
      <label className={css.slider}><span>{t.straighten}</span><span className={css.value} aria-hidden="true">{(way * g.straightenDeg).toFixed(1)}°</span>
        <input type="range" min={-MAX_STRAIGHTEN} max={MAX_STRAIGHTEN} step={0.1} value={way * g.straightenDeg} onChange={(e) => set({ ...g, straightenDeg: way * Number(e.target.value) }, 'straighten')} />
      </label>
    </div>
  );
}
