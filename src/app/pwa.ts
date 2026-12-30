import { create } from 'zustand';

interface InstallEvent extends Event { prompt(): Promise<void> }
interface Pwa { install?: InstallEvent; waiting?: ServiceWorker }
export const usePwa = create<Pwa>(() => ({}));

export const isInstalled = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
/** iPads report themselves as Macs, but Macs have no touch screen. */
export const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
export const isAndroid = () => /Android/.test(navigator.userAgent);

export function startPwa() {
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); usePwa.setState({ install: e as InstallEvent }); });
  addEventListener('appinstalled', () => usePwa.setState({ install: undefined }));
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return;
  void navigator.serviceWorker.register('/sw.js').then((reg) => {
    const offer = (sw: ServiceWorker | null) => { if (sw && navigator.serviceWorker.controller) usePwa.setState({ waiting: sw }); };
    offer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const sw = reg.installing;
      sw?.addEventListener('statechange', () => { if (sw.state === 'installed') offer(sw); });
    });
  }).catch(() => undefined); // The app still works, just not offline.
  if (isInstalled()) void navigator.storage?.persist?.().catch(() => false);
}
export async function installApp() {
  const { install } = usePwa.getState();
  await install?.prompt();
  usePwa.setState({ install: undefined }); // a prompt can only be used once
}
/** Only ever called from a button, never in the middle of an edit. */
export function applyUpdate() {
  navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
  usePwa.getState().waiting?.postMessage('update-now');
}
/** Asks the service worker to look in its cache, rather than assuming. */
export async function isCoreReady(): Promise<boolean> {
  const sw = (await navigator.serviceWorker?.getRegistration())?.active;
  if (!sw) return false;
  return new Promise((ok) => {
    const { port1, port2 } = new MessageChannel();
    const timer = setTimeout(() => ok(false), 3000);
    port1.onmessage = (e) => { clearTimeout(timer); ok(e.data === true); };
    sw.postMessage('core-ready?', [port2]);
  });
}
