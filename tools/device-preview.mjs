// Serves a fresh public preview on loopback. Tailnet access is via Tailscale Serve HTTPS.
import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { appendFile, mkdir, readdir, stat, realpath, readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const dist = join(root, '.icy-phone-preview');
const reports = join(root, '.icy-private', 'device-reports');
const diagnostics = process.argv.includes('--diagnostics');
const port = 4390;
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.webp': 'image/webp', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4', '.m4a': 'audio/mp4', '.webm': 'video/webm',
  '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.gif': 'image/gif', '.txt': 'text/plain',
};
const samePath = (a, b) => process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b;
const routePattern = /^[\w.-]+(?:\/[\w.-]+)*$/;
const files = new Map();
async function index(dir, prefix = '') {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = prefix + entry.name;
    if (entry.name.startsWith('.') || entry.isSymbolicLink() || /^(__|src\/|horizon-studio\b)/.test(path)) {
      throw new Error('Unexpected file in the phone preview: ' + path);
    }
    if (entry.isDirectory()) await index(join(dir, entry.name), path + '/');
    else if (entry.isFile() && types[extname(path)] && routePattern.test(path)) files.set(path, join(dir, entry.name));
    else throw new Error('Unexpected file in the phone preview: ' + path);
  }
}
if (!samePath(await realpath(dist), dist)) throw new Error('Use a regular phone preview directory.');
await index(dist);
if (!files.has('horizon.html')) throw new Error('Build the public phone preview first.');

const probe = `(()=>{let lcp=0,cls=0,errors=0;addEventListener('error',()=>errors++);addEventListener('unhandledrejection',()=>errors++);
try{new PerformanceObserver(l=>{for(const e of l.getEntries())lcp=Math.round(e.startTime)}).observe({type:'largest-contentful-paint',buffered:true})}catch{}
try{new PerformanceObserver(l=>{for(const e of l.getEntries())if(!e.hadRecentInput)cls+=e.value}).observe({type:'layout-shift',buffered:true})}catch{}
setTimeout(()=>fetch('/__device-report',{method:'POST',headers:{'Content-Type':'application/json','X-ICY-Diagnostics':'1'},
body:JSON.stringify({path:location.pathname,width:innerWidth,height:innerHeight,lcp,cls:Math.round(cls*10000)/10000,errors})}).catch(()=>{}),15000);})();`;

const landing = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ICY on this device</title>
<style>body{margin:0 auto;max-width:32rem;padding:24px 16px;font:17px/1.5 Georgia,serif;background:#f2ede4;color:#1b2420}a{display:block;margin:10px 0;padding:14px 16px;border:1px solid #cfc6b6;border-radius:12px;color:inherit;text-decoration:none}</style>
<h1>ICY on this device</h1><p>Visitor preview on your tailnet.${diagnostics ? ' Diagnostics are on for this session.' : ''}</p>
<a href="/horizon.html">Horizon · by time of day</a><a href="/constellation.html">Constellation · by connection</a><a href="/listen.html">Listening · by sound</a><a href="/field-index.html">Everything, listed</a><a href="/experiments.html">Other ways in</a></html>`;

function byteRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!match || (!match[1] && !match[2]) || !size) return;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  if (Number.isSafeInteger(start) && Number.isSafeInteger(end) && start <= end) return { start, end };
}

const server = createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  const end = (status, body = '') => { res.writeHead(status); res.end(req.method === 'HEAD' ? undefined : body); };
  try {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (diagnostics && url.pathname === '/__device-report' && req.method === 'POST') {
      const origin = req.headers.origin;
      const validOrigin = origin === 'http://' + req.headers.host || origin === 'https://' + req.headers.host;
      if (!validOrigin || req.headers['x-icy-diagnostics'] !== '1') return end(403);
      const parts = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 2048) return end(413);
        parts.push(chunk);
      }
      const r = JSON.parse(Buffer.concat(parts).toString());
      if (!/^\/[\w./-]+\.html$/.test(r.path) || !files.has(r.path.slice(1)) ||
          !['width', 'height', 'lcp', 'cls', 'errors'].every(k => Number.isFinite(r[k]) && r[k] >= 0)) return end(400);
      const { path, width, height, lcp, cls, errors } = r;
      await mkdir(reports, { recursive: true });
      const today = new Date().toISOString().slice(0, 10);
      await appendFile(join(reports, today + '.jsonl'), JSON.stringify({ path, width, height, lcp, cls, errors }) + '\n');
      return end(204);
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return end(405);
    if (url.pathname === '/__device') {
      res.setHeader('Content-Type', types['.html']);
      return end(200, landing);
    }
    if (diagnostics && url.pathname === '/__probe.js') {
      res.setHeader('Content-Type', types['.js']);
      return end(200, probe);
    }
    const path = decodeURIComponent(url.pathname.slice(1));
    const key = !path ? 'index.html' : path === 'gaming' ? 'gaming/index.html' : path.endsWith('/') ? path + 'index.html' : extname(path) ? path : path + '.html';
    const file = files.get(key);
    if (!file) return end(404);
    if (!samePath(await realpath(file), file)) return end(404);
    const info = await stat(file);
    if (!info.isFile()) return end(404);
    res.setHeader('Content-Type', types[extname(key)]);
    if (diagnostics && key.endsWith('.html') && req.method === 'GET') {
      return end(200, (await readFile(file, 'utf8')).replace('</body>', '<script src="/__probe.js" defer></script></body>'));
    }
    if (req.headers.range) {
      const range = byteRange(req.headers.range, info.size);
      if (!range) {
        res.setHeader('Content-Range', 'bytes */' + info.size);
        return end(416);
      }
      res.setHeader('Content-Range', 'bytes ' + range.start + '-' + range.end + '/' + info.size);
      res.setHeader('Content-Length', range.end - range.start + 1);
      res.setHeader('Accept-Ranges', 'bytes');
      res.writeHead(206);
      if (req.method === 'HEAD') return res.end();
      return createReadStream(file, range).on('error', () => res.destroy()).pipe(res);
    }
    res.setHeader('Content-Length', info.size);
    res.setHeader('Accept-Ranges', 'bytes');
    res.writeHead(200);
    if (req.method === 'HEAD') return res.end();
    createReadStream(file).on('error', () => res.destroy()).pipe(res);
  } catch { if (!res.headersSent) end(400); else res.destroy(); }
});

server.listen(port, '127.0.0.1', () => console.log('ICY public phone preview is ready at http://127.0.0.1:' + port));
