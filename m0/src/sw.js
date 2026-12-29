import { putShared } from './share-store.js';
const SHELL = 'm0-shell-v1', HEAVY = 'm0-heavy-v1';
const FILES = ['/', '/import', '/vision', '/modnet', '/style.css', '/common.js', '/index.js', '/import.js', '/inspect.js',
  '/share-store.js', '/vision.js', '/modnet.js', '/modnet-worker.js', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png'];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES)));
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

async function receiveShare(request) {
  const files = (await request.formData()).getAll('photo').filter((f) => f instanceof File);
  if (files.length) await putShared(files[0], files.length);
  return Response.redirect('/import?source=share', 303);
}
async function heavy(request) {
  const cache = await caches.open(HEAVY);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) await cache.put(request, res.clone());
  return res;
}
async function shell(request) {
  try { return await fetch(request); }
  catch (err) {
    const hit = await caches.match(request, { ignoreSearch: true });
    if (hit) return hit;
    throw err;
  }
}
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  if (e.request.method === 'POST' && url.pathname === '/share-target') return e.respondWith(receiveShare(e.request));
  if (e.request.method !== 'GET') return;
  e.respondWith(/^\/(vendor|models)\//.test(url.pathname) ? heavy(e.request) : shell(e.request));
});
