import { useState, type CSSProperties } from 'react';
import { formatBytes, formatMin, maxKb, minKb, toMm, toPx, type Unit } from '../engine/geometry/units';
import { customPreset, PRESETS, printSize, type CustomSize } from '../presets/presets';
import type { PhotoPreset, Sourced } from '../presets/types';
import { saveSettings, type Settings } from '../storage/db';
import { Figure } from '../ui/Figure';
import { Icon, type IconName } from '../ui/icons';
import { text } from '../ui/text';
import { Header, homeTitle } from './App';
import css from './Home.module.css';
import { choosePreset, chooseTask, go, removePhoto, useApp } from './store';

export function updateSettings(patch: Partial<Settings>) {
  const settings = { ...useApp.getState().settings, ...patch };
  useApp.setState({ settings });
  void saveSettings(settings).catch(() => undefined); // private windows may refuse storage
}

const px = (p: PhotoPreset) => `${p.outputPx.value.width} × ${p.outputPx.value.height} px`;
const mm = (s: { width: number; height: number }) => `${+s.width.toFixed(1)} × ${+s.height.toFixed(1)} mm`;
const summary = (p: PhotoPreset) => [p.physicalMm ? mm(p.physicalMm.value) : px(p), p.maxBytes && `${text.home.upTo} ${formatBytes(p.maxBytes.value)}`,
  p.country !== 'XX' && text.home.background(p.background.value.name)].filter(Boolean).join(', ');

export function PresetDetails({ preset: p }: { preset: PhotoPreset }) {
  const row = <T,>(name: string, f: Sourced<T> | undefined, show: (v: T) => string) => f && (
    <div key={name}>
      <dt>{name}</dt>
      <dd>{show(f.value)}<br />
        <span className="muted small">{text.confidence[f.confidence](f.checkedOn)}{f.sourceUrl && <>. <a href={f.sourceUrl} target="_blank" rel="noopener noreferrer" aria-label={`${text.source}: ${name}`}>{text.source}</a></>}</span>
      </dd>
    </div>
  );
  const f = text.field;
  return (
    <dl className={css.facts}>
      {row(f.size, p.physicalMm, mm)}
      {row(f.print, p.printMm, mm)}
      {row(f.px, p.outputPx, () => px(p))}
      {row(f.minPx, p.minPx, (v) => `${v.width} × ${v.height} px`)}
      {row(f.background, p.background, (v) => v.name)}
      {row(f.formats, p.formats, (v) => v.join(', ').toUpperCase())}
      {row(f.max, p.maxBytes, formatBytes)}
      {row(f.min, p.minBytes, formatMin)}
      {row(f.head, p.headHeightRatio, (v) => `${v.min * 100}–${v.max * 100}%`)}
    </dl>
  );
}

const Job = ({ icon, title, hint, onClick }: { icon: IconName; title: string; hint: string; onClick: () => void }) => (
  <li><button className={css.job} onClick={onClick}><Icon name={icon} /><span><strong>{title}</strong><br /><span className="muted small">{hint}</span></span></button></li>
);

export function Home() {
  const { photo, settings, notices } = useApp(), t = text.home;
  const custom = settings.customSizes.map(customPreset);
  return (
    <>
      <Header title={homeTitle}><button className="icon" aria-label={text.settings} onClick={() => go('settings')}><Icon name="settings" /></button></Header>
      <main className={`page ${css.home}`}>
        {photo && notices.map((n) => <p key={n} className="notice">{n}</p>)}
        <div>
          <h2 className={css.title}>{photo ? t.gotPhoto : t.title}</h2>
          <p className="muted">{photo ? t.hintPhoto : t.hint}</p>
          {photo && <button className="link" onClick={removePhoto}>{t.other}</button>}
        </div>
        <section className={css.sizes}>
          <div className={css.strip}>
            {PRESETS.map((p) => (
              <button key={p.id} className={css.photo} style={{ '--w': printSize(p).width } as CSSProperties} onClick={() => choosePreset(p)}>
                <Figure preset={p} />
                <span className={css.label}><strong>{p.label}</strong><span className="muted small">{p.physicalMm ? mm(p.physicalMm.value) : px(p)}</span></span>
              </button>
            ))}
          </div>
        </section>
        <ul className={css.jobs}>
          {custom.map((p) => (
            <li key={p.id} className={css.mine}>
              <button className={css.job} onClick={() => choosePreset(p)}><Icon name="crop" /><span><strong>{p.label}</strong><br /><span className="muted small">{summary(p)}</span></span></button>
              <button className="link small" aria-label={`${t.remove} ${p.label}`} onClick={() => updateSettings({ customSizes: settings.customSizes.filter((c) => c.id !== p.id) })}>{t.remove}</button>
            </li>
          ))}
          <Job icon="plus" title={t.custom} hint={t.customHint} onClick={() => go('custom')} />
        </ul>
        <section>
          <h3 className={css.more}>{t.more}</h3>
          <ul className={css.jobs}>
            <Job icon="compress" title={t.compress} hint={t.compressHint} onClick={() => chooseTask('compress')} />
            <Job icon="clean" title={t.signature} hint={t.signatureHint} onClick={() => chooseTask('signature')} />
          </ul>
        </section>
        <section className="small">
          <h3>{t.rules}</h3>
          {PRESETS.map((p) => <details key={p.id} className={css.rules}><summary>{t.rulesFor(p.label)}</summary><PresetDetails preset={p} /></details>)}
        </section>
        <p className="muted small">{text.privacy}</p>
      </main>
    </>
  );
}

export function CustomSizeForm() {
  const { settings } = useApp();
  const t = text.custom;
  const [unit, setUnit] = useState<Unit>(settings.units);
  const [v, setV] = useState({ width: '', height: '', dpi: '300', max: '', min: '', name: '' });
  const field = (k: keyof typeof v) => ({ value: v[k], onChange: (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value }) });
  const [w, h, dpi] = [Number(v.width), Number(v.height), Number(v.dpi)];
  const out = { width: toPx(w, unit, dpi), height: toPx(h, unit, dpi) };
  const filled = v.width !== '' && v.height !== '';
  const sizeOk = [out.width, out.height].every((n) => n >= 16 && n <= 5000) && out.width * out.height <= 16_000_000;
  const [max, min] = [v.max, v.min].map((x) => (Number(x) > 0 ? Number(x) : undefined));
  const maxBytes = max && maxKb(max), minBytes = min && minKb(min);
  const limitsOk = !maxBytes || !minBytes || minBytes < maxBytes;
  const use = () => {
    const size: CustomSize = {
      id: `custom-${Date.now()}`, label: v.name.trim() || `${v.width} × ${v.height} ${unit}`, ...out, dpi, maxBytes, minBytes,
      mm: unit === 'px' ? undefined : { width: toMm(w, unit), height: toMm(h, unit) },
    };
    updateSettings({ customSizes: [...settings.customSizes, size] });
    choosePreset(customPreset(size));
  };
  return (
    <>
      <Header title={t.title} />
      <main className="page">
        <p>{t.intro}</p>
        <form className="stack" onSubmit={(e) => { e.preventDefault(); if (filled && sizeOk && limitsOk) use(); }}>
          <div className={css.three}>
            <label className="field">{t.width}<input type="number" inputMode="decimal" min="0" step="any" required {...field('width')} /></label>
            <label className="field">{t.height}<input type="number" inputMode="decimal" min="0" step="any" required {...field('height')} /></label>
            <label className="field">{t.unit}<select value={unit} onChange={(e) => setUnit(e.target.value as Unit)}>{(['mm', 'cm', 'in', 'px'] as const).map((u) => <option key={u}>{u}</option>)}</select></label>
          </div>
          <div className={css.three}>
            <label className="field">{t.dpi}<select {...field('dpi')}><option>300</option><option>600</option></select></label>
            <label className="field">{t.max}<input type="number" inputMode="decimal" min="1" step="any" placeholder={t.optional} {...field('max')} /></label>
            <label className="field">{t.min}<input type="number" inputMode="decimal" min="1" step="any" placeholder={t.optional} {...field('min')} /></label>
          </div>
          <p className="muted small">{t.dpiHint}</p>
          <label className="field">{t.name}<input type="text" maxLength={40} placeholder={t.namePlaceholder} {...field('name')} /></label>
          <p role="status" className={filled && !(sizeOk && limitsOk) ? 'warning' : 'muted'}>{filled && (!sizeOk ? t.bad : !limitsOk ? t.badLimits : t.result(out.width, out.height))}</p>
          <button className="primary" disabled={!filled || !sizeOk || !limitsOk}>{t.use}</button>
        </form>
      </main>
    </>
  );
}
