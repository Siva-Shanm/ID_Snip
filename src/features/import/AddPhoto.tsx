import type { ChangeEvent } from 'react';
import { Header } from '../../app/App';
import { useApp } from '../../app/store';
import { text } from '../../ui/text';
import { importPhoto } from './importPhoto';

const pick = (e: ChangeEvent<HTMLInputElement>) => {
  const f = e.target.files?.[0];
  e.target.value = ''; // so the same photo can be chosen again
  if (f) void importPhoto(f);
};
const accept = 'image/*,.heic,.heif';

export function AddPhoto() {
  const { preset, loading } = useApp();
  const phone = matchMedia('(pointer: coarse)').matches;
  return (
    <>
      <Header title={preset?.label ?? text.add.title} />
      <main className="page">
        <h2>{text.add.empty}</h2>
        <div className="stack">
          {phone && <label className="primary">{text.add.take}<input type="file" accept="image/*" capture="user" disabled={loading} onChange={pick} /></label>}
          <label className={phone ? 'secondary' : 'primary'}>{text.add.choose}<input type="file" accept={accept} disabled={loading} onChange={pick} /></label>
          {!phone && <p className="muted small">{text.add.drop}</p>}
        </div>
        <ul className="stack" style={{ paddingLeft: 20 }}>{text.add.tips.map((t) => <li key={t}>{t}</li>)}</ul>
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
        <button className="primary" style={{ minHeight: 88, fontSize: '1.25rem' }} disabled={loading} onClick={() => void paste()}>{text.paste.button}</button>
        <label className="secondary">{text.paste.instead}<input type="file" accept={accept} disabled={loading} onChange={pick} /></label>
        <p className="muted small">{text.privacy}</p>
      </main>
    </>
  );
}
