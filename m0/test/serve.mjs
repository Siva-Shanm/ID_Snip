// Local stand-in for Cloudflare Pages: _headers, clean URLs, static files only.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
const dist = join(import.meta.dirname, '../dist');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json' };

export async function start(port = 0) {
  const headers = (await readFile(join(dist, '_headers'), 'utf8')).split('\n').filter((l) => /^\s+\S/.test(l))
    .map((l) => l.trim()).map((l) => [l.slice(0, l.indexOf(':')), l.slice(l.indexOf(':') + 2)]);
  const posts = [];
  const server = createServer(async (req, res) => {
    for (const [k, v] of headers) res.setHeader(k, v);
    const path = normalize(new URL(req.url, 'http://x').pathname);
    if (req.method !== 'GET') { posts.push(path); req.resume(); return res.writeHead(405).end(); }
    if (path.endsWith('.html')) return res.writeHead(308, { location: path.slice(0, -5) }).end();
    const file = path === '/' ? '/index.html' : extname(path) ? path : `${path}.html`;
    try {
      const body = await readFile(join(dist, file));
      res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' }).end(body);
    } catch { res.writeHead(404).end('not found'); }
  });
  await new Promise((ok) => server.listen(port, ok));
  return { url: `http://localhost:${server.address().port}`, posts,
    stop: () => new Promise((ok) => { server.close(ok); server.closeAllConnections(); }) };
}
if (process.argv[1] === import.meta.filename) console.log((await start(8788)).url);
