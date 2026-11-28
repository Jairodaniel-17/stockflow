// Almacenamiento en archivos JSON (uno por diagrama). Escrituras atómicas.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { emptyDiagram, slug } from './model.js';
import { layout } from './layout.js';

export const HOME = process.env.STOCKFLOW_HOME || path.join(os.homedir(), '.local/share/stockflow');
export const DIR = path.join(HOME, 'diagrams');
export const PORT = Number(process.env.STOCKFLOW_PORT || 4610);
fs.mkdirSync(DIR, { recursive: true });

const file = (id) => path.join(DIR, `${slug(id)}.json`);

export function exists(id) { return fs.existsSync(file(id)); }

export function load(id) {
  const p = file(id);
  if (!fs.existsSync(p)) throw new Error(`No existe el diagrama "${id}". Usa diagram_list / "stockflow ls".`);
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

export function save(d, { autoLayout = true } = {}) {
  if (autoLayout && d.nodes.some((n) => !Number.isFinite(n.x) || !Number.isFinite(n.y) || n.auto)) layout(d);
  d.updated = Date.now();
  const p = file(d.id);
  const tmp = `${p}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(d, null, 1));
  fs.renameSync(tmp, p);
  return d;
}

export function create(id, title, type) {
  const d = emptyDiagram(slug(id || title || 'diagrama'), title, type);
  return d;
}

export function list() {
  return fs.readdirSync(DIR).filter((f) => f.endsWith('.json')).map((f) => {
    try {
      const d = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
      return { id: d.id, title: d.title, type: d.type, nodes: d.nodes.length, links: d.links.length, updated: d.updated };
    } catch { return null; }
  }).filter(Boolean).sort((a, b) => b.updated - a.updated);
}

export function del(id) { fs.rmSync(file(id), { force: true }); }
