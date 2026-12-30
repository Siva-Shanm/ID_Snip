// Local stand-in for Cloudflare Pages: _headers rules, clean URLs, SPA fallback, static files only.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
const dist = join(import.meta.dirname, '../dist');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json' };

export async function start(port = 0) {
  const rules = [];
  for (const line of (await readFile(join(dist, '_headers'), 'utf8')).split('\n')) {
    if (/^\//.test(line)) rules.push({ prefix: line.trim().replace(/\*$/, ''), headers: [] });
    else if (line.trim()) rules.at(-1).headers.push([line.slice(0, line.indexOf(':')).trim(), line.slice(line.indexOf(':') + 1).trim()]);
  }
  const posts = [];
  const server = createServer(async (req, res) => {
    const path = normalize(new URL(req.url, 'http://x').pathname);
    for (const r of rules) if (path.startsWith(r.prefix)) for (const [k, v] of r.headers) res.setHeader(k, v);
    if (req.method !== 'GET' && req.method !== 'HEAD') { posts.push(path); req.resume(); return res.writeHead(405).end(); }
    if (path === '/index.html') return res.writeHead(308, { location: '/' }).end();
    const file = await readFile(join(dist, path)).then((body) => ({ body, type: types[extname(path)] }), () => null)
      ?? { body: await readFile(join(dist, 'index.html')), type: types['.html'] };
    res.writeHead(200, { 'content-type': file.type ?? 'application/octet-stream' }).end(file.body);
  });
  await new Promise((ok) => server.listen(port, ok));
  return { url: `http://localhost:${server.address().port}`, posts,
    stop: () => new Promise((ok) => { server.close(ok); server.closeAllConnections(); }) };
}
if (process.argv[1] === import.meta.filename) console.log((await start(4173)).url);
