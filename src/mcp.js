// Servidor MCP por stdio (JSON-RPC 2.0, sin dependencias).
import * as api from './api.js';
import { NOTATION } from './model.js';

const NODE_SCHEMA = {
  type: 'object',
  properties: {
    id: { type: 'string', description: 'Identificador estable (snake_case). Si se omite se deriva de la etiqueta.' },
    type: { type: 'string', enum: ['stock', 'flow', 'aux', 'constant', 'exogenous', 'delay', 'table', 'cloud', 'variable'], description: 'stock=nivel, flow=flujo, aux=auxiliar, constant=parámetro, exogenous=exógena, delay=retardo, table=tabla, variable=nodo causal (texto)' },
    label: { type: 'string', description: 'Texto visible' },
    from: { type: ['string', 'null'], description: 'Solo flow: nivel de origen (null = nube/fuente)' },
    to: { type: ['string', 'null'], description: 'Solo flow: nivel de destino (null = nube/sumidero)' },
    x: { type: 'number' }, y: { type: 'number' },
    shadow: { type: 'boolean', description: 'Variable sombra/fantasma (se dibuja como <Nombre> en gris)' },
    units: { type: 'string' }, equation: { type: 'string', description: 'Solo documentación; no se simula' }, note: { type: 'string' },
    color: { type: 'string', description: 'Color del contorno (opcional)' },
    orient: { type: 'string', enum: ['h', 'v'], description: 'Solo flow: orientación de la válvula' },
  },
};
const LINK_SCHEMA = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    from: { type: 'string', description: 'id o etiqueta del nodo causa' },
    to: { type: 'string', description: 'id o etiqueta del nodo efecto' },
    polarity: { type: ['string', 'null'], enum: ['+', '-', null] },
    curve: { type: 'number', description: 'Curvatura -1.5..1.5 (0 = recto). Opcional: se elige sola.' },
    delay: { type: 'boolean', description: 'Marca de retardo ‖ sobre la flecha' },
    label: { type: 'string' },
    style: { type: 'string', enum: ['dashed', 'solid'] },
  },
  required: ['from', 'to'],
};
const LOOP_SCHEMA = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    type: { type: 'string', enum: ['R', 'B'], description: 'R = refuerzo, B = balance' },
    label: { type: 'string' },
    nodes: { type: 'array', items: { type: 'string' }, description: 'Nodos del ciclo en orden; el marcador se centra solo' },
    x: { type: 'number' }, y: { type: 'number' }, dir: { type: 'string', enum: ['cw', 'ccw'] },
  },
};

const META = {
  caption: { type: 'string', description: 'Pie de figura para publicaciones (se dibuja debajo: "Figura N. …")' },
  figure: { type: 'string', description: 'Número de figura, p. ej. "3"' },
  source: { type: 'string', description: 'Línea de fuente, p. ej. "Elaboración propia a partir de Sterman (2000)"' },
  lang: { type: 'string', enum: ['es', 'en'], description: 'Idioma de leyenda y pie (Figura/Figure)' },
  legend: { type: 'boolean', description: 'Mostrar leyenda de símbolos por defecto' },
  style: { type: 'string', enum: ['academic', 'modern'], description: 'academic (por defecto): monocromo serif apto para revistas; modern: color y animación' },
};

const TOOLS = [
  {
    name: 'diagram_create',
    description: `Crea un diagrama de Forrester (stock-flow) o causal completo en una sola llamada. Las posiciones son opcionales: hay layout automático. Devuelve resumen, advertencias de notación y la URL del visor en vivo.\n${NOTATION}`,
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string' }, title: { type: 'string' },
        type: { type: 'string', enum: ['forrester', 'causal'] },
        ...META,
        nodes: { type: 'array', items: NODE_SCHEMA }, links: { type: 'array', items: LINK_SCHEMA }, loops: { type: 'array', items: LOOP_SCHEMA },
        auto_loops: { type: 'boolean', description: 'Detecta ciclos y agrega marcadores R/B automáticamente' },
        replace: { type: 'boolean', description: 'Sobrescribe si ya existe' },
      },
      required: ['title'],
    },
  },
  {
    name: 'diagram_update',
    description: 'Agrega o modifica nodos/enlaces/lazos (por id; los que no existen se crean) y opcionalmente elimina ids. Los nodos nuevos sin x/y se ubican solos.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string' }, title: { type: 'string' }, type: { type: 'string', enum: ['forrester', 'causal'] },
        ...META,
        nodes: { type: 'array', items: NODE_SCHEMA }, links: { type: 'array', items: { ...LINK_SCHEMA, required: [] } }, loops: { type: 'array', items: LOOP_SCHEMA },
        remove: { type: 'array', items: { type: 'string' }, description: 'ids de nodos, enlaces o lazos a eliminar' },
        relayout: { type: 'boolean', description: 'Recalcula todo el layout' },
        auto_loops: { type: 'boolean' },
      },
      required: ['id'],
    },
  },
  { name: 'diagram_get', description: 'Devuelve el JSON completo del diagrama (con posiciones).', inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] } },
  { name: 'diagram_list', description: 'Lista los diagramas guardados.', inputSchema: { type: 'object', properties: {} } },
  { name: 'diagram_delete', description: 'Elimina un diagrama.', inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] } },
  { name: 'diagram_layout', description: 'Recalcula el layout automático de todo el diagrama.', inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] } },
  {
    name: 'diagram_analyze',
    description: 'Detecta los lazos de realimentación (con su polaridad R/B calculada) y revisa errores de notación.',
    inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
  },
  {
    name: 'diagram_render',
    description: 'Exporta a SVG, PDF o EPS (vectoriales, para LaTeX/Word/revistas) o PNG (usa dpi=300 o 600 para imprenta). Estilo académico por defecto. Con preview=true devuelve además un PNG para que veas el resultado y corrijas el diseño.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string' }, format: { type: 'string', enum: ['svg', 'pdf', 'eps', 'png'] }, out: { type: 'string', description: 'Ruta de salida (opcional)' },
        style: { type: 'string', enum: ['academic', 'modern'] }, legend: { type: 'boolean', description: 'Agrega leyenda de símbolos' },
        lang: { type: 'string', enum: ['es', 'en'] }, caption: { type: ['string', 'boolean'], description: 'Texto del pie o false para omitirlo' },
        theme: { type: 'string', enum: ['light', 'dark', 'auto'] }, animate: { type: 'boolean' }, preview: { type: 'boolean' }, scale: { type: 'number' }, dpi: { type: 'number' },
      },
      required: ['id'],
    },
  },
  {
    name: 'diagram_open',
    description: 'Abre el visor web en vivo (arrastrar, curvar enlaces, exportar). Se actualiza solo cuando cambias el diagrama.',
    inputSchema: { type: 'object', properties: { id: { type: 'string' }, browser: { type: 'boolean', description: 'Abrir el navegador (por defecto true)' } } },
  },
];

const text = (o) => ({ content: [{ type: 'text', text: typeof o === 'string' ? o : JSON.stringify(o, null, 1) }] });

async function call(name, a = {}) {
  switch (name) {
    case 'diagram_create': { const r = api.createDiagram(a); api.ensureServer().catch(() => {}); return text(r); }
    case 'diagram_update': return text(api.updateDiagram(a));
    case 'diagram_get': return text(api.store.load(a.id));
    case 'diagram_list': return text(api.store.list());
    case 'diagram_delete': api.store.del(a.id); return text(`Eliminado ${a.id}`);
    case 'diagram_layout': return text(api.relayout(a));
    case 'diagram_analyze': return text(api.analyze(a));
    case 'diagram_render': {
      const file = api.renderTo(a);
      const res = text({ file });
      if (a.preview) {
        const png = api.convert(api.svgOf(a.id, { ...a, theme: a.theme === 'dark' ? 'dark' : 'light', animate: false }), 'png', { scale: Math.min(a.scale || 1.25, 2) });
        res.content.push({ type: 'image', data: png.toString('base64'), mimeType: 'image/png' });
      }
      return res;
    }
    case 'diagram_open': return text(await api.openViewer(a.id, { browser: a.browser !== false }));
    default: throw new Error(`Herramienta desconocida: ${name}`);
  }
}

export function startMcp() {
  const send = (m) => process.stdout.write(JSON.stringify(m) + '\n');
  let buf = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (chunk) => {
    buf += chunk;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (line) handle(line);
    }
  });
  async function handle(line) {
    let msg;
    try { msg = JSON.parse(line); } catch { return send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }); }
    const { id, method, params } = msg;
    if (id === undefined) return; // notificación
    try {
      let result;
      if (method === 'initialize') {
        result = {
          protocolVersion: params?.protocolVersion || '2025-06-18',
          capabilities: { tools: {} },
          serverInfo: { name: 'stockflow', version: '0.1.0' },
          instructions: 'Stockflow crea diagramas de Forrester (niveles, flujos, auxiliares…) y causales con calidad de publicación: estilo académico (monocromo, serif) por defecto, leyenda de símbolos, pie "Figura N." y fuente, exportación vectorial PDF/EPS/SVG y PNG a 300-600 ppp. Flujo típico: diagram_create con todos los nodos y enlaces (sin coordenadas; agrega caption/figure/source si es para un documento) → diagram_analyze → diagram_render preview=true para ver el resultado → ajustes con diagram_update (x/y de nodos, curve de enlaces) → diagram_render format=pdf (o eps/png dpi=300) → diagram_open para el visor en vivo.',
        };
      } else if (method === 'tools/list') result = { tools: TOOLS };
      else if (method === 'tools/call') {
        try { result = await call(params.name, params.arguments || {}); } catch (e) { result = { ...text(`Error: ${e.message}`), isError: true }; }
      } else if (method === 'ping') result = {};
      else return send({ jsonrpc: '2.0', id, error: { code: -32601, message: `Método no soportado: ${method}` } });
      send({ jsonrpc: '2.0', id, result });
    } catch (e) {
      send({ jsonrpc: '2.0', id, error: { code: -32603, message: e.message } });
    }
  }
}
