// Modelo de diagrama: normalización, validación y operaciones (isomórfico: Node y navegador).

export const NODE_TYPES = ['stock', 'flow', 'aux', 'constant', 'exogenous', 'delay', 'table', 'cloud', 'variable'];

const ALIASES = {
  stock: 'stock', nivel: 'stock', level: 'stock', acumulador: 'stock',
  flow: 'flow', flujo: 'flow', rate: 'flow', tasa: 'flow', valve: 'flow',
  aux: 'aux', auxiliar: 'aux', auxiliary: 'aux', 'v.auxiliar': 'aux',
  constant: 'constant', constante: 'constant', parameter: 'constant', parametro: 'constant', 'parámetro': 'constant',
  exogenous: 'exogenous', exogena: 'exogenous', 'exógena': 'exogenous', 'v.exogena': 'exogenous',
  delay: 'delay', retardo: 'delay', retraso: 'delay',
  table: 'table', tabla: 'table', lookup: 'table', graph: 'table',
  cloud: 'cloud', nube: 'cloud', source: 'cloud', sink: 'cloud',
  variable: 'variable', var: 'variable', causal: 'variable', factor: 'variable',
};

export function normType(t) {
  const k = String(t || '').trim().toLowerCase();
  const r = ALIASES[k];
  if (!r) throw new Error(`Tipo de nodo desconocido: "${t}". Usa uno de: ${NODE_TYPES.join(', ')}`);
  return r;
}

export function normPolarity(p) {
  if (p === undefined || p === null || p === '') return null;
  const s = String(p).trim();
  if (['+', 'pos', 'positive', 'positiva', 'positivo', 's', 'same', '1'].includes(s.toLowerCase())) return '+';
  if (['-', '−', 'neg', 'negative', 'negativa', 'negativo', 'o', 'opposite', '-1'].includes(s.toLowerCase())) return '-';
  throw new Error(`Polaridad inválida: "${p}" (usa "+" o "-")`);
}

export function slug(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 48) || 'n';
}

function uniqueId(base, taken) {
  let id = base, i = 2;
  while (taken.has(id)) id = `${base}_${i++}`;
  taken.add(id);
  return id;
}

export function emptyDiagram(id, title = '', type = 'forrester') {
  return { id, title: title || id, type: type === 'causal' ? 'causal' : 'forrester', nodes: [], links: [], loops: [], updated: Date.now() };
}

const num = (v) => (v === undefined || v === null || v === '' || Number.isNaN(Number(v)) ? undefined : Number(v));

function cleanNode(raw, prev) {
  const n = { ...(prev || {}) };
  if (raw.type !== undefined) n.type = normType(raw.type);
  if (raw.label !== undefined) n.label = String(raw.label);
  if (raw.name !== undefined && raw.label === undefined) n.label = String(raw.name);
  for (const k of ['x', 'y']) { if (raw[k] !== undefined) { const v = num(raw[k]); if (v === undefined) delete n[k]; else { n[k] = v; delete n.auto; } } }
  if (raw.note !== undefined) n.note = String(raw.note);
  if (raw.equation !== undefined) n.equation = String(raw.equation);
  if (raw.units !== undefined) n.units = String(raw.units);
  if (raw.color !== undefined) n.color = raw.color ? String(raw.color) : undefined;
  if (raw.shadow !== undefined) n.shadow = !!raw.shadow; // copia "<Variable>" (fantasma)
  if (n.type === 'flow') {
    for (const k of ['from', 'to']) if (raw[k] !== undefined) n[k] = raw[k] === null || raw[k] === '' || raw[k] === 'cloud' || raw[k] === 'nube' ? null : String(raw[k]);
    if (n.from === undefined) n.from = null;
    if (n.to === undefined) n.to = null;
    for (const k of ['fromCloud', 'toCloud']) if (raw[k] !== undefined) n[k] = raw[k] && num(raw[k].x) !== undefined ? { x: num(raw[k].x), y: num(raw[k].y) } : undefined;
    if (raw.orient !== undefined) n.orient = ['h', 'v'].includes(raw.orient) ? raw.orient : undefined;
    if (raw.labelSide !== undefined) { n.labelSide = ['left', 'right'].includes(raw.labelSide) ? raw.labelSide : undefined; delete n.autoLabel; }
  }
  for (const k of Object.keys(n)) if (n[k] === undefined) delete n[k];
  return n;
}

function cleanLink(raw, prev) {
  const l = { ...(prev || {}) };
  if (raw.from !== undefined) l.from = String(raw.from);
  if (raw.to !== undefined) l.to = String(raw.to);
  if (raw.polarity !== undefined || raw.pol !== undefined || raw.sign !== undefined) l.polarity = normPolarity(raw.polarity ?? raw.pol ?? raw.sign);
  if (raw.curve !== undefined) { const v = num(raw.curve); if (v === undefined) delete l.curve; else l.curve = Math.max(-1.5, Math.min(1.5, v)); }
  if (raw.delay !== undefined) l.delay = !!raw.delay; // marca de retardo ‖ en causal
  if (raw.label !== undefined) l.label = String(raw.label);
  if (raw.style !== undefined) l.style = ['dashed', 'solid'].includes(raw.style) ? raw.style : undefined;
  for (const k of Object.keys(l)) if (l[k] === undefined || l[k] === null) { if (k !== 'polarity') delete l[k]; }
  if (l.polarity === null) delete l.polarity;
  return l;
}

function cleanLoop(raw, prev) {
  const o = { ...(prev || {}) };
  if (raw.type !== undefined || raw.kind !== undefined) {
    const t = String(raw.type ?? raw.kind).toUpperCase();
    o.type = t.startsWith('R') || t === '+' ? 'R' : 'B';
  }
  if (raw.label !== undefined) o.label = String(raw.label);
  if (raw.nodes !== undefined) o.nodes = Array.isArray(raw.nodes) ? raw.nodes.map(String) : undefined;
  for (const k of ['x', 'y']) { if (raw[k] !== undefined) { const v = num(raw[k]); if (v === undefined) delete o[k]; else o[k] = v; } }
  if (raw.dir !== undefined) o.dir = raw.dir === 'ccw' ? 'ccw' : 'cw';
  if (!o.type) o.type = 'R';
  for (const k of Object.keys(o)) if (o[k] === undefined) delete o[k];
  return o;
}

/** Inserta o actualiza nodos, enlaces y lazos (por id). Los nodos pueden referenciarse por id o por etiqueta. */
export const META_KEYS = ['caption', 'figure', 'source', 'lang', 'style', 'legend'];
export function setMeta(d, raw = {}) {
  for (const k of META_KEYS) if (raw[k] !== undefined) {
    if (raw[k] === null || raw[k] === '') delete d[k];
    else if (k === 'lang') d.lang = raw.lang === 'en' ? 'en' : 'es';
    else if (k === 'legend') d.legend = raw.legend === true || raw.legend === 'true' || raw.legend === '1';
    else if (k === 'style') d.style = raw.style === 'modern' ? 'modern' : 'academic';
    else d[k] = String(raw[k]);
  }
}

export function upsert(d, { nodes = [], links = [], loops = [], title, type, ...meta } = {}) {
  setMeta(d, meta);
  if (title !== undefined) d.title = String(title);
  if (type !== undefined) d.type = type === 'causal' ? 'causal' : 'forrester';
  const ids = new Set(d.nodes.map((n) => n.id));
  const byId = new Map(d.nodes.map((n) => [n.id, n]));
  const added = { nodes: [], links: [], loops: [] };
  for (const raw of nodes) {
    if (!raw || typeof raw !== 'object') continue;
    const prev = raw.id !== undefined ? byId.get(String(raw.id)) : undefined;
    if (prev) { Object.assign(prev, cleanNode(raw, prev)); continue; }
    if (raw.type === undefined) raw.type = d.type === 'causal' ? 'variable' : 'aux';
    if (raw.label === undefined && raw.name === undefined) raw.label = raw.id;
    const n = cleanNode(raw);
    n.id = raw.id !== undefined ? uniqueId(String(raw.id), ids) : uniqueId(slug(n.label), ids);
    d.nodes.push(n); byId.set(n.id, n); added.nodes.push(n.id);
  }
  const resolve = (ref) => {
    if (ref === null || ref === undefined) return ref;
    const s = String(ref);
    if (byId.has(s)) return s;
    const low = s.toLowerCase();
    const hit = d.nodes.find((n) => (n.label || '').toLowerCase() === low) || d.nodes.find((n) => n.id === slug(s));
    if (!hit) throw new Error(`Nodo no encontrado: "${s}"`);
    return hit.id;
  };
  for (const n of d.nodes) if (n.type === 'flow') { n.from = n.from ? resolve(n.from) : null; n.to = n.to ? resolve(n.to) : null; }
  d.links ||= [];
  const linkIds = new Set(d.links.map((l) => l.id));
  for (const raw of links) {
    if (!raw || typeof raw !== 'object') continue;
    let prev = raw.id !== undefined ? d.links.find((l) => l.id === String(raw.id)) : undefined;
    const from = raw.from !== undefined ? resolve(raw.from) : prev?.from;
    const to = raw.to !== undefined ? resolve(raw.to) : prev?.to;
    if (!prev && raw.id === undefined) prev = d.links.find((l) => l.from === from && l.to === to);
    if (prev) { Object.assign(prev, cleanLink({ ...raw, from, to }, prev)); if (raw.polarity === null) delete prev.polarity; continue; }
    if (!from || !to) throw new Error('Cada enlace necesita "from" y "to"');
    if (from === to) throw new Error(`Enlace de "${from}" a sí mismo`);
    const l = cleanLink({ ...raw, from, to });
    l.id = uniqueId(raw.id !== undefined ? String(raw.id) : `${from}__${to}`, linkIds);
    d.links.push(l); added.links.push(l.id);
  }
  d.loops ||= [];
  const loopIds = new Set(d.loops.map((l) => l.id));
  for (const raw of loops) {
    if (!raw || typeof raw !== 'object') continue;
    const r = { ...raw };
    if (Array.isArray(r.nodes)) r.nodes = r.nodes.map(resolve);
    const key = (ns) => (ns || []).slice().sort().join('|');
    const prev = raw.id !== undefined ? d.loops.find((l) => l.id === String(raw.id))
      : r.nodes?.length ? d.loops.find((l) => l.nodes && key(l.nodes) === key(r.nodes)) : undefined;
    if (prev) { Object.assign(prev, cleanLoop(r, prev)); continue; }
    const o = cleanLoop(r);
    o.id = uniqueId(raw.id !== undefined ? String(raw.id) : `${o.type}${d.loops.filter((x) => x.type === o.type).length + 1}`, loopIds);
    d.loops.push(o); added.loops.push(o.id);
  }
  d.updated = Date.now();
  return added;
}

/** Elimina nodos (y sus enlaces/flujos colgantes), enlaces o lazos por id. */
export function remove(d, ids) {
  const set = new Set(ids.map(String));
  const removed = [];
  d.nodes = d.nodes.filter((n) => (set.has(n.id) ? (removed.push(n.id), false) : true));
  for (const n of d.nodes) if (n.type === 'flow') { if (set.has(n.from)) n.from = null; if (set.has(n.to)) n.to = null; }
  d.links = d.links.filter((l) => (set.has(l.id) ? (removed.push(l.id), false) : !(set.has(l.from) || set.has(l.to))));
  d.loops = d.loops.filter((l) => (set.has(l.id) ? (removed.push(l.id), false) : true));
  for (const o of d.loops) if (o.nodes) o.nodes = o.nodes.filter((x) => !set.has(x));
  d.updated = Date.now();
  return removed;
}

/** Grafo dirigido de influencias: enlaces de información + flujos (flujo→nivel destino +, flujo→nivel origen −). */
export function influenceEdges(d) {
  const e = d.links.map((l) => ({ from: l.from, to: l.to, polarity: l.polarity || null }));
  for (const n of d.nodes) if (n.type === 'flow') {
    if (n.to) e.push({ from: n.id, to: n.to, polarity: '+', material: true });
    if (n.from) e.push({ from: n.id, to: n.from, polarity: '-', material: true });
  }
  return e;
}

/** Encuentra ciclos elementales (Johnson simplificado, con tope) y su polaridad. */
export function findLoops(d, max = 200) {
  const edges = influenceEdges(d);
  const adj = new Map();
  for (const e of edges) { if (!adj.has(e.from)) adj.set(e.from, []); adj.get(e.from).push(e); }
  const order = d.nodes.map((n) => n.id);
  const idx = new Map(order.map((id, i) => [id, i]));
  const loops = [];
  for (let s = 0; s < order.length && loops.length < max; s++) {
    const start = order[s];
    const stack = [[start, 0]];
    const path = [start], pathE = [], onPath = new Set([start]);
    const dfs = (v) => {
      if (loops.length >= max) return;
      for (const e of adj.get(v) || []) {
        const w = e.to;
        if (!idx.has(w) || idx.get(w) < s) continue;
        if (w === start) {
          const es = [...pathE, e];
          const neg = es.filter((x) => x.polarity === '-').length;
          const unknown = es.some((x) => !x.polarity);
          loops.push({ nodes: [...path], type: unknown ? '?' : neg % 2 ? 'B' : 'R', length: es.length });
        } else if (!onPath.has(w)) {
          onPath.add(w); path.push(w); pathE.push(e);
          dfs(w);
          onPath.delete(w); path.pop(); pathE.pop();
        }
      }
    };
    void stack;
    dfs(start);
  }
  return loops;
}

/** Revisa coherencia según la notación de Forrester. */
export function validate(d) {
  const warn = [];
  const byId = new Map(d.nodes.map((n) => [n.id, n]));
  const label = (id) => byId.get(id)?.label || id;
  for (const l of d.links) {
    if (!byId.has(l.from) || !byId.has(l.to)) warn.push(`Enlace ${l.id} apunta a un nodo inexistente`);
    const t = byId.get(l.to);
    if (d.type === 'forrester' && t?.type === 'stock') warn.push(`"${label(l.from)}" → nivel "${t.label}": a un nivel solo lo cambian flujos (canal de material), no información`);
    if (t?.type === 'constant' || t?.type === 'exogenous') warn.push(`"${t.label}" es ${t.type === 'constant' ? 'constante' : 'exógena'} y no debería recibir enlaces`);
    if (d.type === 'causal' && !l.polarity) warn.push(`Enlace causal "${label(l.from)}" → "${label(l.to)}" sin polaridad`);
  }
  for (const n of d.nodes) {
    if (n.type === 'flow') {
      for (const k of ['from', 'to']) if (n[k] && byId.get(n[k])?.type !== 'stock') warn.push(`Flujo "${n.label}": "${k}" debe ser un nivel o null (nube)`);
      if (!n.from && !n.to) warn.push(`Flujo "${n.label}" no conecta ningún nivel`);
      if (!d.links.some((l) => l.to === n.id)) warn.push(`Flujo "${n.label}" no tiene variables que lo determinen`);
    }
    if (n.type === 'stock' && !d.nodes.some((f) => f.type === 'flow' && (f.from === n.id || f.to === n.id))) warn.push(`Nivel "${n.label}" no tiene flujos de entrada ni salida`);
    const deg = d.links.filter((l) => l.from === n.id || l.to === n.id).length;
    if (!deg && !['stock', 'flow', 'cloud'].includes(n.type)) warn.push(`"${n.label}" está aislado`);
  }
  return warn;
}

export const NOTATION = `Notación (Forrester / dinámica de sistemas):
- stock (nivel): rectángulo; acumula. Solo cambia por flujos.
- flow (flujo): válvula sobre una tubería doble (canal de material) de "from" a "to"; null = nube (fuente/sumidero).
- aux (variable auxiliar): círculo.
- constant (constante/parámetro): línea con círculo pequeño.
- exogenous (variable exógena): doble círculo.
- delay (retardo): caja con tres celdas.
- table (tabla/lookup): icono de gráfico.
- cloud (nube): fuente o sumidero explícito (normalmente implícito con from/to null).
- variable: nodo de texto para diagramas causales.
Enlaces (links): canal de información (flecha discontinua curva) con polaridad opcional "+"/"-"; en tipo "causal" se dibujan sólidos.
Lazos (loops): R (refuerzo) o B (balance), se ubican solos en el centro del ciclo si das "nodes".`;
