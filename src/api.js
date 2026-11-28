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

export function createDiagram({ id, title, type = 'forrester', nodes = [], links = [], loops = [], replace = false, auto_loops = false, ...meta }) {
  const key = slug(id || title || 'diagrama');
  if (store.exists(key) && !replace) throw new Error(`Ya existe "${key}". Usa replace=true o diagram_update.`);
  const d = store.create(key, title, type);
  upsert(d, { nodes, links, loops, ...meta });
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

export function updateDiagram({ id, title, type, nodes = [], links = [], loops = [], remove: rm = [], relayout = false, auto_loops = false, ...meta }) {
  const d = store.load(id);
  if (rm.length) remove(d, rm);
  const added = upsert(d, { nodes, links, loops, title, type, ...meta });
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

/** Opciones de render: las del diagrama (style, lang) y luego las explícitas. */
export function renderOpts(d, o = {}) {
  const r = { style: o.style || d.style || 'academic', lang: o.lang || d.lang || 'es', theme: o.theme || 'light', animate: !!o.animate };
  if (d.legend) r.legend = true;
  for (const k of ['legend', 'caption', 'figure', 'source', 'title', 'padding']) if (o[k] !== undefined) r[k] = o[k];
  return r;
}
export function svgOf(id, o = {}) {
  const d = store.load(id);
  return render(d, renderOpts(d, o)).svg;
}

/** Convierte SVG a png | pdf | eps | ps. scale aplica a PNG (1 = 96 ppp; usa dpi para fijar resolución). */
export function convert(svg, fmt = 'png', { scale = 2, dpi } = {}) {
  const args = ['-f', fmt];
  if (fmt === 'png') { if (dpi) args.push('-d', String(dpi), '-p', String(dpi), '-z', String(dpi / 96)); else args.push('-z', String(scale)); }
  const r = spawnSync('rsvg-convert', args, { input: svg, maxBuffer: 256 << 20 });
  if (!r.error && r.status === 0) return r.stdout;
  if (fmt === 'png') {
    const m = spawnSync('magick', ['-density', String(dpi || 96 * scale), 'svg:-', 'png:-'], { input: svg, maxBuffer: 256 << 20 });
    if (!m.error && m.status === 0) return m.stdout;
  }
  throw new Error(`Para exportar ${fmt.toUpperCase()} instala librsvg (rsvg-convert)`);
}
export const toPng = (svg, scale = 2) => convert(svg, 'png', { scale });

export function renderTo({ id, out, format, scale = 2, dpi, animate, ...o }) {
  const fmt = (format || (out && path.extname(out).slice(1).toLowerCase()) || 'svg').toLowerCase();
  const d = store.load(id);
  const ro = renderOpts(d, o);
  // animación solo en SVG y, por defecto, solo en el estilo moderno
  ro.animate = fmt === 'svg' && (animate ?? ro.style === 'modern');
  const svg = render(d, ro).svg;
  const file = out || path.join(store.HOME, 'exports', `${slug(id)}.${fmt}`);
  fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  if (fmt === 'svg') fs.writeFileSync(file, `<?xml version="1.0" encoding="UTF-8"?>\n${svg}`);
  else if (['png', 'pdf', 'eps', 'ps'].includes(fmt)) fs.writeFileSync(file, convert(svg, fmt, { scale, dpi }));
  else throw new Error(`Formato no soportado: ${fmt} (svg|png|pdf|eps)`);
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
  const child = spawn(process.execPath, [path.join(ROOT, 'bin/stockflow.js'), 'serve'], { detached: true, stdio: 'ignore', env: process.env });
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
