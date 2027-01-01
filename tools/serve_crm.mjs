/* The whole site with the CRM and its database on this computer:
   DATABASE_URL=postgres://... SQUARED_LOCAL=1 node tools/serve_crm.mjs, then open http://localhost:3100
   Photos are kept in memory. Roofs are measured by the quote server if tools/serve.py is running too. */
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
process.env.SQUARED_LOCAL ||= '1';
const root = new URL('../public', import.meta.url).pathname, TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.woff2': 'font/woff2', '.txt': 'text/plain' }, api = {};
for (const n of ['crm', 'card', 'book', 'office']) api[n] = await import(`../api/${n}.js`);
export const server = createServer(async (q, r) => {
  try {
    const u = new URL(q.url, 'http://x'), fn = u.pathname.match(/^\/api\/(\w+)$/)?.[1];
    if (fn === 'quote') { const x = await fetch((process.env.QUOTE || 'http://127.0.0.1:3000') + q.url).catch(() => null); r.writeHead(x?.status || 502, { 'content-type': 'application/json' }); return r.end(x ? await x.text() : '{"err":"The roof scan did not load. Please try again."}'); }
    if (api[fn]) { const B = []; for await (const c of q) B.push(c); const x = await api[fn][q.method](new Request('http://' + q.headers.host + q.url, { method: q.method, headers: { ...q.headers, host: q.headers.host }, body: q.method === 'POST' ? Buffer.concat(B) : undefined })); const h = {}; x.headers.forEach((v, k) => h[k] = v); r.writeHead(x.status, h); return r.end(Buffer.from(await x.arrayBuffer())); }
    let p = normalize(u.pathname); if (/^\/(roofers|supplements|demo|desk|card|crm)$/.test(p)) { r.writeHead(307, { location: p + '/' }); return r.end(); } if (/^\/c\/[A-Za-z0-9]{24}$/.test(p)) p = '/c/index.html'; if (p.endsWith('/')) p += 'index.html';
    await stat(join(root, p)); r.writeHead(200, { 'content-type': TYPE[extname(p)] || 'application/octet-stream' }); r.end(await readFile(join(root, p)));
  } catch (e) { r.writeHead(e.code === 'ENOENT' ? 404 : 500); r.end(e.code === 'ENOENT' ? 'Not found' : String(e.message)); }
}).listen(+process.env.PORT || 3100);
