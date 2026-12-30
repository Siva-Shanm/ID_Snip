import { useApp } from '../../app/store';
import { COATS } from '../../engine/coat/coats';
import { angleOf } from '../../engine/geometry/crop';
import { packBytes } from '../../storage/packs';
import { Heading, Tool, Tools } from '../../ui/controls';
import { text } from '../../ui/text';
import css from '../crop/Editor.module.css';
import { adjustCoat, agreeCoat, cancelCoat, coatReady, doubtOf, dropCoat, resetCoat, retryCoat, wearCoat } from './coat';

export const CoatWarning = () => <p className="alert"><strong>{text.coat.warnTitle}</strong> {text.coat.warn}</p>;

export function CoatPanel() {
  const preset = useApp((s) => s.preset)!, g = useApp((s) => s.edit.geometry), coat = useApp((s) => s.edit.coat), backdrop = useApp((s) => s.edit.backdrop), agreed = useApp((s) => s.coatAgreed), t = text.coat;
  const busy = useApp((s) => [s.cutting.is, s.coating.is].some((is) => is === 'working' || is === 'downloading')), doubt = useApp((s) => (s.edit.coat ? doubtOf(s) : undefined)), usual = useApp((s) => s.parts?.neck.width), ready = useApp(coatReady);
  if (preset.isOfficialDocument && !agreed && !coat) return (
    <div className="stack">
      <Heading title={t.title} />
      <CoatWarning />
      <button className="secondary" onClick={() => useApp.setState({ coatAgreed: true })}>{t.show}</button>
    </div>
  );
  const slider = (label: string, value: number, unit: string, min: number, max: number, step: number, onChange: (v: number) => void) => (
    <label className={css.slider}><span>{label}</span><span className={css.value} aria-hidden="true">{value}{unit}</span><input type="range" min={min} max={max} step={step} value={value} aria-valuetext={`${value}${unit}`} onChange={(e) => onChange(Number(e.target.value))} /></label>
  );
  const flip = g.flipX ? -1 : 1, turned = (angleOf(g) * 180) / Math.PI, round = (v: number) => Math.round(v * 2) / 2 || 0;
  const tilt = coat && round((((coat.rotation + turned) * flip + 540) % 360) - 180);
  return (
    <div className="stack">
      <Heading title={t.title} how={coat ? t.move : t.how} />
      {preset.isOfficialDocument && <CoatWarning />}
      <div className={css.swatches} role="group" aria-label={t.title}>
        <button type="button" className={css.swatch} aria-pressed={!coat} disabled={busy} onClick={dropCoat}><i style={{ background: 'linear-gradient(135deg, transparent 47%, var(--ink) 47% 53%, transparent 53%)' }} /><span>{t.none}</span></button>
        {COATS.map((c) => (
          <button key={c.id} type="button" className={css.swatch} aria-pressed={coat?.id === c.id} disabled={busy} onClick={() => void wearCoat(c.id)}><img className={css.coat} src={`/coats/${c.id}.webp`} alt="" width="72" height="72" /><span>{t.names[c.cut]}<br /><span className="muted">{t.colours[c.colour]}</span></span></button>
        ))}
      </div>
      {!backdrop && <p className="muted small">{t.needsBackdrop(preset.background.value.name === 'Any' ? 'white' : preset.background.value.name.toLowerCase())}</p>}
      {coat && ready && <>
        {doubt && <p className="notice" role="status">{t.doubt[doubt]}</p>}
        <section>
          <h3>{t.fit}</h3>
          {usual && slider(t.size, Math.round((coat.scale / usual) * 100), '%', 50, 200, 1, (v) => adjustCoat({ scale: (usual * v) / 100 }, 'coat-size'))}
          {slider(t.width, Math.round(coat.widthScale * 100), '%', 70, 140, 1, (v) => adjustCoat({ widthScale: v / 100 }, 'coat-width'))}
          {slider(t.tilt, tilt!, '°', -20, 20, 0.5, (v) => adjustCoat({ rotation: coat.rotation + (v - tilt!) * flip }, 'coat-tilt'))}
        </section>
        <Tools>
          {([['left', 'back', -1, 0], ['right', 'forward', 1, 0], ['up', 'up', 0, -1], ['down', 'down', 0, 1]] as const).map(([way, icon, x, y]) => <Tool key={way} icon={icon} label={t.nudge[way]} long={t.nudgeLong[way]} onClick={() => nudge(x, y)} />)}
          <Tool icon="auto" label={t.auto} long={t.autoLong} onClick={resetCoat} />
        </Tools>
      </>}
    </div>
  );
}
/** One step in the finished photo, whichever way the original lies. */
export function nudge(x: number, y: number, step = 0.005) {
  const { edit: { geometry: g, coat }, photo } = useApp.getState();
  if (!coat || !photo) return;
  const a = -angleOf(g), d = step * g.crop.height * photo.height, fx = x * (g.flipX ? -1 : 1);
  adjustCoat({ x: coat.x + ((Math.cos(a) * fx - Math.sin(a) * y) * d) / photo.width, y: coat.y + ((Math.sin(a) * fx + Math.cos(a) * y) * d) / photo.height }, 'coat-move');
}

/** What the coat is waiting for. On every tab, like the cutout's. */
export function CoatStatus() {
  const s = useApp((s) => s.coating), t = text.coat;
  if (s.is === 'idle') return null;
  if (s.is === 'ask') return <div className="stack"><p>{t.asking(`${Math.round((s.bytes || packBytes('coat')) / 1e6)} MB`)}</p><div className="row"><button className="primary" onClick={agreeCoat}>{text.face.get}</button><button className="secondary" onClick={cancelCoat}>{text.cancel}</button></div></div>;
  if (s.is === 'failed') return <p className="notice">{t.failed} <button className="link" onClick={retryCoat}>{text.retry}</button></p>;
  if (s.is === 'head') return <p className="notice">{t.noHead}</p>;
  return (
    <div className="row">
      {s.is === 'downloading' ? <div style={{ flex: 1 }}><p>{t.downloading(Math.round(s.share * 100))}</p><progress value={s.share} aria-hidden="true" /></div> : <p style={{ flex: 1 }}>{t.working}</p>}
      <button className="secondary" onClick={cancelCoat}>{text.cancel}</button>
    </div>
  );
}
