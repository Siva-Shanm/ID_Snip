import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { Header } from '../../app/App';
import { engine } from '../../app/engine';
import { useApp } from '../../app/store';
import { formatBytes, maxKb } from '../../engine/geometry/units';
import type { ImageFormat, Size } from '../../engine/types';
import { Choice } from '../../ui/controls';
import { text } from '../../ui/text';
import css from '../crop/Editor.module.css';
import { SaveButtons } from '../export/SaveButtons';
import { shown, useMade } from '../export/useMade';

type Mode = 'same' | 'limit' | 'exact';
const mp = (s: Size) => text.compress.mp(+((s.width * s.height) / 1e6).toFixed(1));

export function Compress() {
  const { photo, original, notices } = useApp(), t = text.compress;
  const own: ImageFormat = original?.type === 'webp' ? 'webp' : original?.type === 'png' ? 'png' : 'jpg';
  // PNG only gets much smaller by becoming something else, and WebP can stay see-through.
  const [mode, setMode] = useState<Mode>('same'), [format, setFormat] = useState<'jpg' | 'webp'>(own === 'jpg' ? 'jpg' : 'webp');
  const [kb, setKb] = useState(''), [longest, setLongest] = useState('');
  const maxBytes = Number(kb) > 0 ? maxKb(Number(kb)) : undefined, side = Number(longest) >= 16 ? Math.round(Number(longest)) : undefined;
  const cannotExact = !original || original.type === 'heic' || original.animated, capped = !!photo && !!original && photo.width * photo.height < original.width * original.height * 0.98;
  const ready = !!photo && !!original && (mode !== 'limit' || !!maxBytes);
  const made = useMade(ready ? JSON.stringify([photo.id, mode, format, mode === 'limit' && maxBytes, mode !== 'exact' && side]) : undefined,
    () => engine().compress({ mode, format, maxBytes: mode === 'limit' ? maxBytes : undefined, longest: side, original: original!.file, type: original!.type, animated: original!.animated }),
    (r) => `idsnip-smaller-${r.width}x${r.height}`, 500);
  if (!photo || !original) return null;
  const done = made.is === 'done' ? made : undefined, r = done?.result, before = original.file.size, pct = r ? Math.round((1 - r.bytes.length / before) * 100) : 0;
  return (
    <div className={`${css.editor} ${css.plain}`}>
      <Header title={t.title} />
      <Compare before={original.type === 'heic' ? undefined : original.file} after={shown(made)?.url} size={original} />
      <div className={css.panel}>
        <div className="stack">
          {notices.map((n) => <p key={n} className="notice">{n}</p>)}
          <div role="status" className="stack">
            {made.is === 'working' && <p>{t.making}</p>}
            {made.is === 'failed' && <p className="notice">{text.errors.exportFailed}</p>}
            {mode === 'limit' && !maxBytes && <p>{t.needKb}</p>}
            {r && <p><strong>{t.sizes(formatBytes(before), formatBytes(r.bytes.length))}</strong> {pct > 0 ? t.saved(pct) : r.untouched ? '' : t.bigger}</p>}
            {r?.untouched && r.status === 'ok' && mode !== 'exact' && <p>{mode === 'limit' ? t.under : t.small}</p>}
            {r?.status === 'too-big' && <p className="notice">{text.export.tooBig(formatBytes(r.bytes.length), formatBytes(maxBytes!))}</p>}
            {r?.suggest && <p className="notice">{t.suggest(r.suggest)} <button className="link" onClick={() => setLongest(String(r.suggest))}>{t.shrink(r.suggest)}</button></p>}
            {r && <p className="muted small">{r.width} × {r.height} px. {t.removed}</p>}
          </div>
          <SaveButtons made={made} risky={r?.status === 'too-big'} />
          <Choice legend={t.heading} name="mode" value={mode} onChange={setMode} options={(['same', 'limit', 'exact'] as const).map((m) => ({ value: m, label: t.modes[m], help: m === 'exact' && cannotExact ? t.cannotExact : t.help[m], disabled: m === 'exact' && cannotExact }))} />
          {mode === 'limit' && <label className="field">{t.kb}<input type="number" inputMode="decimal" min="1" step="any" value={kb} onChange={(e) => setKb(e.target.value)} /></label>}
          {capped && mode !== 'exact' && <p className="notice">{t.capped(mp(original), mp(photo))}</p>}
          {mode !== 'exact' && <div className={css.two}>
            <label className="field">{t.format}<select value={format} onChange={(e) => setFormat(e.target.value as typeof format)}><option value="jpg">JPG</option><option value="webp">WebP</option></select></label>
            <label className="field">{t.longest}<input type="number" inputMode="numeric" min="16" value={longest} placeholder={String(Math.max(photo.width, photo.height))} onChange={(e) => setLongest(e.target.value)} /></label>
          </div>}
          {mode !== 'exact' && format === 'webp' && <p className="muted small">{text.export.webp}</p>}
          {mode !== 'exact' && format === 'jpg' && own !== 'jpg' && <p className="muted small">{t.white}</p>}
        </div>
      </div>
    </div>
  );
}

/** Both pictures in the same place, with a line to drag between them. */
function Compare({ before, after, size }: { before?: Blob; after?: string; size: Size }) {
  const t = text.compress, photo = useApp((s) => s.photo)!, box = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState({ w: 0, h: 0 }), [at, setAt] = useState(50), [close, setClose] = useState(false), [pan, setPan] = useState({ x: 0, y: 0 }), [src, setSrc] = useState('');
  useLayoutEffect(() => {
    const el = box.current!, ro = new ResizeObserver(() => setRoom({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    // HEIC can't be shown in most browsers, so its preview copy stands in.
    if (!before) { photo.preview.toBlob((b) => { if (b) setSrc(URL.createObjectURL(b)); }); return; }
    const url = URL.createObjectURL(before);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [before, photo]);
  const fit = Math.min(room.w / size.width, room.h / size.height) || 0, scale = close ? Math.max(1, fit * 2) / Math.min(devicePixelRatio, 2) : fit;
  const w = size.width * scale, h = size.height * scale;
  const limit = (v: number, over: number) => Math.min(Math.max(0, over / 2), Math.max(-Math.max(0, over / 2), v));
  const x = (room.w - w) / 2 + limit(pan.x, w - room.w), y = (room.h - h) / 2 + limit(pan.y, h - room.h);
  const move = (e: PointerEvent) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) setPan((p) => ({ x: limit(p.x + e.movementX, w - room.w), y: limit(p.y + e.movementY, h - room.h) })); };
  const place = { left: x, top: y, width: w, height: h }, line = (room.w * at) / 100;
  return (
    <div ref={box} className={css.compare} onPointerDown={(e) => { if (close && e.target instanceof HTMLImageElement) e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={move}>
      {src && <img src={src} alt={t.before} style={place} draggable={false} />}
      {after && <img src={after} alt={t.after} style={{ ...place, clipPath: `inset(0 0 0 ${Math.min(w, Math.max(0, line - x))}px)` }} draggable={false} />}
      {after && <><div className={css.divider} style={{ left: line }} /><span className={css.side} style={{ left: 12 }}>{t.before}</span><span className={css.side} style={{ right: 12 }}>{t.after}</span>
        <input type="range" min={0} max={100} value={at} aria-label={t.slider} onChange={(e) => setAt(Number(e.target.value))} /></>}
      <button className={`secondary ${css.zoom}`} onClick={() => { setClose(!close); setPan({ x: 0, y: 0 }); }}>{close ? t.fit : t.zoom}</button>
    </div>
  );
}
