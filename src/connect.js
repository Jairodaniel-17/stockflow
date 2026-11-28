// Conecta Stockflow (servidor MCP + skill) con los agentes de IA instalados en la máquina.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const NAME = 'stockflow';
const SKILL = 'stockflow-diagrams';
const SKILL_SRC = path.join(ROOT, 'skills', SKILL);
// Rutas absolutas: las apps de escritorio no heredan el PATH de la terminal.
const COMMAND = process.execPath;
const ARGS = [path.join(ROOT, 'bin', 'stockflow.js'), 'mcp'];

const home = () => os.homedir();
const plat = process.platform;
const appData = () => (plat === 'win32' ? process.env.APPDATA || path.join(home(), 'AppData', 'Roaming')
  : plat === 'darwin' ? path.join(home(), 'Library', 'Application Support') : process.env.XDG_CONFIG_HOME || path.join(home(), '.config'));
const which = (bin) => {
  const r = spawnSync(plat === 'win32' ? 'where' : 'sh', plat === 'win32' ? [bin] : ['-c', `command -v ${bin}`], { encoding: 'utf8' });
  return r.status === 0 && r.stdout.trim() ? r.stdout.trim().split('\n')[0] : null;
};
const exists = (p) => { try { fs.accessSync(p); return true; } catch { return false; } };

// ---------- archivos JSON / TOML ----------
function readJson(file) {
  if (!exists(file)) return {};
  const txt = fs.readFileSync(file, 'utf8').trim();
  if (!txt) return {};
  try { return JSON.parse(txt); } catch { throw new Error(`${file} no es JSON válido; no lo toco. Agrega el servidor a mano.`); }
}
function writeJson(file, obj) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (exists(file) && !exists(`${file}.bak-stockflow`)) fs.copyFileSync(file, `${file}.bak-stockflow`);
  fs.writeFileSync(file, JSON.stringify(obj, null, 2) + '\n');
}
function jsonClient(id, label, file, key, entry, detectDir) {
  return {
    id, label, file,
    detect: () => exists(detectDir || path.dirname(file)),
    status: () => !!readJson(file)?.[key]?.[NAME],
    connect: () => { const c = readJson(file); c[key] = { ...(c[key] || {}), [NAME]: entry }; writeJson(file, c); },
    remove: () => { const c = readJson(file); if (c[key]?.[NAME]) { delete c[key][NAME]; writeJson(file, c); } },
  };
}
const tomlBlock = () => `[mcp_servers.${NAME}]\ncommand = ${JSON.stringify(COMMAND)}\nargs = ${JSON.stringify(ARGS)}\n`;
function tomlStrip(txt) {
  // quita [mcp_servers.stockflow] y sus subtablas hasta la siguiente tabla ajena
  const lines = txt.split('\n'); const out = []; let skip = false;
  for (const ln of lines) {
    const h = ln.match(/^\s*\[([^\]]+)\]\s*$/);
    if (h) skip = h[1] === `mcp_servers.${NAME}` || h[1].startsWith(`mcp_servers.${NAME}.`);
    if (!skip) out.push(ln);
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n');
}

// ---------- clientes ----------
function claudeDirs() {
  // configuración por defecto + perfiles extra (~/.claude-*) si existen
  const dirs = [{ env: process.env.CLAUDE_CONFIG_DIR || null, skills: path.join(process.env.CLAUDE_CONFIG_DIR || path.join(home(), '.claude'), 'skills'), tag: process.env.CLAUDE_CONFIG_DIR || '~/.claude' }];
  if (!process.env.CLAUDE_CONFIG_DIR) {
    for (const d of fs.readdirSync(home())) if (/^\.claude-[\w-]+$/.test(d) && exists(path.join(home(), d, '.claude.json'))) dirs.push({ env: path.join(home(), d), skills: path.join(home(), d, 'skills'), tag: `~/${d}` });
  }
  return dirs;
}
function codexHomes() {
  if (process.env.CODEX_HOME) return [process.env.CODEX_HOME];
  return fs.readdirSync(home()).filter((d) => /^\.codex(-[\w-]+)?$/.test(d) && fs.statSync(path.join(home(), d)).isDirectory()).map((d) => path.join(home(), d));
}

export function clients() {
  const entryStd = { command: COMMAND, args: ARGS };
  const list = [];
  // Claude Code (CLI oficial; respeta perfiles CLAUDE_CONFIG_DIR)
  for (const c of claudeDirs()) {
    const env = { ...process.env }; if (c.env) env.CLAUDE_CONFIG_DIR = c.env; else delete env.CLAUDE_CONFIG_DIR;
    const run = (args) => spawnSync('claude', args, { env, encoding: 'utf8' });
    list.push({
      id: 'claude', label: `Claude Code (${c.tag})`, skills: c.skills,
      detect: () => !!which('claude'),
      status: () => run(['mcp', 'get', NAME]).status === 0,
      connect: () => { run(['mcp', 'remove', '-s', 'user', NAME]); const r = run(['mcp', 'add', '-s', 'user', NAME, '--', COMMAND, ...ARGS]); if (r.status) throw new Error(r.stderr || r.stdout); },
      remove: () => { run(['mcp', 'remove', '-s', 'user', NAME]); },
    });
  }
  // Codex (CLI de OpenAI; un bloque por CODEX_HOME)
  for (const h of codexHomes()) {
    const file = path.join(h, 'config.toml');
    const tag = h.replace(home(), '~');
    list.push({
      id: 'codex', label: `Codex (${tag})`, skills: path.join(h, 'skills'), file,
      detect: () => true,
      status: () => exists(file) && new RegExp(`^\\s*\\[mcp_servers\\.${NAME}\\]`, 'm').test(fs.readFileSync(file, 'utf8')),
      connect: () => {
        const txt = exists(file) ? fs.readFileSync(file, 'utf8') : '';
        if (exists(file) && !exists(`${file}.bak-stockflow`)) fs.copyFileSync(file, `${file}.bak-stockflow`);
        fs.mkdirSync(h, { recursive: true });
        fs.writeFileSync(file, `${tomlStrip(txt).trimEnd()}\n\n${tomlBlock()}`.replace(/^\n+/, ''));
      },
      remove: () => { if (exists(file)) fs.writeFileSync(file, tomlStrip(fs.readFileSync(file, 'utf8')).trimEnd() + '\n'); },
    });
  }
  list.push(jsonClient('claude-desktop', 'Claude Desktop', path.join(appData(), 'Claude', 'claude_desktop_config.json'), 'mcpServers', entryStd));
  list.push(jsonClient('cursor', 'Cursor', path.join(home(), '.cursor', 'mcp.json'), 'mcpServers', entryStd));
  list.push(jsonClient('vscode', 'VS Code (Copilot)', path.join(appData(), 'Code', 'User', 'mcp.json'), 'servers', { type: 'stdio', ...entryStd }, path.join(appData(), 'Code')));
  list.push({ ...jsonClient('gemini', 'Gemini CLI', path.join(home(), '.gemini', 'settings.json'), 'mcpServers', entryStd), skills: null });
  list.push(jsonClient('windsurf', 'Windsurf', path.join(home(), '.codeium', 'windsurf', 'mcp_config.json'), 'mcpServers', entryStd));
  list.push(jsonClient('opencode', 'OpenCode', path.join(appData(), 'opencode', 'opencode.json'), 'mcp', { type: 'local', command: [COMMAND, ...ARGS], enabled: true }));
  return list;
}

function installSkill(dir, link) {
  const dst = path.join(dir, SKILL);
  fs.mkdirSync(dir, { recursive: true });
  fs.rmSync(dst, { recursive: true, force: true });
  if (link) fs.symlinkSync(SKILL_SRC, dst, 'dir');
  else fs.cpSync(SKILL_SRC, dst, { recursive: true });
  return dst;
}

/**
 * ids: lista de clientes (claude, codex, cursor…) o vacío = todos los detectados.
 * opts: { remove, skill (true), link (false), dryRun }
 */
export function connect(ids = [], { remove = false, skill = true, link = false } = {}) {
  const all = clients();
  const known = new Set(all.map((c) => c.id));
  for (const id of ids) if (!known.has(id)) throw new Error(`Agente desconocido: ${id}. Opciones: ${[...known].join(', ')}`);
  const pick = all.filter((c) => (ids.length ? ids.includes(c.id) : c.detect()));
  const res = [];
  for (const c of pick) {
    try {
      if (remove) {
        c.remove();
        if (c.skills) fs.rmSync(path.join(c.skills, SKILL), { recursive: true, force: true });
        res.push({ agent: c.label, ok: true, action: 'desconectado' });
      } else {
        c.connect();
        const sk = skill && c.skills ? installSkill(c.skills, link) : null;
        res.push({ agent: c.label, ok: true, action: 'conectado', skill: sk && sk.replace(home(), '~') });
      }
    } catch (e) { res.push({ agent: c.label, ok: false, error: e.message.trim().split('\n')[0] }); }
  }
  return res;
}

export function status() {
  return clients().map((c) => ({
    agent: c.label, id: c.id, installed: c.detect(),
    mcp: c.detect() ? safe(() => c.status()) : false,
    skill: c.skills ? exists(path.join(c.skills, SKILL)) : null,
  }));
}
const safe = (f) => { try { return f(); } catch { return false; } };

export const SERVER = { command: COMMAND, args: ARGS };
