// Layout automático determinista: cadenas de niveles/flujos en filas + relajación por fuerzas para el resto.
import { shapeOf, bbox } from './geometry.js';
import { findLoops } from './model.js';

const GAP_X = 290, ROW_GAP = 250;

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

/** Coloca los nodos sin x/y (o todos si force=true). Muta el diagrama. */
export function layout(d, { force = false } = {}) {
  const nodes = d.nodes;
  if (!nodes.length) return d;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const fixed = new Set(force ? [] : nodes.filter((n) => Number.isFinite(n.x) && Number.isFinite(n.y) && !n.auto).map((n) => n.id));
  for (const n of nodes) if (!fixed.has(n.id)) { n.auto = true; if (n.type === 'flow') { delete n.fromCloud; delete n.toCloud; if (n.autoOrient) { delete n.orient; delete n.autoOrient; } } }
  for (const o of d.loops || []) if (force) { delete o.x; delete o.y; }
  const pos = new Map();
  for (const id of fixed) pos.set(id, { x: byId.get(id).x, y: byId.get(id).y });

  // 1) Cadenas de material: niveles conectados por flujos.
  const stocks = nodes.filter((n) => n.type === 'stock');
  const flows = nodes.filter((n) => n.type === 'flow');
  const nb = new Map(stocks.map((s) => [s.id, []]));
  for (const f of flows) if (f.from && f.to && nb.has(f.from) && nb.has(f.to)) { nb.get(f.from).push({ f, s: f.to, dir: 1 }); nb.get(f.to).push({ f, s: f.from, dir: -1 }); }
  const seen = new Set();
  const comps = [];
  for (const s of stocks) {
    if (seen.has(s.id)) continue;
    // BFS asignando columna/fila relativas.
    const comp = [], q = [s.id], cell = new Map([[s.id, { c: 0, r: 0 }]]);
    seen.add(s.id);
    const used = new Set(['0,0']);
    while (q.length) {
      const id = q.shift(); comp.push(id);
      const { c, r } = cell.get(id);
      for (const { s: o, dir } of nb.get(id)) {
        if (seen.has(o)) continue;
        seen.add(o);
        // preferir derecha/izquierda según dirección, si está ocupado bajar.
        let cand = [{ c: c + dir, r }, { c: c, r: r + 1 }, { c, r: r - 1 }, { c: c + dir, r: r + 1 }, { c: c + dir, r: r - 1 }];
        let pick = cand.find((p) => !used.has(`${p.c},${p.r}`));
        let k = 2;
        while (!pick) { pick = { c: c + dir * k, r }; if (used.has(`${pick.c},${pick.r}`)) pick = null; k++; }
        used.add(`${pick.c},${pick.r}`); cell.set(o, pick); q.push(o);
      }
    }
    comps.push({ ids: comp, cell });
  }
  // Ordenar componentes: más grandes primero; apilar verticalmente.
  comps.sort((a, b) => b.ids.length - a.ids.length);
  let yCursor = 0;
  const anyFixed = fixed.size > 0;
  let fixedMaxY = -Infinity;
  for (const id of fixed) fixedMaxY = Math.max(fixedMaxY, pos.get(id).y);
  if (anyFixed) yCursor = fixedMaxY + ROW_GAP;
  for (const comp of comps) {
    const free = comp.ids.filter((id) => !fixed.has(id));
    if (!free.length) continue;
    const anchor = comp.ids.find((id) => fixed.has(id));
    let ox = 0, oy = yCursor;
    if (anchor) { const a = pos.get(anchor), c = comp.cell.get(anchor); ox = a.x - c.c * GAP_X; oy = a.y - c.r * ROW_GAP; }
    const minC = Math.min(...comp.ids.map((id) => comp.cell.get(id).c));
    const rows = comp.ids.map((id) => comp.cell.get(id).r);
    const minR = Math.min(...rows), maxR = Math.max(...rows);
    for (const id of free) {
      const c = comp.cell.get(id);
      pos.set(id, { x: ox + (anchor ? c.c : c.c - minC) * GAP_X, y: oy + (anchor ? c.r : c.r - minR) * ROW_GAP });
    }
    if (!anchor) yCursor += (maxR - minR + 1) * ROW_GAP + 40;
  }

  // 2) Flujos: entre niveles, o al lado del nivel con nube al otro extremo.
  // lados ocupados de cada nivel (por flujos entre niveles y por vecinos en la grilla)
  const occ = new Map();
  const mark = (sid, dx, dy) => { if (!occ.has(sid)) occ.set(sid, new Set()); occ.get(sid).add(`${dx},${dy}`); };
  const dirTo = (a, b) => (Math.abs(b.x - a.x) >= Math.abs(b.y - a.y) ? [Math.sign(b.x - a.x), 0] : [0, Math.sign(b.y - a.y)]);
  for (const f of flows) {
    const A = f.from && pos.get(f.from), B = f.to && pos.get(f.to);
    if (A && B) { const [dx, dy] = dirTo(A, B); mark(f.from, dx, dy); mark(f.to, -dx, -dy); }
  }
  for (const f of flows) { // flujos fijados con nube también ocupan su lado
    if (!fixed.has(f.id)) continue;
    const s = f.from || f.to, S = s && pos.get(s);
    if (S && !(f.from && f.to)) { const [dx, dy] = dirTo(S, pos.get(f.id)); mark(s, dx, dy); }
  }
  for (const a of stocks) for (const b of stocks) { // vecinos cercanos en la grilla
    if (a === b) continue;
    const A = pos.get(a.id), B = pos.get(b.id);
    if (!A || !B) continue;
    if (Math.abs(A.y - B.y) < 10 && Math.abs(A.x - B.x) < GAP_X * 1.1) mark(a.id, Math.sign(B.x - A.x), 0);
    if (Math.abs(A.x - B.x) < 10 && Math.abs(A.y - B.y) < ROW_GAP * 1.1) mark(a.id, 0, Math.sign(B.y - A.y));
  }
  let orphanX = 0;
  const sorted = [...flows].sort((a, b) => (b.from && b.to ? 1 : 0) - (a.from && a.to ? 1 : 0));
  const sideFlows = new Map(); // "stock|dx,dy" -> [flujos]
  for (const f of sorted) {
    if (fixed.has(f.id)) continue;
    if (f.autoLabel) { delete f.labelSide; delete f.autoLabel; }
    const A = f.from && pos.get(f.from), B = f.to && pos.get(f.to);
    let p;
    if (A && B) {
      p = { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 };
      if (Math.abs(A.y - B.y) > 1 && Math.abs(A.x - B.x) > 1) p = { x: (A.x + B.x) / 2, y: A.y };
    } else if (A || B) {
      const sid = A ? f.from : f.to, S = A || B;
      const dirs = A ? [[1, 0], [0, 1], [0, -1], [-1, 0]] : [[-1, 0], [0, -1], [0, 1], [1, 0]];
      const used = occ.get(sid) || new Set();
      let pick = dirs.find(([dx, dy]) => !used.has(`${dx},${dy}`));
      if (pick) mark(sid, pick[0], pick[1]);
      else {
        // lados llenos: segunda tubería paralela arriba/abajo (si ese lado no lo usa un flujo entre niveles)
        const cand = [[0, A ? 1 : -1], [0, A ? -1 : 1]].find(([dx, dy]) => (sideFlows.get(`${sid}|${dx},${dy}`) || []).length === 1);
        pick = cand || [[1, 1], [-1, 1], [1, -1], [-1, -1]][(used.size + (A ? 0 : 1)) % 4];
      }
      const [dx, dy] = pick;
      const diag = dx && dy;
      p = diag ? { x: S.x + dx * 170, y: S.y + dy * 140 } : { x: S.x + dx * 150, y: S.y + dy * 120 };
      if (!diag) { const k = `${sid}|${dx},${dy}`; if (!sideFlows.has(k)) sideFlows.set(k, []); sideFlows.get(k).push(f); }
      if (!f.orient || f.autoOrient) { f.orient = dx ? 'h' : 'v'; f.autoOrient = true; }
    } else { p = { x: orphanX, y: yCursor }; orphanX += 260; }
    pos.set(f.id, p);
  }
  // dos flujos en el mismo lado vertical: tuberías paralelas con etiquetas hacia afuera
  for (const [k, fs] of sideFlows) {
    if (fs.length < 2) continue;
    const [sid, dir] = k.split('|');
    const [dx] = dir.split(',').map(Number);
    if (dx) continue;
    const st = byId.get(sid), w = shapeOf(st).w;
    fs.slice(0, 2).forEach((f, i) => {
      const p = pos.get(f.id);
      p.x = pos.get(sid).x + (i ? 1 : -1) * Math.max(26, w / 4);
      f.labelSide = i ? 'right' : 'left'; f.autoLabel = true;
    });
  }
  // orientación de los flujos entre niveles (para medir bien sus etiquetas)
  for (const f of flows) {
    if (fixed.has(f.id) || !(f.from && f.to) || (f.orient && !f.autoOrient)) continue;
    const A = pos.get(f.from), B = pos.get(f.to);
    if (A && B) { f.orient = Math.abs(A.x - B.x) >= Math.abs(A.y - B.y) ? 'h' : 'v'; f.autoOrient = true; }
  }
  // Separar flujos que cayeron en el mismo punto.
  const key = (p) => `${Math.round(p.x / 10)},${Math.round(p.y / 10)}`;
  const taken = new Map();
  for (const f of flows) {
    if (fixed.has(f.id)) continue;
    const p = pos.get(f.id);
    let k = key(p), i = 0;
    while (taken.has(k)) { i++; p.y += 70 * (i % 2 ? i : -i); k = key(p); }
    taken.set(k, f.id);
  }

  // 3) Resto: relajación por fuerzas.
  const links = (d.links || []).filter((l) => byId.has(l.from) && byId.has(l.to));
  const rest = nodes.filter((n) => !pos.has(n.id));
  const rand = rng(nodes.length * 7919 + links.length);
  const isCausal = d.type === 'causal' || (!stocks.length && !flows.length);
  if (rest.length) {
    if (isCausal && pos.size === 0) {
      // Orden circular siguiendo los ciclos: los nodos vecinos en un lazo quedan contiguos.
      const order = [];
      const loopsF = findLoops(d, 80).sort((a, b) => b.length - a.length);
      for (const l of loopsF) {
        const fresh = l.nodes.filter((id) => !order.includes(id));
        if (!fresh.length) continue;
        // insertar junto al primer nodo ya colocado del ciclo
        const anchorIdx = l.nodes.findIndex((id) => order.includes(id));
        if (anchorIdx < 0) order.push(...l.nodes);
        else {
          const rot = [...l.nodes.slice(anchorIdx), ...l.nodes.slice(0, anchorIdx)];
          const at = order.indexOf(rot[0]);
          order.splice(at + 1, 0, ...rot.slice(1).filter((id) => !order.includes(id)));
        }
      }
      for (const n of rest) if (!order.includes(n.id)) {
        const nb = links.find((l) => l.from === n.id || l.to === n.id);
        const o = nb && (nb.from === n.id ? nb.to : nb.from);
        const at = o ? order.indexOf(o) : -1;
        if (at >= 0) order.splice(at + 1, 0, n.id); else order.push(n.id);
      }
      rest.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
      const R = Math.max(160, rest.length * 52);
      rest.forEach((n, i) => { const a = (i / rest.length) * Math.PI * 2 - Math.PI / 2; pos.set(n.id, { x: Math.cos(a) * R, y: Math.sin(a) * R * 0.75 }); });
    } else {
      const placed = [...pos.values()];
      const cx = placed.reduce((s, p) => s + p.x, 0) / (placed.length || 1);
      const cy = placed.reduce((s, p) => s + p.y, 0) / (placed.length || 1);
      // varias pasadas para que nodos conectados a nodos aún no puestos también se ubiquen cerca
      for (let pass = 0; pass < 3; pass++) for (const n of rest) {
        if (pos.has(n.id) && pass < 2) continue;
        const ns = links.filter((l) => l.from === n.id || l.to === n.id).map((l) => (l.from === n.id ? l.to : l.from)).map((id) => pos.get(id)).filter(Boolean);
        if (!ns.length && pass < 2) continue;
        const mx = ns.length ? ns.reduce((s, p) => s + p.x, 0) / ns.length : cx;
        const my = ns.length ? ns.reduce((s, p) => s + p.y, 0) / ns.length : cy;
        const a = rand() * Math.PI * 2;
        pos.set(n.id, { x: mx + Math.cos(a) * 110, y: my - 90 + Math.sin(a) * 60 });
      }
    }
  }

  const movable = new Set(rest.map((n) => n.id));
  const boxes = new Map(nodes.map((n) => [n.id, bbox(n, shapeOf(n))]));
  const items = nodes.map((n) => ({ id: n.id, p: pos.get(n.id), b: boxes.get(n.id), m: movable.has(n.id) }));
  // nubes implícitas como obstáculos fijos
  for (const fl of flows) for (const k of ['from', 'to']) {
    if (fl[k]) continue;
    const V = pos.get(fl.id), other = fl[k === 'from' ? 'to' : 'from'] && pos.get(fl[k === 'from' ? 'to' : 'from']);
    const o = fl.orient || (other && Math.abs(other.y - V.y) > Math.abs(other.x - V.x) ? 'v' : 'h');
    const sg = other ? (o === 'h' ? Math.sign(V.x - other.x) : Math.sign(V.y - other.y)) || (k === 'from' ? -1 : 1) : k === 'from' ? -1 : 1;
    const c = o === 'h' ? { x: V.x + sg * 105, y: V.y } : { x: V.x, y: V.y + sg * 95 };
    items.push({ id: `${fl.id}:${k}`, p: c, b: { x0: -26, y0: -18, x1: 26, y1: 18 }, m: false });
  }
  const ideal = isCausal ? 170 : 150;
  const iters = Math.min(600, 150 + nodes.length * 8);
  for (let it = 0; it < iters; it++) {
    const T = 1 - it / iters;
    const F = new Map(items.map((i) => [i.id, { x: 0, y: 0 }]));
    // atracción por enlaces
    for (const l of links) {
      const a = pos.get(l.from), b = pos.get(l.to);
      const dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy) || 0.1;
      const f = (dist - ideal) * 0.04;
      F.get(l.from).x += (dx / dist) * f; F.get(l.from).y += (dy / dist) * f;
      F.get(l.to).x -= (dx / dist) * f; F.get(l.to).y -= (dy / dist) * f;
    }
    // repulsión
    for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
      const A = items[i], B = items[j];
      if (!A.m && !B.m) continue;
      let dx = B.p.x - A.p.x, dy = B.p.y - A.p.y;
      let dist = Math.hypot(dx, dy);
      if (dist < 0.01) { dx = rand() - 0.5; dy = rand() - 0.5; dist = 0.5; }
      const rep = 9000 / (dist * dist);
      // solapamiento de cajas → empuje fuerte
      const ox = Math.min(A.p.x + A.b.x1, B.p.x + B.b.x1) - Math.max(A.p.x + A.b.x0, B.p.x + B.b.x0) + 24;
      const oy = Math.min(A.p.y + A.b.y1, B.p.y + B.b.y1) - Math.max(A.p.y + A.b.y0, B.p.y + B.b.y0) + 18;
      const ov = ox > 0 && oy > 0 ? Math.min(ox, oy) * 0.5 : 0;
      const f = Math.min(rep + ov, 60);
      F.get(A.id).x -= (dx / dist) * f; F.get(A.id).y -= (dy / dist) * f;
      F.get(B.id).x += (dx / dist) * f; F.get(B.id).y += (dy / dist) * f;
    }
    // evitar quedar encima de tuberías de flujo (segmento nivel–flujo)
    for (const fl of flows) {
      const segs = [];
      const pf = pos.get(fl.id);
      for (const k of ['from', 'to']) {
        if (fl[k] && pos.get(fl[k])) segs.push([pos.get(fl[k]), pf]);
        else if (!fl[k]) { const o = fl.orient === 'v' ? { x: 0, y: 105 } : { x: 105, y: 0 }; const sg = k === 'from' ? -1 : 1; segs.push([pf, { x: pf.x + o.x * sg, y: pf.y + o.y * sg }]); }
      }
      for (const it2 of items) {
        if (!it2.m) continue;
        for (const [a, b] of segs) {
          const B2 = it2.b;
          const cx = it2.p.x + (B2.x0 + B2.x1) / 2, cy = it2.p.y + (B2.y0 + B2.y1) / 2;
          const rx = (B2.x1 - B2.x0) / 2 + 16, ry = (B2.y1 - B2.y0) / 2 + 16;
          const fo = F.get(it2.id);
          if (Math.abs(a.y - b.y) < 2) { // tubería horizontal
            if (cx > Math.min(a.x, b.x) - rx && cx < Math.max(a.x, b.x) + rx && Math.abs(cy - a.y) < ry) fo.y += (Math.sign(cy - a.y) || -1) * (ry - Math.abs(cy - a.y)) * 0.4;
          } else if (Math.abs(a.x - b.x) < 2) {
            if (cy > Math.min(a.y, b.y) - ry && cy < Math.max(a.y, b.y) + ry && Math.abs(cx - a.x) < rx) fo.x += (Math.sign(cx - a.x) || 1) * (rx - Math.abs(cx - a.x)) * 0.4;
          } else {
            const vx = b.x - a.x, vy = b.y - a.y, L2 = vx * vx + vy * vy || 1;
            const t = Math.max(0, Math.min(1, ((cx - a.x) * vx + (cy - a.y) * vy) / L2));
            const dx = cx - (a.x + vx * t), dy = cy - (a.y + vy * t), dist = Math.hypot(dx, dy) || 0.1;
            if (dist < 50) { fo.x += (dx / dist) * (50 - dist) * 0.3; fo.y += (dy / dist) * (50 - dist) * 0.3; }
          }
        }
      }
    }
    const step = 8 * T + 0.5;
    for (const i of items) if (i.m) {
      const f = F.get(i.id); const m = Math.hypot(f.x, f.y);
      if (m > 0) { i.p.x += (f.x / m) * Math.min(m, step * 3); i.p.y += (f.y / m) * Math.min(m, step * 3); }
    }
  }
  // pasada final de colisiones duras entre cajas
  for (let it = 0; it < 80; it++) {
    let moved = false;
    for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
      const A = items[i], B = items[j];
      if (!A.m && !B.m) continue;
      const ox = Math.min(A.p.x + A.b.x1, B.p.x + B.b.x1) - Math.max(A.p.x + A.b.x0, B.p.x + B.b.x0) + 16;
      const oy = Math.min(A.p.y + A.b.y1, B.p.y + B.b.y1) - Math.max(A.p.y + A.b.y0, B.p.y + B.b.y0) + 12;
      if (ox <= 0 || oy <= 0) continue;
      moved = true;
      const share = A.m && B.m ? 0.5 : 1;
      const acx = A.p.x + (A.b.x0 + A.b.x1) / 2, bcx = B.p.x + (B.b.x0 + B.b.x1) / 2;
      const acy = A.p.y + (A.b.y0 + A.b.y1) / 2, bcy = B.p.y + (B.b.y0 + B.b.y1) / 2;
      if (ox < oy) { const sg = Math.sign(bcx - acx) || 1; if (A.m) A.p.x -= sg * ox * share; if (B.m) B.p.x += sg * ox * share; }
      else { const sg = Math.sign(bcy - acy) || 1; if (A.m) A.p.y -= sg * oy * share; if (B.m) B.p.y += sg * oy * share; }
    }
    if (!moved) break;
  }
  // los que sigan solapados buscan el hueco libre más cercano (espiral)
  const overlapsAt = (A, px, py) => items.some((B) => B !== A && Math.min(px + A.b.x1, B.p.x + B.b.x1) - Math.max(px + A.b.x0, B.p.x + B.b.x0) + 14 > 0 && Math.min(py + A.b.y1, B.p.y + B.b.y1) - Math.max(py + A.b.y0, B.p.y + B.b.y0) + 10 > 0);
  const pipeSegs = [];
  for (const fl of flows) { const pf = pos.get(fl.id); for (const k of ['from', 'to']) if (fl[k] && pos.get(fl[k])) pipeSegs.push([pos.get(fl[k]), pf]); }
  const onPipe = (A, px, py) => pipeSegs.some(([a, b]) => {
    const x0 = Math.min(a.x, b.x) - 4, x1 = Math.max(a.x, b.x) + 4, y0 = Math.min(a.y, b.y) - 4, y1 = Math.max(a.y, b.y) + 4;
    return px + A.b.x1 > x0 && px + A.b.x0 < x1 && py + A.b.y1 > y0 && py + A.b.y0 < y1;
  });
  for (const A of items) {
    if (!A.m || !overlapsAt(A, A.p.x, A.p.y)) continue;
    let done = false;
    for (let r = 16; r <= 480 && !done; r += 16) for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2, px = A.p.x + Math.cos(a) * r, py = A.p.y + Math.sin(a) * r;
      if (!overlapsAt(A, px, py) && !onPipe(A, px, py)) { A.p.x = px; A.p.y = py; done = true; break; }
    }
  }
  for (const n of nodes) { const p = pos.get(n.id); n.x = Math.round(p.x); n.y = Math.round(p.y); }
  // Normalizar al origen si todo era nuevo
  if (!anyFixed) {
    const minX = Math.min(...nodes.map((n) => n.x + boxes.get(n.id).x0));
    const minY = Math.min(...nodes.map((n) => n.y + boxes.get(n.id).y0));
    for (const n of nodes) { n.x += Math.round(80 - minX); n.y += Math.round(80 - minY); }
  }
  return d;
}
