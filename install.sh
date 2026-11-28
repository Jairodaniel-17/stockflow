#!/usr/bin/env sh
# Stockflow installer — lightweight local install (~170 kB, zero npm dependencies).
#
#   curl -fsSL https://raw.githubusercontent.com/Jairodaniel-17/stockflow/master/install.sh | sh
#   ./install.sh                 # from a local clone
#   ./install.sh --no-mcp        # skip registering the MCP server in Claude Code
#   ./install.sh --no-skill      # skip installing the Claude Code skill
#   ./install.sh --uninstall
set -eu

REPO="Jairodaniel-17/stockflow"
BRANCH="${STOCKFLOW_BRANCH:-master}"
APP="${STOCKFLOW_APP:-$HOME/.local/share/stockflow/app}"
BIN_DIR="${STOCKFLOW_BIN:-$HOME/.local/bin}"
CLAUDE_DIR="${CLAUDE_CONFIG_DIR:-$HOME/.claude}"
SKILL_DIR="$CLAUDE_DIR/skills/stockflow-diagrams"
MCP=1; SKILL=1; UNINSTALL=0
for a in "$@"; do
  case "$a" in
    --no-mcp) MCP=0 ;;
    --no-skill) SKILL=0 ;;
    --uninstall) UNINSTALL=1 ;;
    -h|--help) sed -n '2,9p' "$0"; exit 0 ;;
    *) echo "Unknown option: $a" >&2; exit 1 ;;
  esac
done

say() { printf '\033[1m›\033[0m %s\n' "$*"; }

if [ "$UNINSTALL" = 1 ]; then
  command -v claude >/dev/null 2>&1 && claude mcp remove -s user stockflow >/dev/null 2>&1 || true
  rm -rf "$APP" "$SKILL_DIR" "$BIN_DIR/stockflow"
  say "Stockflow removed (your diagrams in ~/.local/share/stockflow/diagrams were kept)."
  exit 0
fi

command -v node >/dev/null 2>&1 || { echo "Stockflow needs Node.js >= 20 (https://nodejs.org)." >&2; exit 1; }
NODE_MAJOR=$(node -p 'process.versions.node.split(".")[0]')
[ "$NODE_MAJOR" -ge 20 ] || { echo "Stockflow needs Node.js >= 20 (found $(node -v))." >&2; exit 1; }

PARTS="bin src web skills examples LICENSE package.json"
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

HERE=""
case "$0" in *install.sh) HERE=$(cd "$(dirname "$0")" 2>/dev/null && pwd || echo "") ;; esac
if [ -n "$HERE" ] && [ -f "$HERE/bin/stockflow.js" ] && [ -f "$HERE/src/render.js" ]; then
  say "Installing from local copy $HERE"
  for p in $PARTS; do cp -R "$HERE/$p" "$TMP/"; done
else
  say "Downloading $REPO@$BRANCH (tarball, no git history)"
  command -v curl >/dev/null 2>&1 || { echo "curl is required." >&2; exit 1; }
  curl -fsSL "https://codeload.github.com/$REPO/tar.gz/refs/heads/$BRANCH" | tar -xz -C "$TMP" --strip-components=1
  for f in "$TMP"/* "$TMP"/.[!.]*; do
    n=$(basename "$f"); case " $PARTS " in *" $n "*) ;; *) rm -rf "$f" ;; esac
  done
fi

mkdir -p "$(dirname "$APP")" "$BIN_DIR"
rm -rf "$APP"; mv "$TMP" "$APP"; trap - EXIT
chmod +x "$APP/bin/stockflow.js"
ln -sf "$APP/bin/stockflow.js" "$BIN_DIR/stockflow"
say "CLI: $BIN_DIR/stockflow  ($(du -sh "$APP" | cut -f1) on disk)"

if [ "$SKILL" = 1 ]; then
  mkdir -p "$CLAUDE_DIR/skills"; rm -rf "$SKILL_DIR"
  cp -R "$APP/skills/stockflow-diagrams" "$SKILL_DIR"
  say "Skill: $SKILL_DIR"
fi

if [ "$MCP" = 1 ]; then
  if command -v claude >/dev/null 2>&1; then
    claude mcp remove -s user stockflow >/dev/null 2>&1 || true
    claude mcp add -s user stockflow -- node "$APP/bin/stockflow.js" mcp >/dev/null && say "MCP server 'stockflow' registered in Claude Code (user scope)"
  else
    say "Claude Code not found. Register the MCP server in your client with: node $APP/bin/stockflow.js mcp"
  fi
fi

command -v rsvg-convert >/dev/null 2>&1 || say "Optional: install librsvg (rsvg-convert) for PDF/EPS/PNG export."
case ":$PATH:" in *":$BIN_DIR:"*) ;; *) say "Add $BIN_DIR to your PATH." ;; esac
say "Done. Try: stockflow create $APP/examples/poblacion.json && stockflow open poblacion"
