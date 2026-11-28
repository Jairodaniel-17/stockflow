// Render SVG (isomórfico). Sin dependencias, pensado para ser instantáneo.
import { shapeOf, bbox, inside, edgePoint, qbez, qtan, qsplit, FONT, textWidth } from './geometry.js';

const MODERN = {
  light: { bg: '#ffffff', ink: '#1c2230', muted: '#6b7383', info: '#2f6bff', pipe: '#1c2230', stock: '#f3f5fa', surface: '#ffffff', accent: '#2f6bff', liquid: '#2f6bff', pos: '#0f9d6b', neg: '#e5383b', loopR: '#ff7a1a', loopB: '#7c4dff', grid: '#eef0f5', particle: '#2f6bff' },
  dark: { bg: '#0b0e14', ink: '#e7ecf3', muted: '#8b94a7', info: '#6f9dff', pipe: '#cfd6e2', stock: '#141a24', surface: '#0f141c', accent: '#6f9dff', liquid: '#6f9dff', pos: '#3ddc97', neg: '#ff6b6e', loopR: '#ffa04d', loopB: '#a98bff', grid: '#161c27', particle: '#9fc0ff' },
};
// Académico: monocromo, apto para impresión en escala de grises y revistas.
const ACADEMIC = {
  light: { bg: '#ffffff', ink: '#000000', muted: '#555555', info: '#000000', pipe: '#000000', stock: '#ffffff', surface: '#ffffff', accent: '#1f5fd6', liquid: '#000000', pos: '#000000', neg: '#000000', loopR: '#000000', loopB: '#000000', grid: '#f0f0f0', particle: '#000000' },
  dark: { bg: '#121212', ink: '#f2f2f2', muted: '#a8a8a8', info: '#f2f2f2', pipe: '#f2f2f2', stock: '#121212', surface: '#121212', accent: '#7aa7ff', liquid: '#f2f2f2', pos: '#f2f2f2', neg: '#f2f2f2', loopR: '#f2f2f2', loopB: '#f2f2f2', grid: '#1c1c1c', particle: '#f2f2f2' },
};
export const THEMES = MODERN;
export const PALETTES = { modern: MODERN, academic: ACADEMIC };
export const STYLES = ['academic', 'modern'];

const SERIF = '"Latin Modern Roman","CMU Serif","Times New Roman","Liberation Serif","Nimbus Roman","TeX Gyre Termes","Noto Serif",serif';
const SANS = 'Inter,"Segoe UI",system-ui,-apple-system,"Noto Sans",Roboto,sans-serif';
const STYLE_SPEC = {
  modern: { font: SANS, shape: 1.6, info: 1.5, causal: 1.7, pipeO: 8, pipeI: 4, valve: 1.5, AL: 10, AW: 4.6, notch: 2.5, pAL: 13, pAW: 9, stockR: 7, liquid: true, polBadge: true, dash: '6 5', halo: 4, loopW: 2, loopR: 14, title: true, cloud: 'muted' },
  academic: { font: SERIF, shape: 1.15, info: 0.95, causal: 1.05, pipeO: 6.4, pipeI: 3.2, valve: 1.1, AL: 9, AW: 3.3, notch: 1.6, pAL: 10, pAW: 6.5, stockR: 0, liquid: false, polBadge: false, dash: '4.5 3', halo: 3.5, loopW: 1.15, loopR: 13, title: false, cloud: 'ink' },
};
const I18N = {
  es: { fig: 'Figura', src: 'Fuente', stock: 'Nivel', flow: 'Flujo', aux: 'Variable auxiliar', constant: 'Constante', exogenous: 'Variable exógena', delay: 'Retardo', table: 'Tabla', cloud: 'Fuente / sumidero', info: 'Canal de información', material: 'Canal de material', R: 'Lazo de refuerzo', B: 'Lazo de balance', pos: 'Relación positiva', neg: 'Relación negativa', causal: 'Relación causal' },
  en: { fig: 'Figure', src: 'Source', stock: 'Stock (level)', flow: 'Flow (rate)', aux: 'Auxiliary variable', constant: 'Constant', exogenous: 'Exogenous variable', delay: 'Delay', table: 'Lookup table', cloud: 'Source / sink', info: 'Information link', material: 'Material flow', R: 'Reinforcing loop', B: 'Balancing loop', pos: 'Positive link', neg: 'Negative link', causal: 'Causal link' },
};

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const f = (v) => (Math.round(v * 10) / 10).toString();
const P = (p) => `${f(p.x)},${f(p.y)}`;

function cssVars(t) { return Object.entries(t).map(([k, v]) => `--${k}:${v}`).join(';'); }

function styleBlock(opts, ST) {
  const theme = opts.theme || 'light';
  const PAL = PALETTES[opts.style] || MODERN;
  let vars;
  if (theme === 'auto') vars = `.fj{${cssVars(PAL.light)}}@media (prefers-color-scheme:dark){.fj{${cssVars(PAL.dark)}}}`;
  else vars = `.fj{${cssVars(PAL[theme] || PAL.light)}}`;
  const dashLen = ST.dash.split(' ').reduce((a, b) => a + Number(b), 0);
  const anim = opts.animate ? `
.fj .il .ln{animation:fjdash 1.1s linear infinite}
.fj.causal .il .ln{stroke-dasharray:none;animation:none}
.fj .wave{animation:fjwave 3.2s linear infinite}
.fj .loop .arc{transform-box:fill-box;transform-origin:center;animation:fjspin 9s linear infinite}
.fj .loop.ccw .arc{animation-direction:reverse}
@keyframes fjdash{to{stroke-dashoffset:-${dashLen}}}
@keyframes fjwave{from{transform:translateX(0)}to{transform:translateX(-40px)}}
@keyframes fjspin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.fj *{animation:none!important}.fj .pt{display:none}}` : '';
  const intro = opts.intro ? `
.fj .n,.fj .loop{transform-box:fill-box;transform-origin:center;animation:fjpop .55s cubic-bezier(.2,.9,.3,1.25) backwards;animation-delay:calc(var(--i)*22ms)}
.fj .il,.fj .pipe{animation:fjfade .7s ease backwards;animation-delay:calc(var(--i)*22ms + 120ms)}
@keyframes fjpop{from{opacity:0;transform:scale(.6)}}
@keyframes fjfade{from{opacity:0}}` : '';
  return `<style>${vars}
.fj{font-family:${ST.font};font-size:${FONT}px}
.fj text{fill:var(--ink);paint-order:stroke;stroke:var(--bg);stroke-width:${ST.halo}px;stroke-linejoin:round}
.fj text{font-family:${ST.font}}
.fj .in text,.fj text.in{stroke:none}
.fj .shape{fill:var(--surface);stroke:var(--ink);stroke-width:${ST.shape}}
.fj .stock .shape{fill:var(--stock)}
.fj .il .ln{fill:none;stroke:var(--info);stroke-width:${ST.info};stroke-linecap:${opts.style === 'academic' ? 'butt' : 'round'};stroke-dasharray:${ST.dash}}
.fj.causal .il .ln{stroke-width:${ST.causal};stroke-dasharray:none}
.fj .il .ah{fill:var(--info)}
.fj .pol circle{fill:var(--bg);stroke-width:1.3}
.fj .pol.p circle{stroke:var(--pos)}.fj .pol.p text{fill:var(--pos)}
.fj .pol.m circle{stroke:var(--neg)}.fj .pol.m text{fill:var(--neg)}
.fj .pol text{stroke:none;font-weight:700;font-size:12px}
.fj .pol.t text{font-weight:400;font-size:15px;stroke:var(--bg);stroke-width:3px;fill:var(--ink)}
.fj .pipe .o{fill:none;stroke:var(--pipe);stroke-width:${ST.pipeO};stroke-linejoin:miter}
.fj .pipe .i{fill:none;stroke:var(--bg);stroke-width:${ST.pipeI};stroke-linejoin:miter}
.fj .pipe .ah{fill:var(--pipe)}
.fj .pt{fill:var(--particle)}
.fj .valve path{fill:var(--surface);stroke:var(--ink);stroke-width:${ST.valve};stroke-linejoin:miter}
.fj .cloud path{fill:var(--surface);stroke:var(--${ST.cloud});stroke-width:${ST.shape}}
.fj .shadow text{fill:var(--muted);font-style:italic}
.fj .loop .arc{fill:none;stroke-width:${ST.loopW};stroke-linecap:round}
.fj .loop.R .arc,.fj .loop.R .lh{stroke:var(--loopR);fill:none}.fj .loop.R .ahd{fill:var(--loopR)}.fj .loop.R .lt{fill:var(--loopR)}
.fj .loop.B .arc{stroke:var(--loopB)}.fj .loop.B .ahd{fill:var(--loopB)}.fj .loop.B .lt{fill:var(--loopB)}
.fj .loop .lt{font-weight:${opts.style === 'academic' ? 700 : 800};font-size:${opts.style === 'academic' ? 13 : 14}px;stroke:none}
.fj .loop .ll{font-size:11px;fill:var(--muted)${opts.style === 'academic' ? ';font-style:italic' : ''}}
.fj .title{font-size:20px;font-weight:700;letter-spacing:-.01em}
.fj .cap{font-size:13px}.fj .cap .fn{font-weight:700}.fj .src{font-size:11.5px;font-style:italic}
.fj .leg text{font-size:11.5px;stroke:none}.fj .leg .lf{fill:none;stroke:var(--muted);stroke-width:.6}
.fj .liq{fill:var(--liquid);opacity:.13}
.fj .sel .shape,.fj .sel .valve path{stroke:var(--accent);stroke-width:2.4}
${anim}${intro}</style>`;
}

function textLines(lines, cx, cy, cls = '') {
  const lh = FONT * 1.25;
  const y0 = cy - ((lines.length - 1) * lh) / 2;
  return `<text class="${cls}" text-anchor="middle" dominant-baseline="central">${lines.map((l, i) => `<tspan x="${f(cx)}" y="${f(y0 + i * lh)}">${esc(l)}</tspan>`).join('')}</text>`;
}

const CLOUD = 'M-13,9 C-21,9 -22,-1 -15,-3 C-16,-11 -6,-14 -2,-8 C1,-15 13,-14 13,-5 C20,-6 23,4 16,8 C15,12 8,12 6,9 C2,13 -9,13 -13,9 Z';

/** Calcula geometría resuelta (posiciones, nubes implícitas, tuberías). */
export function resolve(d) {
  const nodes = d.nodes.map((n) => ({ ...n, x: n.x ?? 0, y: n.y ?? 0 }));
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const shapes = new Map(nodes.map((n) => [n.id, shapeOf(n, d.type)]));
  const clouds = [];
  const pipes = [];
  for (const fl of nodes) {
    if (fl.type !== 'flow') continue;
    const V = { x: fl.x, y: fl.y };
    const S0 = fl.from && byId.get(fl.from), T0 = fl.to && byId.get(fl.to);
    let orient = fl.orient;
    const ref = S0 || T0;
    if (!orient) {
      if (S0 && T0) orient = Math.abs(S0.x - T0.x) >= Math.abs(S0.y - T0.y) ? 'h' : 'v';
      else if (ref) orient = Math.abs(ref.x - V.x) >= Math.abs(ref.y - V.y) ? 'h' : 'v';
      else orient = 'h';
    }
    const cloudAt = (end, other, saved) => {
      if (saved) return { x: saved.x, y: saved.y };
      if (other) {
        if (orient === 'h') { const s = Math.sign(V.x - other.x) || (end === 'from' ? -1 : 1); return { x: V.x + s * 105, y: V.y }; }
        const s = Math.sign(V.y - other.y) || (end === 'from' ? -1 : 1); return { x: V.x, y: V.y + s * 95 };
      }
      return orient === 'h' ? { x: V.x + (end === 'from' ? -110 : 110), y: V.y } : { x: V.x, y: V.y + (end === 'from' ? -95 : 95) };
    };
    let S, T, sS, sT;
    if (S0) { S = S0; sS = shapes.get(S0.id); } else {
      const c = { id: `${fl.id}:from`, flow: fl.id, end: 'from', ...cloudAt('from', T0, fl.fromCloud) };
      clouds.push(c); S = c; sS = { kind: 'rect', w: 36, h: 24 };
    }
    if (T0) { T = T0; sT = shapes.get(T0.id); } else {
      const c = { id: `${fl.id}:to`, flow: fl.id, end: 'to', ...cloudAt('to', S0, fl.toCloud) };
      clouds.push(c); T = c; sT = { kind: 'rect', w: 36, h: 24 };
    }
    // Ruta ortogonal: tramo recto si la válvula cae dentro de la altura/anchura del nivel (tuberías paralelas)
    const endPath = (E, sE) => {
      const hw = (sE.w || 2 * (sE.rad || 0)) / 2, hh = (sE.h || 2 * (sE.rad || 0)) / 2;
      if (orient === 'h') {
        if (Math.abs(V.y - E.y) <= hh - 5) return [{ x: E.x + Math.sign(V.x - E.x) * hw, y: V.y }];
        const ox = E.x + Math.max(-hw + 12, Math.min(hw - 12, (V.x - E.x) * 0.25));
        return [{ x: ox, y: E.y + Math.sign(V.y - E.y) * hh }, { x: ox, y: V.y }];
      }
      if (Math.abs(V.x - E.x) <= hw - 5) return [{ x: V.x, y: E.y + Math.sign(V.y - E.y) * hh }];
      const oy = E.y + Math.max(-hh + 10, Math.min(hh - 10, (V.y - E.y) * 0.25));
      return [{ x: E.x + Math.sign(V.x - E.x) * hw, y: oy }, { x: V.x, y: oy }];
    };
    const a = endPath(S, sS), b = endPath(T, sT);
    const pts = [...a, V, ...b.reverse()];
    // la flecha termina un poco antes del borde
    const n = pts.length, last = pts[n - 1], prev = pts[n - 2];
    const L = Math.hypot(last.x - prev.x, last.y - prev.y) || 1;
    pts[n - 1] = { x: last.x - ((last.x - prev.x) / L) * 1, y: last.y - ((last.y - prev.y) / L) * 1 };
    pipes.push({ id: fl.id, pts, orient, valve: V });
    fl._orient = orient;
    shapes.set(fl.id, shapeOf(fl, d.type));
  }
  const mids = new Map();
  const pairs = new Set(d.links.map((l) => `${l.from}>${l.to}`));
  for (const l of d.links) {
    const a = byId.get(l.from), b = byId.get(l.to);
    if (!a || !b) continue;
    const g = linkGeom(a, { kind: 'circle', rad: 0 }, b, { kind: 'circle', rad: 0 }, autoCurve(l, a, b, d, pairs.has(`${l.to}>${l.from}`)));
    mids.set(`${l.from}>${l.to}`, qbez(g.A, g.C, g.B, 0.5));
  }
  return { nodes, byId, shapes, clouds, pipes, mids };
}

function pipeSvg(p, opts, i, ST) {
  const pts = p.pts.slice();
  const n = pts.length;
  const a = pts[n - 2], b = pts[n - 1];
  const L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const ux = (b.x - a.x) / L, uy = (b.y - a.y) / L;
  const AL = ST.pAL, AW = ST.pAW;
  const base = { x: b.x - ux * AL, y: b.y - uy * AL };
  pts[n - 1] = { x: base.x + ux * 1, y: base.y + uy * 1 };
  const dpath = 'M' + pts.map(P).join('L');
  const head = `M${P(b)}L${P({ x: base.x - uy * AW, y: base.y + ux * AW })}L${P({ x: base.x + uy * AW, y: base.y - ux * AW })}Z`;
  let parts = '';
  if (opts.animate) {
    let len = 0; for (let k = 1; k < pts.length; k++) len += Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y);
    const dur = Math.max(1.6, len / 55);
    const cnt = Math.max(2, Math.min(6, Math.round(len / 60)));
    for (let k = 0; k < cnt; k++) parts += `<circle class="pt" r="1.9"><animateMotion dur="${f(dur)}s" begin="${f((-dur * k) / cnt)}s" repeatCount="indefinite" path="${dpath}"/></circle>`;
  }
  return `<g class="pipe" data-pipe="${esc(p.id)}" style="--i:${i}"><path class="o" d="${dpath}"/><path class="i" d="${dpath}"/>${parts}<path class="ah" d="${head}"/></g>`;
}

function nodeSvg(n, s, i, sel, ST) {
  const { x, y } = n;
  const lines = s.lines;
  const cls = `n ${n.type}${n.shadow ? ' shadow' : ''}${sel ? ' sel' : ''}`;
  let g = '';
  const color = n.color ? ` style="stroke:${esc(n.color)}"` : '';
  const label = () => s.label.w ? textLines(lines, x + s.label.x, y + s.label.y) : '';
  if (n.shadow) {
    return `<g class="${cls}" data-id="${esc(n.id)}" style="--i:${i}">${textLines(lines.map((l, k) => (k === 0 ? '<' : '') + l + (k === lines.length - 1 ? '>' : '')), x, y)}</g>`;
  }
  switch (n.type) {
    case 'stock': {
      const w = s.w, h = s.h, x0 = x - w / 2, y0 = y - h / 2;
      const cid = `fjc_${n.id.replace(/[^a-zA-Z0-9_-]/g, '')}`;
      const lvl = y0 + h * 0.62;
      let wave = '';
      for (let k = 0; k < Math.ceil(w / 40) + 2; k++) wave += `q10,-4 20,0 t20,0 `;
      const r = ST.stockR;
      g = ST.liquid ? `<defs><clipPath id="${cid}"><rect x="${f(x0)}" y="${f(y0)}" width="${f(w)}" height="${f(h)}" rx="${r}"/></clipPath></defs>
<rect class="shape" x="${f(x0)}" y="${f(y0)}" width="${f(w)}" height="${f(h)}" rx="${r}"${color}/>
<g clip-path="url(#${cid})"><path class="liq wave" d="M${f(x0)},${f(lvl)} ${wave}V${f(y0 + h)}H${f(x0)}Z"/></g>
<rect x="${f(x0)}" y="${f(y0)}" width="${f(w)}" height="${f(h)}" rx="${r}" fill="none" stroke="var(--ink)" stroke-width="${ST.shape}"${color}/>
<g class="in">${textLines(lines, x, y, 'in')}</g>` : `<rect class="shape" x="${f(x0)}" y="${f(y0)}" width="${f(w)}" height="${f(h)}" rx="${r}"${color}/>
<g class="in">${textLines(lines, x, y, 'in')}</g>`;
      break;
    }
    case 'flow': {
      const rot = n._orient === 'v' ? ` transform="rotate(90 ${f(x)} ${f(y)})"` : '';
      g = `<g class="valve"${rot}><path d="M${f(x - 11)},${f(y - 9)}L${f(x)},${f(y)}L${f(x - 11)},${f(y + 9)}ZM${f(x + 11)},${f(y - 9)}L${f(x)},${f(y)}L${f(x + 11)},${f(y + 9)}Z"/></g>
<line x1="${f(x)}" y1="${f(y)}" x2="${f(x)}" y2="${f(y - 13)}" stroke="var(--ink)" stroke-width="${ST.valve}"/><circle class="shape" cx="${f(x)}" cy="${f(y - 16)}" r="3.4"/>`;
      g += label();
      break;
    }
    case 'aux':
      g = `<circle class="shape" cx="${f(x)}" cy="${f(y)}" r="${s.rad}"${color}/>${label()}`; break;
    case 'exogenous':
      g = `<circle class="shape" cx="${f(x)}" cy="${f(y)}" r="${s.rad}"${color}/><circle class="shape" cx="${f(x)}" cy="${f(y)}" r="${s.rad - 5}" fill="none"${color}/>${label()}`; break;
    case 'constant':
      g = `<circle cx="${f(x)}" cy="${f(y)}" r="${s.rad}" fill="transparent"/><line x1="${f(x - 20)}" y1="${f(y)}" x2="${f(x + 20)}" y2="${f(y)}" stroke="var(--ink)" stroke-width="${ST.shape + 0.2}" stroke-linecap="${ST.stockR ? 'round' : 'butt'}"${color}/><circle class="shape" cx="${f(x)}" cy="${f(y)}" r="5"${color}/>${label()}`; break;
    case 'delay': {
      const x0 = x - 25, y0 = y - 17;
      g = `<rect class="shape" x="${f(x0)}" y="${f(y0)}" width="50" height="34" rx="${ST.stockR ? 3 : 0}"${color}/><path d="M${f(x0)},${f(y - 2)}H${f(x0 + 50)}M${f(x0 + 16.7)},${f(y - 2)}V${f(y0 + 34)}M${f(x0 + 33.3)},${f(y - 2)}V${f(y0 + 34)}" stroke="var(--ink)" stroke-width="${ST.shape}" fill="none"/>${label()}`;
      break;
    }
    case 'table': {
      const x0 = x - 21, y0 = y - 16;
      g = `<rect class="shape" x="${f(x0)}" y="${f(y0)}" width="42" height="32" rx="${ST.stockR ? 4 : 0}"${color}/><path d="M${f(x0 + 7)},${f(y0 + 6)}V${f(y0 + 26)}H${f(x0 + 36)}" stroke="var(--muted)" stroke-width="${ST.shape * 0.8}" fill="none"/><path d="M${f(x0 + 8)},${f(y0 + 24)}C${f(x0 + 18)},${f(y0 + 24)} ${f(x0 + 20)},${f(y0 + 9)} ${f(x0 + 34)},${f(y0 + 8)}" stroke="${ST.stockR ? 'var(--accent)' : 'var(--ink)'}" stroke-width="${ST.shape + 0.4}" fill="none" stroke-linecap="round"/>${label()}`;
      break;
    }
    case 'cloud':
      g = `<g class="cloud"><path d="${CLOUD}" transform="translate(${f(x)} ${f(y)})"/></g>${label()}`; break;
    case 'variable':
    default:
      g = `<rect x="${f(x - s.w / 2)}" y="${f(y - s.h / 2)}" width="${f(s.w)}" height="${f(s.h)}" rx="${s.r}" fill="transparent"/>${textLines(lines, x, y)}`;
  }
  return `<g class="${cls}" data-id="${esc(n.id)}" style="--i:${i}">${g}</g>`;
}

const LABELLED = new Set(['aux', 'exogenous', 'constant', 'delay', 'table']);
function anchorFor(n, s, other) {
  if (LABELLED.has(n.type) && !n.shadow && s.label.w) {
    const dx = other.x - n.x, dy = other.y - n.y;
    if (dy > 0 && Math.abs(Math.atan2(dx, dy)) < 1.0) {
      const b = bbox(n, s);
      return { kind: 'rect', w: 2 * Math.max(-b.x0, b.x1), h: 2 * b.y1 };
    }
  }
  return anchorShape(n, s);
}
function anchorShape(n, s) {
  if (n.type === 'flow') return { kind: 'circle', rad: 12 };
  if (n.type === 'constant') return { kind: 'circle', rad: 8 };
  if (n.shadow) { const w = textWidth(`<${n.label}>`) + 10; return { kind: 'rect', w, h: 20 }; }
  return s;
}

export function linkGeom(a, sa, b, sb, curve) {
  const A = { x: a.x, y: a.y }, B = { x: b.x, y: b.y };
  const dx = B.x - A.x, dy = B.y - A.y, dist = Math.hypot(dx, dy) || 1;
  const C = { x: (A.x + B.x) / 2 - (dy / dist) * curve * dist, y: (A.y + B.y) / 2 + (dx / dist) * curve * dist };
  const exitT = (shape, c, from, to, pad) => {
    let lo = from, hi = to;
    // búsqueda del primer t fuera de la forma (desde "from" hacia "to")
    if (!inside(shape, c, qbez(A, C, B, from), pad)) return from;
    for (let k = 0; k < 22; k++) { const m = (lo + hi) / 2; if (inside(shape, c, qbez(A, C, B, m), pad)) lo = m; else hi = m; }
    return hi;
  };
  const t0 = exitT(sa, A, 0, 0.5, 3);
  const t1 = exitT(sb, B, 1, 0.5, 3);
  return { A, B, C, t0, t1 };
}

function linkSvg(l, a, sa, b, sb, d, i, sel, reverse, ST, R) {
  const curve = autoCurve(l, a, b, d, reverse);
  const { A, B, C, t0, t1 } = linkGeom(a, sa, b, sb, curve);
  if (t1 <= t0) return '';
  const tip = qbez(A, C, B, t1);
  const tg = qtan(A, C, B, t1);
  const tl = Math.hypot(tg.x, tg.y) || 1;
  const ux = tg.x / tl, uy = tg.y / tl;
  const AL = ST.AL, AW = ST.AW;
  // terminar la línea en la base de la flecha
  let tb = t1;
  for (let k = 0; k < 30; k++) { tb -= 0.005; const p = qbez(A, C, B, tb); if (Math.hypot(p.x - tip.x, p.y - tip.y) >= AL - 1 || tb <= t0) break; }
  const [p0, c, p1] = qsplit(A, C, B, t0, tb);
  const base = { x: tip.x - ux * AL, y: tip.y - uy * AL };
  const head = `M${P(tip)}L${P({ x: base.x - uy * AW, y: base.y + ux * AW })}L${P({ x: base.x + ux * ST.notch, y: base.y + uy * ST.notch })}L${P({ x: base.x + uy * AW, y: base.y - ux * AW })}Z`;
  let extra = '';
  const style = l.style === 'solid' ? ' style="stroke-dasharray:none;animation:none"' : l.style === 'dashed' ? ` style="stroke-dasharray:${ST.dash}"` : '';
  if (l.polarity) {
    let tp = tb; for (let k = 0; k < 40; k++) { tp -= 0.005; const p = qbez(A, C, B, tp); if (Math.hypot(p.x - tip.x, p.y - tip.y) >= 22 || tp <= t0) break; }
    const pp = qbez(A, C, B, tp), tt = qtan(A, C, B, tp), tn = Math.hypot(tt.x, tt.y) || 1;
    // lado convexo (opuesto al punto de control)
    const nx = -tt.y / tn, ny = tt.x / tn;
    const side = (C.x - pp.x) * nx + (C.y - pp.y) * ny > 0 ? -1 : 1;
    const off = ST.polBadge ? 12 : 9;
    // elegir el lado (y la distancia) que no pise etiquetas ni símbolos
    const hits = (q) => {
      let c = 0;
      for (const n of R.nodes) {
        const bb = bbox(n, R.shapes.get(n.id));
        if (q.x > n.x + bb.x0 - 5 && q.x < n.x + bb.x1 + 5 && q.y > n.y + bb.y0 - 5 && q.y < n.y + bb.y1 + 5) c++;
      }
      return c;
    };
    let q = { x: pp.x + nx * off * side, y: pp.y + ny * off * side }, best = Infinity;
    for (const back of [0, 10, 20]) {
      let tq = tp; for (let k = 0; k < 40 && back; k++) { tq -= 0.005; const p2 = qbez(A, C, B, tq); if (Math.hypot(p2.x - tip.x, p2.y - tip.y) >= 22 + back || tq <= t0) break; }
      const p2 = qbez(A, C, B, tq), t2 = qtan(A, C, B, tq), n2 = Math.hypot(t2.x, t2.y) || 1;
      for (const sd of [side, -side]) {
        const c = { x: p2.x + (-t2.y / n2) * off * sd, y: p2.y + (t2.x / n2) * off * sd };
        const h = hits(c) * 10 + (sd !== side ? 1 : 0) + back / 10;
        if (h < best) { best = h; q = c; }
      }
      if (best < 1) break;
    }
    const pos = l.polarity === '+';
    extra += ST.polBadge
      ? `<g class="pol ${pos ? 'p' : 'm'}"><circle cx="${f(q.x)}" cy="${f(q.y)}" r="7.5"/><text x="${f(q.x)}" y="${f(q.y + 0.5)}" text-anchor="middle" dominant-baseline="central">${pos ? '+' : '−'}</text></g>`
      : `<g class="pol t"><text x="${f(q.x)}" y="${f(q.y)}" text-anchor="middle" dominant-baseline="central">${pos ? '+' : '−'}</text></g>`;
  }
  if (l.delay) {
    const m = qbez(A, C, B, (t0 + t1) / 2), tt = qtan(A, C, B, (t0 + t1) / 2), tn = Math.hypot(tt.x, tt.y) || 1;
    const ux2 = tt.x / tn, uy2 = tt.y / tn;
    for (const o of [-3, 3]) extra += `<line x1="${f(m.x + ux2 * o - uy2 * 8)}" y1="${f(m.y + uy2 * o + ux2 * 8)}" x2="${f(m.x + ux2 * o + uy2 * 8)}" y2="${f(m.y + uy2 * o - ux2 * 8)}" stroke="var(--info)" stroke-width="${ST.causal + 0.4}"/>`;
  }
  if (l.label) {
    const m = qbez(A, C, B, (t0 + t1) / 2);
    extra += `<text x="${f(m.x)}" y="${f(m.y - 10)}" text-anchor="middle" style="font-size:11px;fill:var(--muted)">${esc(l.label)}</text>`;
  }
  return `<g class="il${sel ? ' sel' : ''}" data-link="${esc(l.id)}" style="--i:${i}"><path d="M${P(p0)}Q${P(c)} ${P(p1)}" fill="none" stroke="transparent" stroke-width="12"/><path class="ln" d="M${P(p0)}Q${P(c)} ${P(p1)}"${style}/><path class="ah" d="${head}"/>${extra}</g>`;
}

export function loopCenter(o, byId, mids) {
  if (Number.isFinite(o.x) && Number.isFinite(o.y)) return { x: o.x, y: o.y };
  const ids = (o.nodes || []).filter((id) => byId.has(id));
  if (!ids.length) return { x: 0, y: 0 };
  const pts = ids.map((id) => byId.get(id));
  if (mids) for (let k = 0; k < ids.length; k++) {
    const m = mids.get(`${ids[k]}>${ids[(k + 1) % ids.length]}`);
    if (m) pts.push(m, m, m, m);
  }
  return { x: pts.reduce((s, n) => s + n.x, 0) / pts.length, y: pts.reduce((s, n) => s + n.y, 0) / pts.length };
}

export function autoCurve(l, a, b, d, reverse) {
  if (Number.isFinite(l.curve)) return l.curve;
  if (reverse) return 0.28;
  const own = (b.type === 'flow' && (b.from === a.id || b.to === a.id)) || (a.type === 'flow' && (a.from === b.id || a.to === b.id));
  if (own) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const sg = Math.abs(dx) >= Math.abs(dy) ? -Math.sign(dx) || 1 : -Math.sign(dy) || 1;
    return 0.75 * sg * (Math.abs(dx) >= Math.abs(dy) ? 1 : -1);
  }
  return d.type === 'causal' ? 0.3 : 0.2;
}

function loopSvg(o, c, i, sel, ST) {
  const r = ST.loopR, a0 = -60, a1 = 235;
  const rad = (a) => (a * Math.PI) / 180;
  const pt = (a) => ({ x: c.x + r * Math.cos(rad(a)), y: c.y + r * Math.sin(rad(a)) });
  const ccw = o.dir === 'ccw';
  const from = ccw ? pt(a1) : pt(a0), to = ccw ? pt(a0) : pt(a1), ea = ccw ? a0 : a1;
  // tangente en el extremo final según el sentido de giro
  const tx = ccw ? Math.sin(rad(ea)) : -Math.sin(rad(ea)), ty = ccw ? -Math.cos(rad(ea)) : Math.cos(rad(ea));
  const hl = ST.stockR ? 7 : 6.5, hw = ST.stockR ? 4.8 : 3.4;
  const tip = { x: to.x + tx * hl, y: to.y + ty * hl };
  const head = `M${P(tip)}L${P({ x: to.x - ty * hw, y: to.y + tx * hw })}L${P({ x: to.x + ty * hw, y: to.y - tx * hw })}Z`;
  const lab = o.label ? `<text class="ll" x="${f(c.x + r + 8)}" y="${f(c.y)}" dominant-baseline="central">${esc(o.label)}</text>` : '';
  return `<g class="loop ${o.type === 'B' ? 'B' : 'R'} ${ccw ? 'ccw' : 'cw'}${sel ? ' sel' : ''}" data-loop="${esc(o.id)}" style="--i:${i}"><circle cx="${f(c.x)}" cy="${f(c.y)}" r="${r + 5}" fill="var(--bg)" opacity=".9"/><g class="arc"><path class="arc" style="animation:none" d="M${P(from)}A${r},${r} 0 1 ${ccw ? 0 : 1} ${P(to)}"/><path class="ahd" d="${head}"/></g><text class="lt" x="${f(c.x)}" y="${f(c.y + 0.5)}" text-anchor="middle" dominant-baseline="central">${o.type === 'B' ? 'B' : 'R'}</text>${lab}</g>`;
}

/** Posiciones de los marcadores de lazo: los automáticos evitan nodos, etiquetas y otros marcadores. */
export function loopPositions(d, R) {
  if (R._loops) return R._loops;
  const boxes = R.nodes.map((n) => { const b = bbox(n, R.shapes.get(n.id)); return { x0: n.x + b.x0, y0: n.y + b.y0, x1: n.x + b.x1, y1: n.y + b.y1 }; });
  for (const c of R.clouds) boxes.push({ x0: c.x - 22, y0: c.y - 15, x1: c.x + 22, y1: c.y + 15 });
  const out = new Map();
  for (const o of d.loops || []) {
    let c = loopCenter(o, R.byId, R.mids);
    if (!(Number.isFinite(o.x) && Number.isFinite(o.y))) {
      const lw = o.label ? textWidth(o.label, 11) + 10 : 0;
      const free = (x, y) => !boxes.some((b) => x + 18 + lw > b.x0 - 3 && x - 18 < b.x1 + 3 && y + 18 > b.y0 - 3 && y - 18 < b.y1 + 3);
      if (!free(c.x, c.y)) {
        let found = null;
        for (let r = 8; r <= 120 && !found; r += 8) for (let k = 0; k < 16; k++) {
          const a = (k / 16) * Math.PI * 2, x = c.x + Math.cos(a) * r, y = c.y + Math.sin(a) * r;
          if (free(x, y)) { found = { x, y }; break; }
        }
        if (found) c = found;
      }
      boxes.push({ x0: c.x - 18, y0: c.y - 18, x1: c.x + 18 + lw, y1: c.y + 18 });
    }
    out.set(o.id, c);
  }
  R._loops = out;
  return out;
}

/** Caja envolvente de todo el diagrama. */
export function extent(d, R = resolve(d)) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const add = (a, b, c, e) => { x0 = Math.min(x0, a); y0 = Math.min(y0, b); x1 = Math.max(x1, c); y1 = Math.max(y1, e); };
  for (const n of R.nodes) { const b = bbox(n, R.shapes.get(n.id)); let bx1 = b.x1; add(n.x + b.x0, n.y + b.y0 - (n.type === 'flow' ? 20 : 0), n.x + bx1, n.y + b.y1); }
  for (const c of R.clouds) add(c.x - 24, c.y - 16, c.x + 24, c.y + 16);
  const LP = loopPositions(d, R);
  for (const o of d.loops || []) { const c = LP.get(o.id); add(c.x - 22, c.y - 22, c.x + 30 + (o.label ? o.label.length * 6.5 : 0), c.y + 22); }
  if (!Number.isFinite(x0)) return { x0: 0, y0: 0, x1: 400, y1: 300 };
  return { x0, y0, x1, y1 };
}

function wrapWidth(text, maxW, size) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = []; let cur = '';
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w;
    if (cur && textWidth(t, size) * 0.93 > maxW) { lines.push(cur); cur = w; } else cur = t;
  }
  if (cur) lines.push(cur);
  return lines;
}

/** Símbolos de la leyenda (centrados en 0,0) */
function legendSymbol(k, ST, causal) {
  const bow = (sc) => `<path d="M${-7 * sc},${-6 * sc}L0,0L${-7 * sc},${6 * sc}ZM${7 * sc},${-6 * sc}L0,0L${7 * sc},${6 * sc}Z" fill="var(--surface)" stroke="var(--ink)" stroke-width="${ST.valve}"/>`;
  const arrow = (x, AL = ST.AL, AW = ST.AW) => `<path d="M${x},0L${x - AL},${AW}L${x - AL + ST.notch},0L${x - AL},${-AW}Z" fill="var(--info)"/>`;
  const pipe = (x0, x1) => `<path d="M${x0},0H${x1}" stroke="var(--pipe)" stroke-width="${ST.pipeO * 0.8}"/><path d="M${x0},0H${x1}" stroke="var(--bg)" stroke-width="${ST.pipeI * 0.8}"/>`;
  switch (k) {
    case 'stock': return `<rect x="-17" y="-10" width="34" height="20" rx="${ST.stockR ? 4 : 0}" class="shape"/>`;
    case 'flow': return pipe(-20, 20) + bow(0.75);
    case 'aux': return `<circle r="8" class="shape"/>`;
    case 'constant': return `<path d="M-14,0H14" stroke="var(--ink)" stroke-width="${ST.shape + 0.2}"/><circle r="4" class="shape"/>`;
    case 'exogenous': return `<circle r="9" class="shape"/><circle r="5.5" class="shape" fill="none"/>`;
    case 'delay': return `<rect x="-15" y="-10" width="30" height="20" class="shape"/><path d="M-15,-1H15M-5,-1V10M5,-1V10" stroke="var(--ink)" stroke-width="${ST.shape}" fill="none"/>`;
    case 'table': return `<rect x="-13" y="-10" width="26" height="20" class="shape"/><path d="M-8,6C-2,6 -1,-5 8,-6" stroke="var(--ink)" stroke-width="${ST.shape}" fill="none"/>`;
    case 'cloud': return `<g class="cloud"><path d="${CLOUD}" transform="scale(.75)"/></g>`;
    case 'causal': case 'info': return `<path d="M-20,4Q0,-8 ${20 - ST.AL},0" fill="none" stroke="var(--info)" stroke-width="${causal ? ST.causal : ST.info}" stroke-dasharray="${causal ? 'none' : ST.dash}"/>${arrow(20)}`;
    case 'material': {
      return pipe(-20, 20 - ST.pAL * 0.8) + `<path d="M20,0L${20 - ST.pAL * 0.8},${ST.pAW * 0.8}L${20 - ST.pAL * 0.8},${-ST.pAW * 0.8}Z" fill="var(--pipe)"/>`;
    }
    case 'pos': case 'neg': return `<path d="M-20,0H${20 - ST.AL}" stroke="var(--info)" stroke-width="${ST.causal}"/>${arrow(20)}<text x="12" y="-8" text-anchor="middle" dominant-baseline="central" style="font-size:13px;stroke:none">${k === 'pos' ? '+' : '−'}</text>`;
    case 'R': case 'B': {
      const r = 9, rad = (a) => (a * Math.PI) / 180, pt = (a) => `${f(r * Math.cos(rad(a)))},${f(r * Math.sin(rad(a)))}`;
      const ea = 235, to = { x: r * Math.cos(rad(ea)), y: r * Math.sin(rad(ea)) }, tx = -Math.sin(rad(ea)), ty = Math.cos(rad(ea));
      const hd = `M${f(to.x + tx * 5)},${f(to.y + ty * 5)}L${f(to.x - ty * 2.8)},${f(to.y + tx * 2.8)}L${f(to.x + ty * 2.8)},${f(to.y - tx * 2.8)}Z`;
      return `<g class="loop ${k}"><path class="arc" d="M${pt(-60)}A${r},${r} 0 1 1 ${pt(235)}"/><path class="ahd" d="${hd}"/><text class="lt" text-anchor="middle" dominant-baseline="central" style="font-size:10px">${k}</text></g>`;
    }
  }
  return '';
}

function legendItems(d) {
  const t = new Set(d.nodes.filter((n) => !n.shadow).map((n) => n.type));
  const items = [];
  for (const k of ['stock', 'flow', 'aux', 'constant', 'exogenous', 'delay', 'table']) if (t.has(k)) items.push(k);
  if (d.nodes.some((n) => n.type === 'flow' && (!n.from || !n.to)) || t.has('cloud')) items.push('cloud');
  if (t.has('flow')) items.push('material');
  const hasPol = d.links.some((l) => l.polarity);
  if (d.links.length && !(d.type === 'causal' && hasPol)) items.push(d.type === 'causal' ? 'causal' : 'info');
  if (d.type === 'causal' || d.links.some((l) => l.polarity)) {
    if (d.links.some((l) => l.polarity === '+')) items.push('pos');
    if (d.links.some((l) => l.polarity === '-')) items.push('neg');
  }
  for (const k of ['R', 'B']) if ((d.loops || []).some((o) => o.type === k)) items.push(k);
  return items;
}

/**
 * Renderiza a SVG.
 * opts: { style: 'academic'|'modern', theme: 'light'|'dark'|'auto', animate, intro, background, title, legend, caption,
 *         lang: 'es'|'en', padding, selected: Set }
 */
export function render(d, opts = {}) {
  opts = { style: 'academic', theme: 'light', animate: false, intro: false, background: true, padding: 32, lang: 'es', ...opts };
  if (!PALETTES[opts.style]) opts.style = 'academic';
  const ST = STYLE_SPEC[opts.style];
  const L = I18N[opts.lang] || I18N.es;
  const R = resolve(d);
  const sel = opts.selected || new Set();
  const e = extent(d, R);
  const pad = opts.padding;
  const titleOn = (opts.title ?? ST.title) && d.title;
  const titleH = titleOn ? 44 : 0;
  const dw = e.x1 - e.x0;

  // Leyenda y pie de figura (debajo del diagrama)
  const foot = [];
  let footH = 0;
  if (opts.legend) {
    const items = legendItems(d);
    const labW = Math.max(...items.map((k) => textWidth(L[k], 11.5)));
    const colW = 44 + 8 + labW + 22;
    const cols = Math.max(1, Math.min(items.length, Math.floor((dw + 20) / colW)));
    const rows = Math.ceil(items.length / cols);
    const lx0 = e.x0 + (dw - cols * colW + 22) / 2, ly0 = e.y1 + 26;
    let g = `<g class="leg">`;
    items.forEach((k, idx) => {
      const cx = lx0 + (idx % cols) * colW, cy = ly0 + Math.floor(idx / cols) * 28 + 12;
      g += `<g transform="translate(${f(cx + 22)} ${f(cy)})">${legendSymbol(k, ST, d.type === 'causal' || k === 'causal')}</g><text x="${f(cx + 52)}" y="${f(cy)}" dominant-baseline="central">${esc(L[k])}</text>`;
    });
    g += `<rect class="lf" x="${f(lx0 - 12)}" y="${f(ly0 - 8)}" width="${f(cols * colW - 22 + 24)}" height="${f(rows * 28 + 12)}"/></g>`;
    foot.push(g);
    footH += 26 + rows * 28 + 8;
  }
  const caption = opts.caption === false ? null : (typeof opts.caption === 'string' ? opts.caption : d.caption);
  const figN = opts.figure ?? d.figure;
  const source = opts.source ?? d.source;
  const capW = Math.max(dw, 320);
  if (caption) {
    const pre = figN !== undefined && figN !== null && figN !== '' ? `${L.fig} ${figN}. ` : '';
    const lines = wrapWidth(pre + caption, capW, 13);
    const y0 = e.y1 + footH + 30;
    let first = true;
    foot.push(`<text class="cap" text-anchor="middle">${lines.map((ln, k) => {
      let body = esc(ln);
      if (first && pre && ln.startsWith(pre.trim())) { body = `<tspan class="fn">${esc(pre.trim())}</tspan>${esc(ln.slice(pre.trim().length))}`; }
      first = false;
      return `<tspan x="${f(e.x0 + dw / 2)}" y="${f(y0 + k * 17)}">${body}</tspan>`;
    }).join('')}</text>`);
    footH += 30 + (lines.length - 1) * 17 + 6;
  }
  if (source) {
    const lines = wrapWidth(`${L.src}: ${source}`, capW, 11.5);
    const y0 = e.y1 + footH + (caption ? 18 : 28);
    foot.push(`<text class="src" text-anchor="middle">${lines.map((ln, k) => `<tspan x="${f(e.x0 + dw / 2)}" y="${f(y0 + k * 15)}">${esc(ln)}</tspan>`).join('')}</text>`);
    footH += (caption ? 18 : 28) + (lines.length - 1) * 15 + 4;
  }
  const extraW = Math.max(0, capW - dw) / 2;
  const vx = e.x0 - pad - extraW, vy = e.y0 - pad - titleH, vw = dw + pad * 2 + extraW * 2, vh = e.y1 - e.y0 + pad * 2 + titleH + footH;
  let i = 0;
  const out = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" class="fj ${d.type === 'causal' ? 'causal' : 'forrester'} ${opts.style}" viewBox="${f(vx)} ${f(vy)} ${f(vw)} ${f(vh)}" width="${Math.ceil(vw)}" height="${Math.ceil(vh)}">`);
  if (d.title) out.push(`<title>${esc(d.title)}</title>`);
  out.push(styleBlock(opts, ST));
  if (opts.background) out.push(`<rect x="${f(vx - 5000)}" y="${f(vy - 5000)}" width="${f(vw + 10000)}" height="${f(vh + 10000)}" fill="var(--bg)"/>`);
  if (titleH) out.push(`<text class="title" x="${f(e.x0)}" y="${f(vy + pad + 6)}">${esc(d.title)}</text>`);
  for (const p of R.pipes) out.push(pipeSvg(p, opts, i++, ST));
  const pairs = new Set(d.links.map((l) => `${l.from}>${l.to}`));
  const mids = R.mids;
  for (const l of d.links) {
    const a = R.byId.get(l.from), b = R.byId.get(l.to);
    if (!a || !b) continue;
    const rev = pairs.has(`${l.to}>${l.from}`);
    out.push(linkSvg(l, a, anchorFor(a, R.shapes.get(a.id), b), b, anchorFor(b, R.shapes.get(b.id), a), d, i++, sel.has(l.id), rev, ST, R));
  }
  for (const c of R.clouds) out.push(`<g class="n cloud" data-cloud="${esc(c.id)}" style="--i:${i++}"><g class="cloud"><path d="${CLOUD}" transform="translate(${f(c.x)} ${f(c.y)})"/></g></g>`);
  for (const n of R.nodes) out.push(nodeSvg(n, R.shapes.get(n.id), i++, sel.has(n.id), ST));
  const LP = loopPositions(d, R);
  for (const o of d.loops || []) out.push(loopSvg(o, LP.get(o.id), i++, sel.has(o.id), ST));
  out.push(...foot);
  out.push('</svg>');
  let svg = out.join('');
  // Colores literales (compatibilidad con rsvg, Inkscape, Office, LaTeX) salvo tema "auto".
  const T = (PALETTES[opts.style] || MODERN)[opts.theme];
  if (T) svg = svg.replace(/var\(--([a-zA-Z]+)\)/g, (m, k) => T[k] ?? m);
  return { svg, viewBox: [vx, vy, vw, vh] };
}
