import { openDB, type DBSchema } from 'idb';
import type { Unit } from '../engine/geometry/units';
import type { CustomSize } from '../presets/presets';

export interface Settings { units: Unit; customSizes: CustomSize[] }
export const DEFAULT_SETTINGS: Settings = { units: 'mm', customSizes: [] };

interface Schema extends DBSchema {
  settings: { key: string; value: Settings };
  /** One slot, only ever filled between a share arriving and the import page opening. */
  share: { key: string; value: { file: File; count: number } };
}
// Opened per call and closed again: the service worker uses this too.
async function use<T>(run: (db: Awaited<ReturnType<typeof open>>) => Promise<T>): Promise<T> {
  const db = await open();
  try { return await run(db); } finally { db.close(); }
}
const open = () => openDB<Schema>('idsnip', 1, { upgrade(db) { db.createObjectStore('settings'); db.createObjectStore('share'); } });

export const loadSettings = () => use(async (db) => ({ ...DEFAULT_SETTINGS, ...(await db.get('settings', 'main')) }));
export const saveSettings = (s: Settings) => use((db) => db.put('settings', s, 'main'));
export const putShared = (file: File, count: number) => use((db) => db.put('share', { file, count }, 'photo'));
/** Reads and deletes in one transaction, so no copy of the photo is left behind. */
export const takeShared = () => use(async (db) => {
  const tx = db.transaction('share', 'readwrite');
  const shared = await tx.store.get('photo');
  await tx.store.delete('photo');
  await tx.done;
  return shared;
});
export const clearStored = () => use(async (db) => { await db.clear('settings'); await db.clear('share'); });
