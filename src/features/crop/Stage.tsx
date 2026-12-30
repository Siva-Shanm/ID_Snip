import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { aspectOf, change, useApp, type Photo } from '../../app/store';
import { CROWN_BAND } from '../../config/thresholds';
import { angleOf, frameToSource, pan, sourceToFrame, zoom } from '../../engine/geometry/crop';
import { applyTone, neutralise, sharpen } from '../../engine/render/tone';
import { NO_ADJUST, type Adjust, type Head, type Point } from '../../engine/types';
import type { PhotoPreset } from '../../presets/types';
import { text } from '../../ui/text';
import css from './Editor.module.css';

interface Layer { canvas: HTMLCanvasElement; base: ImageData; work: ImageData }
/**
 * The same tone code as the export, run on the small preview copy. While a slider moves it
 * works on a half-size draft to keep up on phones, then redraws at full preview size.
 */
class TonedPreview {
  private full: Layer; private draft: Layer;
  private last?: Adjust; private timer = 0;
  canvas: HTMLCanvasElement;
  constructor(readonly photo: Photo, private redraw: () => void) {
    const layer = (scale: number): Layer => {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(photo.preview.width * scale)); canvas.height = Math.max(1, Math.round(photo.preview.height * scale));
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
      ctx.drawImage(photo.preview, 0, 0, canvas.width, canvas.height);
      return { canvas, base: ctx.getImageData(0, 0, canvas.width, canvas.height), work: ctx.createImageData(canvas.width, canvas.height) };
    };
    this.full = layer(1); this.draft = layer(0.5);
    this.canvas = this.full.canvas;
  }
  private get base() { return this.full.base; }
  private paint({ canvas, base, work }: Layer, a: Adjust) {
    work.data.set(base.data);
    applyTone(work.data, a);
    sharpen(work.data, work.width, work.height, a.sharpen);
    canvas.getContext('2d')!.putImageData(work, 0, 0);
    this.canvas = canvas;
  }
  update(a: Adjust) {
    if (a === this.last) return;
    const first = !this.last;
    this.last = a;
    clearTimeout(this.timer);
    if (first) return this.paint(this.full, a);
    this.paint(this.draft, a);
    this.timer = window.setTimeout(() => { this.paint(this.full, a); this.redraw(); }, 150);
  }
  stop() { clearTimeout(this.timer); }
  colourAt(p: Point): [number, number, number] {
    const { data, width, height } = this.base, sum = [0, 0, 0];
    let n = 0;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const x = Math.round(p.x * width) + dx, y = Math.round(p.y * height) + dy;
      if (x < 0 || y < 0 || x >= width || y >= height) continue;
      for (let c = 0; c < 3; c++) sum[c]! += data[(y * width + x) * 4 + c]!;
      n++;
    }
    return sum.map((v) => v / Math.max(1, n)) as [number, number, number];
  }
}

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

export function Stage({ guides, compare, picking, onPicked }: { guides: boolean; compare: boolean; picking: boolean; onPicked: () => void }) {
  const photo = useApp((s) => s.photo)!, preset = useApp((s) => s.preset)!, edit = useApp((s) => s.edit);
  const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const toned = useRef<TonedPreview | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 }), [, setTick] = useState(0);
  useEffect(() => () => toned.current?.stop(), []);
  const aspect = aspectOf(preset), f = frameIn(size.w, size.h, aspect), g = edit.geometry;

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
      toned.current.update(compare ? NO_ADJUST : edit.adjust);
      const c = canvas.current!, dpr = Math.min(3, devicePixelRatio), ctx = c.getContext('2d')!;
      if (c.width !== Math.round(size.w * dpr) || c.height !== Math.round(size.h * dpr)) { c.width = Math.round(size.w * dpr); c.height = Math.round(size.h * dpr); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#e9ebec'; ctx.fillRect(0, 0, size.w, size.h);
      // Checkerboard shows through transparent photos and empty areas.
      for (let y = 0; y < f.h; y += 10) for (let x = 0; x < f.w; x += 10) {
        ctx.fillStyle = (x + y) % 20 ? '#c4c9cc' : '#fff';
        ctx.fillRect(f.x + x, f.y + y, Math.min(10, f.w - x), Math.min(10, f.h - y));
      }
      const k = f.h / (g.crop.height * photo.height);
      ctx.save();
      ctx.translate(f.x + f.w / 2, f.y + f.h / 2);
      ctx.scale(g.flipX ? -k : k, k);
      ctx.rotate(angleOf(g));
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(toned.current.canvas, -g.crop.cx * photo.width, -g.crop.cy * photo.height, photo.width, photo.height);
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

  const fingers = useRef(new Map<number, Point>());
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
  };
  const drag = (e: PointerEvent) => {
    const all = fingers.current, was = all.get(e.pointerId);
    if (!was) return;
    const now = toFrame(e), other = [...all].find(([id]) => id !== e.pointerId)?.[1];
    all.set(e.pointerId, now);
    let next = useApp.getState().edit.geometry;
    if (other) {
      const dist = (p: Point) => Math.hypot((p.x - other.x) * aspect, p.y - other.y);
      if (dist(was) > 0.02) next = zoom(next, photo, aspect, dist(now) / dist(was), { x: (now.x + other.x) / 2, y: (now.y + other.y) / 2 });
      move(pan(next, photo, aspect, (now.x - was.x) / 2, (now.y - was.y) / 2));
    } else move(pan(next, photo, aspect, now.x - was.x, now.y - was.y));
  };
  const up = (e: PointerEvent) => { fingers.current.delete(e.pointerId); };

  // React listens to wheel passively, which would let the page scroll as well.
  const wheel = useRef<(e: WheelEvent) => void>(() => undefined);
  wheel.current = (e) => { e.preventDefault(); move(zoom(g, photo, aspect, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), toFrame(e))); };
  useEffect(() => {
    const el = canvas.current!, on = (e: WheelEvent) => wheel.current(e);
    el.addEventListener('wheel', on, { passive: false });
    return () => el.removeEventListener('wheel', on);
  }, []);
  const keys = (e: KeyboardEvent) => {
    const s = e.shiftKey ? 0.05 : 0.01;
    const by = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }[e.key];
    if (by) move(pan(g, photo, aspect, by[0]!, by[1]!));
    else if (e.key === '+' || e.key === '=') move(zoom(g, photo, aspect, 1.03));
    else if (e.key === '-') move(zoom(g, photo, aspect, 1 / 1.03));
    else return;
    e.preventDefault();
  };

  return (
    <div ref={box} className={css.stage}>
      <canvas ref={canvas} className={picking ? css.picking : undefined} tabIndex={0} role="application" aria-label={text.crop.stage}
        onPointerDown={down} onPointerMove={drag} onPointerUp={up} onPointerCancel={up} onKeyDown={keys} />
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
