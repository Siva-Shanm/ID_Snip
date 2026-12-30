import { printSize } from '../presets/presets';
import type { PhotoPreset } from '../presets/types';

/** The photo to scale, in millimetres: how much of it the head fills, and the background colour. */
export function Figure({ preset: p }: { preset: PhotoPreset }) {
  const { width: w, height: h } = printSize(p), white = p.background.value.hex.toUpperCase() === '#FFFFFF';
  const top = p.topMarginRatio * h, head = p.headHeightRatio.value.target * h, chin = top + head, c = w / 2, r = head * 0.35, line = w / 80;
  // One flat shape, like a sign: head, neck and shoulders. Crown and chin land exactly on the dashed lines.
  const face = `M${c} ${top} C${c + r * 0.95} ${top} ${c + r * 1.08} ${top + head * 0.32} ${c + r} ${top + head * 0.52} C${c + r * 0.92} ${top + head * 0.78} ${c + r * 0.5} ${chin} ${c} ${chin} C${c - r * 0.5} ${chin} ${c - r * 0.92} ${top + head * 0.78} ${c - r} ${top + head * 0.52} C${c - r * 1.08} ${top + head * 0.32} ${c - r * 0.95} ${top} ${c} ${top}Z`;
  const body = `M${c - r * 0.55} ${chin - head * 0.2} V${chin - head * 0.02} C${c - r * 0.55} ${chin + head * 0.08} ${c - r * 1.6} ${chin + head * 0.08} ${c - r * 2} ${chin + head * 0.3} V${h + 1} H${c + r * 2} V${chin + head * 0.3} C${c + r * 1.6} ${chin + head * 0.08} ${c + r * 0.55} ${chin + head * 0.08} ${c + r * 0.55} ${chin - head * 0.02} V${chin - head * 0.2}Z`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} aria-hidden="true" style={{ display: 'block', width: '100%', overflow: 'hidden', background: p.background.value.hex, outline: '1px solid var(--ink)', outlineOffset: -1 }}>
      <path d={body} fill={white ? '#aab1b5' : '#dfe9f4'} />
      <path d={face} fill={white ? '#c9ced1' : '#fff'} />
      <g stroke="#1b1d1f" strokeWidth={line * 0.7} strokeDasharray={`${line * 2.5} ${line * 2.5}`}><path d={`M0 ${top}H${w}`} /><path d={`M0 ${chin}H${w}`} /></g>
    </svg>
  );
}
