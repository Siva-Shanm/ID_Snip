import manifest from '../../models/manifest.json';

export type PackId = keyof typeof manifest.packs;
interface PackFile { url: string; bytes: number; sha256: string }
const filesOf = (id: PackId): PackFile[] => manifest.packs[id].files;
/** The service worker serves /vendor and /models from any cache with this prefix. */
export const PACK_PREFIX = 'pack-';
const cacheName = (id: PackId) => `${PACK_PREFIX}${id}-${manifest.packs[id].version}`;

export const PACK_IDS = Object.keys(manifest.packs) as PackId[];
export const packBytes = (id: PackId) => filesOf(id).reduce((n, f) => n + f.bytes, 0);

export async function isPackReady(id: PackId): Promise<boolean> {
  if (!('caches' in globalThis) || !(await caches.has(cacheName(id)))) return false;
  const cache = await caches.open(cacheName(id));
  return (await Promise.all(filesOf(id).map((f) => cache.match(f.url)))).every(Boolean);
}

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((v) => v.toString(16).padStart(2, '0')).join('');

/** Downloads what's missing. A file is only stored once complete and hash-checked, so a retry picks up where it stopped. */
export async function downloadPack(id: PackId, onProgress: (share: number) => void, wanted: () => boolean = () => true): Promise<void> {
  const cache = await caches.open(cacheName(id));
  const total = packBytes(id);
  let done = 0;
  for (const file of filesOf(id)) {
    if (!(await cache.match(file.url))) {
      const res = await fetch(file.url);
      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
      const bytes = new Uint8Array(file.bytes);
      let n = 0;
      const reader = res.body.getReader();
      for (let r = await reader.read(); !r.done; r = await reader.read()) {
        if (!wanted()) { void reader.cancel(); throw new Error('cancelled'); }
        if (n + r.value.length > bytes.length) throw new Error('wrong-size');
        bytes.set(r.value, n);
        n += r.value.length;
        onProgress((done + n) / total);
      }
      if (n !== bytes.length || hex(await crypto.subtle.digest('SHA-256', bytes)) !== file.sha256) throw new Error('wrong-hash');
      await cache.put(file.url, new Response(bytes, { headers: { 'content-type': res.headers.get('content-type') ?? 'application/octet-stream', 'content-security-policy': res.headers.get('content-security-policy') ?? '' } }));
    }
    done += file.bytes;
    onProgress(done / total);
  }
}

/** Removes packs from older versions of the app. */
export async function dropOldPacks(): Promise<void> {
  const current = new Set(PACK_IDS.map(cacheName));
  for (const name of await caches.keys()) if (name.startsWith(PACK_PREFIX) && !current.has(name)) await caches.delete(name);
}
export const deletePacks = async () => { await Promise.all(PACK_IDS.map((id) => caches.delete(cacheName(id)))); };

/** True when the browser says this is mobile data. Many browsers, iPhones included, don't say. */
export const onMobileData = () => {
  const c = (navigator as { connection?: { type?: string; saveData?: boolean } }).connection;
  return c?.type === 'cellular' || c?.saveData === true;
};
/** For downloads nobody asked for. A phone that doesn't say what it's on might be using paid data. */
export const surelyNotMobileData = () => {
  const c = (navigator as { connection?: { type?: string } }).connection;
  return !onMobileData() && (c?.type === 'wifi' || c?.type === 'ethernet' || !matchMedia('(pointer: coarse)').matches);
};
