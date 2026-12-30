import './ui/base.css'; // first, so a screen's own styles win
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { startPwa } from './app/pwa';
import { canShow, useApp, type Screen } from './app/store';
import { importPhoto } from './features/import/importPhoto';
import { loadSettings, takeShared } from './storage/db';
import { text } from './ui/text';

startPwa();
const source = location.pathname === '/import' ? new URLSearchParams(location.search).get('source') : null;
const first: Screen = source === 'shortcut' ? 'paste' : 'home';
history.replaceState({ screen: first }, '', '/');
useApp.setState({ screen: first });
addEventListener('popstate', (e) => {
  const screen = ((e as PopStateEvent).state as { screen?: Screen } | null)?.screen ?? 'home';
  useApp.setState({ screen: canShow(screen) ? screen : 'home', error: undefined });
});
addEventListener('beforeunload', (e) => { if (!useApp.getState().saved) e.preventDefault(); });

void loadSettings().then((settings) => useApp.setState({ settings }), () => undefined);
// Always emptied at start, so a photo from an interrupted share never lingers.
void takeShared().catch(() => undefined).then((shared) => {
  if (source !== 'share') return;
  if (shared) return importPhoto(shared.file, shared.count > 1 ? [text.notices.several(shared.count)] : []);
  useApp.setState({ screen: 'add', error: text.errors.share });
});

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
