import { change, useApp } from '../../app/store';
import { CLEAR, type Backdrop } from '../../engine/cutout/mask';
import { Heading, Tool, Tools } from '../../ui/controls';
import { text } from '../../ui/text';
import css from '../crop/Editor.module.css';
import { setColour } from './cutout';

export interface Brush { keep: boolean; size: number; soft: number }
const WHITE = '#FFFFFF', BLUE = '#4A90D9';

export function BackdropPanel({ brush, setBrush, zoom, setZoom }: { brush?: Brush; setBrush: (b?: Brush) => void; zoom: number; setZoom: (z: number) => void }) {
  const preset = useApp((s) => s.preset)!, b = useApp((s) => s.edit.backdrop), cutting = useApp((s) => s.cutting), t = text.backdrop, wanted = preset.background.value;
  const busy = cutting.is === 'working' || cutting.is === 'downloading', custom = preset.country === 'XX';
  const colours = [{ name: t.white, hex: WHITE }, { name: t.blue, hex: BLUE }], own = b && b.colour !== CLEAR && !colours.some((c) => c.hex === b.colour) ? b.colour : undefined;
  const set = (patch: Partial<Backdrop>, key: string) => b && change({ backdrop: { ...b, ...patch } }, key);
  const slider = (label: string, value: number, min: number, onChange: (v: number) => void) => (
    <label className={css.slider}><span>{label}</span><span className={css.value} aria-hidden="true">{value}</span><input type="range" min={min} max={100} value={value} onChange={(e) => onChange(Number(e.target.value))} /></label>
  );
  const swatch = (name: string, value: string | undefined, style: React.CSSProperties, extra?: string) => (
    <button key={name} type="button" className={css.swatch} aria-pressed={b?.colour === value} disabled={busy} onClick={() => { if (!value) setBrush(undefined); void setColour(value); }}><i style={style} className={value === CLEAR ? css.checker : undefined} /><span>{name}{extra && <><br /><span className="muted">{extra}</span></>}</span></button>
  );
  if (brush && b) return (
    <div className="stack">
      <Heading title={t.touch} how={t.touchHow} />
      <Tools>
        <Tool icon="plus" label={t.keep} aria-pressed={brush.keep} onClick={() => setBrush({ ...brush, keep: true })} />
        <Tool icon="minus" label={t.erase} aria-pressed={!brush.keep} onClick={() => setBrush({ ...brush, keep: false })} />
        <Tool icon="crop" label={zoom > 1 ? t.whole : t.closer} onClick={() => setZoom(zoom > 1 ? 1 : 3)} />
        <Tool icon="reset" label={t.clearTouch} disabled={!b.strokes.length} onClick={() => set({ strokes: [] }, `strokes${Date.now()}`)} />
      </Tools>
      {slider(t.size, brush.size, 1, (size) => setBrush({ ...brush, size }))}
      {slider(t.softness, brush.soft, 0, (soft) => setBrush({ ...brush, soft }))}
      <button className="primary" onClick={() => { setBrush(undefined); setZoom(1); }}>{t.done}</button>
    </div>
  );
  return (
    <div className="stack">
      <Heading title={t.title} how={custom ? t.how : t.wants(preset.label, wanted.name)} />
      {preset.isOfficialDocument && <p className="notice"><strong>{t.warnTitle}</strong> {t.warn}</p>}
      <div className={css.swatches} role="group" aria-label={t.title}>
        {swatch(t.original, undefined, { background: 'linear-gradient(135deg, transparent 47%, var(--ink) 47% 53%, transparent 53%)' })}
        {colours.map((c) => swatch(c.name, c.hex, { background: c.hex }, !custom && c.hex.toUpperCase() === wanted.hex.toUpperCase() ? t.asked : undefined))}
        <label className={css.swatch} data-on={own ? '' : undefined}><i style={{ background: own ?? '#d8cfc0' }} /><span>{t.other}</span><input type="color" value={(own ?? BLUE).toLowerCase()} disabled={busy} onChange={(e) => void setColour(e.target.value)} /></label>
        {swatch(t.clear, CLEAR, {})}
      </div>
      {b && <>
        <button className="secondary" onClick={() => setBrush({ keep: false, size: 25, soft: 40 })}>{t.touch}</button>
        <section>
          <h3>{t.edges}</h3>
          {slider(t.shift, b.shift, -100, (shift) => set({ shift }, 'shift'))}
          {slider(t.feather, b.feather, 0, (feather) => set({ feather }, 'feather'))}
        </section>
      </>}
    </div>
  );
}
