// Tiny local stand-in for Netlify: serves public/ and runs the functions in netlify/functions/ (same code, Web Request/Response).
// Usage: npm run dev   (default port 4173; avoid 8797 and 54385). Reads optional .env (KEY=value lines).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
if (fs.existsSync(path.join(root, '.env'))) for (const l of fs.readFileSync(path.join(root, '.env'), 'utf8').split('\n')) { const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/); if (m && !l.trim().startsWith('#') && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, ''); }
const PORT = +(process.env.PORT || 4173);

const fnDir = path.join(root, 'netlify', 'functions');
const routes = [];
for (const f of fs.readdirSync(fnDir).filter((n) => n.endsWith('.mjs'))) {
  const mod = await import(path.join(fnDir, f));
  const paths = [].concat(mod.config?.path || []);
  for (const p of paths) routes.push({ re: new RegExp('^' + p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace('*', '.*') + '$'), handler: mod.default, name: f });
}
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const route = routes.find((r) => r.re.test(url.pathname));
  if (route) {
    const chunks = []; for await (const c of req) chunks.push(c);
    const request = new Request(url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks) });
    try {
      const r = await route.handler(request, { ip: req.socket.remoteAddress });
      const headers = {}; r.headers.forEach((v, k) => { headers[k] = v; });
      const sc = r.headers.getSetCookie?.(); if (sc?.length) headers['set-cookie'] = sc;
      res.writeHead(r.status, headers); res.end(Buffer.from(await r.arrayBuffer()));
    } catch (e) { console.error(route.name, e); res.writeHead(500, { 'content-type': 'application/json' }); res.end('{"ok":false,"error":"Server error"}'); }
    return;
  }
  let p = path.join(root, 'public', decodeURIComponent(url.pathname));
  if (!p.startsWith(path.join(root, 'public'))) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
  if (!fs.existsSync(p)) { res.writeHead(404, { 'content-type': 'text/html' }); return res.end('<h1>Not found</h1>'); }
  const h = { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' };
  if (p.endsWith('sw.js')) h['cache-control'] = 'no-cache';
  res.writeHead(200, h); fs.createReadStream(p).pipe(res);
}).listen(PORT, () => console.log(`Plan It Seguin dev server on http://localhost:${PORT}`));
