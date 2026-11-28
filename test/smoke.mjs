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
fs.rmSync(process.env.STOCKFLOW_HOME, { recursive: true, force: true });
console.log('ok — 3 ejemplos creados, analizados y renderizados');
