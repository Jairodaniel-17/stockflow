// Geometría compartida: tamaños de símbolos, etiquetas y recorte de bordes.

export const FONT = 13;
const CW = 0.56; // ancho medio de carácter / tamaño de fuente

export function wrap(text, maxChars = 16) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const w of words) {
    if (!cur) cur = w;
    else if ((cur + ' ' + w).length <= maxChars) cur += ' ' + w;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [''];
}

export const textWidth = (s, size = FONT) => {
  let w = 0;
  for (const ch of String(s)) w += /[mwMW@%]/.test(ch) ? 0.85 : /[ilIjt.,:;|!'()\[\] ]/.test(ch) ? 0.32 : /[A-Z]/.test(ch) ? 0.66 : CW;
  return w * size;
};

/** Caja de forma (sin etiqueta) y caja de etiqueta relativas al centro del nodo. */
export function shapeOf(n, diagramType) {
  const lines = wrap(n.label, n.type === 'stock' ? 18 : 16);
  const tw = Math.max(...lines.map((l) => textWidth(l)));
  const lh = FONT * 1.25;
  const th = lines.length * lh;
  switch (n.type) {
    case 'stock': {
      const w = Math.max(116, tw + 32), h = Math.max(56, th + 26);
      return { kind: 'rect', w, h, r: 7, lines, label: { x: 0, y: 0, w: tw, h: th, inside: true } };
    }
    case 'flow':
      if ((n._orient || n.orient) === 'v') return { kind: 'circle', rad: 13, lines, label: { x: (n.labelSide === 'left' ? -1 : 1) * (19 + tw / 2), y: 0, w: tw, h: th } };
      return { kind: 'circle', rad: 13, lines, label: { x: 0, y: 22 + th / 2, w: tw, h: th } };
    case 'aux':
      return { kind: 'circle', rad: 15, lines, label: { x: 0, y: 24 + th / 2, w: tw, h: th } };
    case 'exogenous':
      return { kind: 'circle', rad: 16, lines, label: { x: 0, y: 25 + th / 2, w: tw, h: th } };
    case 'constant':
      return { kind: 'circle', rad: 9, lines, label: { x: 0, y: 17 + th / 2, w: tw, h: th }, hw: 22 };
    case 'delay':
      return { kind: 'rect', w: 50, h: 34, r: 3, lines, label: { x: 0, y: 26 + th / 2, w: tw, h: th } };
    case 'table':
      return { kind: 'rect', w: 42, h: 32, r: 4, lines, label: { x: 0, y: 25 + th / 2, w: tw, h: th } };
    case 'cloud':
      return { kind: 'rect', w: 44, h: 30, r: 14, lines: n.label ? lines : [], label: { x: 0, y: 24 + th / 2, w: n.label ? tw : 0, h: n.label ? th : 0 } };
    case 'variable':
    default: {
      const w = tw + 18, h = th + 12;
      return { kind: 'rect', w, h, r: 6, lines, label: { x: 0, y: 0, w: tw, h: th, inside: true }, textOnly: true };
    }
  }
}

/** Caja envolvente total (forma + etiqueta) relativa al centro. */
export function bbox(n, s = shapeOf(n)) {
  let x0, y0, x1, y1;
  if (s.kind === 'circle') { x0 = -(s.hw || s.rad); x1 = s.hw || s.rad; y0 = n.type === 'flow' ? -22 : -s.rad; y1 = s.rad; }
  else { x0 = -s.w / 2; x1 = s.w / 2; y0 = -s.h / 2; y1 = s.h / 2; }
  const L = s.label;
  if (L && !L.inside && L.w) {
    x0 = Math.min(x0, L.x - L.w / 2 - 3); x1 = Math.max(x1, L.x + L.w / 2 + 3);
    y0 = Math.min(y0, L.y - L.h / 2 - 2); y1 = Math.max(y1, L.y + L.h / 2 + 2);
  }
  return { x0, y0, x1, y1 };
}

/** ¿El punto p está dentro de la forma del nodo centrado en c? (margen extra opcional) */
export function inside(s, c, p, pad = 0) {
  const dx = p.x - c.x, dy = p.y - c.y;
  if (s.kind === 'circle') return dx * dx + dy * dy <= (s.rad + pad) ** 2;
  return Math.abs(dx) <= s.w / 2 + pad && Math.abs(dy) <= s.h / 2 + pad;
}

/** Intersección del segmento centro→p con el borde del rectángulo/círculo. */
export function edgePoint(s, c, p, pad = 0) {
  const dx = p.x - c.x, dy = p.y - c.y;
  const len = Math.hypot(dx, dy) || 1;
  if (s.kind === 'circle') return { x: c.x + (dx / len) * (s.rad + pad), y: c.y + (dy / len) * (s.rad + pad) };
  const hw = s.w / 2 + pad, hh = s.h / 2 + pad;
  const t = Math.min(dx ? hw / Math.abs(dx) : Infinity, dy ? hh / Math.abs(dy) : Infinity);
  return { x: c.x + dx * t, y: c.y + dy * t };
}

export const qbez = (a, c, b, t) => ({
  x: (1 - t) ** 2 * a.x + 2 * (1 - t) * t * c.x + t * t * b.x,
  y: (1 - t) ** 2 * a.y + 2 * (1 - t) * t * c.y + t * t * b.y,
});
export const qtan = (a, c, b, t) => ({
  x: 2 * (1 - t) * (c.x - a.x) + 2 * t * (b.x - c.x),
  y: 2 * (1 - t) * (c.y - a.y) + 2 * t * (b.y - c.y),
});

/** Sub-curva cuadrática entre t0 y t1 (de Casteljau). */
export function qsplit(a, c, b, t0, t1) {
  const p0 = qbez(a, c, b, t0), p1 = qbez(a, c, b, t1);
  const d0 = qtan(a, c, b, t0);
  const k = (t1 - t0) / 2;
  return [p0, { x: p0.x + d0.x * k, y: p0.y + d0.y * k }, p1];
}
