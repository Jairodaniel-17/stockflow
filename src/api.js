// Operaciones de alto nivel compartidas por la CLI y el servidor MCP.
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as store from './store.js';
import { upsert, remove, findLoops, validate, slug } from './model.js';
import { layout } from './layout.js';
import { render } from './render.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

export function createDiagram({ id, title, type = 'forrester', nodes = [], links = [], loops = [], replace = false, auto_loops = false }) {
  const key = slug(id || title || 'diagrama');
  if (store.exists(key) && !replace) throw new Error(`Ya existe "${key}". Usa replace=true o diagram_update.`);
  const d = store.create(key, title, type);
  upsert(d, { nodes, links, loops });
  if (auto_loops) addDetectedLoops(d);
  store.save(d);
  return summary(d);
}

export function addDetectedLoops(d, maxLen = 6) {
  const have = new Set((d.loops || []).map((o) => (o.nodes || []).slice().sort().join('|')));
  const byId = new Map(d.nodes.map((n) => [n.id, n]));
  // se omiten los lazos triviales de drenaje (nivel ↔ su propio flujo de salida, B)
  const trivial = (l) => l.length === 2 && l.type === 'B' && l.nodes.some((id) => byId.get(id)?.type === 'flow');
  const found = findLoops(d).filter((l) => l.type !== '?' && l.length <= maxLen && !trivial(l));
  const loops = [];
  for (const l of found) {
    const k = l.nodes.slice().sort().join('|');
    if (have.has(k)) continue;
    have.add(k);
    loops.push({ type: l.type, nodes: l.nodes });
  }
  upsert(d, { loops });
  return loops.length;
}

export function updateDiagram({ id, title, type, nodes = [], links = [], loops = [], remove: rm = [], relayout = false, auto_loops = false }) {
  const d = store.load(id);
  if (rm.length) remove(d, rm);
  const added = upsert(d, { nodes, links, loops, title, type });
  if (auto_loops) addDetectedLoops(d);
  if (relayout) layout(d, { force: true });
  store.save(d);
  return { ...summary(d), added };
}

export function removeElements({ id, ids }) {
  const d = store.load(id);
  const removed = remove(d, ids);
  store.save(d);
  return { removed, ...summary(d) };
}

export function relayout({ id, all = true }) {
  const d = store.load(id);
  layout(d, { force: all });
  store.save(d);
  return summary(d);
}

export function analyze({ id }) {
  const d = store.load(id);
  const lab = new Map(d.nodes.map((n) => [n.id, n.label]));
  const loops = findLoops(d).map((l) => ({ type: l.type, length: l.length, nodes: l.nodes, path: [...l.nodes, l.nodes[0]].map((x) => lab.get(x)).join(' → ') }));
  return { id: d.id, warnings: validate(d), loops };
}

export function summary(d) {
  return {
    id: d.id, title: d.title, type: d.type,
    counts: { nodes: d.nodes.length, links: d.links.length, loops: (d.loops || []).length },
    nodes: d.nodes.map((n) => `${n.id} [${n.type}] "${n.label}"${n.type === 'flow' ? ` ${n.from || '☁'}→${n.to || '☁'}` : ''}`),
    warnings: validate(d),
    url: `http://localhost:${store.PORT}/d/${d.id}`,
  };
}

export function svgOf(id, { theme = 'light', animate = true, title = true } = {}) {
  return render(store.load(id), { theme, animate, title }).svg;
}

export function toPng(svg, scale = 2) {
  const r = spawnSync('rsvg-convert', ['-z', String(scale), '-f', 'png'], { input: svg, maxBuffer: 64 << 20 });
  if (r.error || r.status !== 0) {
    const m = spawnSync('magick', ['-density', String(96 * scale), 'svg:-', 'png:-'], { input: svg, maxBuffer: 64 << 20 });
    if (m.error || m.status !== 0) throw new Error('Para PNG instala librsvg (rsvg-convert) o ImageMagick');
    return m.stdout;
  }
  return r.stdout;
}

export function renderTo({ id, out, format, theme = 'light', animate, scale = 2, title = true }) {
  const fmt = format || (out && path.extname(out).slice(1).toLowerCase()) || 'svg';
  const anim = animate ?? fmt === 'svg';
  const svg = svgOf(id, { theme, animate: anim && fmt === 'svg', title });
  const file = out || path.join(store.HOME, 'exports', `${slug(id)}.${fmt}`);
  fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  if (fmt === 'png') fs.writeFileSync(file, toPng(svg, scale));
  else if (fmt === 'svg') fs.writeFileSync(file, `<?xml version="1.0" encoding="UTF-8"?>\n${svg}`);
  else throw new Error(`Formato no soportado: ${fmt} (svg|png)`);
  return path.resolve(file);
}

async function ping() {
  try {
    const r = await fetch(`http://127.0.0.1:${store.PORT}/api/ping`, { signal: AbortSignal.timeout(400) });
    return r.ok;
  } catch { return false; }
}

/** Arranca el visor web en segundo plano si no está corriendo. */
export async function ensureServer() {
  if (await ping()) return true;
  const child = spawn(process.execPath, [path.join(ROOT, 'bin/forja.js'), 'serve'], { detached: true, stdio: 'ignore', env: process.env });
  child.unref();
  for (let k = 0; k < 30; k++) { await new Promise((r) => setTimeout(r, 100)); if (await ping()) return true; }
  return false;
}

export async function openViewer(id, { browser = true } = {}) {
  const ok = await ensureServer();
  const url = `http://localhost:${store.PORT}/${id ? `d/${slug(id)}` : ''}`;
  if (browser && ok) {
    const opener = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'start' : 'xdg-open';
    try { spawn(opener, [url], { detached: true, stdio: 'ignore' }).unref(); } catch { /* sin navegador */ }
  }
  return { url, running: ok };
}

export { store };
