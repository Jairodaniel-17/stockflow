#!/usr/bin/env sh
# Forja installer — lightweight local install (~170 kB, zero npm dependencies).
#
#   curl -fsSL https://raw.githubusercontent.com/Jairodaniel-17/forja/master/install.sh | sh
#   ./install.sh                 # from a local clone
#   ./install.sh --no-mcp        # skip registering the MCP server in Claude Code
#   ./install.sh --no-skill      # skip installing the Claude Code skill
#   ./install.sh --uninstall
set -eu

REPO="Jairodaniel-17/forja"
BRANCH="${FORJA_BRANCH:-master}"
APP="${FORJA_APP:-$HOME/.local/share/forja/app}"
BIN_DIR="${FORJA_BIN:-$HOME/.local/bin}"
CLAUDE_DIR="${CLAUDE_CONFIG_DIR:-$HOME/.claude}"
SKILL_DIR="$CLAUDE_DIR/skills/forja-diagrams"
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
  command -v claude >/dev/null 2>&1 && claude mcp remove -s user forja >/dev/null 2>&1 || true
  rm -rf "$APP" "$SKILL_DIR" "$BIN_DIR/forja"
  say "Forja removed (your diagrams in ~/.local/share/forja/diagrams were kept)."
  exit 0
fi

command -v node >/dev/null 2>&1 || { echo "Forja needs Node.js >= 20 (https://nodejs.org)." >&2; exit 1; }
NODE_MAJOR=$(node -p 'process.versions.node.split(".")[0]')
[ "$NODE_MAJOR" -ge 20 ] || { echo "Forja needs Node.js >= 20 (found $(node -v))." >&2; exit 1; }

PARTS="bin src web skills examples LICENSE package.json"
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

HERE=""
case "$0" in *install.sh) HERE=$(cd "$(dirname "$0")" 2>/dev/null && pwd || echo "") ;; esac
if [ -n "$HERE" ] && [ -f "$HERE/bin/forja.js" ] && [ -f "$HERE/src/render.js" ]; then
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
chmod +x "$APP/bin/forja.js"
ln -sf "$APP/bin/forja.js" "$BIN_DIR/forja"
say "CLI: $BIN_DIR/forja  ($(du -sh "$APP" | cut -f1) on disk)"

if [ "$SKILL" = 1 ]; then
  mkdir -p "$CLAUDE_DIR/skills"; rm -rf "$SKILL_DIR"
  cp -R "$APP/skills/forja-diagrams" "$SKILL_DIR"
  say "Skill: $SKILL_DIR"
fi

if [ "$MCP" = 1 ]; then
  if command -v claude >/dev/null 2>&1; then
    claude mcp remove -s user forja >/dev/null 2>&1 || true
    claude mcp add -s user forja -- node "$APP/bin/forja.js" mcp >/dev/null && say "MCP server 'forja' registered in Claude Code (user scope)"
  else
    say "Claude Code not found. Register the MCP server in your client with: node $APP/bin/forja.js mcp"
  fi
fi

command -v rsvg-convert >/dev/null 2>&1 || say "Optional: install librsvg (rsvg-convert) for PDF/EPS/PNG export."
case ":$PATH:" in *":$BIN_DIR:"*) ;; *) say "Add $BIN_DIR to your PATH." ;; esac
say "Done. Try: forja create $APP/examples/poblacion.json && forja open poblacion"
