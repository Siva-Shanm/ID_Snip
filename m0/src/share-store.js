// One temporary slot in IndexedDB, used by the service worker and the import page.
const open = () => new Promise((ok, no) => {
  const r = indexedDB.open('m0-share', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('slot');
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});
async function tx(run) {
  const db = await open();
  try {
    return await new Promise((ok, no) => {
      const t = db.transaction('slot', 'readwrite');
      const req = run(t.objectStore('slot'));
      t.oncomplete = () => ok(req.result);
      t.onerror = t.onabort = () => no(t.error);
    });
  } finally { db.close(); }
}
export const putShared = (file, count) => tx((s) => s.put({ file, count }, 'photo'));
// Read and delete in one transaction, so no copy is left behind.
export const takeShared = () => tx((s) => { const r = s.get('photo'); s.delete('photo'); return r; });
