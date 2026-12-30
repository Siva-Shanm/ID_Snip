import { useEffect, useRef, type DragEvent, type ReactNode } from 'react';
import { AddPhoto, PastePhoto } from '../features/import/AddPhoto';
import { importPhoto } from '../features/import/importPhoto';
import { Compress } from '../features/compress/Compress';
import { Editor } from '../features/crop/Editor';
import { PrintSheet } from '../features/print/PrintSheet';
import { Signature } from '../features/signature/Signature';
import { APP_NAME } from '../config/app';
import { Icon } from '../ui/icons';
import { text } from '../ui/text';
import { CustomSizeForm, Home } from './Home';
import { applyUpdate, usePwa } from './pwa';
import { SettingsPage } from './SettingsPage';
import { go, useApp } from './store';

export function Header({ title, children }: { title: string; children?: ReactNode }) {
  const home = useApp((s) => s.screen === 'home');
  return (
    <header className="top">
      {!home && <button className="icon" aria-label={text.back} onClick={() => ((history.state as { screen?: string } | null) && history.length > 1 ? history.back() : go('home'))}><Icon name="back" /></button>}
      <h1 tabIndex={-1}>{title}</h1>
      {children}
    </header>
  );
}

const image = (list?: FileList | null) => [...(list ?? [])].find((f) => f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name));

export function App() {
  const { screen, loading, error } = useApp(), full = ['editor', 'print', 'compress', 'signature'].includes(screen);
  const waiting = usePwa((s) => s.waiting);
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const f = image(e.clipboardData?.files);
      if (f) { e.preventDefault(); void importPhoto(f); }
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, []);
  // A new screen starts at its title. Otherwise screen readers and the Tab key stay on a button that's gone.
  const first = useRef(true);
  useEffect(() => {
    const title = document.querySelector('h1');
    document.title = screen === 'home' || !title?.textContent ? APP_NAME : `${title.textContent} · ${APP_NAME}`;
    if (first.current) first.current = false; else title?.focus({ preventScroll: true });
  }, [screen]);
  const drop = (e: DragEvent) => {
    e.preventDefault();
    const f = image(e.dataTransfer.files) ?? e.dataTransfer.files[0];
    if (f) void importPhoto(f);
  };
  return (
    <div onDragOver={(e) => e.preventDefault()} onDrop={drop}>
      {screen === 'home' && <Home />}
      {screen === 'custom' && <CustomSizeForm />}
      {screen === 'add' && <AddPhoto />}
      {screen === 'paste' && <PastePhoto />}
      {screen === 'editor' && <Editor />}
      {screen === 'print' && <PrintSheet />}
      {screen === 'compress' && <Compress />}
      {screen === 'signature' && <Signature />}
      {screen === 'settings' && <SettingsPage />}
      <div className={full ? undefined : 'page'} role="status" hidden={!loading && !error && !(waiting && screen === 'home')}>
        {loading && <p>{text.add.loading}</p>}
        {error && <p className="notice" style={full ? { margin: 16 } : undefined}>{error}</p>}
        {waiting && screen === 'home' && <p className="row">{text.update.ready} <button className="link" onClick={applyUpdate}>{text.update.apply}</button></p>}
      </div>
    </div>
  );
}
export const homeTitle = APP_NAME;
