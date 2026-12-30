import { useEffect, useRef, useState } from 'react';
import { alignedEdit, aspectOf, change, pickFace, targetOf, useApp } from '../../app/store';
import { outputFor } from '../../presets/presets';
import { MAX_ENLARGE, MAX_STRAIGHTEN } from '../../config/thresholds';
import { enlargement, fitCentred, fitHead, frameToSource, headRatio, zoom } from '../../engine/geometry/crop';
import { blankShows } from '../../engine/checks/checks';
import type { Face, Geometry } from '../../engine/types';
import { isPackReady, packBytes } from '../../storage/packs';
import { formatBytes } from '../../engine/geometry/units';
import { Heading, Tool, Tools } from '../../ui/controls';
import { text } from '../../ui/text';
import { findFaces } from '../import/importPhoto';
import { findCrownNow } from '../backdrop/cutout';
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
  const { edit, photo: p, preset: pr, faces, cutting } = useApp(), [ready, setReady] = useState(false);
  useEffect(() => { void isPackReady('cutout').then(setReady, () => undefined); }, []);
  const photo = p!, preset = pr!, g = edit.geometry, aspect = aspectOf(preset), t = text.crop;
  const { min, max } = preset.headHeightRatio.value, bigger = enlargement(g, photo, outputFor(preset, g.crop.height * photo.height).out);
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
      <Heading title={t.title} how={edit.head ? t.how : undefined} />
      <div role="status" className="stack">
        <FaceStatusLine />
        {blankShows(edit, photo, aspect) && <p className="notice">{t.blank}</p>}
        {pct !== undefined && <p className={pct < min * 100 || pct > max * 100 ? 'warning' : undefined}>{t.head(pct, min * 100, max * 100)}</p>}
      </div>
      <Tools>
        <Tool icon="minus" label={t.zoomOut} onClick={() => set(zoom(g, photo, aspect, 1 / 1.03), 'move')} />
        <Tool icon="plus" label={t.zoomIn} onClick={() => set(zoom(g, photo, aspect, 1.03), 'move')} />
        <Tool icon="turn" label={t.turn} long={t.turnLabel} onClick={turn} />
        <Tool icon="flip" label={t.flip} aria-pressed={g.flipX} onClick={() => set({ ...g, flipX: !g.flipX }, `flip${Date.now()}`)} />
        <Tool icon="auto" label={faces.length ? t.auto : t.centre} long={faces.length ? t.autoLabel : t.centreLabel} onClick={() => change(alignedEdit(), `auto${Date.now()}`)} />
      </Tools>
      {edit.head?.source === 'auto' && <div><p className="muted small">{t.crownHelp}</p>{faces.length > 0 && <button className="link" disabled={cutting.is === 'working' || cutting.is === 'downloading'} onClick={findCrownNow}>{t.findTop(ready ? undefined : `${Math.round(packBytes('cutout') / 1e6)} MB`)}</button>}</div>}
      {edit.head?.source === 'measured' && <p className="muted small">{t.crownFound}</p>}
      {edit.head
        ? <button className="secondary" onClick={() => set(fitHead(g, photo, edit.head!, targetOf(preset)), 'refit')}>{t.refit}</button>
        : <button className="secondary" onClick={mark}>{t.mark}</button>}
      {bigger > MAX_ENLARGE ? <p className="notice">{t.soft(Math.round(bigger * 100))}</p> : bigger > 1.01 && <p className="muted small">{t.enlarged(Math.round(bigger * 100))}</p>}
      {g.flipX && preset.isOfficialDocument && <p className="notice" role="status">{t.flipNote}</p>}
      <label className={css.slider}><span>{t.straighten}</span><span className={css.value} aria-hidden="true">{(way * g.straightenDeg).toFixed(1)}°</span>
        <input type="range" min={-MAX_STRAIGHTEN} max={MAX_STRAIGHTEN} step={0.1} value={way * g.straightenDeg} onChange={(e) => set({ ...g, straightenDeg: way * Number(e.target.value) }, 'straighten')} />
      </label>
    </div>
  );
}
