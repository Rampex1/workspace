// Workspace desktop: the dashboard (serve.py) in a window, with terminal sessions run in-app through node-pty.
// Sessions live in this process, so they survive page refreshes; they end when the app quits.
const { app, BrowserWindow, Menu, ipcMain, shell, session } = require('electron');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const pty = require('node-pty');

const HERE = path.resolve(__dirname, '..'); // workspace/
const ROOT = path.dirname(HERE); // every project folder
const URL = 'http://localhost:4747/';
const SHELL = process.env.SHELL || '/bin/zsh';
const TOOLS = { claude: 'claude', codex: 'codex', orchestrate: 'orchestrate', shell: '' }; // tool → command typed into a login shell
const MAX_BUF = 200_000; // scrollback kept per session, replayed after a page reload

let win, server, publishing;
const sessions = new Map(); // id → { id, project, tool, proc, buf, exited }
let nextId = 1;

const up = () => fetch(URL + 'app.js', { method: 'HEAD' }).then((r) => r.ok, () => false);
async function startServer() {
  if (await up()) return; // already running (e.g. from a terminal)
  // A login shell, so a Finder launch still finds python3, git, gh and rex on PATH.
  server = spawn(SHELL, ['-lc', 'exec python3 serve.py'], { cwd: HERE, stdio: 'inherit' });
  for (let i = 0; i < 100 && !(await up()); i++) await new Promise((r) => setTimeout(r, 100));
}

const send = (...a) => { if (win && !win.isDestroyed()) win.webContents.send(...a); };
// Only the dashboard page may drive sessions.
// `npm start` leaves npm_* variables behind (npm_config_prefix upsets nvm): sessions get your plain login environment.
const cleanEnv = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^npm_/i.test(k) && k !== 'INIT_CWD'));
const ours = (e) => e.senderFrame?.url.startsWith(URL);

const RESUME = { claude: (id) => `claude --resume ${id}`, codex: (id) => `codex resume ${id}` }; // reopen a past run by its session id
ipcMain.handle('pty:spawn', (e, project, tool, opts = {}) => {
  const home = path.join(ROOT, String(project));
  const cwd = opts.sub ? path.resolve(home, String(opts.sub)) : home; // a past run's worktree or subfolder
  if (!ours(e) || !(tool in TOOLS) || path.dirname(home) !== ROOT || project.startsWith('.') || !(cwd === home || cwd.startsWith(home + path.sep))
    || (opts.resume && !(tool in RESUME && /^[A-Za-z0-9-]{8,64}$/.test(opts.resume))) || !fs.statSync(cwd, { throwIfNoEntry: false })?.isDirectory())
    throw new Error('bad session request');
  const proc = pty.spawn(SHELL, ['-l'], { name: 'xterm-256color', cwd, cols: 100, rows: 30, env: { ...cleanEnv, TERM: 'xterm-256color', COLORTERM: 'truecolor' } });
  const s = { id: nextId++, project, tool, proc, buf: '', exited: false };
  proc.onData((d) => { s.buf = (s.buf + d).slice(-MAX_BUF); send('pty:data', s.id, d); });
  proc.onExit(() => { s.exited = true; send('pty:exit', s.id); });
  const cmd = opts.resume ? RESUME[tool](opts.resume) : TOOLS[tool];
  if (cmd) proc.write(cmd + '\r'); // typed into the shell, so the session outlives the tool
  sessions.set(s.id, s);
  return { id: s.id, project, tool, exited: false };
});
ipcMain.on('win:full', (e, on) => { if (ours(e)) win?.setFullScreen(!!on); });
ipcMain.handle('pty:list', (e) => (ours(e) ? [...sessions.values()].map(({ proc, ...s }) => s) : []));
ipcMain.on('pty:write', (e, id, data) => { if (ours(e)) sessions.get(id)?.proc.write(data); });
ipcMain.on('pty:resize', (e, id, cols, rows) => { const s = sessions.get(id); if (ours(e) && s && !s.exited && cols > 0 && rows > 0) s.proc.resize(cols, rows); });
ipcMain.on('pty:kill', (e, id) => { const s = sessions.get(id); if (!ours(e) || !s) return; if (!s.exited) s.proc.kill(); sessions.delete(id); });

// Keeps the public site in step with this machine: serve.py --publish pushes the snapshot only when it changed.
function publish() {
  if (publishing) return;
  publishing = spawn(SHELL, ['-lc', 'exec python3 serve.py --publish'], { cwd: HERE, stdio: 'inherit' });
  publishing.on('exit', () => (publishing = null));
}

app.setName('Workspace');
app.whenReady().then(async () => {
  app.dock?.setIcon(path.join(__dirname, 'icon.png')); // our neon grid, not Electron's atom
  await startServer();
  publish();
  setInterval(publish, 2 * 60_000); // ponytail: a 2-min poll (pushes only when something changed); publish on events if that's still too slow
  win = new BrowserWindow({
    width: 1440, height: 920, title: 'Workspace',
    // Rex/Ghostty feel: inset traffic lights over the page's own header, translucent blurred window.
    titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 18, y: 19 }, vibrancy: 'under-window', visualEffectState: 'active', backgroundColor: '#00000000',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true },
  });
  // Links (GitHub, PRs, CI) open in the browser; the window stays on the dashboard.
  const external = (url) => { if (/^https?:/.test(url)) shell.openExternal(url); };
  win.webContents.setWindowOpenHandler(({ url }) => { external(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(URL)) { e.preventDefault(); external(url); } });
  // The standard menus minus Close Window, so ⌘W closes a session (as in Rex) instead of the app.
  Menu.setApplicationMenu(Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'viewMenu' }, { label: 'Window', submenu: [{ role: 'minimize' }, { role: 'zoom' }] }]));
  session.defaultSession.clearCache().finally(() => win.loadURL(URL)); // never start on a stale copy of the page
});
app.on('window-all-closed', () => app.quit());
app.on('will-quit', () => { for (const s of sessions.values()) if (!s.exited) s.proc.kill(); server?.kill(); });
