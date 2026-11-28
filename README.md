# Forja

Diagramas de **Forrester** (niveles y flujos) y **causales** pensados para que una IA los arme por **MCP** o **CLI**,
con **calidad de publicación** (revistas, tesis, papers) y un **visor web en vivo** para ajustarlos a mano.
No simula: solo diagrama.

## Figuras para publicaciones

- **Estilo académico** (por defecto): monocromo, tipografía serif (métrica Times, embebida en el PDF), trazos finos
  uniformes, canales de información discontinuos, polaridades `+`/`−` tipográficas y marcadores de lazo R/B clásicos.
  Se imprime bien en escala de grises.
- **Leyenda de símbolos** automática (solo los que aparecen), en español o inglés.
- **Pie de figura** `Figura N.` / `Figure N.` y línea de **fuente**.
- **Exportación** vectorial PDF, EPS y SVG (LaTeX, Word, Inkscape) y PNG a 300 o 600 ppp.
- Estilo **moderno** opcional (color y animaciones) para presentaciones y web.

- Sin dependencias (Node ≥ 20). Arranca en ~40 ms; render de 30 nodos en ~2 ms.
- Layout automático: no hace falta dar coordenadas.
- Lazos de realimentación detectados con su polaridad (R/B) y revisión de notación.
- Conversión a PDF/EPS/PNG con `rsvg-convert` (librsvg).

## Notación

| Símbolo | Tipo (`type`) | Alias |
|---|---|---|
| Nivel (rectángulo) | `stock` | nivel, level |
| Flujo (válvula sobre tubería doble) | `flow` con `from`/`to` (null = nube) | flujo, rate |
| Variable auxiliar (círculo) | `aux` | auxiliar |
| Constante / parámetro (línea con círculo) | `constant` | constante, parametro |
| Variable exógena (doble círculo) | `exogenous` | exogena |
| Retardo (caja de tres celdas) | `delay` | retardo |
| Tabla / lookup | `table` | tabla |
| Nube (fuente/sumidero) | implícita con `from: null` / `to: null` | nube |
| Nodo causal (texto) | `variable` | — |

Enlaces (`links`): canal de información (curvo, discontinuo y animado) con `polarity` `+`/`-`, `curve`, `delay` (‖).
Lazos (`loops`): `R` o `B`; si das `nodes` el marcador se centra solo. `shadow: true` dibuja `<Variable>`.

## MCP

```bash
claude mcp add -s user forja -- node ~/src/forja/bin/forja.js mcp
```

Herramientas: `diagram_create`, `diagram_update`, `diagram_get`, `diagram_list`, `diagram_delete`,
`diagram_layout`, `diagram_analyze`, `diagram_render` (con `preview: true` devuelve el PNG para que la IA vea el
resultado) y `diagram_open` (visor en vivo).

## CLI

```bash
forja create examples/cacao.json --loops     # diagrama completo desde JSON
forja new tienda --title "Inventario"        # o paso a paso
forja add tienda nivel Inventario
forja add tienda flujo Ventas --from inventario
forja link tienda inventario ventas +
forja analyze tienda
forja meta tienda --figure 2 --caption "Estructura de inventario." --source "Elaboración propia" --legend
forja render tienda -o tienda.pdf            # o .eps, .svg, .png --dpi 300, --lang en, --style modern
forja open tienda                            # visor web en http://localhost:4610
```

## Visor web

Arrastrar nodos y nubes, arrastrar una flecha para curvarla, `S W X C E D B Q K O` para crear elementos,
`L` ordena, `F` encaja, `A` lazos y advertencias, `G` panel de figura (estilo, idioma, leyenda, pie y fuente),
`T` tema, `M` animación, `Ctrl+Z` deshacer. En estilo académico el lienzo muestra la hoja tal como se exportará.
Se actualiza solo cuando la IA o la CLI cambian el diagrama.

Diagramas en `~/.local/share/forja/diagrams` (`FORJA_HOME` para cambiarlo, `FORJA_PORT` para el puerto).
