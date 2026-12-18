// Renders a snapshot's home page and first project page with a stub DOM, as a visitor sees them; exits 1 on any error.
// python3 serve.py --publish runs it and won't push a snapshot that fails. Usage: node check.js SNAPSHOT_DIR
const fs = require('fs');
const el = () => ({ dataset: {}, classList: { add() {}, remove() {} }, querySelectorAll: () => [], addEventListener() {}, style: { setProperty() {}, removeProperty() {} }, set innerHTML(v) { this.html = v; }, get innerHTML() { return this.html; } });
const els = {}; globalThis.document = { getElementById: (id) => (els[id] ||= el()), documentElement: el(), title: '' };
globalThis.location = { hostname: 'rampex1.github.io', search: '', hash: '' };
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.addEventListener = () => {}; globalThis.scrollTo = () => {}; globalThis.scrollY = 0;
globalThis.window = globalThis;
const dir = process.argv[2];
globalThis.fetch = async (u) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(dir + '/' + u.split('?')[0], 'utf8')) });
eval(fs.readFileSync(dir + '/app.js', 'utf8') + ';globalThis.home=home;globalThis.project=project;');
(async () => {
  await home(); if (/Couldn't/.test(els.app.html)) throw new Error('home failed');
  await project(JSON.parse(fs.readFileSync(dir + '/api/projects', 'utf8')).projects[0].name); if (/Couldn't/.test(els.app.html) || /data-launch/.test(els.app.html)) throw new Error('project failed or shows launch');
  console.log('ok: home + project render, read-only', els.live.textContent);
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
