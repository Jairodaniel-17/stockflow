# Stockflow

**Diagramas de Forrester (niveles y flujos) y diagramas causales con calidad de publicación, hechos por agentes de IA.**
Servidor MCP · CLI · editor web en vivo · skill para Claude Code — sin dependencias, ~170 kB instalado.

[English](README.md) · [Licencia: MIT](LICENSE)

<p align="center"><img src="docs/forrester.svg" alt="Diagrama de Forrester generado por Stockflow en estilo académico" width="760"></p>

Stockflow permite que un asistente como Claude convierta un modelo de dinámica de sistemas en un diagrama limpio con una
sola llamada: niveles, flujos, nubes, variables auxiliares, constantes, variables exógenas, retardos, tablas, canales
de información con polaridad y lazos de realimentación R/B. Ordena todo automáticamente, revisa la notación, detecta
los lazos y su polaridad, y exporta PDF/EPS/SVG vectoriales listos para revistas, tesis y presentaciones.
**Dibuja** modelos; no los simula.

## Características

- **Estilo académico por defecto**: monocromo, tipografía serif (métrica Times, embebida en el PDF), trazos finos y
  uniformes, canales de información discontinuos, polaridades `+`/`−` tipográficas y marcadores de lazo R/B
  clásicos. Se imprime bien en escala de grises.
- **Elementos de figura**: leyenda automática (solo los símbolos usados), pie `Figura N.` y línea de fuente, en
  español o inglés.
- **Exportación**: PDF y EPS (vectoriales, para LaTeX/Word), SVG y PNG a 300/600 ppp. Hay un estilo *moderno* con
  color y animaciones para presentaciones y web.
- **Layout automático**: cadenas de niveles en grilla, flujos y nubes en lados libres, tuberías paralelas, etiquetas
  sin solapes, signos y marcadores de lazo que evitan los textos, y orden por ciclos en los diagramas causales.
- **Revisión del modelo**: lazos con su polaridad calculada y advertencias de notación (información que entra a un
  nivel, flujos sin variables que los determinen, constantes que reciben enlaces, relaciones causales sin signo…).
- **Editor en vivo**: arrastrar nodos y nubes, curvar enlaces, crear elementos con el teclado y editar el pie de
  figura; se actualiza solo cuando la IA o la CLI cambian el diagrama. En estilo académico el lienzo muestra la hoja
  exacta que se exportará.
- **Rápido y liviano**: sin dependencias npm, la CLI arranca en ≈ 50 ms y un diagrama de 30 nodos se dibuja en ≈ 2 ms.

<p align="center"><img src="docs/causal.svg" alt="Diagrama causal" width="420"></p>

## Instalación y conexión con tus agentes

Stockflow es **un solo programa local**. Todos los agentes de IA se conectan igual: el agente lanza `stockflow mcp`
(un servidor MCP por stdio) y obtiene las herramientas `diagram_*`; todos comparten los mismos diagramas y el mismo
editor en vivo. La skill (`SKILL.md`) es la guía de "cómo modelar y dibujar" para los agentes que admiten skills; los
que no, reciben la misma guía en las instrucciones del servidor MCP y en la descripción de cada herramienta.

Necesita **Node.js ≥ 20**. Para exportar PDF/EPS/PNG usa `rsvg-convert` (librsvg: `pacman -S librsvg`,
`apt install librsvg2-bin`, `brew install librsvg`); el SVG no necesita nada más.

**1. Instala una vez** (~200 kB, descarga un tarball, sin historial de git):

```bash
curl -fsSL https://raw.githubusercontent.com/Jairodaniel-17/stockflow/master/install.sh | sh
```

El instalador deja la CLI `stockflow` en `~/.local/bin` y ejecuta `stockflow connect`, que detecta tus agentes y
registra el servidor MCP (y la skill, donde se puede) en cada uno.

**2. Conecta agentes** (cuando quieras, por ejemplo al instalar uno nuevo):

```bash
stockflow connect                 # todos los agentes detectados en la máquina
stockflow connect codex cursor    # solo esos
stockflow connect --list          # estado
stockflow disconnect              # deshacer (queda una copia .bak-stockflow de cada configuración)
```

| Agente | Qué escribe `stockflow connect` | Skill |
|---|---|---|
| Claude Code | `claude mcp add -s user stockflow …` (también perfiles extra `~/.claude-*`) | `~/.claude/skills/` |
| Codex CLI | `[mcp_servers.stockflow]` en `~/.codex/config.toml` (cada `CODEX_HOME`) | `~/.codex/skills/` |
| Claude Desktop | `mcpServers` en `claude_desktop_config.json` | — |
| Cursor | `mcpServers` en `~/.cursor/mcp.json` | — |
| VS Code (Copilot) | `servers` en el `mcp.json` del usuario | — |
| Gemini CLI | `mcpServers` en `~/.gemini/settings.json` | — |
| Windsurf | `mcpServers` en `~/.codeium/windsurf/mcp_config.json` | — |
| OpenCode | `mcp` en `~/.config/opencode/opencode.json` | — |

Usa rutas absolutas para `node` y el script, así que también funciona con apps de escritorio que no heredan el `PATH`
de la terminal. Reinicia el agente después de conectarlo.

**Cualquier otro cliente MCP**: apúntalo al comando stdio que muestra `stockflow connect --list`:

```json
{ "mcpServers": { "stockflow": { "command": "node", "args": ["/ruta/a/stockflow/bin/stockflow.js", "mcp"] } } }
```

**Agentes sin MCP** pero con terminal pueden usar la CLI directamente (`stockflow create modelo.json`, `stockflow render …`).

**Alternativas**: como plugin de Claude Code (skill + MCP juntos) —
`claude plugin marketplace add Jairodaniel-17/stockflow && claude plugin install stockflow@stockflow` — o con npm —
`npm install -g github:Jairodaniel-17/stockflow && stockflow connect`.

## Uso desde un agente de IA

Pide el diagrama en lenguaje natural, por ejemplo: *"Haz el diagrama de Forrester de la cadena del cacao para mi
artículo, como Figura 3, con leyenda"*. El agente usará normalmente:

| Herramienta | Para qué |
|---|---|
| `diagram_create` | Crear el diagrama completo (nodos, enlaces, lazos, pie…) en una llamada; las posiciones son opcionales |
| `diagram_update` | Agregar o cambiar elementos por id, eliminar ids, reordenar |
| `diagram_analyze` | Lazos (R/B) y advertencias de notación |
| `diagram_render` | Exportar SVG/PDF/EPS/PNG; con `preview: true` devuelve además un PNG para que el agente vea y corrija el dibujo |
| `diagram_open` | Abrir el editor en vivo |
| `diagram_get` / `diagram_list` / `diagram_delete` / `diagram_layout` | Mantenimiento |

Los ejemplos de `examples/` (población–residuos, causal de residuos y cadena del cacao) muestran el formato JSON.

## Notación

| Símbolo | `type` | Notas |
|---|---|---|
| Nivel (rectángulo) | `stock` / `nivel` | Solo cambia por flujos |
| Flujo (válvula sobre tubería doble) | `flow` / `flujo` | `from` / `to`: id de un nivel o `null` = nube (fuente/sumidero) |
| Variable auxiliar (círculo) | `aux` / `auxiliar` | |
| Constante / parámetro (línea con círculo) | `constant` / `constante` | No recibe enlaces |
| Variable exógena (doble círculo) | `exogenous` / `exogena` | No recibe enlaces |
| Retardo (caja de tres celdas) | `delay` / `retardo` | |
| Tabla | `table` / `tabla` | |
| Nube | `cloud` / `nube` | Normalmente implícita con `from: null` / `to: null` |
| Variable causal (texto) | `variable` | Para diagramas `type: "causal"` |

Enlaces: `polarity` `+`/`-`, `curve` (-1.5…1.5), `delay: true` (marca ‖), `style` `solid`/`dashed`, `label`.
Lazos: `type` `R`/`B`, `nodes` (el marcador se centra solo), `label`, `dir` `cw`/`ccw`.
`shadow: true` dibuja una variable sombra como `<Nombre>`.

## CLI

```bash
stockflow create examples/cacao.json --loops      # diagrama completo desde JSON
stockflow new tienda --title "Inventario"         # o paso a paso
stockflow add tienda nivel Inventario
stockflow add tienda flujo Ventas --from inventario
stockflow add tienda aux Demanda
stockflow link tienda demanda ventas +
stockflow analyze tienda
stockflow meta tienda --figure 2 --caption "Estructura de inventario." --source "Elaboración propia" --legend
stockflow render tienda -o tienda.pdf             # .eps .svg .png (--dpi 300) --style modern --lang en
stockflow open tienda                             # editor en http://localhost:4610
stockflow mcp                                     # servidor MCP por stdio
```

Los diagramas son archivos JSON en `~/.local/share/stockflow/diagrams` (`STOCKFLOW_HOME` lo cambia y `STOCKFLOW_PORT` cambia el
puerto del editor).

## Atajos del editor

`S` nivel · `W` flujo (clic en origen y destino; espacio vacío = nube) · `X` auxiliar · `C` constante ·
`E` exógena · `D` retardo · `B` tabla · `Q` variable causal · `K` enlace · `O` marcador de lazo · `V` seleccionar ·
`L` ordenar · `F` encajar · `A` lazos y advertencias · `G` panel de figura · `T` tema · `M` animación ·
`Ctrl+Z` / `Ctrl+Shift+Z` deshacer/rehacer · flechas para mover · arrastra una flecha para curvarla.

<p align="center"><img src="docs/editor.png" alt="Editor en vivo de Stockflow" width="900"></p>

## Licencia

[MIT](LICENSE) © Jairo Mendoza
