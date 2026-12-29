// Assembles dist/: static pages + self-hosted runtimes and models (hash-checked).
import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const LIMIT = 25 * 1024 * 1024; // Cloudflare Pages, per file
const root = import.meta.dirname;
const at = (...p) => join(root, ...p);
const sha = (buf) => createHash('sha256').update(buf).digest('hex');

await rm(at('dist'), { recursive: true, force: true });
await cp(at('src'), at('dist'), { recursive: true });
await mkdir(at('dist/models'), { recursive: true });
await mkdir(at('.models-cache'), { recursive: true });

for (const [pkg, out] of [['mediapipe-pinned', 'mp-0.10.35'], ['mediapipe-latest', 'mp-1.5.0']]) {
  await cp(at('node_modules', pkg, 'vision_bundle.mjs'), at('dist/vendor', out, 'vision_bundle.mjs'));
  for (const f of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm'])
    await cp(at('node_modules', pkg, 'wasm', f), at('dist/vendor', out, f));
}
for (const f of ['ort.wasm.bundle.min.mjs', 'ort-wasm-simd-threaded.wasm'])
  await cp(at('node_modules/onnxruntime-web/dist', f), at('dist/vendor/ort', f));

await Promise.all(JSON.parse(await readFile(at('models.json'))).map(async ({ file, url, sha256 }) => {
  const cached = at('.models-cache', file);
  let buf = await readFile(cached).catch(() => null);
  if (!buf || sha(buf) !== sha256) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    buf = Buffer.from(await res.arrayBuffer());
    if (sha(buf) !== sha256) throw new Error(`${file}: hash mismatch`);
    await writeFile(cached, buf);
  }
  await writeFile(at('dist/models', file), buf);
}));

for (const e of await readdir(at('dist'), { recursive: true, withFileTypes: true })) {
  if (!e.isFile()) continue;
  const p = join(e.parentPath, e.name);
  const { size } = await stat(p);
  if (size > LIMIT) throw new Error(`${p} is ${size} bytes, over the 25 MiB limit`);
}
console.log('dist/ ready');
