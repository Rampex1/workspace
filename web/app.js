// Workspace — renders /api/projects (home) and /api/project/<name> (detail). Hash routes: #/ and #/p/<name>.
const app = document.getElementById('app');
const crumbs = document.getElementById('crumbs');
const live = document.getElementById('live');

// Data source. On localhost: the live server. Elsewhere (the GitHub Pages snapshot) the page is read-only, unless its
// owner opted in once with ?owner (?owner=0 undoes it) and runs serve.py: then it uses that server and can launch.
const LOCAL = 'http://localhost:4747/';
const q = new URLSearchParams(location.search);
if (q.has('owner')) q.get('owner') === '0' ? localStorage.removeItem('owner') : localStorage.setItem('owner', '1');
let base = '', owner = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const ready = (owner || !localStorage.getItem('owner') ? Promise.resolve() : fetch(LOCAL + 'app.js', { method: 'HEAD' })
  .then((r) => { if (r.ok) { base = LOCAL; owner = true; } })
  .catch(() => toast('serve.py isn\'t running on this machine: showing the snapshot')))
  .then(() => { if (!owner) { live.textContent = 'read-only'; live.classList.add('ro'); } });

// ---------- helpers ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ACRONYMS = { ai: 'AI', yt: 'YT', modelspec: 'ModelSpec', api: 'API', ui: 'UI', ml: 'ML', llm: 'LLM' };
/** Display name for a folder: 'system-design' → 'System Design', 'PersonalPortfolio' → 'Personal Portfolio'. */
const pretty = (n) => n.replace(/([a-z])([A-Z])/g, '$1 $2').split(/[-_\s]+/).filter(Boolean)
  .map((w) => ACRONYMS[w.toLowerCase()] || w[0].toUpperCase() + w.slice(1)).join(' ');
const glyph = (p) => p.logo ? `<img class="glyph" src="${esc(base + p.logo)}" alt="">` : `<span class="glyph">${esc(p.name[0].toUpperCase())}</span>`;
const hue = (name) => { let h = 5381; for (const c of name) h = (h * 33) ^ c.charCodeAt(0); return Math.abs(h * 137) % 360; };
const acc = (h, a = 1) => `oklch(0.8 0.13 ${h} / ${a})`;
const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const DAY = 864e5;
function rel(iso) {
  if (!iso) return '';
  const s = (Date.now() - new Date(iso)) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)}d ago`;
  if (s < 86400 * 365) return `${Math.floor(s / 86400 / 30)}mo ago`;
  return `${(s / 86400 / 365).toFixed(1)}y ago`;
}
function age(iso) {
  const d = (Date.now() - new Date(iso)) / DAY;
  return d < 1 ? 'today' : d < 60 ? `${Math.round(d)} days` : d < 730 ? `${Math.round(d / 30)} months` : `${(d / 365).toFixed(1)} years`;
}
const sumDays = (days, n) => { let t = 0; const now = new Date(); for (let i = 0; i < n; i++) t += days?.[dayKey(new Date(now - i * DAY))] || 0; return t; };
function toast(msg) { const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.append(t); setTimeout(() => t.remove(), 1600); }
async function copy(text, label) { try { await navigator.clipboard.writeText(text); toast(`Copied ${label}`); } catch { prompt('Copy:', text); } }
const LANG_HUE = { Python: 250, TypeScript: 225, JavaScript: 95, GDScript: 200, Astro: 25, HTML: 40, CSS: 300, Shell: 140, TeX: 170, Shader: 330, Jupyter: 60, Java: 15, 'C++': 340, C: 0, Go: 190, Rust: 30, SQL: 270, Svelte: 10, Vue: 150 };
const langColor = (n) => `oklch(0.72 0.12 ${LANG_HUE[n] ?? hue(n)})`;
function langBar(langs, legend = false) {
  if (!langs?.length) return '';
  const bar = `<div class="langbar">${langs.map((l) => `<span style="width:${l.pct}%;background:${langColor(l.name)}" title="${esc(l.name)} ${l.pct}%"></span>`).join('')}</div>`;
  return legend ? bar + `<div class="legend">${langs.map((l) => `<span><i style="background:${langColor(l.name)}"></i>${esc(l.name)} ${l.pct}%</span>`).join('')}</div>` : bar;
}

// ---------- charts ----------
/** GitHub-style year grid. days: {YYYY-MM-DD: n}. tip(key, n) → tooltip text. */
function calendar(days, h, tip = (k, n) => `${k}: ${n} commit${n === 1 ? '' : 's'}`) {
  const C = 14, X0 = 30, Y0 = 20, today = new Date(); today.setHours(12, 0, 0, 0);
  const start = new Date(today - (52 * 7 + today.getDay()) * DAY);
  const max = Math.max(1, ...Object.values(days || {}));
  let cells = '', months = '', lastMonth = -1;
  for (let i = 0; ; i++) {
    const d = new Date(+start + i * DAY);
    if (d > today) break;
    const col = Math.floor(i / 7), row = i % 7, k = dayKey(d), n = days?.[k] || 0;
    const lvl = n ? Math.min(4, Math.ceil(4 * Math.sqrt(n / max))) : 0;
    const fill = lvl ? acc(h, [0, 0.28, 0.5, 0.75, 1][lvl]) : 'var(--line)';
    cells += `<rect class="day" x="${X0 + col * C}" y="${Y0 + row * C}" width="11" height="11" rx="2.5" fill="${fill}"><title>${esc(tip(k, n))}</title></rect>`;
    if (row === 0 && d.getMonth() !== lastMonth && d.getDate() <= 7) { lastMonth = d.getMonth(); months += `<text x="${X0 + col * C}" y="12">${d.toLocaleString('en', { month: 'short' })}</text>`; }
  }
  const labels = [[1, 'Mon'], [3, 'Wed'], [5, 'Fri']].map(([r, t]) => `<text x="0" y="${Y0 + r * C + 9}">${t}</text>`).join('');
  return `<svg viewBox="0 0 ${X0 + 53 * C} ${Y0 + 7 * C}" role="img" aria-label="Commit calendar"><g style="font:500 10px var(--mono);fill:var(--muted)">${months}${labels}</g>${cells}</svg>
    <div class="cal-foot">less ${[0, 1, 2, 3, 4].map((l) => `<i style="background:${l ? acc(h, [0, 0.28, 0.5, 0.75, 1][l]) : 'var(--line)'}"></i>`).join('')} more</div>`;
}
function spark(days, h) {
  const now = new Date(), vals = Array.from({ length: 30 }, (_, i) => days?.[dayKey(new Date(now - (29 - i) * DAY))] || 0);
  const max = Math.max(1, ...vals);
  return `<svg viewBox="0 0 300 34" preserveAspectRatio="none" aria-hidden="true">${vals.map((v, i) => {
    const bh = v ? Math.max(4, (v / max) * 32) : 2;
    return `<rect x="${i * 10 + 1}" y="${34 - bh}" width="8" height="${bh}" rx="1.5" fill="${v ? acc(h, 0.35 + 0.65 * (v / max)) : 'var(--line2)'}"/>`;
  }).join('')}</svg>`;
}

// ---------- data ----------
let lastFetch = 0;
async function api(path) {
  await ready;
  live.classList.add('busy');
  try { const r = await fetch(base + path); if (!r.ok) throw new Error(r.status); return await r.json(); }
  finally { live.classList.remove('busy'); lastFetch = Date.now(); }
}

// ---------- home ----------
let filter = 'projects';
const TABS = [['projects', 'Projects'], ['dev', 'Dev tools'], ['resources', 'Resources'], ['attention', 'Needs attention'], ['archive', 'Archive']];
const inTab = (p, t) => (t === 'attention' ? needsYou(p) : p.group === t);
function badges(p) {
  const b = [];
  const running = [...sessions.values()].filter((s) => s.project === p.name && !s.exited).length;
  if (running) b.push(`<span class="pill ok">▶ ${running} session${running > 1 ? 's' : ''}</span>`);
  if (!p.git) b.push('<span class="pill">no git</span>');
  if (p.dirty) b.push(`<span class="pill warn" title="Uncommitted files">● ${p.dirty} uncommitted</span>`);
  if (p.ahead) b.push(`<span class="pill info" title="Commits not pushed">↑ ${p.ahead}</span>`);
  if (p.behind) b.push(`<span class="pill info" title="Commits to pull">↓ ${p.behind}</span>`);
  if (p.git && p.remote && !p.upstream) b.push('<span class="pill" title="Branch has no upstream">local branch</span>');
  if (p.git && !p.remote) b.push('<span class="pill warn">no remote</span>');
  if (p.prs) b.push(`<span class="pill acc">${p.prs} PR${p.prs > 1 ? 's' : ''}</span>`);
  if (p.ci?.conclusion === 'failure') b.push('<span class="pill bad">CI failing</span>');
  else if (p.ci?.conclusion === 'success') b.push('<span class="pill ok">CI ✓</span>');
  if (p.runs?.[0]) b.push(`<span class="pill" title="Last orchestrator run">⚙ ${esc(p.runs[0].name)} · ${rel(p.runs[0].at)}</span>`);
  return b.join('');
}
const lastAt = (p) => p.recent?.[0]?.at || '';
const needsYou = (p) => p.group !== 'archive' && (p.dirty || p.ahead || p.behind || p.prs || p.ci?.conclusion === 'failure');

async function home() {
  crumbs.innerHTML = '';
  document.title = 'Workspace';
  const data = await api('api/projects');
  if (data.exported) live.title = `Snapshot of public repos, ${new Date(data.exported).toLocaleString('en')}`;
  const ps = data.projects.sort((a, b) => lastAt(b).localeCompare(lastAt(a)));
  const all = {};
  const by = {};
  for (const p of ps) for (const [k, n] of Object.entries(p.days || {})) { all[k] = (all[k] || 0) + n; (by[k] ||= []).push([p.name, n]); }
  const week = sumDays(all, 7), year = Object.values(all).reduce((a, b) => a + b, 0);
  let streak = 0; for (let i = all[dayKey(new Date())] ? 0 : 1; all[dayKey(new Date(Date.now() - i * DAY))]; i++) streak++;
  const current = ps.filter((p) => p.group !== 'archive');
  const dirty = current.reduce((a, p) => a + (p.dirty || 0), 0), prs = current.reduce((a, p) => a + (p.prs || 0), 0);
  const today = ps.filter((p) => lastAt(p) && Date.now() - new Date(lastAt(p)) < DAY).length;
  const hr = new Date().getHours(), first = (data.user || '').split(' ')[0];
  const owners = {}; ps.forEach((p) => { const o = p.repo?.split('/')[0]; if (o) owners[o] = (owners[o] || 0) + 1; });
  const owner = Object.entries(owners).sort((a, b) => b[1] - a[1])[0]?.[0];
  const initial = esc((first || owner || '?')[0].toUpperCase());
  const avatar = `<a class="avatar" ${owner ? `href="https://github.com/${esc(owner)}" target="_blank" rel="noopener" title="@${esc(owner)} on GitHub"` : ''}>${owner
    ? `<img src="https://github.com/${esc(owner)}.png?size=200" alt="" onerror="this.outerHTML='<span>${initial}</span>'">` : `<span>${initial}</span>`}</a>`;
  const greet = `${hr < 5 ? 'Late night' : hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening'}${first ? ', ' + esc(first) : ''}.`;

  const feed = ps.flatMap((p) => (p.recent || []).map((c) => ({ ...c, p: p.name }))).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 22);
  const shown = ps.filter((p) => inTab(p, filter));

  app.innerHTML = `<div class="fade-in">
    <section class="hello">
      <div class="me">${avatar}<div><div class="date">${new Date().toLocaleDateString('en', { weekday: 'long', month: 'long', day: 'numeric' })}</div>
        <h1>${greet}</h1>
        <p>${owner ? `<a href="https://github.com/${esc(owner)}" target="_blank" rel="noopener" style="color:var(--ink)">@${esc(owner)}</a> · ` : ''}${current.length} active projects · ${today} touched in the last day · ${year.toLocaleString()} commits this year</p></div></div>
      <div class="stats">
        <div class="stat"><b>${week}</b><span>commits · 7d</span></div>
        <div class="stat"><b>${streak}</b><span>day streak</span></div>
        <div class="stat ${dirty ? 'warn' : ''}"><b>${dirty}</b><span>uncommitted</span></div>
        <div class="stat"><b>${prs}</b><span>open PRs</span></div>
      </div>
    </section>
    <section class="panel cal"><div class="ph"><h2>Activity</h2><span class="count">all projects · all branches</span><span class="right">${year.toLocaleString()} commits in the last year</span></div>
      ${calendar(all, 165, (k, n) => n ? `${k}: ${n} commits\n${by[k].sort((a, b) => b[1] - a[1]).map(([p, c]) => `  ${pretty(p)}  ${c}`).join('\n')}` : `${k}: no commits`)}</section>
    <div class="home-grid">
      <section>
        <div class="ph" style="margin-top:4px"><h2>Projects</h2><span class="count">${shown.length}</span>
          <div class="filters" role="group">${TABS.map(([v, l]) => [v, l, ps.filter((p) => inTab(p, v)).length]).map(([v, l, n]) => `<button type="button" data-f="${v}" class="${filter === v ? 'on' : ''}">${l} <span style="opacity:.55">${n}</span></button>`).join('')}</div></div>
        <div class="cards">${shown.map((p) => {
          const h = hue(p.name);
          return `<a class="card" href="#/p/${encodeURIComponent(p.name)}" style="--h:${h}">
            <div class="card-top">${glyph(p)}
              <div style="min-width:0"><h3>${esc(pretty(p.name))}</h3><span class="branch">${p.git ? '⎇ ' + esc(p.branch) : 'not a git repo'}</span></div>
              <span class="when">${rel(lastAt(p))}</span></div>
            <p class="desc">${esc(p.desc) || '<span style="color:var(--muted)">No README yet.</span>'}</p>
            ${p.git ? `<div class="spark" title="${sumDays(p.days, 30)} commits in the last 30 days">${spark(p.days, h)}</div>` : ''}
            ${p.recent?.[0] ? `<div class="last">${esc(p.recent[0].msg)}</div>` : ''}
            <div class="badges">${badges(p)}</div>
            ${langBar(p.langs)}
          </a>`;
        }).join('') || `<div class="empty">${filter === 'attention' ? 'Nothing needs you. Nice.' : 'Nothing here. Add folder names to workspace/groups.json.'}</div>`}</div>
      </section>
      <aside class="panel feed"><div class="ph"><h2>Recent commits</h2><span class="right">all projects</span></div>
        <ol>${feed.map((c) => `<li style="--h:${hue(c.p)}"><span class="dot"></span><div><div class="msg">${esc(c.msg)}</div>
          <div class="meta"><a href="#/p/${encodeURIComponent(c.p)}">${esc(pretty(c.p))}</a> · ${esc(c.sha)} · ${rel(c.at)}</div></div></li>`).join('')}</ol></aside>
    </div></div>`;
  app.querySelectorAll('[data-f]').forEach((b) => b.addEventListener('click', () => { filter = b.dataset.f; home(); }));
}

// ---------- project ----------
let docTab = {};
const STATUS = { success: ['✓', 'success'], failed: ['✗', 'failed'], failure: ['✗', 'failed'], error: ['✗', 'failed'] };
function renderMd(text, name, path, repo) {
  text = text.replace(/^---\n[\s\S]*?\n---\n/, '');
  const raw = window.marked ? marked.parse(text) : `<pre>${esc(text)}</pre>`;
  const div = document.createElement('div');
  div.innerHTML = window.DOMPurify ? DOMPurify.sanitize(raw) : raw.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/\son\w+=/gi, ' data-x=');
  const dir = path.includes('/') ? path.slice(0, path.lastIndexOf('/') + 1) : '';
  const isRel = (u) => u && !/^([a-z]+:|#|\/)/i.test(u);
  div.querySelectorAll('img').forEach((img) => { const s = img.getAttribute('src'); if (isRel(s)) img.src = owner ? `${base}raw/${encodeURIComponent(name)}/${dir}${s}` : `https://raw.githubusercontent.com/${repo}/HEAD/${dir}${s}`; });
  div.querySelectorAll('a').forEach((a) => {
    const href = a.getAttribute('href');
    if (isRel(href) && repo) a.href = `https://github.com/${repo}/blob/HEAD/${dir}${href}`;
    if (!href?.startsWith('#')) { a.target = '_blank'; a.rel = 'noopener'; }
  });
  return div.innerHTML;
}
function trackPills(track) {
  const a = /ahead (\d+)/.exec(track || ''), b = /behind (\d+)/.exec(track || '');
  return (a ? `<span class="pill info">↑${a[1]}</span>` : '') + (b ? `<span class="pill info">↓${b[1]}</span>` : '') + (/gone/.test(track || '') ? '<span class="pill">upstream gone</span>' : '');
}
function capped(items, n, render, id) {
  const open = expanded.has(id);
  const list = (open ? items : items.slice(0, n)).map(render).join('');
  return list + (items.length > n ? `<li style="border:0;padding:0"><button class="more" data-more="${id}" type="button">${open ? 'show less' : `show all ${items.length}`}</button></li>` : '');
}
const expanded = new Set();

let cur = null;
async function project(name, reuse) {
  const p = reuse && cur?.name === name ? cur : (cur = await api('api/project/' + encodeURIComponent(name)));
  const h = hue(p.name);
  document.documentElement.style.setProperty('--h', h);
  crumbs.innerHTML = `<span>/</span><b>${esc(pretty(p.name))}</b>`;
  document.title = `${pretty(p.name)} · Workspace`;
  const docs = Object.entries(p.docs || {});
  const tab = docTab[name] && p.docs[docTab[name]] ? docTab[name] : docs[0]?.[0];
  const g = p.gh || { prs: [], runs: [] };

  // commits grouped by day
  let lastDay = '', commits = '';
  for (const c of p.log || []) {
    const d = new Date(c.at), k = dayKey(d);
    if (k !== lastDay) {
      lastDay = k;
      const diff = Math.round((new Date(dayKey(new Date())) - new Date(k)) / DAY);
      commits += `<li class="day">${diff === 0 ? 'Today' : diff === 1 ? 'Yesterday' : d.toLocaleDateString('en', { weekday: 'short', month: 'short', day: 'numeric' })}</li>`;
    }
    const refs = (c.refs || '').split(', ').filter(Boolean).map((r) => r.replace('HEAD -> ', '')).filter((r) => !r.startsWith('origin/HEAD')).slice(0, 3);
    commits += `<li class="c"><span class="sha">${p.repo ? `<a href="https://github.com/${esc(p.repo)}/commit/${esc(c.sha)}" target="_blank" rel="noopener">${esc(c.sha)}</a>` : esc(c.sha)}</span>
      <span>${esc(c.msg)}${refs.length ? `<span class="refs">${refs.map((r) => `<span class="pill ${r.startsWith('origin/') ? '' : 'acc'}">${esc(r)}</span>`).join('')}</span>` : ''}</span>
      <span class="when">${d.toLocaleTimeString('en', { hour: 'numeric', minute: '2-digit' })}</span></li>`;
  }

  const runs = p.runs || [];
  const runHtml = (r) => {
    const ok = r.tasks.filter((t) => t.status === 'success').length;
    return `<div class="run"><div class="run-head"><b>${esc(r.name)}</b><span class="pill">${ok}/${r.tasks.length} done</span><span class="when" title="${esc(r.at)}">${rel(r.at)}</span></div>
      <div class="goal" title="${esc(r.goal)}">“${esc(r.goal)}”</div>
      <ul>${r.tasks.map((t) => { const [icon, cls] = STATUS[t.status] || ['•', 'other'];
        return `<li><span class="st ${cls}" title="${esc(t.status)}">${icon}</span><span>${esc(t.title)}${t.verdict ? ` <span class="pill ${t.verdict === 'pass' ? 'ok' : 'warn'}" title="${t.reviews} review round(s)">review: ${esc(t.verdict)}</span>` : ''}</span>
        <span class="who">${esc([t.cli, t.model].filter(Boolean).join(' · '))}</span></li>`; }).join('')}</ul>
      <div class="run-foot">${r.planner ? `<span class="pill">planned by ${esc(r.planner)}</span>` : ''}${r.tokens ? `<span class="pill">${(r.tokens / 1000).toFixed(0)}k tokens</span>` : ''}${r.tools.map((t) => `<span class="pill">${esc(t)}</span>`).join('')}</div></div>`;
  };

  const typing = !!document.activeElement?.closest?.('.term');
  app.innerHTML = `<div class="fade-in" style="--h:${h}">
    <header class="p-hero">${glyph(p)}
      <div><h1>${esc(pretty(p.name))}</h1><p>${esc(p.desc) || 'No README yet.'}</p>
        <div class="chips">
          ${p.git ? `<span class="pill acc">⎇ ${esc(p.branch)}</span>` : '<span class="pill">not a git repo</span>'}
          ${p.repo ? `<a class="pill" href="https://github.com/${esc(p.repo)}" target="_blank" rel="noopener">↗ ${esc(p.repo)}</a>` : ''}
          ${p.repo && g.prs.length ? `<a class="pill acc" href="https://github.com/${esc(p.repo)}/pulls" target="_blank" rel="noopener">${g.prs.length} open PR${g.prs.length > 1 ? 's' : ''}</a>` : ''}
          ${p.ci ? `<a class="pill ${p.ci.conclusion === 'success' ? 'ok' : p.ci.conclusion === 'failure' ? 'bad' : 'warn'}" href="${esc(p.ci.url)}" target="_blank" rel="noopener">CI ${esc(p.ci.conclusion || '')}</a>` : ''}
          ${owner ? `<button class="pill" type="button" data-copy="${esc(p.path)}" data-label="path">⧉ copy path</button>` : ''}
        </div>
        ${owner ? `<div class="launch" role="group" aria-label="${desk ? 'New session' : 'Open in Rex'}">
          <span class="launch-label">${desk ? 'New session' : 'Open in Rex'}</span>
          ${Object.entries(TOOL_NAMES).filter(([t]) => desk || t !== 'shell').map(([t, [l, hh]]) =>
            `<button type="button" data-launch="${t}" style="--th:${hh}"><i></i>${l}</button>`).join('')}
        </div>` : ''}</div></header>
    ${desk ? '<section class="panel sessions" id="sessions" hidden></section>' : ''}

    ${p.git ? `<div class="tiles">
      <div class="stat"><b>${p.commits.toLocaleString()}</b><span>commits</span></div>
      <div class="stat"><b>${sumDays(p.days, 30)}</b><span>last 30 days</span></div>
      <div class="stat"><b>${p.first ? age(p.first) : '—'}</b><span>age</span></div>
      <div class="stat"><b>${(p.files || 0).toLocaleString()}</b><span>tracked files</span></div>
      <div class="stat ${p.dirty ? 'warn' : ''}"><b>${p.dirty}</b><span>uncommitted</span></div>
      <div class="stat ${p.unpushed?.length ? 'warn' : ''}"><b>${p.unpushed?.length || 0}</b><span>unpushed</span></div>
    </div>
    <section class="panel cal"><div class="ph"><h2>Activity</h2><span class="count">all branches</span><span class="right">last commit ${rel(p.recent?.[0]?.at)}</span></div>
      ${calendar(p.days, h)}${p.langs?.length ? `<div style="margin-top:16px">${langBar(p.langs, true)}</div>` : ''}</section>` : ''}

    <div class="p-grid">
      <div>
        ${docs.length ? `<section class="panel"><div class="tabs" role="tablist">${docs.map(([k]) => `<button type="button" role="tab" data-tab="${esc(k)}" class="${k === tab ? 'on' : ''}">${esc(k)}</button>`).join('')}
          <span class="path">${esc(p.docs[tab].path)}</span></div>
          <div class="md">${renderMd(p.docs[tab].text, p.name, p.docs[tab].path, p.repo)}</div></section>` : ''}
        <section class="panel"><div class="ph"><h2>Orchestrator runs</h2><span class="count">${runs.length}</span>
          <span class="right">${runs.length ? 'from .orchestrate/' : ''}</span></div>
          ${runs.length ? `<div class="runs">${(expanded.has('runs') ? runs : runs.slice(0, 4)).map(runHtml).join('')}</div>
            ${runs.length > 4 ? `<button class="more" data-more="runs" type="button">${expanded.has('runs') ? 'show fewer' : `show all ${runs.length} runs`}</button>` : ''}`
            : `<div class="empty">No orchestrator runs here yet. Use Open in Rex → Orchestrator above to start one.</div>`}</section>
        ${p.git ? `<section class="panel"><div class="ph"><h2>Commits</h2><span class="count">latest ${p.log.length}</span></div><ul class="commits">${commits}</ul></section>` : ''}
      </div>
      <aside>
        ${p.git ? `
        <section class="panel"><div class="ph"><h2>Working tree</h2><span class="count">${p.changes.length}</span>${p.changes.length ? '' : '<span class="right" style="color:var(--ok)">clean</span>'}</div>
          ${p.changes.length ? `<ul class="list">${capped(p.changes, 10, (c) => { const k = c.code.trim()[0] || 'M'; return `<li><span class="code ${k === '?' ? 'Q' : esc(k)}">${esc(c.code.trim())}</span><span class="grow mono" title="${esc(c.path)}">${esc(c.path)}</span></li>`; }, 'changes')}</ul>` : '<div class="empty" style="padding:0">Nothing uncommitted.</div>'}</section>
        ${p.unpushed.length ? `<section class="panel"><div class="ph"><h2>Not pushed</h2><span class="count">${p.unpushed.length}</span></div>
          <ul class="list">${capped(p.unpushed, 6, (c) => `<li><span class="mono" style="color:var(--acc)">${esc(c.sha)}</span><span class="grow">${esc(c.msg)}</span><span class="when">${rel(c.at)}</span></li>`, 'unpushed')}</ul></section>` : ''}
        ${p.repo ? `<section class="panel"><div class="ph"><h2>Pull requests</h2><span class="count">${g.prs.length}</span></div>
          ${g.prs.length ? `<ul class="list">${g.prs.map((r) => `<li><span class="mono" style="color:var(--acc)">#${r.number}</span><a class="grow" href="${esc(r.url)}" target="_blank" rel="noopener" title="${esc(r.title)}">${esc(r.title)}</a>${r.isDraft ? '<span class="pill">draft</span>' : ''}<span class="when">${rel(r.updatedAt)}</span></li>`).join('')}</ul>` : '<div class="empty" style="padding:0">No open pull requests.</div>'}</section>
        <section class="panel"><div class="ph"><h2>CI</h2><span class="count">${g.runs.length}</span></div>
          ${g.runs.length ? `<ul class="list">${g.runs.map((r) => { const c = r.conclusion || r.status; const [icon, cls] = STATUS[c] || ['●', 'other'];
            return `<li><span class="st ${cls}" style="font-family:var(--mono)">${icon}</span><a class="grow" href="${esc(r.url)}" target="_blank" rel="noopener" title="${esc(r.displayTitle)}">${esc(r.workflowName)} <span style="color:var(--muted)">· ${esc(r.headBranch)}</span></a><span class="when">${rel(r.createdAt)}</span></li>`; }).join('')}</ul>` : '<div class="empty" style="padding:0">No workflow runs.</div>'}</section>` : ''}
        <section class="panel"><div class="ph"><h2>Branches</h2><span class="count">${p.branches.length}</span></div>
          <ul class="list">${capped(p.branches, 8, (b) => `<li><span class="grow mono" title="${esc(b.msg)}" style="${b.name === p.branch ? 'color:var(--acc)' : ''}">${b.name === p.branch ? '● ' : ''}${esc(b.name)}</span>${trackPills(b.track)}${b.upstream ? '' : '<span class="pill">local</span>'}<span class="when">${rel(b.at)}</span></li>`, 'branches')}</ul></section>
        ${p.worktrees.length ? `<section class="panel"><div class="ph"><h2>Worktrees</h2><span class="count">${p.worktrees.length}</span></div>
          <ul class="list">${p.worktrees.map((w) => `<li><span class="grow mono" title="${esc(w.path)}">${esc(w.path.replace(/^\/Users\/[^/]+/, '~'))}</span><span class="pill">${esc(w.branch || 'detached')}</span></li>`).join('')}</ul></section>` : ''}
        ${p.stashes.length ? `<section class="panel"><div class="ph"><h2>Stashes</h2><span class="count">${p.stashes.length}</span></div>
          <ul class="list">${p.stashes.map((s) => { const [ref, msg] = s.split('\x1f'); return `<li><span class="mono" style="color:var(--muted)">${esc(ref)}</span><span class="grow">${esc(msg)}</span></li>`; }).join('')}</ul></section>` : ''}
        ` : ''}
      </aside>
    </div></div>`;

  app.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { docTab[name] = b.dataset.tab; project(name, true); }));
  app.querySelectorAll('[data-more]').forEach((b) => b.addEventListener('click', () => { const k = b.dataset.more; expanded.has(k) ? expanded.delete(k) : expanded.add(k); project(name, true); }));
  app.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', () => copy(b.dataset.copy, b.dataset.label)));
  app.querySelectorAll('[data-launch]').forEach((b) => b.addEventListener('click', () => (desk ? newSession(p.name, b.dataset.launch) : launch(p.name, b))));
  if (desk) mountSessions(p.name, typing);
}

// ---------- sessions (desktop app only) ----------
// Terminals run in the app's main process (desktop/main.js); each one here is an xterm view of it. A view's element is
// moved into every fresh render of the project page, so refreshes don't touch the session.
const desk = window.desktop;
if (desk) document.documentElement.classList.add('desktop'); // Rex look: style.css, html.desktop
const TOOL_NAMES = { claude: ['Claude', 40], codex: ['Codex', 250], orchestrate: ['Orchestrator', 165], shell: ['Shell', 300] };
const sessions = new Map(); // id → { id, project, tool, exited, pending, term, fit, el }
const activeSession = {}; // project → id
const load = (url) => new Promise((ok, fail) => {
  const css = url.endsWith('.css'), el = document.createElement(css ? 'link' : 'script');
  Object.assign(el, css ? { rel: 'stylesheet', href: url } : { src: url }, { onload: ok, onerror: fail });
  document.head.append(el);
});
// ponytail: xterm from the CDN like marked; vendor it if the app must work offline.
const xterm = desk && Promise.all(['https://cdn.jsdelivr.net/npm/@xterm/xterm@5/css/xterm.min.css', 'https://cdn.jsdelivr.net/npm/@xterm/xterm@5/lib/xterm.min.js',
  'https://cdn.jsdelivr.net/npm/@xterm/addon-fit@0/lib/addon-fit.min.js'].map(load));
if (desk) {
  desk.onData((id, d) => { const s = sessions.get(id); if (s) s.term ? s.term.write(d) : (s.pending += d); });
  desk.onExit((id) => { const s = sessions.get(id); if (!s) return; s.exited = true; s.term?.write('\r\n\x1b[2m[session ended]\x1b[0m\r\n'); refreshSessions(); });
  // ponytail: output between list() and its reply is dropped after a reload; tag chunks with offsets if it shows.
  desk.list().then((list) => list.forEach((s) => sessions.set(s.id, { ...s, pending: s.buf })));
}
// Your Rex terminal settings: Catppuccin Mocha, JetBrainsMono Nerd Font Mono 18, steady block cursor.
const REX_TERM = { fontFamily: '"JetBrainsMono Nerd Font Mono", "JetBrains Mono", Menlo, monospace', fontSize: 18, cursorStyle: 'block', cursorBlink: false,
  theme: { background: 'rgba(0,0,0,0)', foreground: '#cdd6f4', cursor: '#f5e0dc', cursorAccent: '#1e1e2e', selectionBackground: '#585b70', selectionForeground: '#cdd6f4',
    black: '#45475a', red: '#f38ba8', green: '#a6e3a1', yellow: '#f9e2af', blue: '#89b4fa', magenta: '#f5c2e7', cyan: '#94e2d5', white: '#bac2de',
    brightBlack: '#585b70', brightRed: '#f38ba8', brightGreen: '#a6e3a1', brightYellow: '#f9e2af', brightBlue: '#89b4fa', brightMagenta: '#f5c2e7', brightCyan: '#94e2d5', brightWhite: '#a6adc8' } };

// Your Rex keys for sessions: ⌘T new, ⌘W close, ⌘1–9 go to; Ctrl-S prefix: c new, h/l previous/next, 1–9, x or & close,
// Ctrl-S again sends Ctrl-S. ⌘T and Ctrl-S c start Claude, the session this app is for.
let prefix = false;
function sessionKey(e) {
  const m = location.hash.match(/^#\/p\/(.+)$/);
  if (!m) return false;
  const project = decodeURIComponent(m[1]), list = [...sessions.values()].filter((s) => s.project === project);
  const i = list.findIndex((s) => s.id === activeSession[project]);
  const go = (s) => { if (s) { activeSession[project] = s.id; mountSessions(project, true); } };
  const close = () => { const s = list[i]; if (s) { desk.kill(s.id); s.term?.dispose(); sessions.delete(s.id); mountSessions(project, true); } };
  if (prefix) {
    prefix = false;
    if (e.ctrlKey && e.key === 's') { if (list[i]) desk.write(list[i].id, '\x13'); }
    else if (e.key === 'c') newSession(project, 'claude');
    else if (e.key === 'h') go(list[(i - 1 + list.length) % list.length]);
    else if (e.key === 'l') go(list[(i + 1) % list.length]);
    else if (/^[1-9]$/.test(e.key)) go(list[+e.key - 1]);
    else if (e.key === 'x' || e.key === '&') close();
    else return false;
    return true;
  }
  if (e.ctrlKey && !e.metaKey && e.key === 's') return (prefix = true);
  if (!e.metaKey || e.ctrlKey || e.altKey) return false;
  if (e.key === 't') newSession(project, 'claude');
  else if (e.key === 'w') close();
  else if (/^[1-9]$/.test(e.key)) go(list[+e.key - 1]);
  else return false;
  return true;
}
// xterm asks before it handles a key: false means "not yours".
const rexKeys = (e) => !(e.type === 'keydown' && !['Shift', 'Control', 'Meta', 'Alt'].includes(e.key) && sessionKey(e) && (e.preventDefault(), true));
if (desk) addEventListener('keydown', (e) => { if (!e.target.closest?.('.term') && !['Shift', 'Control', 'Meta', 'Alt'].includes(e.key) && sessionKey(e)) e.preventDefault(); });

const refreshSessions = () => { const m = location.hash.match(/^#\/p\/(.+)$/); if (m) mountSessions(decodeURIComponent(m[1])); };

async function newSession(project, tool) {
  try {
    const s = await desk.spawn(project, tool);
    sessions.set(s.id, { ...s, pending: '' });
    activeSession[project] = s.id;
    mountSessions(project, true);
  } catch (e) { toast(`Couldn't start it: ${e.message}`); }
}

async function mountSessions(project, focus) {
  const box = document.getElementById('sessions');
  if (!box) return;
  const list = [...sessions.values()].filter((s) => s.project === project);
  box.hidden = !list.length;
  if (!list.length) return;
  let cur = sessions.get(activeSession[project]);
  if (!cur || cur.project !== project) cur = list[list.length - 1], activeSession[project] = cur.id;
  const n = {};
  box.innerHTML = `<div class="ph"><h2>Sessions</h2><div class="stabs" role="tablist">${list.map((s) => {
    const [label, hh] = TOOL_NAMES[s.tool]; n[s.tool] = (n[s.tool] || 0) + 1;
    return `<span class="stab ${s === cur ? 'on' : ''} ${s.exited ? 'done' : ''}" style="--th:${hh}"><button type="button" role="tab" data-sid="${s.id}"><i></i>${label}${n[s.tool] > 1 ? ' ' + n[s.tool] : ''}</button><button type="button" class="x" data-kill="${s.id}" title="Close session" aria-label="Close session">×</button></span>`;
  }).join('')}</div></div><div class="term-slot"></div>`;
  box.querySelectorAll('[data-sid]').forEach((b) => b.addEventListener('click', () => { activeSession[project] = +b.dataset.sid; mountSessions(project, true); }));
  box.querySelectorAll('[data-kill]').forEach((b) => b.addEventListener('click', () => {
    const s = sessions.get(+b.dataset.kill); desk.kill(s.id); s.term?.dispose(); sessions.delete(s.id); mountSessions(project);
  }));
  await xterm;
  const slot = box.querySelector('.term-slot');
  if (!slot) return; // re-rendered meanwhile
  if (!cur.term) {
    cur.el = document.createElement('div'); cur.el.className = 'term';
    cur.term = new Terminal({ ...REX_TERM, scrollback: 5000, allowTransparency: true });
    cur.term.attachCustomKeyEventHandler(rexKeys);
    cur.fit = new FitAddon.FitAddon(); cur.term.loadAddon(cur.fit);
    const id = cur.id;
    cur.term.onData((d) => desk.write(id, d));
    cur.term.onResize(({ cols, rows }) => desk.resize(id, cols, rows));
    slot.append(cur.el); cur.term.open(cur.el);
    cur.term.write(cur.pending); cur.pending = '';
  } else slot.append(cur.el);
  const fit = () => { if (cur.el.isConnected) cur.fit.fit(); };
  fit(); new ResizeObserver(fit).observe(slot);
  if (focus) cur.term.focus();
}

async function launch(name, btn) {
  btn.disabled = true;
  try {
    const r = await fetch(base + 'api/launch', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ project: name, tool: btn.dataset.launch }) });
    const res = await r.json().catch(() => ({ error: `HTTP ${r.status}` }));
    if (res.error) throw new Error(res.error);
    toast(`${res.tab} opened in Rex · ${res.created ? 'new session ' : ''}${res.session}${res.shown ? '' : ' (switch to it in Rex)'}`);
  } catch (e) { toast(`Couldn't open it: ${e.message}`); }
  finally { btn.disabled = false; }
}

// ---------- router ----------
async function route(keepScroll) {
  const m = location.hash.match(/^#\/p\/(.+)$/);
  const y = scrollY;
  if (!keepScroll) expanded.clear();
  try {
    if (m) await project(decodeURIComponent(m[1]));
    else { document.documentElement.style.removeProperty('--h'); await home(); }
  } catch (e) {
    app.innerHTML = `<div class="empty">Couldn't read that: ${esc(e.message)}. ${owner ? ' Is <code>python3 serve.py</code> still running?' : ''}</div>`;
  }
  if (keepScroll) scrollTo(0, y); else scrollTo(0, 0);
}
addEventListener('hashchange', () => route(false));
document.getElementById('refresh').addEventListener('click', () => route(true));
addEventListener('keydown', (e) => { if (e.key === 'r' && !e.metaKey && !e.ctrlKey && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) route(true); });
addEventListener('focus', () => { if (Date.now() - lastFetch > 30000) route(true); });
route(false);
