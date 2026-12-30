// Cloudflare Pages refuses files over 25 MiB. Also reports the core download size.
import { readdir, readFile, stat } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { gzipSync } from 'node:zlib';
const dist = join(import.meta.dirname, '../dist');
let core = 0;
for (const e of await readdir(dist, { recursive: true, withFileTypes: true })) {
  if (!e.isFile()) continue;
  const path = join(e.parentPath, e.name), rel = relative(dist, path);
  if ((await stat(path)).size > 25 * 1024 * 1024) throw new Error(`${rel} is over the 25 MiB limit`);
  if (!/^(vendor|models)\//.test(rel)) core += gzipSync(await readFile(path)).length;
}
console.log(`Core app: ${(core / 1000).toFixed(0)} KB gzipped`);
if (core > 2_000_000) throw new Error('Core app is over the 2 MB goal');
