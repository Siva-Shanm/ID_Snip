import { useEffect, useState } from 'react';
import { Header } from '../../app/App';
import { engine } from '../../app/engine';
import { useApp } from '../../app/store';
import { MAX_SHEET_PIXELS } from '../../config/thresholds';
import { cutLines, layoutSheet, RULER_MM, rulerLines, type Sheet } from '../../engine/print/layout';
import type { Size } from '../../engine/types';
import { printSize } from '../../presets/presets';
import { Choice, Heading, Steps } from '../../ui/controls';
import { Icon } from '../../ui/icons';
import { text } from '../../ui/text';
import { useRows } from '../checks/rows';
import { idOf, returnTo } from '../crop/Editor';
import css from '../crop/Editor.module.css';
import { SaveButtons } from '../export/SaveButtons';
import { useMade } from '../export/useMade';

type Paper = 'photo' | 'a4' | 'custom';
const PAPERS: Record<Exclude<Paper, 'custom'>, Size & { margin: number }> = { photo: { width: 101.6, height: 152.4, margin: 3 }, a4: { width: 210, height: 297, margin: 5 } };
const GAP = 2;
const round = (v: number) => +v.toFixed(1);

export function PrintSheet() {
  const { photo, preset, edit } = useApp(), t = text.print;
  const [paper, setPaper] = useState<Paper>('photo'), [own, setOwn] = useState({ width: '127', height: '178' });
  const [copies, setCopies] = useState<number>(), [lines, setLines] = useState(true), [format, setFormat] = useState<'pdf' | 'jpg'>('pdf'), [dpi, setDpi] = useState(300);
  const [space, setSpace] = useState<{ margin?: number; gap: number }>({ gap: GAP }), [thumb, setThumb] = useState('');
  const size = paper === 'custom' ? { width: Number(own.width), height: Number(own.height) } : PAPERS[paper], margin = space.margin ?? (paper === 'custom' ? 4 : PAPERS[paper].margin);
  const mm = preset ? printSize(preset) : { width: 1, height: 1 };
  const sane = size.width >= 20 && size.height >= 20 && size.width <= 600 && size.height <= 600;
  const sheet = layoutSheet({ paper: sane ? size : { width: 20, height: 20 }, photo: mm, margin, gap: space.gap, copies, ruler: paper === 'a4' });
  const pixels = (d: number) => (size.width / 25.4) * d * (size.height / 25.4) * d, tooFine = pixels(600) > MAX_SHEET_PIXELS, used = tooFine ? 300 : dpi;
  const count = sheet.places.length, ok = !!photo && !!preset && sane && count > 0 && (format === 'pdf' || pixels(used) <= MAX_SHEET_PIXELS);

  useEffect(() => {
    if (!photo || !preset) return;
    let url = '', live = true;
    const h = 420;
    void engine().exportPhoto({ state: edit, out: { width: Math.round((h * mm.width) / mm.height), height: h }, dpi: 300, format: 'jpg', background: preset.background.value.hex, limits: {} })
      .then((r) => { if (live) setThumb((url = URL.createObjectURL(new Blob([r.bytes], { type: 'image/jpeg' })))); }, () => undefined);
    return () => { live = false; URL.revokeObjectURL(url); };
  }, [photo, preset, edit, mm.width, mm.height]);
  const made = useMade(ok ? JSON.stringify([idOf(edit), sheet, lines, format, used]) : undefined,
    () => engine().printSheet({ state: edit, photo: mm, sheet, lines, format, dpi: used, background: preset!.background.value.hex, note: t.rulerNote }),
    () => `idsnip-sheet-${preset!.country === 'XX' ? 'custom' : preset!.id}-${paper === 'photo' ? '4x6' : paper === 'a4' ? 'a4' : `${size.width}x${size.height}`}`, 300);
  const checked = useRows({ is: 'idle' }, 'jpg', () => undefined);
  if (!photo || !preset) return null;
  const number = (value: number, set: (v: number) => void) => ({ type: 'number', inputMode: 'decimal' as const, min: 0, max: 50, step: 'any', value, onChange: (e: { target: { value: string } }) => set(Math.min(50, Math.max(0, Number(e.target.value)))) });
  return (
    <div className={`${css.editor} ${css.plain}`}>
      <Header title={t.title} />
      <div className={css.result}>{sane && <div className={css.sheet}><Preview sheet={sheet} photo={mm} image={thumb} lines={lines} label={t.alt(count, paper === 'custom' ? `${size.width} × ${size.height} mm` : t.papers[paper])} /></div>}</div>
      <div className={css.panel}>
        <div className="stack">
          <Heading title={t.heading} how={t.each(round(mm.width), round(mm.height))} />
          {preset.printMm && <p className="muted small">{t.assumed}</p>}
          <label className="field">{t.paper}<select value={paper} onChange={(e) => { setPaper(e.target.value as Paper); setCopies(undefined); setSpace({ gap: space.gap }); }}>{(Object.keys(t.papers) as Paper[]).map((p) => <option key={p} value={p}>{t.papers[p]}</option>)}</select></label>
          {paper === 'custom' && <div className={css.two}>{(['width', 'height'] as const).map((k) => <label key={k} className="field">{t[k]}<input type="number" inputMode="decimal" min={20} max={600} step="any" value={own[k]} onChange={(e) => setOwn({ ...own, [k]: e.target.value })} /></label>)}</div>}
          {count === 0 ? <p className="notice" role="status">{t.none}</p> : (
            <div className={css.count} role="group" aria-label={t.copies}>
              <span><strong>{t.copies}</strong><br /><span className="muted small">{t.fits(sheet.max)}</span></span>
              <button className="icon secondary" aria-label={t.fewer} disabled={count <= 1} onClick={() => setCopies(count - 1)}><Icon name="minus" /></button>
              <output aria-live="polite">{count}</output>
              <button className="icon secondary" aria-label={t.more} disabled={count >= sheet.max} onClick={() => setCopies(count + 1)}><Icon name="plus" /></button>
            </div>
          )}
          <label className="tick"><input type="checkbox" checked={lines} onChange={(e) => setLines(e.target.checked)} />{t.lines}</label>
          <Choice legend={t.file} name="sheet" value={format} onChange={setFormat} options={[{ value: 'pdf', label: t.pdf }, { value: 'jpg', label: t.jpg }]} />
          {format === 'jpg' && !tooFine && <label className="field">{t.dpi}<select value={dpi} onChange={(e) => setDpi(Number(e.target.value))}>{[300, 600].map((d) => <option key={d} value={d}>{t.dpiOption(d)}</option>)}</select></label>}
          <details><summary>{t.spacing}</summary><div className={css.two} style={{ paddingTop: 8 }}><label className="field">{t.margin}<input {...number(margin, (v) => setSpace({ ...space, margin: v }))} /></label><label className="field">{t.gap}<input {...number(space.gap, (gap) => setSpace({ ...space, gap }))} /></label></div></details>
          {made.is === 'failed' && <p className="notice">{text.errors.exportFailed}</p>}
          <section><h3 style={{ marginBottom: 8 }}>{t.how}</h3><Steps items={t.steps[format]} />{sheet.ruler && <p className="small" style={{ marginTop: 8 }}>{t.ruler}</p>}</section>
          <div className={css.bottom}>{checked.off.length > 0 && <div className="alert" role="status" style={{ marginBottom: 12 }}><strong>{text.checks.offCount(checked.off.length, preset.label)}</strong> {checked.off.map((r) => r.name.toLowerCase()).join(', ')}.</div>}<SaveButtons made={made} wait={checked.busy} problems={{ title: text.checks.offCount(checked.off.length, preset.label), list: checked.off, fix: { label: t.goFix, run: () => { returnTo('check'); history.back(); } } }} /></div>
        </div>
      </div>
    </div>
  );
}

/** Drawn from the same numbers as the file, in millimetres. */
function Preview({ sheet, photo, image, lines, label }: { sheet: Sheet; photo: Size; image: string; lines: boolean; label: string }) {
  const { width: w, height: h } = sheet.page;
  return (
    <svg viewBox={`-2 -2 ${w + 4} ${h + 4}`} role="img" aria-label={label}>
      <rect width={w} height={h} fill="#fff" />
      {image && sheet.places.map((p, i) => <image key={i} href={image} x={p.x} y={p.y} width={photo.width} height={photo.height} preserveAspectRatio="none" />)}
      {lines && cutLines(sheet, photo).map((l, i) => <line key={i} {...l} stroke="#8c8c8c" strokeWidth={0.3} />)}
      {rulerLines(sheet).map((l, i) => <line key={i} {...l} stroke="#1b1d1f" strokeWidth={0.2} />)}
      {sheet.ruler && <text x={sheet.ruler.x + RULER_MM + 2} y={sheet.ruler.y} fontSize={2.6} fontFamily="sans-serif">{text.print.rulerNote}</text>}
    </svg>
  );
}
