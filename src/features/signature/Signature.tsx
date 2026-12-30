import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Header } from '../../app/App';
import { engine } from '../../app/engine';
import { useApp } from '../../app/store';
import { MAX_STRAIGHTEN, SIGNATURE_LONG_EDGE } from '../../config/thresholds';
import { angleOf } from '../../engine/geometry/crop';
import { formatBytes, maxKb, toPx, type Unit } from '../../engine/geometry/units';
import { DEFAULT_LOOK, type Ink } from '../../engine/signature/clean';
import type { Geometry, Size } from '../../engine/types';
import { INDIA_SIGNATURE } from '../../presets/presets';
import { Choice, Heading } from '../../ui/controls';
import { Icon } from '../../ui/icons';
import { text } from '../../ui/text';
import css from '../crop/Editor.module.css';
import { SaveButtons } from '../export/SaveButtons';
import { shown, useMade } from '../export/useMade';

/** Shares of the photo after quarter turns. */
interface Box { x: number; y: number; width: number; height: number }
type Quarter = Geometry['rotateQuarter'];
const START: Box = { x: 0.08, y: 0.3, width: 0.84, height: 0.4 };
const turned = (s: Size, q: Quarter): Size => (q % 2 ? { width: s.height, height: s.width } : { width: s.width, height: s.height });
/** The box as the engine wants it: a centre and height on the unturned photo. */
export function boxGeometry(box: Box, rotateQuarter: Quarter, straightenDeg: number, src: Size): Geometry {
  const t = turned(src, rotateQuarter), g: Geometry = { rotateQuarter, straightenDeg, flipX: false, crop: { cx: 0.5, cy: 0.5, height: (box.height * t.height) / src.height } };
  const a = -angleOf(g), dx = (box.x + box.width / 2 - 0.5) * t.width, dy = (box.y + box.height / 2 - 0.5) * t.height;
  return { ...g, crop: { ...g.crop, cx: 0.5 + (Math.cos(a) * dx - Math.sin(a) * dy) / src.width, cy: 0.5 + (Math.sin(a) * dx + Math.cos(a) * dy) / src.height } };
}

const TABS = ['crop', 'clean', 'save'] as const;
type FileKind = 'white-jpg' | 'white-png' | 'clear-png';

export function Signature() {
  const { photo, notices } = useApp(), units = useApp((s) => s.settings.units), t = text.signature;
  const [tab, setTab] = useState<(typeof TABS)[number]>('crop'), [box, setBox] = useState(START), [quarter, setQuarter] = useState<Quarter>(0), [deg, setDeg] = useState(0);
  const [look, setLook] = useState(DEFAULT_LOOK), [use, setUse] = useState<'india' | 'other'>('india'), [kind, setKind] = useState<FileKind>('white-jpg');
  const [width, setWidth] = useState(''), [unit, setUnit] = useState<Unit>(units), [kb, setKb] = useState('');
  const touched = useRef(false), change = (b: Box) => { touched.current = true; setBox(b); };
  useEffect(() => {
    let live = true;
    touched.current = false;
    setQuarter(0); setDeg(0); setBox(START);
    void engine().findInk().then((b) => { if (live && b && !touched.current) setBox(b); }, () => undefined);
    return () => { live = false; };
  }, [photo?.id]);

  const dpi = 300, file: FileKind = use === 'india' ? 'white-jpg' : kind, format = file === 'white-jpg' ? 'jpg' : 'png';
  const maxBytes = use === 'india' ? INDIA_SIGNATURE.maxBytes : Number(kb) > 0 ? maxKb(Number(kb)) : undefined;
  const src = photo ?? { width: 1, height: 1 }, whole = turned(src, quarter), w = box.width * whole.width, h = box.height * whole.height;
  const wanted = use === 'other' && Number(width) > 0 ? toPx(Number(width), unit, dpi) : Math.min(1, SIGNATURE_LONG_EDGE / Math.max(w, h)) * w;
  const k = Math.min(wanted, 4000) / w, out = { width: Math.max(16, Math.round(w * k)), height: Math.max(8, Math.round(h * k)) };
  const made = useMade(photo && tab !== 'crop' ? JSON.stringify([photo.id, box, quarter, deg, look, file, maxBytes, out]) : undefined,
    () => engine().makeSignature({ geometry: boxGeometry(box, quarter, deg, src), out, dpi, look: { ...look, transparent: file === 'clear-png' }, format, limits: { maxBytes } }),
    (r) => `idsnip-signature-${r.width}x${r.height}`, 120);
  if (!photo) return null;
  const r = made.is === 'done' ? made.result : undefined, picture = shown(made);
  const slider = (key: 'threshold' | 'darkness') => (
    <label className={css.slider}><span>{t[key]}</span><span className={css.value} aria-hidden="true">{look[key]}</span><input type="range" min={0} max={100} value={look[key]} onChange={(e) => setLook({ ...look, [key]: Number(e.target.value) })} /></label>
  );
  const turn = () => { touched.current = true; setQuarter(((quarter + 1) % 4) as Quarter); setBox({ x: 1 - box.y - box.height, y: box.x, width: box.height, height: box.width }); };
  return (
    <div className={css.editor}>
      <Header title={t.title} />
      {tab === 'crop' ? <CropStage box={box} onChange={change} quarter={quarter} deg={deg} /> : <div className={css.result}>{picture && <img className={file === 'clear-png' ? css.checker : undefined} src={picture.url} alt={t.alt} />}</div>}
      <div className={css.panel}>
        <div className="stack">
          {notices.map((n) => <p key={n} className="notice">{n}</p>)}
          {tab === 'crop' && <>
            <Heading title={t.cropTitle} how={t.cropHow} />
            <button className="secondary" onClick={turn}><Icon name="turn" />&nbsp;{text.crop.turnLabel}</button>
            <label className={css.slider}><span>{text.crop.straighten}</span><span className={css.value} aria-hidden="true">{deg.toFixed(1)}°</span><input type="range" min={-MAX_STRAIGHTEN} max={MAX_STRAIGHTEN} step={0.1} value={deg} onChange={(e) => { touched.current = true; setDeg(Number(e.target.value)); }} /></label>
          </>}
          {tab === 'clean' && <>
            <Heading title={t.cleanTitle} how={t.cleanHow} />
            {slider('threshold')}{slider('darkness')}
            <Choice legend={t.ink} name="ink" value={look.ink} onChange={(ink: Ink) => setLook({ ...look, ink })} options={(['black', 'blue', 'original'] as const).map((value) => ({ value, label: t.inks[value] }))} />
          </>}
          {tab === 'save' && <>
            <Heading title={t.saveTitle} />
            <div role="status" className="stack">
              {made.is === 'working' && <p>{text.export.making}</p>}
              {made.is === 'failed' && <p className="notice">{text.errors.exportFailed}</p>}
              {r?.status === 'ok' && <p><strong>{text.export.size(formatBytes(r.bytes.length), maxBytes ? formatBytes(maxBytes) : undefined)}</strong></p>}
              {r?.status === 'too-big' && <p className="notice">{(format === 'png' ? text.export.tooBigPng : text.export.tooBig)(formatBytes(r.bytes.length), formatBytes(maxBytes!))}</p>}
              {r && <p className="muted small">{text.export.facts(r.width, r.height, r.dpi)}</p>}
            </div>
            <SaveButtons made={made} risky={r && r.status !== 'ok'} />
            <Choice legend={t.use} name="use" value={use} onChange={setUse} options={[{ value: 'india', label: t.uses.india, help: t.indiaNote }, { value: 'other', label: t.uses.other }]} />
            {use === 'india' && <p className="small"><a href={INDIA_SIGNATURE.sourceUrl} target="_blank" rel="noopener noreferrer">{text.source}</a> <span className="muted">{text.confidence.official(INDIA_SIGNATURE.checkedOn)}</span></p>}
            {use === 'other' && <>
              <label className="field">{t.file}<select value={kind} onChange={(e) => setKind(e.target.value as FileKind)}>{(Object.keys(t.files) as FileKind[]).map((f) => <option key={f} value={f}>{t.files[f]}</option>)}</select></label>
              <div className={css.two}>
                <label className="field">{t.width}<input type="number" inputMode="decimal" min="1" step="any" placeholder={t.auto} value={width} onChange={(e) => setWidth(e.target.value)} /></label>
                <label className="field">{text.custom.unit}<select value={unit} onChange={(e) => setUnit(e.target.value as Unit)}>{['mm', 'cm', 'in', 'px'].map((u) => <option key={u}>{u}</option>)}</select></label>
              </div>
              <label className="field">{t.limit}<input type="number" inputMode="decimal" min="1" step="any" placeholder={text.custom.optional} value={kb} onChange={(e) => setKb(e.target.value)} /></label>
            </>}
            <p className="muted small">{t.privacy}</p>
          </>}
        </div>
      </div>
      <nav className={css.tabs}>{TABS.map((x) => <button key={x} className={x === 'save' ? css.save : undefined} aria-current={tab === x ? 'page' : undefined} onClick={() => setTab(x)}><Icon name={x} />{t.tabs[x]}</button>)}</nav>
    </div>
  );
}

const LEAST = 0.03;
function CropStage({ box, onChange, quarter, deg }: { box: Box; onChange: (b: Box) => void; quarter: Quarter; deg: number }) {
  const photo = useApp((s) => s.photo)!, t = text.signature, stage = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), [room, setRoom] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = stage.current!, ro = new ResizeObserver(() => setRoom({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const whole = turned(photo, quarter), k = Math.max(0, Math.min((room.w - 32) / whole.width, (room.h - 32) / whole.height)), w = whole.width * k, h = whole.height * k, x = (room.w - w) / 2, y = (room.h - h) / 2;
  useEffect(() => {
    if (!room.w) return;
    const c = canvas.current!, dpr = Math.min(3, devicePixelRatio), ctx = c.getContext('2d')!;
    c.width = Math.round(room.w * dpr); c.height = Math.round(room.h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.translate(room.w / 2, room.h / 2); ctx.rotate(((quarter * 90 + deg) * Math.PI) / 180);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(photo.preview, (-photo.width * k) / 2, (-photo.height * k) / 2, photo.width * k, photo.height * k);
  }, [photo, room, quarter, deg, k]);
  const from = useRef({ x: 0, y: 0, box }), clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  const shift = (b: Box, dx: number, dy: number): Box => ({ ...b, x: clamp(b.x + dx, 0, 1 - b.width), y: clamp(b.y + dy, 0, 1 - b.height) });
  const stretch = (b: Box, corner: string, dx: number, dy: number): Box => {
    let [l, tp, r, bt] = [b.x, b.y, b.x + b.width, b.y + b.height];
    if (corner.includes('w')) l = clamp(l + dx, 0, r - LEAST); else r = clamp(r + dx, l + LEAST, 1);
    if (corner.includes('n')) tp = clamp(tp + dy, 0, bt - LEAST); else bt = clamp(bt + dy, tp + LEAST, 1);
    return { x: l, y: tp, width: r - l, height: bt - tp };
  };
  const grab = (apply: (b: Box, dx: number, dy: number) => Box) => ({
    onPointerDown: (e: PointerEvent) => { e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); from.current = { x: e.clientX, y: e.clientY, box }; },
    onPointerMove: (e: PointerEvent) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) { e.stopPropagation(); onChange(apply(from.current.box, (e.clientX - from.current.x) / w, (e.clientY - from.current.y) / h)); } },
    onKeyDown: (e: KeyboardEvent) => { const d = { ArrowLeft: [-0.01, 0], ArrowRight: [0.01, 0], ArrowUp: [0, -0.01], ArrowDown: [0, 0.01] }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); onChange(apply(box, d[0]!, d[1]!)); } },
  });
  return (
    <div ref={stage} className={css.stage}>
      <canvas ref={canvas} aria-hidden="true" style={{ cursor: 'default' }} />
      {w > 0 && (
        <div className={css.cropBox} role="group" tabIndex={0} aria-label={t.box} style={{ left: x + box.x * w, top: y + box.y * h, width: box.width * w, height: box.height * h }} {...grab(shift)}>
          {(['nw', 'ne', 'sw', 'se'] as const).map((c) => <button key={c} type="button" className={css.corner} aria-label={t.corner[c]} style={{ left: c.includes('w') ? 0 : '100%', top: c.includes('n') ? 0 : '100%', cursor: c === 'nw' || c === 'se' ? 'nwse-resize' : 'nesw-resize' }} {...grab((b, dx, dy) => stretch(b, c, dx, dy))} />)}
        </div>
      )}
    </div>
  );
}
