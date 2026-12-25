// Zero-dependency static server:  node serve.mjs [port]
import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { pipeline } from 'node:stream';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('.', import.meta.url)), port = +process.argv[2] || 8080;
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.bin': 'application/octet-stream', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.json': 'application/json', '.mp3': 'audio/mpeg' };
createServer((req, res) => {
  let p; try { p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)); } catch { res.writeHead(400).end(); return; }
  if (p.endsWith(sep)) p += 'index.html';
  const f = join(root, p);
  try {
    if (!f.startsWith(root) || p.split(sep).some(s => s.startsWith('.'))) throw 0;
    const s = statSync(f); if (!s.isFile()) throw 0;
    const head = { 'content-type': types[extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache', 'accept-ranges': 'bytes' }, m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    let a = 0, b = s.size - 1; if (m && (m[1] || m[2])) { if (m[1]) { a = +m[1]; if (m[2]) b = Math.min(b, +m[2]); } else a = Math.max(0, s.size - m[2]); if (a > b) { res.writeHead(416, { 'content-range': `bytes */${s.size}` }).end(); return; } }      // a part of a file: music is played while it loads, and from any second
    const part = a > 0 || b < s.size - 1 || !!m; res.writeHead(part ? 206 : 200, { ...head, 'content-length': b - a + 1, ...(part && { 'content-range': `bytes ${a}-${b}/${s.size}` }) });
    if (req.method === 'HEAD' || !s.size) res.end(); else pipeline(createReadStream(f, { start: a, end: b }), res, () => {});                  // closes the file even when the browser hangs up half-way
  } catch { res.writeHead(404).end('not found'); }
}).listen(port, '127.0.0.1', () => console.log(`Universe -> http://localhost:${port}`));
