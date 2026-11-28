// Visor web en vivo: HTTP + SSE, sin dependencias.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as store from './store.js';
import * as api from './api.js';
import { layout } from './layout.js';
import { slug } from './model.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const MIME = { '.js': 'text/javascript; charset=utf-8', '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json' };
const STATIC = { '/src/render.js': 'src/render.js', '/src/geometry.js': 'src/geometry.js', '/src/model.js': 'src/model.js', '/src/layout.js': 'src/layout.js' };

export function serve({ port = store.PORT, host = '127.0.0.1' } = {}) {
  const clients = new Set();
  const cache = new Map();
  const readCached = (p) => { if (!cache.has(p)) cache.set(p, fs.readFileSync(path.join(ROOT, p))); return cache.get(p); };
  if (process.env.STOCKFLOW_DEV) setInterval(() => cache.clear(), 500);

  let timer = null; const pending = new Set();
  fs.watch(store.DIR, (ev, file) => {
    if (!file || !file.endsWith('.json')) return;
    pending.add(file.replace(/\.json$/, ''));
    clearTimeout(timer);
    timer = setTimeout(() => {
      for (const id of pending) {
        let updated = 0; try { updated = store.load(id).updated; } catch { /* borrado */ }
        const msg = `data: ${JSON.stringify({ id, updated })}\n\n`;
        for (const c of clients) c.write(msg);
      }
      pending.clear();
    }, 40);
  });

  const body = (req) => new Promise((res, rej) => { let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => { try { res(b ? JSON.parse(b) : {}); } catch (e) { rej(e); } }); });
  const json = (res, o, code = 200) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };

  const srv = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x');
    const p = u.pathname;
    try {
      if (p === '/' || p.startsWith('/d/')) { res.writeHead(200, { 'content-type': MIME['.html'] }); return res.end(readCached('web/index.html')); }
      if (STATIC[p]) { res.writeHead(200, { 'content-type': MIME['.js'], 'cache-control': 'no-cache' }); return res.end(readCached(STATIC[p])); }
      if (p === '/api/ping') return json(res, { ok: true, dir: store.DIR });
      if (p === '/api/events') {
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
        res.write('retry: 800\n\n');
        clients.add(res);
        const ka = setInterval(() => res.write(': ka\n\n'), 25000);
        req.on('close', () => { clients.delete(res); clearInterval(ka); });
        return;
      }
      if (p === '/api/diagrams' && req.method === 'GET') return json(res, store.list());
      if (p === '/api/diagrams' && req.method === 'POST') {
        const b = await body(req);
        return json(res, api.createDiagram({ title: b.title || 'Nuevo diagrama', type: b.type, id: b.id || `${slug(b.title || 'diagrama')}_${Date.now().toString(36).slice(-4)}` }));
      }
      const m = p.match(/^\/api\/diagrams\/([^/]+)(?:\/(svg|png|pdf|eps|layout))?$/);
      if (m) {
        const id = decodeURIComponent(m[1]);
        if (!m[2] && req.method === 'GET') return json(res, store.load(id));
        if (!m[2] && req.method === 'PUT') { const d = await body(req); d.id = slug(id); store.save(d, { autoLayout: false }); return json(res, { ok: true, updated: d.updated }); }
        if (!m[2] && req.method === 'DELETE') { store.del(id); return json(res, { ok: true }); }
        if (m[2] === 'layout' && req.method === 'POST') { const d = store.load(id); layout(d, { force: true }); store.save(d); return json(res, d); }
        const q = Object.fromEntries(u.searchParams);
        const o = { theme: q.theme || 'light', style: q.style, lang: q.lang };
        if (q.legend !== undefined) o.legend = q.legend !== '0';
        if (q.caption === '0') o.caption = false;
        o.animate = q.animate === '1';
        const fmt = m[2];
        const svg = api.svgOf(id, o);
        const name = `${slug(id)}.${fmt}`;
        const disp = q.download !== undefined ? `attachment; filename="${name}"` : 'inline';
        if (fmt === 'svg') { res.writeHead(200, { 'content-type': MIME['.svg'], 'content-disposition': disp }); return res.end(`<?xml version="1.0" encoding="UTF-8"?>\n${svg}`); }
        const buf = api.convert(svg, fmt, { scale: Number(q.scale || 2), dpi: q.dpi ? Number(q.dpi) : undefined });
        const ct = { png: 'image/png', pdf: 'application/pdf', eps: 'application/postscript' }[fmt];
        res.writeHead(200, { 'content-type': ct, 'content-disposition': disp });
        return res.end(buf);
      }
      res.writeHead(404); res.end('no encontrado');
    } catch (e) {
      json(res, { error: e.message }, 400);
    }
  });
  srv.listen(port, host, () => process.stderr.write(`Stockflow → http://localhost:${port}  (diagramas en ${store.DIR})\n`));
  return srv;
}
