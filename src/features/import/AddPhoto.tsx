import type { ChangeEvent } from 'react';
import { Header } from '../../app/App';
import { useApp } from '../../app/store';
import { Steps } from '../../ui/controls';
import { Figure } from '../../ui/Figure';
import { text } from '../../ui/text';
import { importPhoto } from './importPhoto';

const pick = (e: ChangeEvent<HTMLInputElement>) => {
  const f = e.target.files?.[0];
  e.target.value = ''; // so the same photo can be chosen again
  if (f) void importPhoto(f);
};
const accept = 'image/*,.heic,.heif';

export function AddPhoto() {
  const { preset, loading, task } = useApp(), t = text.add;
  const phone = matchMedia('(pointer: coarse)').matches, job = task === 'id' ? undefined : t[task];
  return (
    <>
      <Header title={job?.title ?? preset?.label ?? t.title} />
      <main className="page">
        <h2>{t.empty}</h2>
        <div className="stack">
          {phone && <label className="primary">{t.take}<input type="file" accept="image/*" capture={task === 'id' ? 'user' : 'environment'} disabled={loading} onChange={pick} /></label>}
          <label className={phone ? 'secondary' : 'primary'}>{t.choose}<input type="file" accept={accept} disabled={loading} onChange={pick} /></label>
          {!phone && <p className="muted small">{t.drop}</p>}
        </div>
        {preset && !job && preset.isOfficialDocument && (
          <section className="need">
            <div><Figure preset={preset} /></div>
            <div><h3>{t.need}</h3><ul className="plain">{[t.wall(preset.background.value.name), ...preset.notes].map((n) => <li key={n}>{n}</li>)}</ul></div>
          </section>
        )}
        <section><h3 style={{ marginBottom: 8 }}>{job ? (task === 'signature' ? t.signHow : t.steps) : t.how}</h3><Steps items={job?.tips ?? t.tips} /></section>
        <p className="muted small">{text.privacy}</p>
      </main>
    </>
  );
}

export function PastePhoto() {
  const loading = useApp((s) => s.loading);
  const fail = (error: string) => useApp.setState({ error });
  // Has to start straight from the tap, or iPhones refuse.
  const paste = async () => {
    if (!navigator.clipboard?.read) return fail(text.paste.unsupported);
    try {
      for (const item of await navigator.clipboard.read()) {
        const type = item.types.find((t) => t.startsWith('image/'));
        if (type) return await importPhoto(await item.getType(type));
      }
      fail(text.paste.empty);
    } catch { fail(text.paste.denied); }
  };
  return (
    <>
      <Header title={text.paste.title} />
      <main className="page">
        <p>{text.paste.help}</p>
        <button className="primary" style={{ minHeight: 88, fontSize: '1.25rem' }} disabled={loading} onClick={() => void paste()}>{text.paste.button}</button>
        <label className="secondary">{text.paste.instead}<input type="file" accept={accept} disabled={loading} onChange={pick} /></label>
        <p className="muted small">{text.privacy}</p>
      </main>
    </>
  );
}
