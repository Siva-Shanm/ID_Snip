import { cleanupOutdatedCaches, createHandlerBoundToURL, getCacheKeyForURL, precacheAndRoute, type PrecacheEntry } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { putShared } from './storage/db';
import { dropOldPacks, PACK_PREFIX } from './storage/packs';

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: (PrecacheEntry | string)[] };
const entries = self.__WB_MANIFEST;
const TEST_SITE_CACHES = ['m0-shell-v1', 'm0-heavy-v1']; // from the M0 test pages that used this address

self.addEventListener('install', (e) => {
  // Replace the old test site at once. Real updates wait until the person agrees.
  e.waitUntil(caches.has(TEST_SITE_CACHES[0]!).then((old) => { if (old) return self.skipWaiting(); }));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(Promise.all([...TEST_SITE_CACHES.map((n) => caches.delete(n)), dropOldPacks(), self.clients.claim()]));
});
self.addEventListener('message', (e) => {
  if (e.data === 'update-now') e.waitUntil(self.skipWaiting());
  if (e.data === 'core-ready?') e.waitUntil((async () => {
    const found = await Promise.all(entries.map((x) => caches.match(getCacheKeyForURL(typeof x === 'string' ? x : x.url)!)));
    e.ports[0]?.postMessage(found.every(Boolean));
  })());
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  // The shared photo stops here. It must never carry on to the host.
  if (e.request.method === 'POST' && url.pathname === '/share-target') e.respondWith(receiveShare(e.request));
  else if (e.request.method === 'GET' && /^\/(vendor|models)\//.test(url.pathname)) e.respondWith(fromPack(e.request));
});

async function receiveShare(request: Request): Promise<Response> {
  let to = '/import?source=share';
  try {
    const files = (await request.formData()).getAll('photo').filter((f) => f instanceof File);
    if (files[0]) await putShared(files[0], files.length);
  } catch { to += '&failed=1'; }
  return Response.redirect(to, 303);
}
async function fromPack(request: Request): Promise<Response> {
  for (const name of await caches.keys()) {
    if (!name.startsWith(PACK_PREFIX)) continue;
    const hit = await (await caches.open(name)).match(request.url, { ignoreSearch: true }); // retries add ?try=
    if (hit) return hit;
  }
  return fetch(request);
}

precacheAndRoute(entries);
cleanupOutdatedCaches();
registerRoute(new NavigationRoute(createHandlerBoundToURL('/index.html')));
