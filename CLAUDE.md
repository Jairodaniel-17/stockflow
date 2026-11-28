# CLAUDE.md

Guidance for AI agents working on this repository.

## What this is

Stockflow draws system dynamics diagrams (Forrester stock-and-flow and causal loop diagrams) for AI agents. It exposes
the same operations through an MCP server (stdio), a CLI and a live web editor, and renders publication-quality SVG
(academic style by default) that converts to PDF/EPS/PNG. It never simulates models.

## Hard constraints

- **Zero runtime dependencies.** Node ≥ 20 built-ins only. Do not add npm packages; the MCP protocol is implemented by
  hand in `src/mcp.js`. Rasterisation/PDF goes through the external `rsvg-convert` binary.
- **Isomorphic core.** `src/model.js`, `src/geometry.js`, `src/layout.js` and `src/render.js` run in both Node and the
  browser (the web editor imports them directly from `/src/*.js`). No Node APIs in those files.
- **Speed.** CLI start-up ~50 ms, render of a 30-node diagram ~2 ms. Keep it that way: no heavy work at import time.
- Keep the package small: anything outside the `files` list in `package.json` is not shipped.

## Layout

| Path | Role |
|---|---|
| `src/model.js` | Diagram schema, normalisation (incl. Spanish aliases), `upsert`/`remove`, loop finder, notation validator |
| `src/geometry.js` | Symbol sizes, label wrapping/measurement, bounding boxes, curve helpers |
| `src/layout.js` | Deterministic auto-layout: stock chains on a grid, flows/clouds on free sides, force relaxation + collision passes |
| `src/render.js` | SVG renderer: styles (`academic`, `modern`), themes, pipes, links, loops, legend, caption |
| `src/store.js` | JSON files in `$STOCKFLOW_HOME/diagrams` (default `~/.local/share/stockflow`), atomic writes |
| `src/api.js` | High-level operations shared by CLI and MCP (create/update/analyze/render/convert/viewer) |
| `src/mcp.js` | MCP server: tool schemas and JSON-RPC loop |
| `src/connect.js` | `stockflow connect`: registers the MCP server + skill in Claude Code, Codex, Claude Desktop, Cursor, VS Code, Gemini CLI, Windsurf, OpenCode (Node-only) |
| `src/server.js` | Web editor server: static files, REST, SSE live reload, exports |
| `web/index.html` | The whole editor (single file, no build step) |
| `bin/stockflow.js` | CLI entry point |
| `skills/stockflow-diagrams/SKILL.md` | Skill shipped with the Claude Code plugin |
| `.claude-plugin/` | Plugin + marketplace manifests (the plugin's MCP server is declared inside `plugin.json`, not in a root `.mcp.json`, so the repo itself does not get a broken project-scoped server) |

Nodes placed by the layout carry `auto: true` and are re-laid out on every structural change; nodes given explicit
`x`/`y` (by an agent or by dragging in the editor) are fixed and respected.

## Commands

```bash
npm test                                    # smoke test on the examples (temporary STOCKFLOW_HOME)
STOCKFLOW_HOME=/tmp/fh node bin/stockflow.js create examples/cacao.json --replace --loops
STOCKFLOW_HOME=/tmp/fh node bin/stockflow.js render cacao -o /tmp/cacao.png --dpi 110 --legend
STOCKFLOW_HOME=/tmp/fh STOCKFLOW_PORT=4699 node bin/stockflow.js serve
```

When testing `connect`, set a temporary `HOME` (and `CLAUDE_CONFIG_DIR`/`CODEX_HOME`) so real agent configs are untouched.
Always use a throw-away `STOCKFLOW_HOME` (and `STOCKFLOW_PORT`) when testing so the user's diagrams are not touched.
`server.js` caches static files; restart it after editing `web/index.html` (or set `STOCKFLOW_DEV=1`).

## Verifying visual changes

Visual work is not done until you have looked at it: render the three examples to PNG (academic and modern) and
inspect the images; for the editor, take a screenshot with a headless browser (wait for the first frame — the SSE
connection never finishes, so `--virtual-time-budget` hangs). Check for overlapping labels, arrowheads that miss
their targets and polarity signs sitting on text.

## Conventions

- Code comments and user-facing CLI messages are in Spanish; README has English (`README.md`) and Spanish
  (`README.es.md`) versions — keep both in sync.
- The academic style must stay monochrome and print-safe; colour belongs to the modern style only.
