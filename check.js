// Renders a snapshot's home page and first project page with a stub DOM, as a visitor sees them; exits 1 on any error.
// python3 serve.py --publish runs it and won't push a snapshot that fails. Usage: node check.js SNAPSHOT_DIR
const fs = require('fs');
const el = () => ({ dataset: {}, classList: { add() {}, remove() {} }, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, style: { setProperty() {}, removeProperty() {} }, set innerHTML(v) { this.html = v; }, get innerHTML() { return this.html; } });
const els = {}; globalThis.document = { getElementById: (id) => (els[id] ||= el()), documentElement: el(), title: '' };
globalThis.location = { hostname: 'rampex1.github.io', search: '', hash: '' };
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.addEventListener = () => {}; globalThis.scrollTo = () => {}; globalThis.scrollY = 0;
globalThis.window = globalThis; globalThis.ResizeObserver = class { observe() {} disconnect() {} };
const dir = process.argv[2];
globalThis.fetch = async (u) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(dir + '/' + u.split('?')[0], 'utf8')) });
eval(fs.readFileSync(dir + '/app.js', 'utf8') + ';globalThis.home=home;globalThis.project=project;globalThis.addressed=addressed;');
// Listening: speech reaches only the tab it names (as whisper writes it), longest name first, the project on screen breaking ties.
const tabs = [{ name: 'Claude', project: 'a' }, { name: 'Claude 2', project: 'a' }, { name: 'Codex', project: 'a' }, { name: 'Robert', project: 'a' }, { name: 'Claude', project: 'b' }];
const to = (t, p = 'a') => { const r = addressed(t, tabs, p); return r.to.map((s) => s.name + '@' + s.project).join() + ' | ' + r.what; };
for (const [said, want, p] of [['Claude two, run the tests.', 'Claude 2@a | run the tests.'], ['Hey cloud, fix it', 'Claude@a | fix it'],
  ['Claude, fix it', 'Claude@b | fix it', 'b'], ['Claude, fix it', 'Claude@a,Claude@b | fix it', 'c'], ['Codec: push it', 'Codex@a | push it'],
  ['Robert', ' | '], ['Bob, do the thing', ' | '], ['so Claude said that', ' | ']])
  if (to(said, p) !== want) { console.error(`FAIL listening: "${said}" went to "${to(said, p)}", not "${want}"`); process.exit(1); }
(async () => {
  await home(); if (/Couldn't/.test(els.app.html)) throw new Error('home failed');
  await project(JSON.parse(fs.readFileSync(dir + '/api/projects', 'utf8')).projects[0].name); if (/Couldn't/.test(els.app.html) || /data-launch/.test(els.app.html)) throw new Error('project failed or shows launch');
  console.log('ok: home + project render, read-only', els.live.textContent);
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
