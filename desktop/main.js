// Workspace desktop: the dashboard (serve.py) in a window, with terminal sessions.
// The sessions live in ptyd.js, a small background process, so they survive page reloads and app restarts.
const { app, BrowserWindow, Menu, Notification, ipcMain, shell, session, systemPreferences } = require('electron');
const { spawn, execFile } = require('child_process');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');

const HERE = path.resolve(__dirname, '..'); // workspace/
const ROOT = path.dirname(HERE); // every project folder
const URL = 'http://localhost:4747/';
const SHELL = process.env.SHELL || '/bin/zsh';
const TOOLS = { claude: 'claude', codex: 'codex', orchestrate: 'orchestrate', shell: '' }; // tool → command typed into a login shell

let win, server, publishing;
const meta = new Map(); // session id → { project, tool, state, unseen }: what notifications and the Dock badge need

// ---------- the session keeper (ptyd.js) ----------
let sock, rid = 0, rest = '';
const pending = new Map();
const SOCK = () => path.join(app.getPath('userData'), 'ptyd.sock');
function connect() {
  return new Promise((resolve, reject) => {
    const c = net.createConnection(SOCK(), () => { sock = c; resolve(c); });
    c.setEncoding('utf8');
    c.on('error', reject);
    c.on('data', (chunk) => {
      const lines = (rest + chunk).split('\n');
      rest = lines.pop();
      for (const line of lines) { try { onMessage(JSON.parse(line)); } catch {} }
    });
    c.on('close', () => { // the keeper died: its sessions are gone
      if (sock !== c) return;
      sock = null;
      for (const id of meta.keys()) send('pty:exit', id);
      meta.clear(); badge();
    });
  });
}
async function keeper() {
  if (sock) return sock;
  try { return await connect(); } catch {}
  // Not running: start it, detached, with Electron's own node, so it outlives this app.
  spawn(process.execPath, [path.join(__dirname, 'ptyd.js'), SOCK()], { detached: true, stdio: 'ignore', env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } }).unref();
  for (let i = 0; i < 50; i++) { await new Promise((r) => setTimeout(r, 100)); try { return await connect(); } catch {} }
  throw new Error('the session keeper did not start');
}
const call = async (op, args = {}) => {
  const c = await keeper(), id = ++rid;
  return new Promise((resolve, reject) => {
    pending.set(id, (m) => (m.error ? reject(new Error(m.error)) : resolve(m.result)));
    c.write(JSON.stringify({ rid: id, op, ...args }) + '\n');
  });
};
const tell = (op, args) => sock?.write(JSON.stringify({ op, ...args }) + '\n');

function onMessage(m) {
  if (m.rid) { pending.get(m.rid)?.(m); pending.delete(m.rid); return; }
  if (m.ev === 'data') send('pty:data', m.id, m.d);
  else if (m.ev === 'exit') { meta.delete(m.id); badge(); send('pty:exit', m.id); }
  else if (m.ev === 'state') {
    const s = meta.get(m.id);
    if (s) {
      if (m.state === 'waiting' && s.state === 'working') waiting(m.id, s);
      s.state = m.state;
      if (m.state === 'working') s.unseen = false;
      badge();
    }
    send('pty:state', m.id, m.state);
  }
}

// An agent stopped and is waiting for you: a notification when you're not looking, and a count on the Dock icon.
const NAMES = { claude: 'Claude', codex: 'Codex', orchestrate: 'Orchestrator' };
const pretty = (n) => n.replace(/([a-z])([A-Z])/g, '$1 $2').split(/[-_\s]+/).map((w) => w[0]?.toUpperCase() + w.slice(1)).join(' ');
function waiting(id, s) {
  if (win?.isFocused() && viewing === id) return; // you're looking at it
  if (s.onCall) return; // on a voice call: its voice tells you
  s.unseen = true;
  if (!Notification.isSupported()) return;
  const n = new Notification({ title: pretty(s.project), body: `${NAMES[s.tool] || 'The agent'} is waiting for you`, silent: false });
  n.on('click', () => { win?.show(); win?.focus(); send('pty:goto', id); });
  n.show();
}
const badge = () => { const n = [...meta.values()].filter((s) => s.unseen).length; app.dock?.setBadge(n ? String(n) : ''); };
let viewing = null; // the session on screen, as the page reports it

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
  const cmd = opts.resume ? RESUME[tool](opts.resume) : TOOLS[tool];
  return call('spawn', { project, tool, cwd, cmd, env: { ...cleanEnv, TERM: 'xterm-256color', COLORTERM: 'truecolor' } }).then((s) => {
    meta.set(s.id, { project, tool, state: s.state, unseen: false });
    return s;
  });
});
ipcMain.handle('pty:bell', (e, id, on, title) => (ours(e) ? call('bell', { id, on: !!on, title: String(title).slice(0, 80) }) : null));
ipcMain.on('win:full', (e, on) => { if (ours(e)) win?.setFullScreen(!!on); });
ipcMain.handle('pty:list', async (e) => {
  if (!ours(e)) return [];
  const list = await call('list');
  for (const s of list) if (!meta.has(s.id) && !s.exited) meta.set(s.id, { project: s.project, tool: s.tool, state: s.state, unseen: false });
  return list.map((s) => ({ ...s, unseen: meta.get(s.id)?.unseen || false }));
});
ipcMain.on('pty:write', (e, id, data) => { if (ours(e)) tell('write', { id, data }); });
ipcMain.on('pty:call', (e, id, on) => { const s = ours(e) && meta.get(id); if (s) s.onCall = !!on; });
ipcMain.on('pty:name', (e, id, name, title) => { if (ours(e)) tell('name', { id, name: String(name), title: String(title || '') }); });
ipcMain.on('pty:resize', (e, id, cols, rows) => { if (ours(e)) tell('resize', { id, cols, rows }); });
ipcMain.on('pty:kill', (e, id) => { if (!ours(e)) return; tell('kill', { id }); meta.delete(id); badge(); });
ipcMain.on('pty:seen', (e, id) => { // the page shows this session now
  if (!ours(e)) return;
  viewing = id;
  const s = meta.get(id);
  if (s?.unseen) { s.unseen = false; badge(); }
});

// ---------- listening: say a tab's name, then what it should do ("Claude 2, run the tests") ----------
// ffmpeg hears the mic all the time; a pause ends what you said; whisper.cpp (on this Mac, no cloud) writes it down,
// and the page types it into the tab you named. Speech that names no tab is dropped.
const MODEL = path.join(os.homedir(), '.cache/whisper/ggml-large-v3-turbo-q5_0.bin'); // the orchestrator's voice model
const BREW = { ...process.env, PATH: `${process.env.PATH}:/opt/homebrew/bin:/usr/local/bin` }; // a Finder launch has a bare PATH
const RATE = 16000, FRAME = RATE / 50; // 20 ms frames of 16-bit mono
const GATE = +process.env.WORKSPACE_VOICE_GATE || 3; // calibration knob: how much louder than the room counts as talking
const NOISE = /\[[A-Z _]+\]|\([a-z ]+\)/g; // whisper's [BLANK_AUDIO], (music) and the like
let ear = null, turn = 0, queue = Promise.resolve(), tmp;
const wav = (pcm) => {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(RATE, 24); h.writeUInt32LE(RATE * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
};
// ponytail: whisper-cli loads the model per phrase (~1-2 s); keep a whisper-server running if that lag bothers you.
const transcribe = (pcm) => (queue = queue.then(() => new Promise((done) => {
  tmp ||= fs.mkdtempSync(path.join(os.tmpdir(), 'workspace-voice-'));
  const f = path.join(tmp, 'said.wav');
  fs.writeFileSync(f, wav(pcm));
  execFile('whisper-cli', ['-m', MODEL, '-f', f, '-nt', '-np', '-l', 'en'], { env: BREW, timeout: 60_000 }, (err, out, stderr) => {
    fs.rmSync(f, { force: true });
    if (err && ear) { listen(false); send('voice:error', err.code === 'ENOENT' ? 'it needs whisper.cpp: brew install whisper-cpp' : `whisper failed: ${String(stderr).trim().slice(-200) || err.message}`); }
    const text = err ? '' : out.replace(NOISE, '').split(/\s+/).join(' ').trim();
    if (text) send('voice:heard', text);
    done();
  });
})));
async function listen(on) {
  const mine = ++turn, old = ear; ear = null; old?.kill();
  if (!on) return;
  if (!fs.existsSync(MODEL)) return send('voice:error', `it needs the speech model at ${MODEL}`);
  if (process.platform === 'darwin' && !(await systemPreferences.askForMediaAccess('microphone'))) return mine === turn && send('voice:error', 'the microphone is off for Workspace (System Settings → Privacy → Microphone)');
  if (mine !== turn) return; // switched off (or on again) while macOS asked
  const ff = (ear = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'avfoundation', '-i', ':default', '-ac', '1', '-ar', String(RATE), '-f', 's16le', '-'], { env: BREW }));
  // ponytail: a plain loudness gate that follows the room; a steady loud noise (music) keeps it "talking", Silero VAD if that bites.
  let rest = Buffer.alloc(0), floor = 200, said = null, quiet = 0, voiced = 0, why = '';
  const ring = []; // the last 0.3 s before you start, so the first word isn't clipped
  ff.stdout.on('data', (d) => {
    rest = Buffer.concat([rest, d]);
    for (; rest.length >= FRAME * 2; rest = rest.subarray(FRAME * 2)) {
      const f = Buffer.from(rest.subarray(0, FRAME * 2));
      let sum = 0;
      for (let i = 0; i < f.length; i += 2) sum += f.readInt16LE(i) ** 2;
      const rms = Math.sqrt(sum / FRAME), loud = rms > Math.max(floor * GATE, 300);
      if (!said) {
        if (loud) { said = [...ring.splice(0), f]; quiet = 0; voiced = 1; continue; }
        floor = floor * 0.95 + rms * 0.05; ring.push(f); if (ring.length > 15) ring.shift();
        continue;
      }
      said.push(f);
      if (loud) voiced++, (quiet = 0); else quiet++;
      if (quiet >= 40 || said.length >= 1000) { // 0.8 s of quiet ends it; 20 s at most
        if (voiced >= 15) transcribe(Buffer.concat(said)); // 0.3 s of voice, or it was a click
        said = null;
      }
    }
  });
  ff.stderr.on('data', (d) => (why = (why + d).slice(-300)));
  ff.on('error', (e) => (why = e.code === 'ENOENT' ? 'it needs ffmpeg: brew install ffmpeg' : e.message));
  ff.on('close', () => { if (ear === ff) { ear = null; send('voice:error', why.trim() || 'the microphone stopped'); } });
}
ipcMain.on('voice:listen', (e, on) => { if (ours(e)) listen(!!on); });

// Keeps the public site in step with this machine: serve.py --publish pushes the snapshot only when it changed.
function publish() {
  if (publishing) return;
  publishing = spawn(SHELL, ['-lc', 'exec python3 serve.py --publish'], { cwd: HERE, stdio: 'inherit' });
  publishing.on('exit', () => (publishing = null));
}

app.setName('Workspace');
app.whenReady().then(async () => {
  app.dock?.setIcon(path.join(__dirname, 'icon.png')); // our neon prompt-in-a-window, not Electron's atom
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
app.on('will-quit', () => { server?.kill(); listen(false); }); // sessions stay with ptyd.js, and come back when the app reopens
