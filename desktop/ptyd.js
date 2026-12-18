// Workspace session keeper: holds the terminal sessions so they outlive the app. The app starts it once
// (Electron in node mode, detached) and talks to it over a private unix socket, one JSON message per line.
// It also watches each agent's output to tell whether it is working or waiting for you.
// It exits on its own once no session is left and no app is connected.
const net = require('net');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const pty = require('node-pty');

const SOCK = process.argv[2];
const MAX_BUF = 200_000; // scrollback kept per session, replayed when the app reconnects
const QUIET = 5000; // an agent silent this long after working is waiting for you
const AGENTS = new Set(['claude', 'codex', 'orchestrate']);
// The bell: phone notifications for one session. The flag file is what ~/.claude/hooks/notify-phone.sh checks
// (it finds this session by WORKSPACE_SESSION in Claude's environment); the file holds the messages' title.
const BELLS = path.join(os.homedir(), '.claude', 'notify-phone.d');
const bellFile = (s) => path.join(BELLS, 'ws-' + s.key);
const unbell = (s) => { s.bell = false; fs.rmSync(bellFile(s), { force: true }); };
// Tab names, for the agents: ~/.workspace/sessions/<WORKSPACE_SESSION> holds the name on the session's tab, so it can
// read what you call it ("Claude 3"). `title` is your own name for it, kept here so it survives an app restart.
const NAMES = path.join(os.homedir(), '.workspace', 'sessions');
const nameFile = (s) => path.join(NAMES, s.key);
// The bell for Codex and the orchestrator, which have no Stop hook like Claude's: "finished" on your phone when the
// tab goes quiet. ponytail: one-way, no Continue button or replies (Claude's notify-phone.sh has them).
const ping = (s) => {
  let title = s.project;
  try { title = fs.readFileSync(bellFile(s), 'utf8').trim() || title; } catch {}
  spawn('/bin/sh', ['-c', '. "$HOME/.claude/telegram.env" 2>/dev/null && [ -n "$TELEGRAM_TOKEN" ] && curl -s -m 20 -o /dev/null '
    + '"https://api.telegram.org/bot$TELEGRAM_TOKEN/sendMessage" --data-urlencode "chat_id=$TELEGRAM_CHAT_ID" --data-urlencode "text=$1"',
    'ping', `✅ ${title} finished`], { stdio: 'ignore', detached: true }).unref();
};
const forget = (s) => { unbell(s); fs.rmSync(nameFile(s), { force: true }); };

const sessions = new Map(); // id → { id, project, tool, proc, buf, exited, state, lastOut, lastIn }
const clients = new Set();
let nextId = 1, idleSince = Date.now();

const emit = (msg) => { const line = JSON.stringify(msg) + '\n'; for (const c of clients) c.write(line); };
const pub = ({ proc, lastOut, lastIn, key, ...s }) => s;
const setState = (s, state) => { if (s.state !== state) { s.state = state; emit({ ev: 'state', id: s.id, state }); } };

const ops = {
  spawn({ project, tool, cwd, cmd, env }) {
    const key = crypto.randomUUID(); // ids restart with the keeper; this one never repeats
    const proc = pty.spawn(process.env.SHELL || '/bin/zsh', ['-l'], { name: 'xterm-256color', cwd, cols: 100, rows: 30, env: { ...env, WORKSPACE_SESSION: key } });
    const s = { id: nextId++, key, bell: false, project, tool, proc, buf: '', exited: false, state: AGENTS.has(tool) ? 'starting' : null, lastOut: 0, lastIn: 0, busySince: 0 };
    proc.onData((d) => {
      s.buf = (s.buf + d).slice(-MAX_BUF);
      emit({ ev: 'data', id: s.id, d });
      // Output right after a keystroke or resize is only an echo or a redraw (switching tabs resizes, and the agent
      // repaints). Busy means output that keeps coming for over 1.5 s, as an agent's spinner does: a short burst
      // is a repaint, and must not ding "waiting for you" 5 s later.
      const now = Date.now();
      if (s.state && now - s.lastIn > 400) {
        if (now - s.lastOut > 1000) s.busySince = now; // a new burst
        s.lastOut = now;
        if (now - s.busySince > 1500) setState(s, 'working');
      }
    });
    proc.onExit(() => { s.exited = true; forget(s); setState(s, null); emit({ ev: 'exit', id: s.id }); });
    if (cmd) proc.write(cmd + '\r'); // typed into the shell, so the session outlives the tool
    sessions.set(s.id, s);
    return pub(s);
  },
  list: () => [...sessions.values()].map(pub),
  write({ id, data }) { const s = sessions.get(id); if (s && !s.exited) { s.lastIn = Date.now(); s.proc.write(data); } },
  resize({ id, cols, rows }) { const s = sessions.get(id); if (s && !s.exited && cols > 0 && rows > 0) { s.lastIn = Date.now(); s.proc.resize(cols, rows); } },
  kill({ id }) { const s = sessions.get(id); if (!s) return; forget(s); if (!s.exited) s.proc.kill(); sessions.delete(id); },
  name({ id, name, title }) {
    const s = sessions.get(id);
    if (!s || s.exited) return;
    s.title = String(title || '').slice(0, 40);
    fs.mkdirSync(NAMES, { recursive: true });
    fs.writeFileSync(nameFile(s), String(name).replace(/[\r\n]/g, ' ').slice(0, 40) + '\n');
  },
  bell({ id, on, title }) {
    const s = sessions.get(id);
    if (!s || s.exited) return;
    if (on) { fs.mkdirSync(BELLS, { recursive: true }); fs.writeFileSync(bellFile(s), String(title || s.project).replace(/[\r\n']/g, ' ').slice(0, 80)); s.bell = true; }
    else unbell(s);
    return pub(s);
  },
};

setInterval(() => {
  for (const s of sessions.values()) if (s.state === 'working' && Date.now() - s.lastOut > QUIET) {
    setState(s, 'waiting');
    if (s.bell && s.tool !== 'claude') ping(s); // Claude's own Stop hook messages it
  }
  const live = [...sessions.values()].some((s) => !s.exited);
  if (live || clients.size) idleSince = Date.now();
  else if (Date.now() - idleSince > 60_000) process.exit(0);
}, 1000);

try { fs.unlinkSync(SOCK); } catch {}
const server = net.createServer((c) => {
  clients.add(c);
  let rest = '';
  c.setEncoding('utf8');
  c.on('data', (chunk) => {
    const lines = (rest + chunk).split('\n');
    rest = lines.pop();
    for (const line of lines) {
      let m;
      try { m = JSON.parse(line); } catch { continue; }
      let result, error;
      try { result = ops[m.op]?.(m); } catch (e) { error = e.message; }
      if (m.rid) c.write(JSON.stringify({ rid: m.rid, result, error }) + '\n');
    }
  });
  c.on('close', () => clients.delete(c));
  c.on('error', () => clients.delete(c));
});
server.listen(SOCK, () => fs.chmodSync(SOCK, 0o600));
