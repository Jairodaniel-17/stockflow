#!/usr/bin/env node
// CLI de Stockflow: diagramas de Forrester y causales.
import fs from 'node:fs';
import * as api from '../src/api.js';
import { NOTATION } from '../src/model.js';

const HELP = `stockflow — diagramas de Forrester y causales (SVG animado, MCP y visor en vivo)

Uso:
  stockflow new <id> [--title T] [--causal]          crea un diagrama vacío
  stockflow create <archivo.json|-> [--replace] [--loops]
                                                 crea uno completo desde JSON (nodes/links/loops)
  stockflow apply <id> <archivo.json|->              agrega/actualiza elementos desde JSON
  stockflow add <id> <tipo> <etiqueta> [--id X] [--from N] [--to N] [--x 10 --y 20]
        tipos: stock|nivel, flow|flujo, aux, constant, exogenous, delay, table, variable
  stockflow link <id> <desde> <hacia> [+|-] [--curve 0.3] [--delay]
  stockflow loop <id> R|B [nodo1 nodo2 ...] [--label L]
  stockflow rm <id> <elemento...>                    elimina nodos, enlaces o lazos
  stockflow layout <id>                              recalcula el layout automático
  stockflow analyze <id>                             lazos (R/B) y advertencias de notación
  stockflow render <id> [-o salida.svg|pdf|eps|png] [--legend] [--style academic|modern] [--lang es|en]
        [--dpi 300] [--theme light|dark] [--animate] [--no-caption]
  stockflow meta <id> [--caption "…"] [--figure 3] [--source "…"] [--lang en] [--style modern]
  stockflow show <id>                                imprime el JSON
  stockflow ls                                       lista diagramas
  stockflow delete <id>
  stockflow open [id]                                abre el visor web (lo arranca si hace falta)
  stockflow serve [--port 4610]                      visor web en vivo
  stockflow mcp                                      servidor MCP por stdio
  stockflow notation                                 guía de símbolos

Diagramas en: ${api.store.DIR}  (STOCKFLOW_HOME para cambiarlo)`;

const argv = process.argv.slice(2);
const flags = {}, pos = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a.startsWith('--')) {
    const k = a.slice(2);
    if (i + 1 < argv.length && !argv[i + 1].startsWith('--') && !['causal', 'replace', 'static', 'animate', 'loops', 'delay', 'json', 'relayout', 'legend', 'modern', 'no-caption'].includes(k)) flags[k] = argv[++i];
    else flags[k] = true;
  } else if (a === '-o') flags.out = argv[++i];
  else pos.push(a);
}
const out = (o) => console.log(typeof o === 'string' ? o : JSON.stringify(o, null, 1));
const readJson = (f) => JSON.parse(f === '-' ? fs.readFileSync(0, 'utf8') : fs.readFileSync(f, 'utf8'));
const brief = (s) => {
  console.log(`✓ ${s.title} (${s.id}, ${s.type}) — ${s.counts.nodes} nodos, ${s.counts.links} enlaces, ${s.counts.loops} lazos`);
  for (const w of s.warnings) console.log(`  ⚠ ${w}`);
  console.log(`  ${s.url}`);
};

const [cmd, ...rest] = pos;
try {
  switch (cmd) {
    case 'new': brief(api.createDiagram({ id: rest[0], title: flags.title || rest[0], type: flags.causal ? 'causal' : 'forrester', replace: !!flags.replace })); break;
    case 'create': { const j = readJson(rest[0]); brief(api.createDiagram({ ...j, replace: !!flags.replace || j.replace, auto_loops: !!flags.loops || j.auto_loops })); break; }
    case 'apply': { const j = readJson(rest[1]); brief(api.updateDiagram({ id: rest[0], ...j })); break; }
    case 'add': {
      const [id, type, ...lab] = rest;
      const node = { type, label: lab.join(' ') };
      if (flags.id) node.id = flags.id;
      if (flags.from !== undefined) node.from = flags.from === true ? null : flags.from;
      if (flags.to !== undefined) node.to = flags.to === true ? null : flags.to;
      if (flags.x !== undefined) { node.x = Number(flags.x); node.y = Number(flags.y); }
      if (flags.units) node.units = flags.units;
      if (/^(flow|flujo|rate)$/i.test(type)) { node.from ??= null; node.to ??= null; }
      const r = api.updateDiagram({ id, nodes: [node] });
      console.log(`+ ${r.added.nodes.join(', ')}`); break;
    }
    case 'link': {
      const [id, from, to, pol] = rest;
      const r = api.updateDiagram({ id, links: [{ from, to, polarity: pol, curve: flags.curve !== undefined ? Number(flags.curve) : undefined, delay: flags.delay || undefined }] });
      console.log(r.added.links.length ? `+ ${r.added.links[0]}` : '~ enlace actualizado'); for (const w of r.warnings) console.log(`  ⚠ ${w}`); break;
    }
    case 'loop': {
      const [id, type, ...nodes] = rest;
      const r = api.updateDiagram({ id, loops: [{ type, nodes: nodes.length ? nodes : undefined, label: flags.label }] });
      console.log(`+ ${r.added.loops.join(', ')}`); break;
    }
    case 'rm': out(api.removeElements({ id: rest[0], ids: rest.slice(1) }).removed.join(', ') || 'nada eliminado'); break;
    case 'layout': brief(api.relayout({ id: rest[0] })); break;
    case 'analyze': {
      const r = api.analyze({ id: rest[0] });
      if (flags.json) { out(r); break; }
      console.log(`Lazos (${r.loops.length}):`);
      for (const l of r.loops) console.log(`  ${l.type}  ${l.path}`);
      console.log(r.warnings.length ? `Advertencias (${r.warnings.length}):` : 'Sin advertencias');
      for (const w of r.warnings) console.log(`  ⚠ ${w}`);
      break;
    }
    case 'render': {
      const o = { id: rest[0], out: flags.out, format: flags.format, theme: flags.theme, style: flags.style || (flags.modern ? 'modern' : undefined), lang: flags.lang, scale: Number(flags.scale || 2), dpi: flags.dpi ? Number(flags.dpi) : undefined };
      if (flags.static) o.animate = false; if (flags.animate) o.animate = true;
      if (flags.legend) o.legend = true;
      if (flags['no-caption']) o.caption = false;
      console.log(api.renderTo(o)); break;
    }
    case 'meta': {
      const r = api.updateDiagram({ id: rest[0], caption: flags.caption, figure: flags.figure, source: flags.source, lang: flags.lang, style: flags.style, title: flags.title, legend: flags.legend });
      console.log(`✓ ${r.title}`); break;
    }
    case 'show': out(api.store.load(rest[0])); break;
    case 'ls': case 'list': {
      const L = api.store.list();
      if (flags.json) { out(L); break; }
      if (!L.length) console.log('Sin diagramas. Prueba: stockflow create examples/poblacion.json');
      for (const d of L) console.log(`${d.id.padEnd(28)} ${d.type.padEnd(9)} ${String(d.nodes).padStart(3)} nodos  ${d.title}`);
      break;
    }
    case 'delete': api.store.del(rest[0]); console.log(`Eliminado ${rest[0]}`); break;
    case 'open': out((await api.openViewer(rest[0])).url); break;
    case 'serve': { const { serve } = await import('../src/server.js'); serve({ port: Number(flags.port || api.store.PORT), host: flags.host || '127.0.0.1' }); break; }
    case 'mcp': { const { startMcp } = await import('../src/mcp.js'); startMcp(); break; }
    case 'notation': console.log(NOTATION); break;
    case undefined: case 'help': case '-h': console.log(HELP); break;
    default: console.error(`Comando desconocido: ${cmd}\n`); console.log(HELP); process.exit(1);
  }
} catch (e) {
  console.error(`✗ ${e.message}`);
  process.exit(1);
}
