import { useRef, type PointerEvent } from 'react';
import { useApp } from '../../app/store';
import { gripAt } from '../../engine/coat/wear';
import type { Coat, Point } from '../../engine/types';
import css from '../crop/Editor.module.css';
import { adjustCoat } from './coat';

/** Drag a dot away from the neck to resize, around it to tilt. The sliders do the same for keyboards and screen readers. */
export function CoatHandles({ coat, toFrame, place, source }: { coat: Coat; toFrame: (e: PointerEvent) => Point; place: (p: Point) => Point; source: (p: Point) => Point }) {
  const photo = useApp((s) => s.photo)!, from = useRef<{ coat: Coat; p: Point } | undefined>(undefined);
  const arm = (c: Coat, p: Point) => ({ x: (p.x - c.x) * photo.width, y: (p.y - c.y) * photo.height });
  return ([-1, 1] as const).map((side) => {
    const at = place(gripAt(coat, photo, side));
    return (
      <div key={side} className={css.handle} style={{ left: at.x, top: at.y }} aria-hidden="true" data-side={side}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); from.current = { coat, p: source(toFrame(e)) }; }}
        onPointerUp={() => { from.current = undefined; }} onPointerCancel={() => { from.current = undefined; }}
        onPointerMove={(e) => {
          const f = from.current;
          if (!f) return;
          const a = arm(f.coat, f.p), b = arm(f.coat, source(toFrame(e))), far = Math.hypot(a.x, a.y);
          if (far < 1) return;
          const k = Math.min(3, Math.max(0.3, Math.hypot(b.x, b.y) / far)), turned = ((Math.atan2(b.y, b.x) - Math.atan2(a.y, a.x)) * 180) / Math.PI;
          adjustCoat({ scale: f.coat.scale * k, rotation: f.coat.rotation + (((turned + 540) % 360) - 180) }, 'coat-grip');
        }} />
    );
  });
}
