import { useCallback, useEffect, useState } from 'react';
import { APP_VERSION, SHORTCUT_URL, SOURCE_URL } from '../config/app';
import { formatBytes, type Unit } from '../engine/geometry/units';
import { clearStored, DEFAULT_SETTINGS } from '../storage/db';
import { deletePacks, downloadPack, isPackReady, PACK_IDS, packBytes, type PackId } from '../storage/packs';
import { Steps } from '../ui/controls';
import { text } from '../ui/text';
import { Header } from './App';
import { updateSettings } from './Home';
import { InstallGuide } from './InstallGuide';
import { isCoreReady, isIos } from './pwa';
import { useApp } from './store';

type Part = 'core' | PackId;

function Offline({ version }: { version: number }) {
  const t = text.offline;
  const [ready, setReady] = useState<Partial<Record<Part, boolean>>>({});
  const [busy, setBusy] = useState<{ id: PackId; share: number }>(), [error, setError] = useState('');
  const check = useCallback(async () => {
    const parts: Part[] = ['core', ...PACK_IDS];
    const found = await Promise.all(parts.map((p) => (p === 'core' ? isCoreReady() : isPackReady(p)).catch(() => false)));
    setReady(Object.fromEntries(parts.map((p, i) => [p, found[i]])));
  }, []);
  useEffect(() => { void check(); }, [check, version]);
  const setup = async () => {
    setError('');
    try {
      // Firefox shows a permission prompt here. Don't make the download wait for the answer.
      void navigator.storage?.persist?.().catch(() => false);
      for (const id of PACK_IDS) await downloadPack(id, (share) => setBusy({ id, share }));
    } catch (e) { setError((e as Error).name === 'QuotaExceededError' ? t.full : t.failed); }
    setBusy(undefined);
    await check();
  };
  if (!('serviceWorker' in navigator)) return <section><h2>{t.title}</h2><p>{t.noWorker}</p></section>;
  const all = ready.core && PACK_IDS.every((id) => ready[id]);
  const line = (name: string, p: Part, size?: string) => <li key={p}>{name}{size && ` (${size})`}: {busy?.id === p ? `${Math.round(busy.share * 100)}%` : ready[p] ? t.saved : t.missing}</li>;
  return (
    <section className="stack">
      <h2>{t.title}</h2>
      <p role="status">{all ? t.ready : t.notReady}</p>
      <ul style={{ paddingLeft: 20 }}>{line(t.core, 'core')}{PACK_IDS.map((id) => line(t.packs[id], id, formatBytes(packBytes(id))))}</ul>
      {!all && <p className="muted small">{t.how(formatBytes(PACK_IDS.reduce((n, id) => n + packBytes(id), 0)))}</p>}
      {error && <p className="notice" role="alert">{error}</p>}
      {!all && <button className="secondary" disabled={!!busy} onClick={() => void setup()}>{t.setup}</button>}
    </section>
  );
}

export function SettingsPage() {
  const units = useApp((s) => s.settings.units);
  const [cleared, setCleared] = useState(0), [copied, setCopied] = useState(false);
  const address = `${location.origin}/import?source=shortcut`;
  const s = text.shortcut, a = text.about;
  const clear = async () => {
    await Promise.all([clearStored(), deletePacks()]).catch(() => undefined);
    useApp.setState({ settings: DEFAULT_SETTINGS });
    setCleared((n) => n + 1);
  };
  return (
    <>
      <Header title={text.settings} />
      <main className="page" style={{ gap: 32 }}>
        <Offline version={cleared} />
        <InstallGuide />
        <details open={isIos()}>
          <summary><strong>{s.title}</strong></summary>
          <div className="stack" style={{ paddingTop: 12 }}>
            <p>{s.intro}</p>
            {SHORTCUT_URL ? <a className="secondary" href={SHORTCUT_URL}>{s.get}</a>
              : <><Steps items={s.steps} /><div className="row"><code style={{ overflowWrap: 'anywhere' }}>{address}</code><button className="secondary" onClick={() => void navigator.clipboard?.writeText(address).then(() => setCopied(true), () => undefined)}>{copied ? s.copied : s.copy}</button></div><p className="muted small">{s.wording}</p></>}
            <p>{s.use}</p><p className="muted small">{s.note}</p>
          </div>
        </details>
        <section className="stack">
          <h2>{text.prefs.title}</h2>
          <label className="field">{text.prefs.units}<select value={units} onChange={(e) => updateSettings({ units: e.target.value as Unit })}>{['mm', 'cm', 'in', 'px'].map((u) => <option key={u}>{u}</option>)}</select></label>
          <div><button className="secondary" onClick={() => void clear()}>{text.prefs.clear}</button><p className="muted small" role="status">{cleared ? text.prefs.cleared : text.prefs.clearHint}</p></div>
        </section>
        <section className="stack">
          <h2>{a.title}</h2>
          <p>{a.body}</p><p>{text.privacy} {a.reports}</p>
          <p className="row"><a href={SOURCE_URL} target="_blank" rel="noopener noreferrer">{a.code}</a><a href={`${SOURCE_URL}/blob/HEAD/THIRD_PARTY_NOTICES.md`} target="_blank" rel="noopener noreferrer">{a.licences}</a><span className="muted">{a.version} {APP_VERSION}</span></p>
        </section>
      </main>
    </>
  );
}
