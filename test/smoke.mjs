// Prueba rápida sin dependencias: crea, analiza y exporta en un STOCKFLOW_HOME temporal.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

process.env.STOCKFLOW_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'stockflow-test-'));
const api = await import('../src/api.js');
const root = path.dirname(path.dirname(new URL(import.meta.url).pathname));

for (const ex of ['poblacion', 'residuos_causal', 'cacao']) {
  const j = JSON.parse(fs.readFileSync(path.join(root, 'examples', `${ex}.json`), 'utf8'));
  const s = api.createDiagram({ ...j, replace: true, auto_loops: true });
  assert.equal(s.warnings.length, 0, `${ex}: ${s.warnings.join('; ')}`);
  const svg = api.svgOf(s.id, { legend: true });
  assert.match(svg, /^<svg[^>]+viewBox=/);
  assert.ok(!/NaN|undefined/.test(svg), `${ex}: SVG con NaN/undefined`);
  for (const style of ['academic', 'modern']) api.svgOf(s.id, { style, theme: 'dark' });
}
const a = api.analyze({ id: 'poblacion' });
assert.ok(a.loops.some((l) => l.type === 'R') && a.loops.some((l) => l.type === 'B'), 'poblacion: lazos R y B');
const c = api.analyze({ id: 'residuos_causal' });
assert.equal(c.loops.length, 4);
// connect: escribe configuraciones sin romper las existentes (HOME temporal)
const fakeHome = path.join(process.env.STOCKFLOW_HOME, 'home');
fs.mkdirSync(path.join(fakeHome, '.codex'), { recursive: true });
fs.mkdirSync(path.join(fakeHome, '.cursor'), { recursive: true });
fs.writeFileSync(path.join(fakeHome, '.codex', 'config.toml'), 'model = "x"\n\n[mcp_servers.otro]\ncommand = "y"\n');
fs.writeFileSync(path.join(fakeHome, '.cursor', 'mcp.json'), '{"mcpServers":{"otro":{"command":"y"}}}');
const oldHome = process.env.HOME; process.env.HOME = fakeHome;
const cx = await import('../src/connect.js');
const r = cx.connect(['codex', 'cursor']);
assert.ok(r.every((x) => x.ok), JSON.stringify(r));
const toml = fs.readFileSync(path.join(fakeHome, '.codex', 'config.toml'), 'utf8');
assert.match(toml, /\[mcp_servers\.otro\]/); assert.match(toml, /\[mcp_servers\.stockflow\]/);
assert.ok(JSON.parse(fs.readFileSync(path.join(fakeHome, '.cursor', 'mcp.json'), 'utf8')).mcpServers.otro);
assert.ok(fs.existsSync(path.join(fakeHome, '.codex', 'skills', 'stockflow-diagrams', 'SKILL.md')));
cx.connect(['codex', 'cursor'], { remove: true });
assert.ok(!/stockflow/.test(fs.readFileSync(path.join(fakeHome, '.codex', 'config.toml'), 'utf8')));
process.env.HOME = oldHome;
fs.rmSync(process.env.STOCKFLOW_HOME, { recursive: true, force: true });
console.log('ok — 3 ejemplos creados, analizados y renderizados; connect con Codex y Cursor');
