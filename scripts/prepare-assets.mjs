// Copies runtimes and downloads models into public/, checking every hash in models/manifest.json.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

const root = join(import.meta.dirname, '..');
const sha = (b) => createHash('sha256').update(b).digest('hex');
const { packs } = JSON.parse(await readFile(join(root, 'models/manifest.json'), 'utf8'));

await Promise.all(Object.values(packs).flatMap((p) => p.files).map(async ({ url, source, sha256 }) => {
  const out = join(root, 'public', url);
  const existing = await readFile(out).catch(() => null);
  if (existing && sha(existing) === sha256) return;
  let bytes;
  if (source.startsWith('npm:')) bytes = await readFile(join(root, 'node_modules', source.slice(4)));
  else if (source.startsWith('repo:')) bytes = await readFile(join(root, source.slice(5)));
  else {
    const res = await fetch(source);
    if (!res.ok) throw new Error(`${source}: HTTP ${res.status}`);
    bytes = Buffer.from(await res.arrayBuffer());
  }
  if (sha(bytes) !== sha256) throw new Error(`${url}: hash does not match models/manifest.json`);
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, bytes);
}));
