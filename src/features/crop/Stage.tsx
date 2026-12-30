import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { aspectOf, change, useApp } from '../../app/store';
import { CROWN_BAND } from '../../config/thresholds';
import { angleOf, frameToSource, pan, sourceToFrame, zoom } from '../../engine/geometry/crop';
import { neutralise } from '../../engine/render/tone';
import { NO_ADJUST, type Head, type Point } from '../../engine/types';
import { CLEAR, type Stroke } from '../../engine/cutout/mask';
import { drawBack, drawCoat } from '../../engine/coat/wear';
import { nudge } from '../coat/CoatPanel';
import { adjustCoat } from '../coat/coat';
import { CoatHandles } from '../coat/CoatHandles';
import type { Brush } from '../backdrop/BackdropPanel';
import { TonedPreview } from './tonedPreview';
import type { PhotoPreset } from '../../presets/types';
import { text } from '../../ui/text';
import css from './Editor.module.css';

interface Frame { x: number; y: number; w: number; h: number }
function frameIn(w: number, h: number, aspect: number): Frame {
  const room = { w: Math.max(40, w - 64), h: Math.max(40, h - 48) };
  const fh = Math.min(room.h, room.w / aspect), fw = fh * aspect;
  return { x: Math.round((w - fw) / 2), y: Math.round((h - fh) / 2), w: fw, h: fh };
}

function drawGuides(ctx: CanvasRenderingContext2D, f: Frame, preset: PhotoPreset) {
  const { min, max } = preset.headHeightRatio.value, top = preset.topMarginRatio;
  const band = (from: number, to: number) => {
    ctx.fillStyle = 'rgba(255,255,255,.28)';
    ctx.fillRect(f.x, f.y + from * f.h, f.w, (to - from) * f.h);
    for (const y of [from, to]) line(f.x, f.y + y * f.h, f.x + f.w, f.y + y * f.h);
  };
  const line = (x1: number, y1: number, x2: number, y2: number) => {
    for (const [colour, width] of [['rgba(27,29,31,.55)', 2.5], ['#fff', 1]] as const) {
      ctx.strokeStyle = colour; ctx.lineWidth = width;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    }
  };
  ctx.setLineDash([5, 4]);
  band(Math.max(0, top - CROWN_BAND), top + CROWN_BAND);
  band(top + min, top + max);
  line(f.x + f.w / 2, f.y, f.x + f.w / 2, f.y + f.h);
  ctx.setLineDash([]);
}
function drawRulers(ctx: CanvasRenderingContext2D, f: Frame, preset: PhotoPreset) {
  ctx.strokeStyle = '#1b1d1f'; ctx.lineWidth = 1; ctx.strokeRect(f.x + 0.5, f.y + 0.5, f.w - 1, f.h - 1);
  if (!preset.physicalMm) return;
  const { width, height } = preset.physicalMm.value, step = f.h / height;
  if (step < 2.5) return;
  ctx.fillStyle = '#5c6266'; ctx.font = '10px system-ui'; ctx.beginPath();
  for (let i = 0; i <= width; i++) { const x = Math.round(f.x + i * step) + 0.5; ctx.moveTo(x, f.y - 3); ctx.lineTo(x, f.y - (i % 10 ? 6 : 11)); }
  for (let i = 0; i <= height; i++) { const y = Math.round(f.y + i * step) + 0.5; ctx.moveTo(f.x - 3, y); ctx.lineTo(f.x - (i % 10 ? 6 : 11), y); }
  ctx.stroke();
  ctx.fillText(`${width} ${text.crop.unit}`, f.x + f.w - 28, f.y - 14);
  ctx.save(); ctx.translate(f.x - 14, f.y + 28); ctx.rotate(-Math.PI / 2); ctx.fillText(`${height} ${text.crop.unit}`, 0, 0); ctx.restore();
}

export function Stage({ guides, compare, picking, onPicked, brush, coat: dressing, view, setView }: {
  guides: boolean; compare: boolean; picking: boolean; onPicked: () => void;
  /** On the Coat tab. Then dragging moves the coat, once there is one. */ coat: boolean; /** Set while touching up the background. Then one finger paints, and the view can zoom without changing the crop. */ brush?: Brush; view: number; setView: (z: number) => void;
}) {
  const cutout = useApp((s) => s.cutout), parts = useApp((s) => s.parts), hung = useApp((s) => s.coatPicture);
  const photo = useApp((s) => s.photo)!, preset = useApp((s) => s.preset)!, edit = useApp((s) => s.edit);
  const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const toned = useRef<TonedPreview | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 }), [, setTick] = useState(0);
  useEffect(() => () => toned.current?.stop(), []);
  const aspect = aspectOf(preset), g = edit.geometry, whole = frameIn(size.w, size.h, aspect);
  // The spot of the frame in the middle of the view. Starts at the hair, where most touch-ups are.
  const middle = useRef<Point>({ x: 0.5, y: 0.3 }), z = brush ? view : 1, limit = (v: number, room: number, length: number) => { const e = Math.min(0.5, room / 2 / length); return Math.min(1 - e, Math.max(e, v)); };
  const f = z === 1 ? whole : { w: whole.w * z, h: whole.h * z, x: size.w / 2 - limit(middle.current.x, size.w, whole.w * z) * whole.w * z, y: size.h / 2 - limit(middle.current.y, size.h, whole.h * z) * whole.h * z };
  const backdrop = cutout ? edit.backdrop : undefined, worn = backdrop && edit.coat && parts && hung?.id === edit.coat.id ? { coat: edit.coat, parts, picture: hung.picture } : undefined, holding = dressing && !!worn;
  const ring = useRef<HTMLDivElement>(null), radius = brush ? 3 + brush.size * 0.5 : 0;

  useLayoutEffect(() => {
    const el = box.current!;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    const ro = new ResizeObserver(measure);
    ro.observe(el); measure();
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!size.w) return;
    const id = requestAnimationFrame(() => {
      if (toned.current?.photo !== photo) { toned.current?.stop(); toned.current = new TonedPreview(photo, () => setTick((n) => n + 1)); }
      toned.current.update(compare ? NO_ADJUST : edit.adjust, backdrop, cutout, worn);
      const c = canvas.current!, dpr = Math.min(3, devicePixelRatio), ctx = c.getContext('2d')!;
      if (c.width !== Math.round(size.w * dpr) || c.height !== Math.round(size.h * dpr)) { c.width = Math.round(size.w * dpr); c.height = Math.round(size.h * dpr); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#e9ebec'; ctx.fillRect(0, 0, size.w, size.h);
      // Checkerboard shows through transparent photos and empty areas.
      const plain = backdrop && backdrop.colour !== CLEAR;
      if (plain) { ctx.fillStyle = backdrop.colour; ctx.fillRect(f.x, f.y, f.w, f.h); }
      else for (let y = 0; y < f.h; y += 10) for (let x = 0; x < f.w; x += 10) {
        if (f.x + x > size.w || f.y + y > size.h || f.x + x < -10 || f.y + y < -10) continue;
        ctx.fillStyle = (x + y) % 20 ? '#c4c9cc' : '#fff';
        ctx.fillRect(f.x + x, f.y + y, Math.min(10, f.w - x), Math.min(10, f.h - y));
      }
      const k = f.h / (g.crop.height * photo.height);
      ctx.save();
      ctx.translate(f.x + f.w / 2, f.y + f.h / 2);
      ctx.scale(g.flipX ? -k : k, k);
      ctx.rotate(angleOf(g));
      ctx.imageSmoothingQuality = 'high';
      // A faint copy of the original, to show what can be painted back in.
      if (brush) { ctx.globalAlpha = 0.3; ctx.drawImage(photo.preview, -g.crop.cx * photo.width, -g.crop.cy * photo.height, photo.width, photo.height); ctx.globalAlpha = 1; }
      ctx.translate(-g.crop.cx * photo.width, -g.crop.cy * photo.height);
      if (worn && toned.current.coat) drawBack(ctx, worn.coat, photo, worn.parts.light, compare ? NO_ADJUST : edit.adjust);
      ctx.drawImage(toned.current.canvas, 0, 0, photo.width, photo.height);
      if (worn && toned.current.coat && toned.current.over) { drawCoat(ctx, toned.current.coat, worn.coat, photo); ctx.drawImage(toned.current.over, 0, 0, photo.width, photo.height); }
      ctx.restore();
      ctx.beginPath(); ctx.rect(0, 0, size.w, size.h); ctx.rect(f.x, f.y, f.w, f.h);
      ctx.fillStyle = 'rgba(233,235,236,.78)'; ctx.fill('evenodd');
      if (guides) drawGuides(ctx, f, preset);
      drawRulers(ctx, f, preset);
    });
    return () => cancelAnimationFrame(id);
  });

  const move = (geometry: typeof g) => change({ geometry }, 'move');
  const toFrame = (e: { clientX: number; clientY: number }): Point => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left - f.x) / f.w, y: (e.clientY - r.top - f.y) / f.h };
  };

  const fingers = useRef(new Map<number, Point>()), drawing = useRef<{ strokes: Stroke[]; stroke: Stroke; key: string } | undefined>(undefined);
  const paint = () => {
    const d = drawing.current, b = useApp.getState().edit.backdrop;
    if (d && b) change({ backdrop: { ...b, strokes: [...d.strokes, { ...d.stroke, points: [...d.stroke.points] }] } }, d.key, true);
  };
  const look = (dx: number, dy: number) => { const c = middle.current; middle.current = { x: limit(c.x + dx, size.w, f.w), y: limit(c.y + dy, size.h, f.h) }; setTick((n) => n + 1); };
  const follow = (e: PointerEvent) => {
    if (!ring.current) return;
    const r = canvas.current!.getBoundingClientRect();
    ring.current.style.transform = `translate(${e.clientX - r.left - radius}px, ${e.clientY - r.top - radius}px)`;
    ring.current.style.opacity = '1';
  };
  const down = (e: PointerEvent) => {
    if (picking) {
      const p = frameToSource(g, photo, aspect, toFrame(e));
      if (p.x < 0 || p.y < 0 || p.x > 1 || p.y > 1) return;
      const adjust = useApp.getState().edit.adjust;
      change({ adjust: { ...adjust, ...neutralise(...toned.current!.colourAt(p)) } }, 'neutral');
      return onPicked();
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    fingers.current.set(e.pointerId, toFrame(e));
    if (!brush || !backdrop) return;
    follow(e);
    if (fingers.current.size > 1) { // a second finger means zoom, so take back the dot the first one made
      const d = drawing.current, b = useApp.getState().edit.backdrop;
      if (d && b && d.stroke.points.length < 6) change({ backdrop: { ...b, strokes: d.strokes } }, d.key, true);
      drawing.current = undefined;
      return;
    }
    drawing.current = { strokes: backdrop.strokes, key: `stroke${Date.now()}`, stroke: { points: [frameToSource(g, photo, aspect, toFrame(e))], radius: (radius / f.h) * g.crop.height, soft: brush.soft / 100, keep: brush.keep } };
    paint();
  };
  const drag = (e: PointerEvent) => {
    if (brush) follow(e);
    const all = fingers.current, was = all.get(e.pointerId);
    if (!was) return;
    const now = toFrame(e), other = [...all].find(([id]) => id !== e.pointerId)?.[1];
    all.set(e.pointerId, now);
    if (brush) {
      if (other) {
        const dist = (p: Point) => Math.hypot((p.x - other.x) * aspect, p.y - other.y);
        if (dist(was) > 0.02) setView(Math.min(6, Math.max(1, view * (dist(now) / dist(was)))));
        return look((was.x - now.x) / 2, (was.y - now.y) / 2);
      }
      if (!drawing.current) return;
      drawing.current.stroke.points.push(frameToSource(g, photo, aspect, now));
      return paint();
    }
    const coat = useApp.getState().edit.coat;
    if (holding && coat) {
      const a = frameToSource(g, photo, aspect, was), b = frameToSource(g, photo, aspect, now), half = other ? 0.5 : 1, dist = (p: Point) => Math.hypot((p.x - other!.x) * aspect, p.y - other!.y);
      return adjustCoat({ x: coat.x + (b.x - a.x) * half, y: coat.y + (b.y - a.y) * half, scale: other && dist(was) > 0.02 ? coat.scale * (dist(now) / dist(was)) : coat.scale }, 'coat-move');
    }
    let next = useApp.getState().edit.geometry;
    if (other) {
      const dist = (p: Point) => Math.hypot((p.x - other.x) * aspect, p.y - other.y);
      if (dist(was) > 0.02) next = zoom(next, photo, aspect, dist(now) / dist(was), { x: (now.x + other.x) / 2, y: (now.y + other.y) / 2 });
      move(pan(next, photo, aspect, (now.x - was.x) / 2, (now.y - was.y) / 2));
    } else move(pan(next, photo, aspect, now.x - was.x, now.y - was.y));
  };
  const up = (e: PointerEvent) => { fingers.current.delete(e.pointerId); drawing.current = undefined; if (e.pointerType !== 'mouse' && ring.current) ring.current.style.opacity = '0'; };

  // React listens to wheel passively, which would let the page scroll as well.
  const wheel = useRef<(e: WheelEvent) => void>(() => undefined);
  wheel.current = (e) => {
    e.preventDefault();
    if (brush) return e.ctrlKey ? setView(Math.min(6, Math.max(1, view * Math.exp(-e.deltaY * 0.01)))) : look(e.deltaX / f.w, e.deltaY / f.h);
    if (holding) return adjustCoat({ scale: edit.coat!.scale * Math.exp(-e.deltaY * 0.0008) }, 'coat-size');
    move(zoom(g, photo, aspect, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), toFrame(e)));
  };
  useEffect(() => {
    const el = canvas.current!, on = (e: WheelEvent) => wheel.current(e);
    el.addEventListener('wheel', on, { passive: false });
    return () => el.removeEventListener('wheel', on);
  }, []);
  const keys = (e: KeyboardEvent) => {
    const s = e.shiftKey ? 0.05 : 0.01;
    const by = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }[e.key];
    if (brush) { if (by) look(by[0]! * 5, by[1]! * 5); else return; }
    else if (holding) { if (by) nudge(Math.sign(by[0]!), Math.sign(by[1]!), s / 2); else if ('+=-'.includes(e.key)) adjustCoat({ scale: edit.coat!.scale * (e.key === '-' ? 1 / 1.02 : 1.02) }, 'coat-size'); else return; }
    else if (by) move(pan(g, photo, aspect, by[0]!, by[1]!));
    else if (e.key === '+' || e.key === '=') move(zoom(g, photo, aspect, 1.03));
    else if (e.key === '-') move(zoom(g, photo, aspect, 1 / 1.03));
    else return;
    e.preventDefault();
  };

  return (
    <div ref={box} className={css.stage}>
      <canvas ref={canvas} className={picking ? css.picking : brush ? css.painting : undefined} tabIndex={0} role="application" aria-label={brush ? text.backdrop.stage : holding ? text.coat.stage : text.crop.stage}
        onPointerDown={down} onPointerMove={drag} onPointerUp={up} onPointerCancel={up} onKeyDown={keys} onPointerLeave={() => { if (ring.current) ring.current.style.opacity = '0'; }} />
      {brush && <div ref={ring} className={css.ring} style={{ width: radius * 2, height: radius * 2 }} aria-hidden="true" />}
      {holding && size.w > 0 && <CoatHandles coat={edit.coat!} toFrame={toFrame} place={(p) => { const q = sourceToFrame(g, photo, aspect, p); return { x: f.x + q.x * f.w, y: f.y + q.y * f.h }; }} source={(p) => frameToSource(g, photo, aspect, p)} />}
      {guides && edit.head && size.w > 0 && (['crown', 'chin'] as const).map((which) => <HeadLine key={which} which={which} head={edit.head!} frame={f} toFrame={toFrame} />)}
    </div>
  );
}

function HeadLine({ which, head, frame: f, toFrame }: { which: 'crown' | 'chin'; head: Head; frame: Frame; toFrame: (e: PointerEvent) => Point }) {
  const photo = useApp((s) => s.photo)!, preset = useApp((s) => s.preset)!, g = useApp((s) => s.edit.geometry);
  const aspect = aspectOf(preset), at = sourceToFrame(g, photo, aspect, head[which]);
  const grab = useRef(0);
  const moveTo = (y: number) => {
    const other = sourceToFrame(g, photo, aspect, head[which === 'crown' ? 'chin' : 'crown']).y;
    const clamped = which === 'crown' ? Math.min(y, other - 0.05) : Math.max(y, other + 0.05);
    change({ head: { ...head, source: 'manual', [which]: frameToSource(g, photo, aspect, { x: at.x, y: Math.min(1.2, Math.max(-0.2, clamped)) }) } }, which);
  };
  const c = text.crop, auto = head.source === 'auto';
  const label = which === 'chin' ? c.chin : auto ? c.crownAuto : c.crown;
  // Short, so it doesn't cover the hair it has to line up with.
  const shown = which === 'chin' ? c.chin : auto ? c.crownAutoShort : c.crownShort;
  if (at.y < -0.06 || at.y > 1.06) return null;
  return (
    <div className={css.headLine} style={{ top: f.y + at.y * f.h, left: f.x, width: f.w }}>
      <div role="slider" tabIndex={0} aria-orientation="vertical" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((1 - at.y) * 100)}
        className={which === 'crown' ? css.tabUp : css.tabDown}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); grab.current = toFrame(e).y - at.y; }}
        onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) moveTo(toFrame(e).y - grab.current); }}
        onKeyDown={(e) => { const d = { ArrowUp: -0.005, ArrowDown: 0.005 }[e.key]; if (d) { e.preventDefault(); moveTo(at.y + d); } }}>
        <span>{shown}</span>
      </div>
    </div>
  );
}
