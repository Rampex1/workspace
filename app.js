// Workspace — renders /api/projects (home) and /api/project/<name> (detail). Hash routes: #/ and #/p/<name>.
const app = document.getElementById('app');
const crumbs = document.getElementById('crumbs');
const live = document.getElementById('live');
const pinsNav = document.getElementById('pins') || crumbs.insertAdjacentElement('beforebegin', Object.assign(document.createElement('nav'), { id: 'pins' }));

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
// A project's colour: a point on one teal → blue → violet → pink gradient (the theme's neon), so any two side by side
// go together. On home the cards take it from where they sit (colourGrid); elsewhere a project keeps the colour its
// card last had. Before home has been seen: spread evenly by alphabet within its tab, or a hash for a new name.
const HUE_FROM = 175, HUE_SPAN = 170;
const gridHue = JSON.parse(localStorage.getItem('grid-hue') || '{}'); // set by colourGrid: a project's colour on home
const hue = (name) => {
  if (gridHue[name] != null) return gridHue[name];
  const all = cache.get('api/projects')?.projects || [], group = all.find((p) => p.name === name)?.group;
  const names = all.filter((p) => p.group === group).map((p) => p.name).sort((a, b) => a.localeCompare(b));
  const i = names.indexOf(name);
  if (i >= 0) return Math.round(HUE_FROM + (names.length > 1 ? HUE_SPAN * i / (names.length - 1) : HUE_SPAN / 2));
  let h = 2166136261; for (const c of name) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return HUE_FROM + (h >>> 0) % HUE_SPAN;
};
const acc = (h, a = 1) => `oklch(var(--acc-l) var(--acc-c) ${h} / ${a})`; // h: a hue, or 'var(--heat-h)'
const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const DAY = 864e5;
// Line icons (Lucide, ISC licence), drawn at 1em in currentColor.
const ICONS = {
  branch: '<line x1="6" x2="6" y1="3" y2="15"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M18 9a9 9 0 0 1-9 9"/>',
  flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
  layers: '<path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/>',
  pr: '<circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M13 6h3a2 2 0 0 1 2 2v7"/><line x1="6" x2="6" y1="9" y2="21"/>',
  projects: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
  dev: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
  resources: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
  attention: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  sprout: '<path d="M7 20h10"/><path d="M10 20c5.5-2.5.8-6.4 3-10"/><path d="M9.5 9.4c1.1.8 1.8 2.2 2.3 3.7-2 .4-3.5.4-4.8-.3-1.2-.6-2.3-1.9-3-4.2 2.8-.5 4.4 0 5.5.8z"/><path d="M14.1 6a7 7 0 0 0-1.1 4c1.9-.1 3.3-.6 4.3-1.4 1-1 1.6-2.3 1.7-4.6-2.7.1-4 1-4.9 2z"/>',
  file: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/>',
  upload: '<path d="M12 3v12"/><path d="m17 8-5-5-5 5"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>',
  lock: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  mic: '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><path d="M12 19v3"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  expand: '<path d="M15 3h6v6"/><path d="M9 21H3v-6"/><path d="M21 3l-7 7"/><path d="M3 21l7-7"/>',
  shrink: '<path d="M4 14h6v6"/><path d="M20 10h-6V4"/><path d="M14 10l7-7"/><path d="M3 21l7-7"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  link: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  pin: '<path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>',
  code: '<polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/>',
  archive: '<rect width="20" height="5" x="2" y="3" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/>',
};
// The header: display name and socials (resume-style). Shown on the public site too.
const ME = 'Rampex';
const SOCIALS = [
  ['github', 'GitHub', 'https://github.com/Rampex1', '@Rampex1'],
  ['linkedin', 'LinkedIn', 'https://www.linkedin.com/in/david-zhou1', 'LinkedIn'],
  ['instagram', 'Instagram', 'https://www.instagram.com/david.zhouu/', '@david.zhouu'],
];
Object.assign(ICONS, {
  github: '<path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4"/><path d="M9 18c-4.51 2-5-2-7-2"/>',
  linkedin: '<path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z"/><rect width="4" height="12" x="2" y="9"/><circle cx="4" cy="4" r="2"/>',
  instagram: '<rect width="20" height="20" x="2" y="2" rx="5" ry="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><line x1="17.5" x2="17.51" y1="6.5" y2="6.5"/>',
});
const icon = (n) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;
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
    const fill = level(h, lvl);
    cells += `<rect class="day${lvl === 4 ? ' top' : ''}" x="${X0 + col * C}" y="${Y0 + row * C}" width="11" height="11" rx="2.5" style="fill:${fill}"><title>${esc(tip(k, n))}</title></rect>`;
    if (row === 0 && d.getMonth() !== lastMonth && d.getDate() <= 7) { lastMonth = d.getMonth(); months += `<text x="${X0 + col * C}" y="12">${d.toLocaleString('en', { month: 'short' })}</text>`; }
  }
  const labels = [[1, 'Mon'], [3, 'Wed'], [5, 'Fri']].map(([r, t]) => `<text x="0" y="${Y0 + r * C + 9}">${t}</text>`).join('');
  return `<div class="cal-scroll"><svg viewBox="0 0 ${X0 + 53 * C} ${Y0 + 7 * C}" role="img" aria-label="Commit calendar"><g style="font:500 10px var(--mono);fill:var(--muted)">${months}${labels}</g>${cells}</svg></div>
    <div class="cal-foot">less ${[0, 1, 2, 3, 4].map((l) => `<i style="background:${level(h, l)}"></i>`).join('')} more</div>`;
}
// A heat-map level's colour. The home calendar (h = 'var(--heat-h)') lets a theme set each level as --heat-1..4.
const level = (h, l) => !l ? 'var(--line)' : h === 'var(--heat-h)' ? `var(--heat-${l}, ${acc(h, [0, 0.28, 0.5, 0.75, 1][l])})` : acc(h, [0, 0.28, 0.5, 0.75, 1][l]);
function spark(days, h) {
  const now = new Date(), vals = Array.from({ length: 30 }, (_, i) => days?.[dayKey(new Date(now - (29 - i) * DAY))] || 0);
  const max = Math.max(1, ...vals);
  return `<svg viewBox="0 0 300 34" preserveAspectRatio="none" aria-hidden="true">${vals.map((v, i) => {
    const bh = v ? Math.max(4, (v / max) * 32) : 2;
    return `<rect x="${i * 10 + 1}" y="${34 - bh}" width="8" height="${bh}" rx="1.5" style="fill:${v ? acc(h, 0.35 + 0.65 * (v / max)) : 'var(--line2)'}"/>`;
  }).join('')}</svg>`;
}

// ---------- data ----------
let lastFetch = 0;
async function api(path, fresh) {
  await ready;
  live.classList.add('busy');
  try { const r = await fetch(base + path + (owner ? (fresh ? '?fresh=1' : '') : '?t=' + Date.now())); if (!r.ok) throw new Error(r.status); return await r.json(); }
  finally { live.classList.remove('busy'); lastFetch = Date.now(); }
}
// Instant pages: answer from the last data at once, fetch behind, and call onNew if it changed.
// A fetch already on its way is joined, not repeated: a click right after launch waits only for the warm-up's request.
const cache = new Map(), inflight = new Map();
async function cached(path, onNew) {
  const hit = cache.get(path);
  let req = inflight.get(path);
  if (!req) { req = api(path).finally(() => inflight.delete(path)); inflight.set(path, req); }
  const next = req.then((d) => {
    const changed = JSON.stringify(hit) !== JSON.stringify(d);
    cache.set(path, d);
    if (hit && changed) onNew?.(d);
    return d;
  });
  if (hit) next.catch(() => {}); // a failed background refresh keeps the page as it is
  return hit || next;
}
const onHome = () => !/^#\/[pc]\//.test(location.hash);
// A commit's sha opens its review page here; the read-only snapshot has no diffs, so there it goes to GitHub.
const commitLink = (name, repo, sha) => owner ? `<a href="#/c/${encodeURIComponent(name)}/${esc(sha)}" title="Review this commit">${esc(sha)}</a>`
  : repo ? `<a href="https://github.com/${esc(repo)}/commit/${esc(sha)}" target="_blank" rel="noopener">${esc(sha)}</a>` : esc(sha);

// Recent commits as a timeline: grouped by day, each on its project's rail with the project's logo. Each reads
// project, then the message as written, then its sha and time.
const feedDate = new Intl.DateTimeFormat('en', { weekday: 'short', month: 'short', day: 'numeric' });
const feedTime = new Intl.DateTimeFormat('en', { hour: 'numeric', minute: '2-digit' });
function feedHtml(feed, ps) {
  const byName = Object.fromEntries(ps.map((p) => [p.name, p]));
  const today = dayKey(new Date()), yesterday = dayKey(new Date(Date.now() - DAY));
  const label = (k, d) => k === today ? 'Today' : k === yesterday ? 'Yesterday' : feedDate.format(d);
  const days = [];
  for (const c of feed) { const d = new Date(c.at), k = dayKey(d); if (days.at(-1)?.k !== k) days.push({ k, d, cs: [] }); days.at(-1).cs.push(c); }
  return days.map(({ k, d, cs }) => `<li class="day"><span>${label(k, d)}</span><i>${cs.length} commit${cs.length === 1 ? '' : 's'}</i></li>`
    + cs.map((c, i) => {
      const same = cs[i - 1]?.p === c.p, p = byName[c.p];
      const when = k === today ? feedTime.format(new Date(c.at)) : rel(c.at);
      return `<li class="c${same ? ' same' : ''}" style="--h:${hue(c.p)}" data-p="${esc(c.p)}"><span class="node">${same ? '<b></b>' : p ? glyph(p) : '<b></b>'}</span><div>
        <a class="repo" href="#/p/${encodeURIComponent(c.p)}">${esc(pretty(c.p))}</a>
        <div class="msg">${esc(c.msg)}</div>
        <div class="meta"><span class="sha">${commitLink(c.p, p?.repo, c.sha)}</span><time datetime="${esc(c.at)}">${when}</time></div></div></li>`;
    }).join('')).join('');
}

// ---------- home ----------
let filter = 'projects', allCommits = false; // folder tab
let workbench = false;
let teamProjects = [];
async function discoverTeam() {
  const names = await api('api/team').catch(error => {
    if (error.message !== '404') throw error;
    toast('Restart Workspace to discover the project repositories.');
    return teamProjects.map(p => p.name);
  });
  if (!workbench) return;
  // Older servers still include the original monorepo until the desktop app restarts.
  teamProjects = names.filter(name => name !== 'workspace').map(name => ({name, group:'projects'}));
  projectList = teamProjects;
  renderPins();
}
let reviewScope = 'open', personalScope = 'mine';

const navGroups = {
  Personal: {
    overview: ['Overview', 'house'], work: ['My work', 'tasks'],
    pipelines: ['Pipelines', 'play'], diagram: ['System diagram', 'layers'],
    docs: ['Knowledge base', 'resources'], journal: ['Impact journal', 'pulse'],
  },
  Team: { pulls: ['Pull requests', 'pr'], owners: ['Service owners', 'people'] },
};
const teamPages = {...navGroups.Personal, ...navGroups.Team};
Object.assign(ICONS, {
  house: '<path d="M3 10 12 3l9 7v11h-6v-7H9v7H3z"/>',
  tasks: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3h8v4H8zM8 14l3 3 5-6"/>',
  people: '<circle cx="9" cy="8" r="4"/><path d="M2 21v-2a7 6 0 0 1 14 0v2M16 4q7 4 0 8m2 2q5 1 4 7"/>',
  pulse: '<path d="M1 12h5L10 3l5 18 4-9h4"/>',
  play: '<path d="M6 3l15 9-15 9z"/>',
  terminal: '<path d="m4 5 7 7-7 7m9 0h8"/>',
});
const teamLink = key => key === 'overview' ? '#/' : '#/team/' + key;
function teamPage() {
  if (location.hash === '#/team/brief') return 'pipelines';
  return Object.keys(teamPages).find(k => teamLink(k) === location.hash) || 'overview';
}

function pullStatus(pr) {
  const checks = pr.statusCheckRollup || [];
  const states = checks.map(c => c.conclusion || c.state || c.status);
  if (pr.mergedAt) return ['merged', 'Merged'];
  if (pr.state === 'CLOSED') return ['', 'Closed'];
  if (pr.mergeStateStatus === 'DIRTY') return ['bad', 'Merge conflict'];
  if (states.some(s => ['FAILURE', 'ERROR', 'TIMED_OUT', 'CANCELLED', 'ACTION_REQUIRED', 'STARTUP_FAILURE'].includes(s))) return ['bad', 'Checks failed'];
  if (pr.reviewDecision === 'CHANGES_REQUESTED') return ['bad', 'Changes requested'];
  if (pr.isDraft) return ['', 'Draft'];
  if (states.some(s => !['SUCCESS', 'NEUTRAL', 'SKIPPED'].includes(s))) return ['wait', 'Checks pending'];
  if (pr.reviewDecision === 'APPROVED') return ['good', 'Approved'];
  if (pr.reviewDecision === 'REVIEW_REQUIRED') return ['wait', 'Awaiting review'];
  return states.length ? ['good', 'Checks passed'] : ['', 'Open'];
}
function pullRows(pulls, scope) {
  const empty = { all: 'No pull requests.', open: 'No open pull requests.', unreviewed: 'You’re caught up on reviews.', mine: 'You have no open pull requests.', impact: 'No merged pull requests yet.', merged: 'No merged pull requests.' };
  if (!pulls.length) return `<p>${empty[scope]}</p>`;
  return pulls.map(pr => {
    const [tone, label] = pullStatus(pr), author = pr.author?.login || 'Unknown author';
    return `<a class="t-row" href="${esc(pr.url)}" target="_blank" rel="noopener">
      ${icon('pr')}<span><strong>${esc(pr.title)}</strong>
      <small><i>${esc(author.slice(0, 2).toUpperCase())}</i>${esc(author)}${pr.isDraft ? ' · Draft' : ''} · ${pretty(pr.project)} #${pr.number} · ${rel(pr.mergedAt || pr.updatedAt)}</small></span>
      <span class="t-status ${tone}" title="${label}" aria-label="${label}">${({good:'✓', bad:'×', wait:'◷', merged:'✓'})[tone] || '○'}${scope === 'mine' || scope === 'impact' || scope === 'all' ? ' ' + label : ''}</span>
      ${scope === 'mine' ? '' : `<span class="t-diff">+${pr.additions} <b>−${pr.deletions}</b></span>`}
    </a>`;
  }).join('');
}

function teamRows(results) {
  return results.flatMap(({name, data}) => (data || []).map(row => ({...row, project: name})))
    .sort((a, b) => (b.mergedAt || b.updatedAt || b.createdAt).localeCompare(a.mergedAt || a.updatedAt || a.createdAt));
}

const stages = ['Backlog', 'In progress', 'In review', 'Ready to merge', 'Done'];
const boardView = {repo:'', filter:'', query:'', sort:'Default order'};
const priorities = ['High', 'Medium', 'Low'];
function boardTasks(items, {repo, filter, query, sort}) {
  const q = query.trim().toLowerCase();
  const matches = items.filter(t => {
    if (repo && t.project !== repo) return false;
    if (filter && !({Blocked:t.blocker, Issues:t.kind === 'Issue', 'Pull requests':t.kind === 'PR', Manual:!t.url, 'With agent':t.agent || t.t3Thread})[filter]) return false;
    return !q || [t.title, t.project, t.number && '#' + t.number, t.branch, t.headRefName, t.notes, t.blocker,
      t.status, t.priority, ...(t.labels || []).map(l => l.name)].join(' ').toLowerCase().includes(q);
  });
  if (sort === 'Priority') {
    const rank = t => t.priority ? priorities.indexOf(t.priority) : priorities.length;
    matches.sort((a,b) => rank(a) - rank(b));
  }
  if (sort === 'Title A–Z') matches.sort((a,b) => a.title.localeCompare(b.title));
  if (sort === 'Recently updated') matches.sort((a,b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  return matches;
}
const pipeView = {branch:'', hours:24};
const taskKey = 'workbench-board-v1';
// Older session keepers lack creation times. Bind those links only for this page lifetime.
const agentIdentity = s => s.created ?? (s.localIdentity ??= crypto.randomUUID());

function githubTask(row, project, issue) {
  const [tone, status] = issue ? ['', row.state === 'CLOSED' ? 'Closed' : 'Assigned issue'] : pullStatus(row);
  const done = !!row.mergedAt || row.state === 'CLOSED';
  const ready = row.reviewDecision === 'APPROVED' && row.mergeStateStatus === 'CLEAN' && tone === 'good';
  const stage = done ? 4 : issue ? 0 : row.isDraft ? 1 : ready ? 3 : 2;
  return {...row, project, id:row.url, stage, tone, status, done, kind:issue ? 'Issue' : 'PR'};
}

function mountBoard(root, results) {
  const repos = teamProjects.map(p => p.name);
  const options = (values, selected) => values.map(v => `<option ${v === selected ? 'selected' : ''}>${esc(v)}</option>`).join('');
  const remote = new Map();
  const missing = [];
  if (!repos.includes(boardView.repo)) boardView.repo = '';
  for (const {name, data} of results) {
    for (const group of ['issues','open','merged']) {
      if (!data?.[group]) { missing.push(name + ' ' + group); continue; }
      for (const row of data[group]) remote.set(row.url, githubTask(row, name, group === 'issues'));
    }
  }
  let saved = JSON.parse(localStorage.getItem(taskKey) || '{}');
  root.innerHTML = `<div class="work-head"><h1>My work</h1><button class="primary" data-add="0">＋ New task</button></div>
    <div class="work-tools">
      <select aria-label="Repository"><option value="">All repositories</option>${options(repos, boardView.repo)}</select>
      <select aria-label="Filter tasks"><option value="">All tasks</option>${options(['Blocked','Issues','Pull requests','Manual','With agent'], boardView.filter)}</select>
      <input type="search" aria-label="Search tasks" placeholder="Search tasks…" value="${esc(boardView.query)}">
      <select aria-label="Sort tasks">${options(['Default order','Priority','Recently updated','Title A–Z'], boardView.sort)}</select>
    </div>
    ${missing.length ? `<p>Unavailable · ${esc(missing.join(', '))}</p>` : ''}
    <div class="task-grid"></div>`;
  const grid = root.querySelector('.task-grid');
  const [repoFilter, typeFilter, sort] = root.querySelectorAll('select');
  const search = root.querySelector('input');
  const task = id => {
    const row = remote.get(id), local = saved[id];
    if (!row) return local;
    return {...row, ...local, stage:row.done || local?.version !== row.updatedAt ? row.stage : local.stage};
  };
  function persist(id, value) {
    const next = JSON.parse(localStorage.getItem(taskKey) || '{}');
    if (value) next[id] = id.startsWith('local:') ? {...value, updatedAt:new Date().toISOString()} : value;
    else delete next[id];
    try { localStorage.setItem(taskKey, JSON.stringify(next)); }
    catch { toast('Could not save this task locally.'); return false; }
    saved = next;
    render();
    return true;
  }
  function card(t) {
    const agent = sessions.get(t.agent);
    const active = agent && agent.project === t.project && !agent.exited && agentIdentity(agent) === t.agentKey;
    return `<article class="task" data-task="${esc(t.id)}" draggable="${!t.done}">
      <button class="task-open"><small>${esc(t.project)}${t.number ? ' · '+t.kind+' #'+t.number : ''}</small>
      <strong>${esc(t.title)}</strong>
      ${t.blocker ? `<span class="tag wait">⚠ Blocked · ${esc(t.blocker)}</span>` : ''}
      ${t.status ? `<span class="tag ${t.tone}">${esc(t.status)}</span>` : ''}
      ${t.t3Thread ? `<span class="agent-note">T3 · ${esc(t.t3Title)}</span>` : ''}
      ${active ? `<span class="agent-note" data-agent="${agent.id}">${esc(agent.name || agent.tool)} · ${STATE[sessionState(agent)] || 'starting'}</span>` : ''}
      ${t.branch || t.headRefName ? `<small>${icon('branch')}${esc(t.branch || t.headRefName)}</small>` : ''}
      ${t.labels?.length ? `<small>${esc(t.labels.map(l => l.name).join(' · '))}</small>` : ''}
      ${t.priority ? `<small>${esc(t.priority)} priority</small>` : ''}</button>
      ${desk?.t3 && t.t3Thread ? `<button type="button" class="pill" data-t3="${esc(t.project)}" data-thread="${esc(t.t3Thread)}">Open T3 thread</button>` : ''}
      ${t.url ? `<a href="${esc(t.url)}" target="_blank" rel="noopener">GitHub ↗</a>` : ''}</article>`;
  }
  function render() {
    const ids = [...remote.keys(), ...Object.keys(saved).filter(k => k.startsWith('local:'))];
    const items = boardTasks(ids.map(task), boardView);
    grid.innerHTML = stages.map((title, i) => {
      const rows = items.filter(t => t.stage === i);
      return `<div class="lane" data-stage="${i}"><h2>${icon(['archive','pulse','tasks','pr','layers'][i])}${title} <small>${rows.length}</small>
        <button data-add="${i}" aria-label="Add task to ${title}">+</button></h2>
        ${rows.map(card).join('') || `<button class="add-empty" data-add="${i}">＋ Add task</button>`}</div>`;
    }).join('');
  }
  function edit(t) {
    const dlg = document.createElement('dialog');
    dlg.className = 'task-dialog';
    dlg.innerHTML = `<form><h2>${t.id ? 'Task details' : 'New task'}</h2>
      <label>Title<input name="title" maxlength="240" required value="${esc(t.title)}" ${t.url ? 'readonly' : ''}></label>
      <label>Repository<select name="project" required ${t.url ? 'disabled' : ''}>${options(repos, t.project)}</select></label>
      <label>Stage<select name="stage" ${t.done ? 'disabled' : ''}>${options(stages, stages[t.stage])}</select></label>
      <label>Priority<select name="priority"><option value="">None</option>${options(priorities,t.priority)}</select></label>
      <label>Branch<input name="branch" value="${esc(t.branch || t.headRefName)}" ${t.headRefName ? 'readonly' : ''}></label>
      <label>Blocked by<input name="blocker" placeholder="Dependency or issue number" value="${esc(t.blocker)}"></label>
      <label>Agent session<select name="agent"></select></label>
      <label>Notes<textarea name="notes" rows="3">${esc(t.notes)}</textarea></label>
      <small>Saved on this device.${t.url ? ' Stage follows GitHub again when the item changes.' : ''}</small>
      <footer>${t.id && !t.url ? '<button type="button" data-delete>Delete</button>' : ''}
        <button type="button" data-cancel>Cancel</button><button class="primary">Save</button></footer></form>`;
    root.append(dlg);
    const form = dlg.querySelector('form'), f = form.elements;
    async function agents() {
      const repo = f.project.value;
      const linked = repo === t.project && t.t3Thread;
      f.agent.innerHTML = '<option value="">None</option>' + liveSessions().filter(s => s.tool !== 'shell' && s.project === f.project.value)
        .map(s => `<option value="${s.id}" ${s.id === t.agent && agentIdentity(s) === t.agentKey ? 'selected' : ''}>${esc(s.name || s.tool)}</option>`).join('');
      if (linked) f.agent.add(new Option('T3 · ' + t.t3Title, 't3:' + linked, true, true));
      if (!desk?.t3 || !repo) return;
      const rows = await desk.t3(repo, false).catch(() => []);
      if (repo !== f.project.value) return;
      for (const row of rows) {
        if (row.id !== linked) f.agent.add(new Option('T3 · ' + row.title, 't3:' + row.id));
      }
    }
    agents();
    f.project.onchange = agents;
    dlg.onclose = () => dlg.remove();
    dlg.querySelector('[data-cancel]').onclick = () => dlg.close();
    const del = dlg.querySelector('[data-delete]');
    if (del) del.onclick = () => { if (confirm('Delete this local task?') && persist(t.id, null)) dlg.close(); };
    form.onsubmit = e => {
      e.preventDefault();
      const title = f.namedItem('title').value.trim();
      if (!title) return f.namedItem('title').focus();
      const agent = sessions.get(Number(f.agent.value));
      const value = {stage:f.stage.selectedIndex, version:t.updatedAt, priority:f.priority.value, blocker:f.blocker.value.trim(),
        branch:t.headRefName ? undefined : f.branch.value.trim(), notes:f.notes.value, agent:agent?.id, agentKey:agent && agentIdentity(agent)};
      if (f.agent.value.startsWith('t3:')) {
        value.t3Thread = f.agent.value.slice(3);
        value.t3Title = f.agent.selectedOptions[0].textContent.slice(5);
      }
      if (!t.url) Object.assign(value, {id:t.id || 'local:' + crypto.randomUUID(), title, project:f.project.value});
      if (persist(t.id || value.id, value)) dlg.close();
    };
    dlg.showModal();
  }
  search.oninput = () => { boardView.query = search.value; render(); };
  sort.onchange = () => { boardView.sort = sort.value; render(); };
  repoFilter.onchange = () => { boardView.repo = repoFilter.value; render(); };
  typeFilter.onchange = () => { boardView.filter = typeFilter.value; render(); };
  root.onclick = e => {
    const button = e.target.closest('button');
    if (!button) return;
    if (button.hasAttribute('data-t3')) return openT3(button);
    if (button.hasAttribute('data-add')) edit({stage:+button.dataset.add, project:boardView.repo});
    else if (button.matches('.task-open')) edit(task(button.closest('[data-task]').dataset.task));
  };
  let dragging;
  grid.ondragstart = e => {
    dragging = e.target.closest('[data-task]')?.dataset.task;
    if (!dragging || task(dragging).done || e.target.closest('a')) { dragging = null; return e.preventDefault(); }
    e.dataTransfer.setData('text/plain', dragging);
  };
  grid.ondragover = e => {
    if (!dragging) return;
    e.preventDefault();
    grid.querySelector('.over')?.classList.remove('over');
    e.target.closest('.lane')?.classList.add('over');
  };
  grid.ondragend = () => { dragging = null; grid.querySelector('.over')?.classList.remove('over'); };
  grid.ondrop = e => {
    e.preventDefault();
    const lane = e.target.closest('.lane');
    if (lane && dragging) persist(dragging, {...saved[dragging], version:task(dragging).updatedAt, stage:+lane.dataset.stage});
    grid.ondragend();
  };
  render();
}

function runState(run) {
  if (run.status !== 'completed') return 'Running';
  if (run.conclusion === 'success') return 'Passed';
  if (['cancelled','neutral','skipped'].includes(run.conclusion)) return 'Skipped';
  return 'Failed';
}
function pipelineGroups(results, branch, hours, now = Date.now()) {
  const groups = [];
  for (const {name, data} of results) {
    const workflows = new Map();
    for (const run of data || []) {
      if ((branch && run.headBranch !== branch) || now - Date.parse(run.createdAt) > hours * 3600000) continue;
      const id = JSON.stringify([run.workflowDatabaseId || run.workflowName, run.headBranch, run.event]);
      if (!workflows.has(id)) workflows.set(id, []);
      workflows.get(id).push(run);
    }
    if (!workflows.size) groups.push({name, state:data ? 'No runs' : 'Unavailable', history:[]});
    for (const history of workflows.values()) groups.push({name, state:runState(history[0]), history});
  }
  const order = ['Failed','Running','Unavailable','Passed','Skipped','No runs'];
  return groups.sort((a,b) => order.indexOf(a.state) - order.indexOf(b.state));
}
function mountPipelines(root, results) {
  const branches = [...new Set(results.flatMap(r => (r.data || []).map(run => run.headBranch)).filter(Boolean))].sort();
  if (!branches.includes(pipeView.branch)) pipeView.branch = '';
  root.innerHTML = `<div class="work-head"><h1>Pipelines</h1><small>Loaded ${new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}</small>
    <select aria-label="Branch"><option value="">All branches</option>${branches.map(b => `<option>${esc(b)}</option>`).join('')}</select>
    <select aria-label="Time range"><option value="24">Last 24h</option><option value="168">Last 7 days</option><option value="720">Last 30 days</option></select></div>
    <div class="pipe-body"></div><p>Latest run per workflow, branch and event · Up to 100 runs per repository</p>`;
  const [branch, hours] = root.querySelectorAll('select'), body = root.querySelector('.pipe-body');
  branch.value = pipeView.branch;
  hours.value = pipeView.hours;
  branch.onchange = hours.onchange = () => { pipeView.branch = branch.value; pipeView.hours = +hours.value; render(); };
  function render() {
    const groups = pipelineGroups(results, pipeView.branch, pipeView.hours);
    const counts = [['Passed','✓','passing'],['Failed','×','failing'],['Running','◷','running']];
    body.innerHTML = `<div class="pipe-counts">${counts.map(([status, symbol, text]) =>
      `<strong data-health="${status}">${symbol} &nbsp;${groups.filter(g => g.state === status).length} ${text}</strong>`).join('')}</div>
      <div class="pipe-line pipe-labels"><span>Repository</span><span>Workflow</span><span>Status</span><span>Recent runs</span><span>Duration</span><span>Last run</span></div>` +
      groups.map(({name,state,history}) => {
        const r = history[0];
        if (!r) return `<div class="pipe-line"><strong>${name}</strong><span>—</span><span>${state}</span></div>`;
        const seconds = Math.max(0, Math.floor(((r.status === 'completed' ? Date.parse(r.updatedAt) : Date.now()) - Date.parse(r.startedAt || r.createdAt))/1000));
        const previous = history.slice(1).find(v => runState(v) === 'Passed');
        return `<details class="pipe-run" data-health="${state}">
          <summary class="pipe-line"><strong>${name}</strong>
          <span>${esc(r.workflowName || r.event)}<small>${esc(r.headBranch)} · ${esc(r.event)}</small></span>
          <b>${state}</b><span class="pipe-history">${history.slice(0,14).reverse().map(v =>
            `<i data-health="${runState(v)}" title="${runState(v)} · ${rel(v.createdAt)}"></i>`).join('')}</span>
          <span>${Math.floor(seconds/60)}m ${seconds%60}s</span><span>${rel(r.createdAt)}</span></summary>
          <div class="pipe-detail"><strong>${esc(r.displayTitle)}</strong> · ${esc(r.headSha.slice(0,7))}
            <a href="${esc(r.url)}" target="_blank" rel="noopener">Open run ↗</a>
            ${state === 'Failed' && previous ? `<a href="${esc(previous.url)}" target="_blank" rel="noopener">Last passing run · ${rel(previous.createdAt)} ↗</a>` : ''}
            <div class="job-list" data-path="api/team/${name}/jobs/${r.databaseId}"></div>
            <div class="pipe-links">${history.slice(1,14).map(v => `<a href="${esc(v.url)}" target="_blank" rel="noopener">${esc(v.headSha.slice(0,7))} · ${runState(v)}</a>`).join('')}</div>
          </div></details>`;
      }).join('');
    body.querySelectorAll('.pipe-run').forEach(row => row.ontoggle = async () => {
      const box = row.querySelector('.job-list');
      if (!row.open || box.textContent) return;
      box.textContent = 'Loading jobs…';
      try {
        const jobs = await api(box.dataset.path);
        box.innerHTML = jobs.map(j => {
          const failures = (j.steps || []).filter(s => s.conclusion === 'failure').map(s => s.name);
          return `<div data-health="${runState(j)}">${esc(j.name)} · ${esc(j.conclusion || j.status)}
            ${failures.length ? ' · ' + esc(failures.join(', ')) : ''}
            <a href="${esc(j.url)}" target="_blank" rel="noopener">View logs ↗</a></div>`;
        }).join('') || 'No jobs reported.';
      } catch { box.textContent = 'Job details unavailable. Open the run on GitHub.'; }
    });
  }
  render();
}

// Contacts stay on this device, outside the repository and published snapshot.
const journalKey = day => 'workbench-journal-' + day;
let journalDay = dayKey(new Date());

function journalMonth(day) {
  const first = new Date(day + 'T12:00:00');
  first.setDate(1);
  const month = first.getMonth(), cells = [];
  for (let d = new Date(first); d.getMonth() === month; d.setDate(d.getDate() + 1)) {
    cells.push({day:dayKey(d), date:d.getDate(), weekday:d.getDay()});
  }
  return cells;
}

function mountJournal(root) {
  const calendar = root.querySelector('.journal-month'), entry = root.querySelector('#journal-entry');
  const title = root.querySelector('#journal-date'), status = root.querySelector('#journal-save');
  const draft = root.querySelector('#journal-draft'), preview = root.querySelector('.journal-preview');
  const message = root.querySelector('.journal-message');
  let request = 0;

  function show(day) {
    if (entry.dataset.unsaved) return;
    journalDay = day;
    request++;
    const selected = new Date(day + 'T12:00:00'), today = dayKey(new Date());
    const monthLabel = selected.toLocaleDateString('en', {month:'long',year:'numeric'});
    calendar.innerHTML = `<div class="journal-nav"><button data-month="-1" aria-label="Previous month">‹</button>
      <strong>${monthLabel}</strong><button data-month="1" aria-label="Next month">›</button></div>
      <div class="journal-days">${'MTWTFSS'.split('').map(d => `<span>${d}</span>`).join('')}
      ${journalMonth(day).map(({day:key,date,weekday}) => {
        const filled = localStorage.getItem(journalKey(key))?.trim();
        return `<button data-day="${key}" aria-label="${key}${filled ? ', has entry' : ''}" aria-pressed="${key === day}"
          ${key === today ? 'aria-current="date"' : ''} class="${filled ? 'filled' : ''}"
          ${date === 1 ? `style="grid-column:${(weekday + 6) % 7 + 1}"` : ''}>${date}</button>`;
      }).join('')}</div><button data-day="${today}">Today</button>`;
    title.textContent = selected.toLocaleDateString('en', {weekday:'long',month:'long',day:'numeric',year:'numeric'});
    entry.value = localStorage.getItem(journalKey(day)) || '';
    status.textContent = entry.value ? 'Saved locally' : 'Autosaves locally';
    preview.hidden = true;
    message.textContent = '';
    draft.disabled = day > today;
  }
  calendar.onclick = e => {
    const button = e.target.closest('button');
    if (!button) return;
    if (button.dataset.day) show(button.dataset.day);
    else {
      const date = new Date(journalDay + 'T12:00:00');
      date.setMonth(date.getMonth() + Number(button.dataset.month), 1);
      show(dayKey(date));
    }
    calendar.querySelector(button.dataset.month ? `[data-month="${button.dataset.month}"]` : '[aria-pressed="true"]').focus();
  };
  function save() {
    try {
      const filled = !!entry.value.trim();
      if (filled) localStorage.setItem(journalKey(journalDay), entry.value);
      else localStorage.removeItem(journalKey(journalDay));
      delete entry.dataset.unsaved;
      status.textContent = 'Saved locally';
      const cell = calendar.querySelector('[aria-pressed="true"]');
      cell.classList.toggle('filled', filled);
      cell.setAttribute('aria-label', journalDay + (filled ? ', has entry' : ''));
      return true;
    } catch {
      entry.dataset.unsaved = 'true';
      status.textContent = 'Could not save. Copy your entry before leaving.';
      return false;
    }
  }
  entry.oninput = save;
  draft.onclick = async () => {
    const id = ++request;
    draft.disabled = true;
    preview.hidden = true;
    message.textContent = 'Drafting from your activity…';
    try {
      const response = await fetch(base + 'api/journal/draft', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({day:journalDay})});
      const data = await response.json();
      if (id !== request) return;
      if (!response.ok) { message.textContent = data.error; return; }
      message.textContent = data.warning || '';
      preview.querySelector('pre').textContent = data.draft;
      preview.hidden = false;
    } catch {
      if (id === request) message.textContent = 'Draft unavailable. Check that the updated Workspace server is running.';
    } finally {
      if (id === request) draft.disabled = false;
    }
  };
  preview.querySelector('[data-append]').onclick = () => {
    entry.value += (entry.value ? '\n\n' : '') + preview.querySelector('pre').textContent;
    save();
    preview.hidden = true;
    entry.focus();
  };
  preview.querySelector('[data-discard]').onclick = () => { preview.hidden = true; };
  show(journalDay);
}

// Move the mounted panel so its inputs, listeners and pending requests stay together.
const popouts = new Map();
function popPanel(page, root) {
  if (popouts.has(page)) return popouts.get(page).child.focus();
  const child = window.open('about:blank', 'workspace-panel-' + page, 'popup,width=1100,height=820');
  if (!child) return toast('Could not open a window. Allow pop-ups for Workspace.');
  const doc = child.document;
  doc.title = document.title;
  doc.documentElement.className = 'app';
  doc.documentElement.dataset.theme = 'workbench';
  for (const link of document.querySelectorAll('link[rel="stylesheet"]')) {
    const copy = link.cloneNode();
    copy.href = link.href;
    doc.head.append(copy);
  }
  const y = scrollY;
  doc.body.append(root);
  popouts.set(page, {child, root});
  child.addEventListener('pagehide', () => {
    popouts.delete(page);
    const slot = app.querySelector(`[data-away="${page}"]`);
    if (slot) {
      const position = child.scrollY;
      slot.replaceWith(root);
      lastFetch = Date.now();
      scrollTo(0, position);
    } else root.remove();
    if (!child.closed) child.close();
  }, {once:true});
  child.addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'w') {
      e.preventDefault();
      child.close();
    }
  });
  child.addEventListener('click', pinClick, true);
  child.addEventListener('click', runningClick);
  child.addEventListener('click', e => {
    const link = e.target.closest('a[href^="#/"]');
    if (link) {
      e.preventDefault();
      location.hash = link.hash;
      window.focus();
    }
  });
  child.addEventListener('load', () => child.scrollTo(0, y), {once:true});
  teamDashboard();
}
addEventListener('pagehide', () => {
  for (const {child} of popouts.values()) child.close();
});

function teamFrame(page, content) {
  app.innerHTML = `<div class="workbench-frame"><div class="t-body ${page === 'repo' ? 't-repo' : 'team'}">${content}</div></div>`;
  if (teamPages[page]) {
    const button = document.createElement('button');
    button.className = 'pop-panel';
    button.title = 'Pop out ' + teamPages[page][0];
    button.setAttribute('aria-label', button.title);
    button.innerHTML = icon('link');
    button.onclick = () => popPanel(page, app.querySelector('.t-body'));
    crumbs.append(button);
  }
  return app.querySelector('.t-body');
}

function showRepository(content) {
  if (workbench) teamFrame('repo', content);
  else app.innerHTML = content;
}

async function mountDiagram(box, start = false) {
  if (start || !box.firstChild) box.innerHTML = '<div class="map-empty" role="status">Loading diagram…</div>';
  let state;
  try {
    const response = await fetch(base + 'api/diagram', {method:start ? 'POST' : 'GET'});
    if (!response.ok) throw new Error();
    state = await response.json();
  } catch {
    box.innerHTML = '<div class="map-empty">Cannot reach the diagram service. Restart Workspace and refresh.</div>';
    return;
  }
  if (!box.isConnected) return;
  if (state.nodes) return exploreDiagram(box, state.nodes);
  if (state.running) {
    box.innerHTML = '<div class="map-empty" role="status"><b>Mapping repositories…</b>Codex is reading the source. You can leave this page while it works.</div>';
    setTimeout(() => { if (box.isConnected) mountDiagram(box); }, 3000);
    return;
  }
  box.innerHTML = `<div class="map-empty">${icon('layers')}<b>Explore your codebase</b>
    <span>Codex will read committed source across your project repositories and save one map locally.</span>
    ${state.error ? `<span role="alert">${esc(state.error)}</span>` : ''}
    ${state.blocked ? '' : '<button>Generate with Codex</button>'}</div>`;
  box.querySelector('button')?.addEventListener('click', () => mountDiagram(box, true));
}

function exploreDiagram(box, nodes) {
  let current = '', mode = 'Flow';
  const source = n => n.url ? `<a href="${esc(n.url)}" target="_blank" rel="noopener">${esc(n.path)} ↗</a>` : esc(n.path);
  const jump = n => `<button data-topic="${esc(n.id)}">${esc(n.title)}</button>`;
  const expanded = new Set();
  function tree(n) {
    return n.children.map(id => {
      const child = nodes[id];
      const row = `<button data-topic="${esc(id)}" aria-pressed="${id === current}">${esc(child.title)}</button> <small>${source(child)}</small>`;
      return child.children.length ? `<details data-branch="${esc(id)}" ${expanded.has(id) ? 'open' : ''}>
        <summary>${row}</summary>${tree(child)}</details>` : `<div>${row}</div>`;
    }).join('');
  }
  function flow(n, stage) {
    const graph = n.layout;
    const cards = n.children.map((id,i) => {
      const child = nodes[id], pos = graph?.positions[id];
      const style = pos ? `left:${pos[0]-108}px;top:${pos[1]-54}px` : '';
      return `<button class="map-card" data-topic="${esc(id)}" style="--tone:${[203,163,256,38,328,182][i%6]};${style}" title="${esc(child.summary)}">
        <small>${esc(child.path)}</small><b>${esc(child.title)}</b>
        <span>${child.children.length ? child.children.length+(child.children.length === 1 ? ' topic' : ' topics') : 'Details'} →</span></button>`;
    }).join('');
    if (!graph) {
      stage.innerHTML = `<div class="map-branches">${cards}</div>`;
      return;
    }
    const {width, height} = graph;
    const lines = graph.paths.map(({points, label, source, target}) => {
      const edge = n.edges.find(e => e.source === source && e.target === target);
      return `<path d="M${points[0]} C${points.slice(1).join(' ')}" marker-end="url(#map-arrow)"/>
        <text x="${label[0]}" y="${label[1]+4}">${esc(edge.label)}</text>`;
    }).join('');
    stage.innerHTML = `<div class="map-graph" style="width:${width}px;height:${height}px">
      <svg width="${width}" height="${height}" aria-hidden="true">
        <defs><marker id="map-arrow" markerWidth="8" markerHeight="8" refX="1" refY="4" orient="auto"><polygon points="0,0 8,4 0,8" fill="#95add6"/></marker></defs>
        ${lines}</svg>${cards}</div>`;
    const canvas = stage.firstElementChild;
    const fit = () => Math.min(1.2,(stage.clientWidth-40)/width,(stage.clientHeight-40)/height);
    canvas.style.zoom = Math.max(.75,fit());
    box.querySelectorAll('[data-zoom]').forEach(b => b.onclick = () => {
      const scale = Number(canvas.style.zoom);
      canvas.style.zoom = b.dataset.zoom === 'fit' ? fit() : Math.max(.2,Math.min(2,scale*Number(b.dataset.zoom)));
    });
  }
  const documents = new Map();
  async function showDocs(slot, repo) {
    try {
      if (!documents.has(repo)) documents.set(repo, api('api/team/' + encodeURIComponent(repo) + '/docs'));
      const data = await documents.get(repo);
      if (!slot.isConnected) return;
      for (const [file, text] of Object.entries(data.docs)) {
        if (!text?.trim()) continue;
        const item = document.createElement('details');
        item.innerHTML = `<summary>${esc(repo)} / ${esc(file)}</summary><div class="md"></div>`;
        item.ontoggle = () => {
          const body = item.lastElementChild;
          if (!item.open || body.hasChildNodes()) return;
          if (window.DOMPurify) body.innerHTML = renderMd(text, repo, file, data.repo);
          else body.innerHTML = `<pre>${esc(text)}</pre>`;
        };
        slot.append(item);
      }
    } catch {
      documents.delete(repo);
      slot.textContent = 'Couldn’t load repository documentation. Reopen this topic to retry.';
    }
  }
  function render() {
    const n = nodes[current], trail = [n];
    while (trail[0].id) {
      expanded.add(trail[0].id);
      trail.unshift(nodes[trail[0].id.split('/').slice(0,-1).join('/')]);
    }
    const folders = n.folders?.length ? `<details class="map-folders"><summary>${n.folders.length} source folders</summary>
      <small>${n.folders.map(source).join(' · ')}</small></details>` : '';
    box.innerHTML = `<div class="map-bar">
      <div>${trail.map(jump).join(' / ')}</div>
      ${mode === 'Flow' && n.layout ? '<button data-zoom=".8" aria-label="Zoom out">−</button><button data-zoom="fit">Fit</button><button data-zoom="1.25" aria-label="Zoom in">+</button>' : ''}
      ${['Flow','Tree'].map(m => `<button data-view="${m}" aria-pressed="${mode===m}">${m}</button>`).join('')}</div>
      ${current ? `<div class="map-info"><small>${source(n)}</small><p>${esc(n.summary)}</p>${folders}</div>` : ''}
      ${current ? '<div class="map-docs"></div>' : ''}
      <div class="map-stage" tabindex="-1"></div>`;
    if (current) showDocs(box.querySelector('.map-docs'), trail[1].id);
    const stage = box.querySelector('.map-stage');
    if (mode === 'Tree') {
      stage.innerHTML = `<div class="map-tree">${tree(nodes[''])}</div>`;
      stage.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'});
    } else if (n.children.length) flow(n,stage);
    else {
      const parent = trail.at(-2);
      stage.innerHTML = `<div class="map-empty"><b>${esc(n.title)}</b>${source(n)}<div>Back to ${jump(parent)}</div></div>`;
    }
    if (current || mode !== 'Flow') stage.focus({preventScroll:true});
  }
  box.onclick = event => {
    const button = event.target.closest('button');
    if (!button || button.hasAttribute('data-zoom') || button.closest('.map-docs')) return;
    event.preventDefault();
    box.querySelectorAll('details[data-branch]').forEach(el => {
      if (el.open) expanded.add(el.dataset.branch);
      else expanded.delete(el.dataset.branch);
    });
    if (button.hasAttribute('data-topic')) current = button.dataset.topic;
    if (button.dataset.view) mode = button.dataset.view;
    render();
  };
  render();
}

function serviceOwners() {
  return `<h1>Service owners</h1>
    <p>Ownership rules from each repository’s CODEOWNERS file.</p>
    <div class="owner-directory">
      <input type="search" aria-label="Search service owners" placeholder="Search repositories or owners…">
      ${teamProjects.map(({name}, i) => `<div class="owner-entry">
        <button aria-controls="owner-${i}" aria-expanded="${i === 0}">${esc(name)}</button>
        <article id="owner-${i}"><pre>Loading…</pre></article>
      </div>`).join('')}
      <p ${teamProjects.length ? 'hidden' : ''}>No matching repositories.</p>
    </div>`;
}

function mountOwners(directory) {
  const entries = [...directory.querySelectorAll('.owner-entry')];
  function select(entry) {
    for (const row of entries) row.querySelector('button').setAttribute('aria-expanded', row === entry);
    directory.lastElementChild.hidden = !!entry;
  }
  entries.forEach(async (row, i) => {
    row.querySelector('button').onclick = () => select(row);
    const data = await api('api/team/' + encodeURIComponent(teamProjects[i].name) + '/docs').catch(() => null);
    row.querySelector('pre').textContent = data ? data.owners || 'No ownership rules found.' : 'Could not read ownership rules.';
  });
  directory.querySelector('input').oninput = event => {
    const query = event.target.value.trim().toLowerCase();
    for (const row of entries) row.hidden = !row.textContent.toLowerCase().includes(query);
    const visible = entries.filter(row => !row.hidden);
    select(visible.find(row => row.querySelector('[aria-expanded=true]')) || visible[0]);
  };
}

function mountWiki(root) {
  const key = 'workbench-wiki-v1', today = dayKey(new Date());
  const categories = ['Onboarding','Workflows','Gotchas','Decisions','Resources'];
  const options = categories.map(name => `<option>${name}</option>`).join('');
  root.innerHTML = `<h1>Knowledge base</h1>
    <p>Personal notes saved on this device. Choose a day to draft from project sessions.</p>
    <div class="wiki-tools"><input type="date" aria-label="Session date" max="${today}" value="${today}">
      <button data-draft>Draft with Codex</button><button data-new>New note</button></div>
    <p role="status"></p>
    <form hidden>
      <select name="category" aria-label="Note category">${options}</select>
      <input name="title" aria-label="Title" placeholder="Title" required>
      <textarea name="body" aria-label="Note" placeholder="What should you remember next time?" required></textarea>
      <button>Save note</button> <button type="button">Discard</button>
    </form>
    <div class="wiki-tools"><input type="search" aria-label="Search notes" placeholder="Search notes…">
      <select aria-label="Filter notes"><option value="">All categories</option>${options}</select></div>
    <div data-notes></div>`;
  const find = selector => root.querySelector(selector);
  const form = find('form'), fields = form.elements, list = find('[data-notes]');
  const search = find('[type=search]'), filter = find('[aria-label="Filter notes"]');
  const draft = find('[data-draft]'), add = find('[data-new]'), date = find('[type=date]'), status = find('[role=status]');
  let editing;
  function notes() { return JSON.parse(localStorage.getItem(key) || '[]'); }
  function render() {
    const all = notes(), q = search.value.trim().toLowerCase();
    list.innerHTML = all.map(({category,title,body,day}, i) => {
      if ((filter.value && category !== filter.value) || ![title,body,category].join(' ').toLowerCase().includes(q)) return '';
      return `<details><summary>${esc(title)} <small>${esc(category)} · ${esc(day)}</small></summary>
        <p>${esc(body)}</p><button data-edit="${i}">Edit</button></details>`;
    }).join('') || (all.length ? '<p>No matching notes.</p>' : '<p>No notes yet. Add a note or review a Codex draft to get started.</p>');
    list.querySelectorAll('button').forEach(button => button.onclick = () => edit(all[button.dataset.edit]));
  }
  function busy(value) {
    draft.disabled = add.disabled = date.disabled = value;
    list.hidden = value;
  }
  function edit(note) {
    editing = note;
    busy(true);
    form.hidden = false;
    status.textContent = '';
    fields.category.value = note?.category || categories[0];
    fields.title.value = note?.title || '';
    fields.body.value = note?.body || '';
    fields.title.focus();
  }
  function closeEditor() {
    busy(false);
    form.hidden = true;
    status.textContent = '';
    render();
  }
  search.oninput = filter.onchange = render;
  add.onclick = () => edit();
  find('form [type=button]').onclick = closeEditor;
  form.onsubmit = event => {
    event.preventDefault();
    const note = {category:fields.category.value, title:fields.title.value.trim(), body:fields.body.value.trim(), day:editing?.day || today};
    if (!note.title || !note.body) { status.textContent = 'Enter a title and note.'; return; }
    try {
      const all = notes();
      if (editing?.id) {
        const index = all.findIndex(n => n.id === editing.id);
        if (index < 0 || JSON.stringify(all[index]) !== JSON.stringify(editing)) {
          status.textContent = 'This note changed elsewhere. Copy your edits before reloading.'; return;
        }
        all.splice(index, 1);
      }
      all.unshift({...note,id:editing?.id || crypto.randomUUID()});
      localStorage.setItem(key, JSON.stringify(all));
    } catch { status.textContent = 'Could not save locally. Copy your note before leaving.'; return; }
    filter.value = search.value = '';
    closeEditor();
  };
  draft.onclick = async () => {
    busy(true);
    status.textContent = 'Looking for a reusable lesson…';
    try {
      const response = await fetch(base + 'api/wiki/draft', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({day:date.value})});
      const data = await response.json();
      if (!response.ok) { status.textContent = data.error || 'Could not draft a note.'; return; }
      const note = JSON.parse(data.draft.replace(/^```(?:json)?|```\s*$/g,''));
      if (!Object.keys(note).length) { status.textContent = 'No reusable lesson found for this day.'; return; }
      if (!categories.includes(note.category) || typeof note.title !== 'string' || typeof note.body !== 'string') throw Error();
      edit({category:note.category,title:note.title,body:note.body,day:date.value});
      status.textContent = 'Review this draft before saving. Nothing has been saved yet.';
    } catch { status.textContent = 'Could not read a Codex draft. Check the Workspace server and retry.'; }
    finally { if (form.hidden) busy(false); }
  };
  render();
}

async function refreshT3() {
  if (!workbench || !desk?.t3) return;
  const root = popouts.get('overview')?.root || app;
  const list = root.querySelector('#t3-threads');
  if (!list) return;
  const groups = await Promise.all(teamProjects.map(async ({name}) => {
    try {
      const rows = await desk.t3(name, false);
      return rows.map(row => `<span class="run-item"><button class="run-chip" data-t3="${esc(name)}" data-thread="${esc(row.id)}" style="--th:300">
        <b>${esc(row.title)}</b><small>T3 · ${esc(pretty(name))}</small><em>${esc(row.status)}</em></button></span>`).join('');
    } catch { return `<p>Could not refresh T3 for ${esc(pretty(name))}.</p>`; }
  }));
  if (!list.isConnected) return;
  list.innerHTML = groups.join('');
  list.hidden = !list.innerHTML;
  list.querySelectorAll('[data-t3]').forEach(button => button.onclick = () => openT3(button));
}

async function openT3(button) {
  const label = button.textContent;
  button.disabled = true;
  button.textContent = 'Opening T3…';
  try {
    await desk.t3(button.dataset.t3, true, button.dataset.thread);
    refreshT3();
  } catch (error) {
    toast(error.message.includes('no longer available') ? 'This thread is no longer available in T3.' : 'Could not open T3. Check the desktop installation and retry.');
  } finally {
    button.textContent = label;
    button.disabled = false;
  }
}

function teamDashboard(fresh = false) {
  const page = teamPage(), overview = page === 'overview';
  const label = teamPages[page][0];
  document.title = label + ' · Workbench';
  renderPins();
  crumbs.innerHTML = `${icon('layers')}<b>${label}</b>`;
  const detached = popouts.get(page);
  if (detached) {
    const body = teamFrame(page, `<div class="panel-away">${icon('link')}<h2>${label} is open in another window</h2>
      <div><button data-show>Show window</button><button data-return>Bring back</button></div></div>`);
    body.dataset.away = page;
    body.querySelector('[data-show]').onclick = () => detached.child.focus();
    body.querySelector('[data-return]').onclick = () => detached.child.close();
    return;
  }
  const personal = page === 'work';
  const queue = `<section><h2>${personal ? 'My pull requests' : 'Pull requests'} <em data-count hidden></em>
    <select aria-label="Pull request scope">${personal
      ? '<option value="mine">Open</option><option value="impact">Merged</option>'
      : '<option value="open">All open</option><option value="unreviewed">Unreviewed</option><option value="merged">Merged</option><option value="all">All states</option>'}</select></h2>
    <div data-feed="queue"></div></section>`;
  let content;
  if (overview) content = `<div class="t-overview">
    <h1><time>${new Date().toLocaleDateString('en', {weekday:'long', month:'long', day:'numeric', year:'numeric'})}</time></h1>
    <section><h2>Repositories</h2>
    <div class="t-repos">
      ${teamProjects.map(({name}) => `<div>
        <a href="#/p/${name}">${icon('code')}${pretty(name)}${icon('link')}</a>
        ${pinButton(name)}
        ${desk?.t3 ? `<button data-t3="${esc(name)}" aria-label="Open ${esc(pretty(name))} in T3 Code">New T3 thread</button>` : ''}
        ${desk ? `<button data-shell="${name}" aria-label="Open ${pretty(name)} terminal" title="Open ${pretty(name)} terminal">${icon('terminal')}</button>` : ''}
      </div>`).join('')}
    </div>
    </section>
    <section><h2>Agents</h2><div id="team-running"><section id="t3-threads" class="running" aria-label="T3 threads" hidden></section><div id="legacy-running">${runningHtml(projectList)}</div></div></section>
  </div>`;
  else if (page === 'pipelines') content = '<div data-feed="pipelines"></div>';
  else if (page === 'pulls') content = queue;
  else if (personal) content = '<section data-feed="board"></section>' + queue;
  else if (page === 'diagram') content = `<section><h2>System diagram <a href="#/" aria-label="Back to overview">${icon('shrink')}</a></h2><div class="diagram-canvas"></div></section>`;
  else if (page === 'journal') content = `<h1>Impact journal</h1>
    <div class="journal">
      <div class="journal-month" role="group" aria-label="Journal calendar"></div>
      <div class="journal-editor">
        <label for="journal-entry" id="journal-date"></label>
        <textarea id="journal-entry" placeholder="What did you work on? What changed, and who benefited?"></textarea>
        <div class="journal-actions"><button id="journal-draft">Draft with Codex</button>
          <small id="journal-save" role="status"></small></div>
        <div class="journal-message" role="status"></div>
        <div class="journal-preview" hidden><strong>Draft</strong><pre></pre>
          <button data-append>Append to entry</button> <button data-discard>Discard</button></div>
      </div>
    </div>
    <h2>My merged pull requests</h2><div data-feed="impact"></div>`;
  else if (page === 'owners') content = serviceOwners();
  else content = `<div class="wiki"></div>`;
  const root = teamFrame(page, content);
  if (overview) refreshT3();
  root.querySelectorAll('[data-t3]').forEach(button => button.onclick = () => openT3(button));
  root.querySelectorAll('[data-shell]').forEach(button => button.onclick = async () => {
    const repo = button.dataset.shell;
    await newSession(repo, 'shell');
    if (root.isConnected) location.hash = '#/p/' + repo;
  });
  if (page === 'docs') mountWiki(root.querySelector('.wiki'));
  if (page === 'diagram') mountDiagram(root.querySelector('.diagram-canvas'));
  if (page === 'journal') mountJournal(root);
  if (page === 'owners') mountOwners(root.querySelector('.owner-directory'));
  const scope = root.querySelector('select[aria-label="Pull request scope"]');
  let board;
  if (scope) {
    scope.value = personal ? personalScope : reviewScope;
    scope.onchange = () => {
      if (personal) personalScope = scope.value;
      else reviewScope = scope.value;
      load('queue');
    };
  }
  if (page === 'pulls') {
    const timer = setInterval(() => {
      if (!root.isConnected) clearInterval(timer);
      else if (!root.ownerDocument.hidden) load('queue', true);
    }, 60000);
  }
  function fetchTeam(source, refresh = fresh) {
    return Promise.all(teamProjects.map(async ({name}) => ({
      name, data: await api('api/team/' + encodeURIComponent(name) + '/' + source, refresh).catch(() => null),
    })));
  }
  async function load(key, background = false) {
    const target = root.querySelector(`[data-feed="${key}"]`);
    const source = key === 'queue' ? scope.value : key;
    const box = background ? target.firstElementChild : document.createElement('div');
    if (!background) {
      target.replaceChildren(box);
      box.textContent = 'Loading…';
      if (key === 'queue') root.querySelector('[data-count]').hidden = true;
    }
    try {
      let results;
      if (personal) {
        board ||= fetchTeam('board');
        results = await board;
        if (key === 'queue') {
          const group = source === 'mine' ? 'open' : 'merged';
          results = results.map(({name, data}) => ({name, data:data?.[group]}));
        }
      } else results = await fetchTeam(source, background || fresh);
      if (!box.isConnected) return;
      if (key === 'board') return mountBoard(box, results);
      if (key === 'pipelines') return mountPipelines(box, results);
      const missing = results.filter(({data}) => !data);
      const warning = missing.map(({name}) => `<p>${pretty(name)} · Some data unavailable. Refresh to retry.</p>`).join('');
      const available = results.filter(r => r.data);
      const rows = teamRows(results);
      const capped = available.filter(r => r.data.length === (page === 'pulls' ? 1000 : 30));
      if (key === 'queue') {
        const count = root.querySelector('[data-count]');
        count.hidden = !!missing.length;
        count.textContent = rows.length + (capped.length ? '+' : '');
      }
      box.innerHTML = warning + (rows.length || !missing.length ? pullRows(rows, source) : '') +
        capped.map(({name, data}) => `<a class="t-more" href="${esc(data[0].url.split('/pull/')[0])}/pulls" target="_blank" rel="noopener">View all ${pretty(name)} PRs on GitHub ↗</a>`).join('');
    } catch {
      box.textContent = 'Couldn’t load GitHub data. Refresh to retry.';
    }
  }
  root.querySelectorAll('[data-feed]').forEach(el => load(el.dataset.feed));
}

const fixedPin = name => workbench && name === 'workspace';
const visibleProject = name => !workbench || fixedPin(name) || teamProjects.some(p => p.name === name);
function selectWorkspace(value) {
  workbench = value === 'workbench';
  setTheme(theme);
  projectList = [];
  filter = 'projects';
  allCommits = false;
  renderPins();
}
const TABS = [['projects', 'Projects'], ['dev', 'Dev tools'], ['resources', 'Resources'], ['archive', 'Archive']];
const inTab = (p, t) => p.group === t;
const lastAt = (p) => p.recent?.[0]?.at || '';

// Keep request slots available for a project the user opens during warm-up.
let warming = false;
function warmAll(data) {
  if (warming) return;
  warming = true;
  const queue = data.projects.values();
  async function worker() {
    for (const p of queue) {
      const path = 'api/project/' + encodeURIComponent(p.name);
      if (!cache.has(path)) await cached(path).catch(() => {}); // retry on navigation
    }
  }
  worker(); worker();
}
async function home(refetch = true, partial = false) { // tab clicks: data in hand, cards and feed
  const hash = location.hash;
  const data = refetch ? await cached('api/projects', () => onHome() && home(false)) : cache.get('api/projects');
  if (location.hash !== hash || workbench) return;
  const ps = data.projects;
  let header = '';
  if (!partial) {
    crumbs.innerHTML = '';
    renderPins();
    document.title = 'Workspace';
    if (!owner) live.title = 'A snapshot of the public repos';
    projectList = ps;
    ps.sort((a, b) => lastAt(b).localeCompare(lastAt(a)));
    warmAll(data);
    const all = {};
    const by = {};
    for (const p of ps) for (const [k, n] of Object.entries(p.days || {})) { all[k] = (all[k] || 0) + n; (by[k] ||= []).push([p.name, n]); }
    const week = sumDays(all, 7), year = Object.values(all).reduce((a, b) => a + b, 0);
    let streak = 0; for (let i = all[dayKey(new Date())] ? 0 : 1; all[dayKey(new Date(Date.now() - i * DAY))]; i++) streak++;
    const current = ps.filter((p) => p.group !== 'archive');
    const written = current.reduce((a, p) => a + (p.written || 0), 0), prs = current.reduce((a, p) => a + (p.prs || 0), 0);
    const hr = new Date().getHours(), first = ME;
    const owners = {}; ps.forEach((p) => { const o = p.repo?.split('/')[0]; if (o) owners[o] = (owners[o] || 0) + 1; });
    const handle = Object.entries(owners).sort((a, b) => b[1] - a[1])[0]?.[0];
    const initial = esc((first || handle || '?')[0].toUpperCase());
    const avatar = `<a class="avatar" ${handle ? `href="https://github.com/${esc(handle)}" target="_blank" rel="noopener" title="@${esc(handle)} on GitHub"` : ''}>${handle
      ? `<img src="https://github.com/${esc(handle)}.png?size=200" alt="" onerror="this.outerHTML='<span>${initial}</span>'">` : `<span>${initial}</span>`}</a>`;
    const greet = `${hr < 5 ? 'Late night' : hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening'}${first ? `, <em>${esc(first)}.</em>` : '.'}`;

    header = `
    <section class="hello">
      <div class="me">${avatar}<div><div class="date">${new Date().toLocaleDateString('en', { weekday: 'long', month: 'long', day: 'numeric' })}</div>
        <h1>${greet}</h1>
        <div class="socials">${SOCIALS.map(([k, label, url, text]) => `<a href="${url}" target="_blank" rel="noopener" aria-label="${label}">${icon(k)}${esc(text)}</a>`).join('')}</div></div></div>
      <div class="stats">
        <div class="stat">${icon('branch')}<b>${week}</b><span>commits · 7d</span></div>
        <div class="stat">${icon('flame')}<b>${streak}</b><span>day streak</span></div>
        <div class="stat" title="${written.toLocaleString()} lines of code you added in the last year (code files only, no docs or generated files)">${icon('code')}<b>${written.toLocaleString('en', { notation: 'compact' })}</b><span>lines · 1y</span></div>
        <div class="stat">${icon('pr')}<b>${prs}</b><span>open PRs</span></div>
      </div>
    </section>
    ${desk ? runningHtml(ps) : ''}
    <section class="panel cal"><div class="ph"><h2>Activity</h2><span class="count">all projects · all branches</span><span class="right">${year.toLocaleString()} commits in the last year</span></div>
      ${calendar(all, 'var(--heat-h)', (k, n) => n ? `${k}: ${n} commits\n${by[k].sort((a, b) => b[1] - a[1]).map(([p, c]) => `  ${pretty(p)}  ${c}`).join('\n')}` : `${k}: no commits`)}</section>
    `;
  }
  const shown = ps.filter((p) => inTab(p, filter));
  const feed = (allCommits ? ps : shown).flatMap((p) => (p.recent || []).map((c) => ({ ...c, p: p.name }))).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 22);

  const markup = `<div class="home-grid">
      <section>
        <div class="ph" style="margin-top:4px;align-items:center">
          <div class="filters" role="group">${TABS.map(([v, l]) => [v, l, ps.filter((p) => inTab(p, v))]).map(([v, l, in_]) => `<button type="button" data-f="${v}" class="${filter === v ? 'on' : ''}">${icon(v)}${l} <span style="opacity:.55">${in_.length}</span></button>`).join('')}</div>
          ${owner && filter !== 'archive' ? `<button type="button" class="new-btn" title="New project in ${esc(Object.fromEntries(TABS)[filter])}: a folder, a README, a first commit and a private GitHub repo">${icon('plus')}New project</button>` : ''}</div>
        <div class="cards">${shown.map((p) => {
          const h = hue(p.name);
          return `<a class="card" href="#/p/${encodeURIComponent(p.name)}" style="--h:${h}" data-p="${esc(p.name)}">
            <div class="card-top">${glyph(p)}
              <div style="min-width:0"><h3>${esc(pretty(p.name))}</h3></div>
              <span class="when">${rel(lastAt(p))}</span>${filter === 'resources' && p.site ? `<button type="button" class="site-btn" data-site="${esc(p.site)}" title="Open the website" aria-label="Open the ${esc(pretty(p.name))} website">${icon('link')}</button>` : ''}${pinButton(p.name)}</div>
            <p class="desc">${esc(p.desc) || '<span style="color:var(--muted)">No README yet.</span>'}</p>
            ${p.git ? `<div class="spark" title="${sumDays(p.days, 30)} commits in the last 30 days">${spark(p.days, 'var(--h)')}</div>` : ''}
            ${p.recent?.[0] ? `<div class="last">${esc(p.recent[0].msg)}</div>` : ''}
          </a>`;
        }).join('') || `<div class="empty">Nothing here. Add folder names to workspace/groups.json.</div>`}</div>
      </section>
      <aside class="panel feed"><div class="ph"><h2>Recent commits</h2><span class="right"><select class="pill acc" aria-label="Recent commits scope">
          <option value="group">${Object.fromEntries(TABS)[filter]}</option><option value="all"${allCommits ? ' selected' : ''}>All projects</option>
        </select></span></div>
        <ol>${feedHtml(feed, ps) || '<li class="empty">No recent commits.</li>'}</ol></aside>
    </div>`;
  if (partial) app.querySelector('.home-grid').outerHTML = markup;
  else app.innerHTML = `<div class="fade-in">${header}${markup}</div>`;
  gridWatch.disconnect(); const grid = app.querySelector('.cards'); if (grid) gridWatch.observe(grid);
  app.querySelectorAll('[data-f]').forEach((b) => b.addEventListener('click', () => {
    if (filter === b.dataset.f) return;
    filter = b.dataset.f;
    home(false, true);
    app.querySelector('.filters .on')?.focus({ preventScroll: true });
  }));
  app.querySelector('.feed select')?.addEventListener('change', async (e) => {
    allCommits = e.target.value === 'all';
    await home(false, true);
    app.querySelector('.feed select')?.focus();
  });
  app.querySelectorAll('.new-btn').forEach((b) => b.addEventListener('click', () => newProject(b)));
}

// Card colours follow the grid: one diagonal gradient from the top-left card (teal) to the bottom-right (pink), so a
// card blends with the one to its right and the one below it. A step down moves 1.5 times a step right, so no two cards
// share a colour. Each project keeps its card's colour on its page, in the feed and on its pin.
const gridWatch = new ResizeObserver(() => colourGrid()); // a wider window can mean another column
function colourGrid() {
  const grid = app.querySelector('.cards');
  if (!grid) return;
  const cards = [...grid.querySelectorAll('.card[data-p]')], cols = getComputedStyle(grid).gridTemplateColumns.split(' ').length || 1;
  const at = (i) => i % cols + 1.5 * Math.floor(i / cols), max = Math.max(1, ...cards.map((_, i) => at(i)));
  cards.forEach((c, i) => { const h = Math.round(HUE_FROM + HUE_SPAN * at(i) / max); c.style.setProperty('--h', h); gridHue[c.dataset.p] = h; });
  localStorage.setItem('grid-hue', JSON.stringify(gridHue));
  app.querySelectorAll('.feed .c[data-p]').forEach((li) => li.style.setProperty('--h', hue(li.dataset.p)));
  renderPins();
}

// ---------- project ----------
let docTab = {}, runTab = {};
function panelStatus(tone, label) {
  const mark = {ok: '✓', warn: '●', bad: '✕'}[tone];
  return `<span class="panel-status" style="color:var(--${tone})" role="img" aria-label="${esc(label)}" title="${esc(label)}">${mark}</span>`;
}

function pipelineHealth(g, now = Date.now()) {
  const issues = [], seen = new Set(), open = new Set(g.prs.map(p => p.headRefName));
  const running = [];
  let passed = 0;
  for (const r of g.runs) { // GitHub returns newest first.
    if (r.event === 'pull_request' && !g.unavailable && !open.has(r.headBranch)) continue;
    const key = JSON.stringify([r.workflowDatabaseId || r.workflowName, r.headBranch, r.event]);
    if (seen.has(key)) continue;
    seen.add(key);
    const state = r.conclusion || r.status;
    if (state === 'success') { passed++; continue; }
    if (['cancelled', 'skipped', 'neutral'].includes(state)) continue;
    const queued = ['queued', 'pending', 'requested'].includes(state);
    if (state === 'in_progress' || (queued && now - Date.parse(r.createdAt) < 15 * 60000)) {
      running.push({...r, label: queued ? 'Queued' : 'Running', tone: 'warn'});
      continue;
    }
    const label = queued ? 'Long queue' : ({failure: 'Failed', timed_out: 'Timed out', action_required: 'Action required', waiting: 'Waiting', startup_failure: 'Startup failed'})[state] || state.replaceAll('_', ' ');
    issues.push({...r, label, tone: queued || ['waiting', 'action_required'].includes(state) ? 'warn' : 'bad'});
  }
  const tone = issues.some(r => r.tone === 'bad') ? 'bad' : issues.length || running.length || g.unavailable ? 'warn' : 'ok';
  const summary = [issues.length && issues.length + (issues.length === 1 ? ' needs attention' : ' need attention'), running.length && running.length + ' in progress', g.unavailable && 'Data unavailable'].filter(Boolean).join(' · ');
  const rows = issues.concat(running);
  const target = rows.find(r => r.tone === 'bad') || rows[0];
  return {rows, target, tone, summary: summary || (passed ? 'Healthy' : 'No current checks')};
}

const STATUS = { success: ['✓', 'success'], failed: ['✗', 'failed'], failure: ['✗', 'failed'], error: ['✗', 'failed'] };
function renderMd(text, name, path, repo) {
  text = text.replace(/^---\n[\s\S]*?\n---\n/, '');
  const raw = window.marked ? marked.parse(text) : `<pre>${esc(text)}</pre>`;
  const div = document.createElement('div');
  div.innerHTML = window.DOMPurify ? DOMPurify.sanitize(raw) : raw.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/\son\w+=/gi, ' data-x=');
  const dir = path.includes('/') ? path.slice(0, path.lastIndexOf('/') + 1) : '';
  const isRel = (u) => u && !/^([a-z]+:|#|\/)/i.test(u);
  div.querySelectorAll('img').forEach((img) => { const s = img.getAttribute('src'); if (isRel(s)) img.src = owner ? `${base}raw/${encodeURIComponent(name)}/${dir}${s}` : `https://raw.githubusercontent.com/${repo}/HEAD/${dir}${s}`; if (!owner) img.onerror = () => img.remove(); }); // a private repo's images aren't public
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
const expanded = new Set(), openRuns = new Set();

let cur = null;
async function project(name, reuse) {
  const hash = location.hash;
  const path = 'api/project/' + encodeURIComponent(name);
  // A direct project link needs the listing for its colour. Start both requests together.
  const listing = !cache.has('api/projects') && cached('api/projects').catch(() => {});
  const p = reuse && cur?.name === name ? cur
    : await cached(path, (d) => { if (location.hash === '#/p/' + encodeURIComponent(name)) { cur = d; project(name, true); } });
  if (listing) await listing;
  if (location.hash !== hash) return;
  cur = p;
  const h = workbench ? 287 : hue(p.name);
  document.documentElement.style.setProperty('--h', h);
  crumbs.innerHTML = workbench ? `${icon('branch')}<a href="#/">${esc(pretty(p.name))}</a> / <b>Repository</b>`
    : pins.includes(p.name) ? '' : `<span>/</span><b>${esc(pretty(p.name))}</b>${pinButton(p.name)}`;
  renderPins();
  document.title = `${pretty(p.name)} · ${workbench ? 'Workbench' : 'Workspace'}`;
  const docs = Object.entries(p.docs || {});
  let tab = docTab[name] && p.docs[docTab[name]] ? docTab[name] : docs[0]?.[0];
  const g = p.gh || { prs: [], runs: [] };
  const health = pipelineHealth(g);

  // Who made a commit: you as your GitHub picture, Claude as its mark, anyone else as their initial in their own colour.
  const gh = p.repo?.split('/')[0];
  const face = (n) => /^claude\b/i.test(n) ? `<span class="face claude" title="${esc(n)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4"/></svg></span>`
    : n === p.me && gh ? `<img class="face" src="https://github.com/${esc(gh)}.png?size=40" alt="" title="${esc(n)}" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'face',textContent:'${esc(n[0] || '?')}'}))">`
    : `<span class="face" style="--fh:${hue(n)}" title="${esc(n)}">${esc((n[0] || '?').toUpperCase())}</span>`;
  // commits grouped by day
  let lastDay = '', commits = '';
  const log = p.log || [];
  for (const c of expanded.has('commits') ? log : log.slice(0, 10)) {
    const d = new Date(c.at), k = dayKey(d);
    if (k !== lastDay) {
      lastDay = k;
      const diff = Math.round((new Date(dayKey(new Date())) - new Date(k)) / DAY);
      commits += `<li class="day">${diff === 0 ? 'Today' : diff === 1 ? 'Yesterday' : feedDate.format(d)}</li>`;
    }
    const refs = (c.refs || '').split(', ').filter(Boolean).map((r) => r.replace('HEAD -> ', '')).filter((r) => !r.startsWith('origin/HEAD')).slice(0, 3);
    commits += `<li class="c"><span class="sha">${commitLink(p.name, p.repo, c.sha)}</span>
      <span>${esc(c.msg)}${refs.length ? `<span class="refs">${refs.map((r) => `<span class="pill ${r.startsWith('origin/') ? '' : 'acc'}">${esc(r)}</span>`).join('')}</span>` : ''}</span>
      <span class="who">${(c.by || [c.author]).filter(Boolean).map(face).join('')}</span><span class="when">${feedTime.format(d)}</span></li>`;
  }

  const runs = p.runs || [];
  const agentHtml = (r) => {
    const [label, hh] = TOOL_NAMES[r.agent];
    const resume = desk && r.agent !== 'orchestrate' && r.id ? `<button type="button" class="resume pill acc" aria-label="Resume in ${label}" data-resume="${esc(r.id)}" data-tool="${r.agent}" data-sub="${esc(r.sub || '')}">Resume</button>` : '';
    return `<li style="--th:${hh}"><details${openRuns.has(r.id) ? ' open' : ''} data-run="${esc(r.id)}"><summary title="${label}${r.agent === 'orchestrate' ? ` (${TOOL_NAMES[r.via][0]})` : ''}"><i></i>
      <b>${esc(r.title || r.prompt.split('\n')[0] || 'Untitled session')}</b>
        ${resume}
        <span class="meta" title="Last active">${rel(r.end)}</span></summary>
      <div class="run-detail">
        ${r.prompt ? `<h4>You asked</h4><p class="first">${esc(r.prompt)}</p>` : '<p class="none">No prompt recorded.</p>'}
        ${r.reply ? `<h4>Its last message</h4><div class="reply md">${renderMd(r.reply, p.name, '', p.repo)}</div>` : '<p class="none">No reply.</p>'}
      </div></details></li>`;
  };

  const runHtml = (r) => {
    const ok = r.tasks.filter((t) => t.status === 'success').length;
    const failed = r.tasks.filter((t) => STATUS[t.status]?.[1] === 'failed').length;
    return `<div class="run"><div class="run-head"><b>${esc(r.name)}</b><span class="pill">${ok}/${r.tasks.length} done</span>${failed ? `<span class="pill warn">${failed} failed</span>` : ''}<span class="when" title="${esc(r.at)}">${rel(r.at)}</span></div>
      <div class="goal" title="${esc(r.goal)}">“${esc(r.goal)}”</div>
      <ul>${r.tasks.map((t) => { const [icon, cls] = STATUS[t.status] || ['•', 'other'];
        return `<li><span class="st ${cls}" title="${esc(t.status)}">${icon}</span><span>${esc(t.title)}${t.verdict ? ` <span class="pill ${t.verdict === 'pass' ? 'ok' : 'warn'}" title="${t.reviews} review round(s)">review: ${esc(t.verdict)}</span>` : ''}</span>
        <span class="who">${esc([t.cli, t.model].filter(Boolean).join(' · '))}</span></li>`; }).join('')}</ul>
      <div class="run-foot">${r.planner ? `<span class="pill">planned by ${esc(r.planner)}</span>` : ''}${r.tokens ? `<span class="pill">${(r.tokens / 1000).toFixed(0)}k tokens</span>` : ''}${r.tools.map((t) => `<span class="pill">${esc(t)}</span>`).join('')}</div></div>`;
  };

  // One panel, a tab per tool; switching tabs only shows another list (no re-render).
  const list = (k, rs) => rs.length ? `<ul class="agents">${(expanded.has(k) ? rs : rs.slice(0, 6)).map(agentHtml).join('')}</ul>
    ${rs.length > 6 ? `<button class="more" data-more="${k}" type="button">${expanded.has(k) ? 'show fewer' : `show all ${rs.length}`}</button>` : ''}` : '';
  const by = (a) => (p.agents || []).filter((r) => r.agent === a);
  const orch = by('orchestrate');
  const panes = [
    ...(p.agents ? [['claude', 'Claude', by('claude')], ['codex', 'Codex', by('codex')]].map(([k, l, rs]) => [k, l, rs.length, list('agents-' + k, rs) || `<div class="empty">No ${l} sessions here yet.</div>`]) : []),
    ['orchestrate', 'Orchestrator', runs.length, (runs.length ? `<div class="runs">${(expanded.has('runs') ? runs : runs.slice(0, 4)).map(runHtml).join('')}</div>
      ${runs.length > 4 ? `<button class="more" data-more="runs" type="button">${expanded.has('runs') ? 'show fewer' : `show all ${runs.length} runs`}</button>` : ''}`
      : `<div class="empty">No orchestrator runs here yet.${desk ? ' Start one from ⌘K → New Orchestrator session.' : ''}</div>`)
      + (orch.length ? `<h4 class="sub-h">Its agent sessions</h4>${list('agents-orchestrate', orch)}` : '')],
  ];
  // Recent, last and on the right: the 5 newest of all three, mixed.
  const recent = [...(p.agents || []).map((r) => [r.end, `<ul class="agents">${agentHtml(r)}</ul>`]), ...runs.map((r) => [r.at, `<div class="runs">${runHtml(r)}</div>`])]
    .sort((a, b) => new Date(b[0]) - new Date(a[0])).slice(0, 5);
  panes.push(['recent', 'Recent', recent.length, recent.length ? `<div class="recent">${recent.map(([, html]) => html).join('')}</div>` : '<div class="empty">Nothing run here yet.</div>']);
  const rt = panes.some(([k]) => k === runTab[name]) ? runTab[name] : (panes.find(([, , n]) => n) || panes[0])[0];
  const runsPanel = `<section class="panel"><div class="tabs" role="tablist">${panes.map(([k, l, n]) => `<button type="button" role="tab" data-rtab="${k}" class="${k === rt ? 'on' : ''}" aria-selected="${k === rt}">${l} <span class="count">${n}</span></button>`).join('')}</div>
    ${panes.map(([k, , , html]) => `<div data-rpane="${k}"${k === rt ? '' : ' hidden'}>${html}</div>`).join('')}</section>`;

  const typing = !!document.activeElement?.closest?.('.term');
  showRepository(`<div class="fade-in" style="--h:${h}">
    <header class="p-hero">${glyph(p)}${p.repo ? (!owner && p.public === false
      ? `<span class="gh-link private" title="Private repository on GitHub">${icon('github')}</span>`
      : `<a class="gh-link" href="https://github.com/${esc(p.repo)}" target="_blank" rel="noopener" title="${esc(p.repo)} on GitHub" aria-label="${esc(p.repo)} on GitHub">${icon('github')}</a>`) : ''}
      <div><h1>${esc(pretty(p.name))}</h1>${workbench && p.branch ? `<span class="t-branch">${icon('branch')}${esc(p.branch)}</span>` : ''}${workbench ? pinButton(p.name) : ''}<p>${esc(p.desc) || 'No README yet.'}</p>
        <div class="chips">
          ${p.git ? '' : '<span class="pill">not a git repo</span>'}
          ${owner && p.git && p.dirty ? `<button type="button" class="pill commit-btn" title="See what changed, then commit and push it">${icon('upload')}Commit &amp; push ${p.dirty} change${p.dirty > 1 ? 's' : ''}</button>` : ''}
          ${p.site ? `<a class="pill acc" href="${esc(p.site)}" target="_blank" rel="noopener" title="${esc(p.site)}">↗ Website</a>` : ''}
          ${p.repo && g.prs.length ? `<a class="pill acc" href="https://github.com/${esc(p.repo)}/pulls" target="_blank" rel="noopener">${g.prs.length} open PR${g.prs.length > 1 ? 's' : ''}</a>` : ''}
        </div>
        ${owner ? (desk ? `<div class="launch" role="group" aria-label="New session">
          ${workbench && desk.t3 ? `<button type="button" data-t3="${esc(p.name)}" style="--th:300"><i></i>New T3 thread</button>` : ''}
          ${Object.entries(TOOL_NAMES).map(([t, [l, hh]]) => `<button type="button" data-launch="${t}" style="--th:${hh}" title="New ${l} session"><i></i>${l}</button>`).join('')}
        </div>` : '') : `<div class="launch locked" role="group" aria-label="New session (owner only)">
          <span class="launch-label">New session</span>
          ${Object.entries(TOOL_NAMES).map(([t, [l, hh]]) => `<button type="button" data-locked style="--th:${hh}" aria-disabled="true" title="Read-only: only the owner can start sessions"><i></i>${l}</button>`).join('')}
          <span class="lock-note">${icon('lock')}<span><b>Owner only.</b> In my desktop app these open Claude, Codex or a shell right inside the project, as live tabs.</span></span>
        </div>`}</div></header>
    ${desk ? '<section class="panel sessions" id="sessions" hidden></section>' : ''}

    ${p.git ? `<div class="tiles">
      <div class="stat">${icon('branch')}<b>${p.commits.toLocaleString()}</b><span>commits</span></div>
      <div class="stat s30"><div class="spark" title="Commits per day, last 30 days">${spark(p.days, h)}</div><b>${sumDays(p.days, 30)}</b><span>last 30 days</span></div>
      <div class="stat">${icon('sprout')}<b>${p.first ? age(p.first) : '—'}</b><span>age</span></div>
      <div class="stat">${icon('file')}<b>${(p.files || 0).toLocaleString()}</b><span>tracked files</span></div>
      <div class="stat ${p.dirty ? 'warn' : ''}">${icon('layers')}<b>${p.dirty}</b><span>uncommitted</span></div>
      <div class="stat ${p.unpushed?.length ? 'warn' : ''}">${icon('upload')}<b>${p.unpushed?.length || 0}</b><span>unpushed</span></div>
    </div>
    ${workbench ? '<details class="t-activity"><summary>Commit activity</summary>' : ''}
    <section class="panel cal"><div class="ph"><h2>Activity</h2><span class="count">all branches</span><span class="right">last commit ${rel(p.recent?.[0]?.at)}</span></div>
      ${calendar(p.days, h)}${p.langs?.length ? `<div style="margin-top:16px">${langBar(p.langs, true)}</div>` : ''}</section>${workbench ? '</details>' : ''}` : ''}

    <div class="p-grid">
      <div>
        ${docs.length ? `<section class="panel"><div class="tabs" role="tablist">${docs.map(([k]) => `<button type="button" role="tab" data-tab="${esc(k)}" class="${k === tab ? 'on' : ''}">${esc(k)}</button>`).join('')}
          <span class="path">${esc(p.docs[tab].path)}</span></div>
          <div class="md">${renderMd(p.docs[tab].text, p.name, p.docs[tab].path, p.repo)}</div></section>` : ''}
        ${runsPanel}
        ${p.git ? `<section class="panel"><div class="ph"><h2>Commits</h2><span class="count">latest ${p.log.length}</span></div><ul class="commits">${commits}</ul>
          ${log.length > 10 ? `<button class="more" data-more="commits" type="button">${expanded.has('commits') ? 'show fewer' : `show all ${log.length}`}</button>` : ''}</section>` : ''}
      </div>
      <aside>
        ${p.git ? `
        <section class="panel"><div class="ph"><h2>Working tree</h2>${p.changes.length ? `<span class="count">${p.changes.length}</span>` : panelStatus('ok', 'No uncommitted changes')}</div>
          ${p.changes.length ? `<ul class="list">${capped(p.changes, 10, (c) => { const k = c.code.trim()[0] || 'M'; return `<li><span class="code ${k === '?' ? 'Q' : esc(k)}">${esc(c.code.trim())}</span><span class="grow mono" title="${esc(c.path)}">${esc(c.path)}</span></li>`; }, 'changes')}</ul>` : ''}</section>
        ${p.unpushed.length ? `<section class="panel"><div class="ph"><h2>Not pushed</h2><span class="count">${p.unpushed.length}</span></div>
          <ul class="list">${capped(p.unpushed, 6, (c) => `<li><span class="mono" style="color:var(--acc)">${esc(c.sha)}</span><span class="grow">${esc(c.msg)}</span><span class="when">${rel(c.at)}</span></li>`, 'unpushed')}</ul></section>` : ''}
        ${p.repo ? `<section class="panel"><div class="ph"><h2>Pull requests</h2>${g.prs.length ? `<span class="count">${g.prs.length}</span>` : g.unavailable ? panelStatus('warn', 'GitHub data unavailable') : panelStatus('ok', 'No open pull requests')}</div>
          ${g.prs.length ? `<ul class="list">${g.prs.map((r) => `<li><span class="mono" style="color:var(--acc)">#${r.number}</span><a class="grow" href="${esc(r.url)}" target="_blank" rel="noopener" title="${esc(r.title)}">${esc(r.title)}</a>${r.isDraft ? '<span class="pill">draft</span>' : ''}<span class="when">${rel(r.updatedAt)}</span></li>`).join('')}</ul>` : ''}</section>
        <section class="panel"><div class="ph"><h2>Pipeline health</h2><a class="panel-status" href="${esc(health.target?.url || `https://github.com/${p.repo}/actions`)}" target="_blank" rel="noopener" aria-label="GitHub Actions · ${esc(health.summary)}">${panelStatus(health.tone, health.summary)}</a></div>
          ${health.rows.length ? `<ul class="list">${health.rows.map(r => `<li><a class="grow" href="${esc(r.url)}" target="_blank" rel="noopener" title="${esc(r.displayTitle)}"><span class="pill ${r.tone}">${esc(r.label)}</span> ${esc(r.workflowName)} · ${esc(r.headBranch)}</a><span class="when">${rel(r.createdAt)}</span></li>`).join('')}</ul>` : ''}</section>` : ''}
        <section class="panel"><div class="ph"><h2>Branches</h2><span class="count">${p.branches.length}</span></div>
          <ul class="list">${capped(p.branches, 8, (b) => `<li><span class="grow mono" title="${esc(b.msg)}" style="${b.name === p.branch ? 'color:var(--acc)' : ''}">${b.name === p.branch ? '● ' : ''}${esc(b.name)}</span>${trackPills(b.track)}<span class="when">${rel(b.at)}</span></li>`, 'branches')}</ul></section>
        ${p.worktrees.length ? `<section class="panel"><div class="ph"><h2>Worktrees</h2><span class="count">${p.worktrees.length}</span></div>
          <ul class="list">${p.worktrees.map((w) => `<li><span class="grow mono" title="${esc(w.path)}">${esc(w.path.replace(/^\/Users\/[^/]+/, '~'))}</span><span class="pill">${esc(w.branch || 'detached')}</span></li>`).join('')}</ul></section>` : ''}
        ${p.stashes.length ? `<section class="panel"><div class="ph"><h2>Stashes</h2><span class="count">${p.stashes.length}</span></div>
          <ul class="list">${p.stashes.map((s) => { const [ref, msg] = s.split('\x1f'); return `<li><span class="mono" style="color:var(--muted)">${esc(ref)}</span><span class="grow">${esc(msg)}</span></li>`; }).join('')}</ul></section>` : ''}
        ` : ''}
      </aside>
    </div></div>`);

  if (!owner && p.public === false) app.querySelectorAll(`a[href^="https://github.com/${p.repo}"]`).forEach((a) => {
    const t = document.createElement('span'); t.className = a.className; t.textContent = a.classList.contains('pill') && !a.classList.contains('acc') ? '🔒 private repo' : a.textContent; a.replaceWith(t); });
  app.querySelectorAll('.tabs > [data-tab]').forEach((b) => b.addEventListener('click', () => {
    if (tab === b.dataset.tab) return;
    tab = docTab[name] = b.dataset.tab;
    const tabs = b.parentElement, doc = p.docs[tab];
    tabs.querySelector('.on').classList.remove('on');
    b.classList.add('on');
    tabs.querySelector('.path').textContent = doc.path;
    tabs.nextElementSibling.innerHTML = renderMd(doc.text, name, doc.path, p.repo);
  }));
  app.querySelectorAll('[data-rtab]').forEach((b) => b.addEventListener('click', () => {
    runTab[name] = b.dataset.rtab;
    app.querySelectorAll('[data-rtab]').forEach((x) => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-selected', on); });
    app.querySelectorAll('[data-rpane]').forEach((d) => { d.hidden = d.dataset.rpane !== b.dataset.rtab; });
  }));
  app.querySelectorAll('[data-more]').forEach((b) => b.addEventListener('click', () => { const k = b.dataset.more; expanded.has(k) ? expanded.delete(k) : expanded.add(k); project(name, true); }));
  app.querySelectorAll('details[data-run]').forEach((d) => d.addEventListener('toggle', () => (d.open ? openRuns.add(d.dataset.run) : openRuns.delete(d.dataset.run))));
  app.querySelectorAll('[data-resume]').forEach((b) => b.addEventListener('click', async () => {
    await newSession(p.name, b.dataset.tool, { resume: b.dataset.resume, sub: b.dataset.sub });
    document.getElementById('sessions')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); // up to the resumed session
  }));
  app.querySelectorAll('[data-t3]').forEach(button => button.onclick = () => openT3(button));
  app.querySelectorAll('[data-launch]').forEach((b) => b.addEventListener('click', () => newSession(p.name, b.dataset.launch)));
  app.querySelectorAll('.commit-btn').forEach((b) => b.addEventListener('click', () => commitDialog(p.name)));
  app.querySelectorAll('[data-locked]').forEach((b) => b.addEventListener('click', () => toast('Read-only: sessions only start in the owner\u2019s desktop app')));
  if (desk) mountSessions(p.name, typing);
}

// ---------- sessions (desktop app only) ----------
// Terminals run in the app's main process (desktop/main.js); each one here is an xterm view of it. A view's element is
// moved into every fresh render of the project page, so refreshes don't touch the session.
const desk = window.desktop;
document.documentElement.classList.add('app'); // the app's look (style.css html.app), on the public site too
if (desk) document.documentElement.classList.add('desktop'); // window chrome only: html.desktop
const TOOL_NAMES = { claude: ['Claude', 40], codex: ['Codex', 250], orchestrate: ['Orchestrator', 165], shell: ['Shell', 300] };
const closing = new Map(); // Keep the project until the process finishes writing its history.
const sessions = new Map(); // id → { id, project, tool, exited, pending, term, fit, el }
const activeSession = {}; // project → id
let fullSessions = false; // the sessions panel fills the screen: the ⤢ button, Ctrl-S z or ⌘⇧F
function toggleFull(on = !fullSessions) {
  fullSessions = on;
  document.documentElement.classList.toggle('sess-full', on);
  desk?.full?.(on); // macOS full screen too
  refreshSessions();
}
const load = (url) => new Promise((ok, fail) => {
  const css = url.endsWith('.css'), el = document.createElement(css ? 'link' : 'script');
  Object.assign(el, css ? { rel: 'stylesheet', href: url } : { src: url }, { onload: ok, onerror: fail });
  document.head.append(el);
});
// ponytail: xterm from the CDN like marked; vendor it if the app must work offline.
const xterm = desk && Promise.all(['https://cdn.jsdelivr.net/npm/@xterm/xterm@5/css/xterm.min.css', 'https://cdn.jsdelivr.net/npm/@xterm/xterm@5/lib/xterm.min.js',
  'https://cdn.jsdelivr.net/npm/@xterm/addon-fit@0/lib/addon-fit.min.js', 'https://cdn.jsdelivr.net/npm/@xterm/addon-unicode11@0/lib/addon-unicode11.min.js'].map(load)
  // the font in before a terminal measures its cells: measured on a fallback, text drifts and leaves stray characters
  .concat(document.fonts.load('18px "JetBrains Mono"').catch(() => {})));
// Inspect only the prompt area. A quiet agent alone doesn't imply an approval request.
function approvalPrompt(text, commandOnly = false) {
  const prompt = text.split('\x1b[2J').pop().replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, '').replace(/\s+/g, '');
  if (commandOnly && !/(?:Bash|Shell)command|(?:Wouldyoulike|Doyouwant)torun(?:thefollowing|this)command|allow.{0,60}torun/i.test(prompt)) return false;
  return /1[.)]Yes.*[2-5][.)]No.{0,250}$/i.test(prompt) &&
    /Doyouwantto|Wouldyouliketo|allow|requires?approval|Yes,proceed|Esctocancel/i.test(prompt);
}
function checkApproval(s) {
  if (s.checking || s.tool === 'shell') return;
  s.checking = setTimeout(() => {
    s.checking = null;
    if (s.exited || !sessions.has(s.id)) return;
    let text = '';
    if (s.term) {
      const buf = s.term.buffer.active;
      for (let i = Math.max(buf.baseY, buf.length - 18); i < buf.length; i++) text += buf.getLine(i).translateToString(true);
    } else text = s.pending.slice(-3000);
    const orch = s.tool === 'orchestrate';
    const approval = orch ? /(?:Runit\?|Trustitnow\?.*)\[Y\/n\]$/i.test(text.replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, '').replace(/\s+/g, '')) : approvalPrompt(text);
    const command = approval && (orch || approvalPrompt(text, true));
    if (command !== s.command) {
      s.command = command;
      desk.approval?.(s.id, command);
    }
    if (approval !== !!s.approval) { s.approval = approval; paintSessions(); }
  }, 100);
}
const sessionState = (s) => !s || s.exited ? '' : s.approval ? 'approval' : s.state === 'waiting' ? 'idle' : s.state || '';
if (desk) {
  desk.onData((id, d) => {
    const s = sessions.get(id); if (!s) return;
    updateCall(s, d);
    if (s.term) s.term.write(d);
    else { s.pending += d; checkApproval(s); }
  });
  desk.onExit((id) => {
    const s = sessions.get(id);
    const project = closing.get(id);
    closing.delete(id);
    if (s) {
      s.exited = true;
      closeSession(s, onScreen() === id);
    }
    if (project || (s && s.tool !== 'shell')) refreshProject(project || s.project);
  });
  addEventListener('pagehide', () => {
    const s = sessions.get(onScreen());
    if (s && !s.exited) sessionStorage.setItem('workspace-terminal', JSON.stringify({
      project: s.project, id: s.id, full: fullSessions,
    }));
    else sessionStorage.removeItem('workspace-terminal');
  });
  // ponytail: output between list() and its reply is dropped after a reload; tag chunks with offsets if it shows.
  desk.list().then((list) => {
    for (const s of list) {
      if (s.exited) continue;
      s.pending = s.buf;
      sessions.set(s.id, s);
      updateCall(s, s.buf, true);
      checkApproval(s);
    }
    pinAgents(list);
    const saved = JSON.parse(sessionStorage.getItem('workspace-terminal') || 'null');
    sessionStorage.removeItem('workspace-terminal');
    const s = sessions.get(saved?.id);
    if (s && !s.exited && s.project === saved.project && here() === s.project && !activeSession[s.project]) {
      activeSession[s.project] = s.id;
      fullSessions = saved.full;
      s.restoreFocus = true;
    }
    nameSessions(); paintSessions();
    if (here() && document.getElementById('sessions')?.hidden) mountSessions(here());
  });
  desk.onTool?.((id, tool, state) => {
    const s = sessions.get(id);
    if (!s || s.exited) return;
    if (s.tool !== 'shell') refreshProject(s.project);
    resetCall(s);
    clearTimeout(s.checking);
    Object.assign(s, { tool, state, checking: null, approval: false, command: false, onCall: false, bell: false });
    pinAgents([s]);
    nameSessions();
    checkApproval(s);
    paintSessions();
    if (here() === s.project) mountSessions(s.project, document.activeElement?.closest('.term'));
  });
  desk.onState((id, state) => {
    const s = sessions.get(id);
    if (!s) return;
    if (state === 'working' && s.state !== state) pinAgents([s]);
    s.state = state;
    paintSessions();
  });
  desk.onGoto((id) => { const s = sessions.get(id); if (!s) return; activeSession[s.project] = id; location.hash === '#/p/' + encodeURIComponent(s.project) ? mountSessions(s.project, true) : (location.hash = '#/p/' + encodeURIComponent(s.project)); });
  addEventListener('focus', () => { desk.seen(onScreen()); refreshT3(); });
}
// The session you're looking at (for notifications: no ping for what's on screen).
const onScreen = () => { const p = here(); return p && document.getElementById('sessions') && !document.getElementById('sessions').hidden ? activeSession[p] ?? null : null; };
const STATE = { approval: 'approval needed', working: 'working…', idle: 'idle', starting: 'starting' };
// State changes leave the terminal, cards and feed in place.
function paintSessions() {
  paintPinApprovals();
  document.querySelectorAll('.stab[data-id]').forEach((t) => {
    t.dataset.state = sessionState(sessions.get(+t.dataset.id));
    t.querySelector('[data-sid]').title = t.dataset.state === 'approval' ? 'Approval needed' : 'Double-click to rename';
  });
  (popouts.get('work')?.root || app).querySelectorAll('[data-agent]').forEach(el => {
    const s = sessions.get(+el.dataset.agent);
    el.textContent = s && !s.exited ? (s.name || s.tool) + ' · ' + (STATE[sessionState(s)] || 'starting') : 'Session ended';
  });
  const running = (popouts.get('overview')?.root || app).querySelector('#legacy-running');
  if (running) running.innerHTML = runningHtml(projectList);
  const hello = app.querySelector('.hello');
  if (hello) {
    app.querySelector('.running')?.remove();
    hello.insertAdjacentHTML('afterend', runningHtml(projectList));
  }
}
const liveSessions = () => [...sessions.values()].filter((s) => !s.exited && visibleProject(s.project));
// Tab names: yours (double-click a tab), else the tool's, numbered within the project: Claude, Claude 2, …
function nameSessions() {
  const n = {};
  for (const s of sessions.values()) {
    const k = s.project + '/' + s.tool; n[k] = (n[k] || 0) + 1;
    s.name = s.title || TOOL_NAMES[s.tool][0] + (n[k] > 1 ? ' ' + n[k] : '');
    const sent = s.name + '\n' + (s.title || ''); // tell the session keeper, so the agent can read its own name
    if (!s.exited && s.sent !== sent) { s.sent = sent; desk?.name?.(s.id, s.name, s.title || ''); }
  }
}

// Listening (the mic button): start with a tab's name, then say what it should do: "Claude 2, run the tests".
// Only that tab gets it, typed in and sent; speech that names no tab goes nowhere.
const HEARD_AS = { cloud: 'claude', claud: 'claude', clawed: 'claude', clod: 'claude', codec: 'codex', codecs: 'codex', kodex: 'codex',
  one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10' }; // what whisper writes for them
const spoken = (t) => [...t.matchAll(/\p{L}+|\p{N}+/gu)].map((m) => ({ w: HEARD_AS[m[0].toLowerCase()] || m[0].toLowerCase(), end: m.index + m[0].length }));
function addressed(text, list, project) { // → { to: the tabs named (longest name wins; one wanted), what: the rest, as said }
  const said = spoken(text);
  while (/^(hey|hi|ok|okay|yo)$/.test(said[0]?.w)) said.shift();
  let to = [], k = 0;
  for (const s of list) {
    const n = spoken(s.name).map((x) => x.w);
    if (!n.length || n.length < k || n.length >= said.length || n.some((w, i) => w !== said[i].w)) continue;
    if (n.length > k) (to = []), (k = n.length);
    to.push(s);
  }
  const here_ = to.filter((s) => s.project === project); // same name in several projects: the one on screen
  if (here_.length) to = here_;
  return { to, what: k ? text.slice(said[k - 1].end).replace(/^[\s\p{P}]+/u, '').trim() : '' };
}
const VOICE_CALL = { claude: ['/voice call', '/voice hangup'], codex: ['/voice', '/voice'] }; // the mic button types these into the tab: start, then end, the agent's own voice call
// Parse confirmations, never the echoed slash command. PTY chunks can split a status or its ANSI formatting.
function voiceStatus(s, data, replay = false) {
  if (!VOICE_CALL[s.tool] || s.exited) return;
  const text = ((s.voiceTail || '') + data).replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, '')
    .replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, '').replace(/\s+/g, '');
  const status = s.tool === 'claude'
    ? /(StartedacallwithClaude\.|Alreadyonacall\.|(?:Unm|M)utedthemicrophone\.)|Endedthecall\.|Notonacall\.|Callended(?:\.|after)|Voiceconnectionfailed\.|Nomicrophonefound\.|Voicecallsaren'tavailableyet\./gi
    : /(Voiceconversationstarted\.|Use\/voicemutetomuteor\/voicetostop\.)|Voiceconversation(?:ended|failed|stopped)|Voice(?:ended|stopped)because|Failedto(?:connect|start)voicemode|Startaconversationbeforeusingvoicemode|Voicemodeisunavailable/gi;
  let result, end = 0;
  for (const match of text.matchAll(status)) {
    result = !!match[1];
    end = match.index + match[0].length;
  }
  s.voiceTail = text.slice(Math.max(end, text.length - 96));
  if (result === false) s.lastMeter = null;
  // Codex's animated microphone meter can outlive the start message in bounded scrollback.
  if (s.tool === 'codex' && !replay && result === undefined && /[▁-▇]{5,}/.test(text.slice(-96)) && /[▁-▇]/.test(data)) {
    const now = Date.now();
    if (now - s.lastMeter < 1500) result = true;
    s.lastMeter = now;
  }
  return result;
}

function paintCall(s) {
  const button = document.querySelector(`.call-btn[data-call="${s.id}"]`);
  if (!button) return;
  button.disabled = !!s.callTimer;
  button.setAttribute('aria-pressed', String(!!s.onCall));
  button.setAttribute('aria-busy', String(button.disabled));
  const label = button.disabled ? 'Waiting for voice status' : s.onCall ? 'End the voice call' : 'Start a voice call';
  button.setAttribute('aria-label', label);
  button.title = label;
}

function updateCall(s, data, replay = false) {
  const active = voiceStatus(s, data, replay);
  if (active === undefined) return;
  if (active === !!s.onCall && !replay && !s.callTimer) return;
  if (active !== !!s.onCall || replay) {
    s.onCall = active;
    desk.call?.(s.id, active);
  }
  if (s.callTimer && !s.callEnter && (active !== s.callFrom || !active)) {
    clearTimeout(s.callTimer);
    s.callTimer = null;
  }
  paintCall(s);
}

function resetCall(s) {
  clearTimeout(s.callTimer);
  clearTimeout(s.callEnter);
  s.callTimer = s.callEnter = s.lastMeter = null;
  s.voiceTail = '';
  s.onCall = false;
}

function toggleCall(s) {
  if (s.exited || s.callTimer) return;
  if (s.tool === 'orchestrate') return desk.write(s.id, '--voice\r');
  s.callFrom = !!s.onCall;
  s.callTimer = setTimeout(() => {
    s.callTimer = null;
    paintCall(s);
    toast(`Couldn't confirm a voice change for ${s.name}. Check the terminal.`);
  }, 8000);
  paintCall(s);
  desk.write(s.id, VOICE_CALL[s.tool][s.onCall ? 1 : 0]);
  s.callEnter = setTimeout(() => { s.callEnter = null; desk.write(s.id, '\r'); }, 300);
  s.term?.focus();
}
const VOICE = false; // parked: the mic button is hidden and nothing listens; true brings it all back (code below and in desktop/main.js)
let listening = false;
function listen(on) {
  listening = on; localStorage.setItem('listen', on ? '1' : '');
  desk.listen(on); refreshSessions();
}
if (desk?.listen) {
  desk.onHeard((text) => {
    if (!listening) return; // still being transcribed when you switched it off
    nameSessions();
    const { to, what } = addressed(text, liveSessions().filter((s) => s.tool !== 'shell'), here()); // agents only: a stray "Shell, …" must never run
    if (to.length > 1) return toast(`More than one tab is called ${to[0].name}: open its project, or rename one.`);
    if (!to.length || !what) return;
    desk.write(to[0].id, what);
    setTimeout(() => desk.write(to[0].id, '\r'), 300); // apart, so Claude and Codex take it as Enter, not part of a paste
    toast(`${to[0].name} ← ${what}`);
  });
  desk.onVoiceError((why) => { listening = false; localStorage.setItem('listen', ''); toast(`Stopped listening: ${why}`); refreshSessions(); });
  if (VOICE && localStorage.getItem('listen')) (listening = true), desk.listen(true); // it stays on across reloads and restarts
  else desk.listen(false); // parked (or off): stop a listener still running in the app from before
}
app.addEventListener('click', runningClick);
function runningClick(e) {
  const close = e.target.closest('.running [data-kill]');
  if (close) return closeSession(sessions.get(+close.dataset.kill));
  const b = e.target.closest('.run-chip[data-go]');
  if (!b) return;
  const s = sessions.get(+b.dataset.go);
  if (s) { activeSession[s.project] = s.id; location.hash = '#/p/' + encodeURIComponent(s.project); }
}
function runningHtml(ps) {
  const live = liveSessions().filter(s => !workbench || (s.tool !== 'shell' && !fixedPin(s.project)));
  if (!live.length) return workbench ? `<p>${desk ? 'No active terminal agents.' : 'Agent sessions are available in the desktop app.'}</p>` : '';
  const order = { approval: 0, working: 1, starting: 2, idle: 3 };
  live.sort((a, b) => (order[sessionState(a)] ?? 3) - (order[sessionState(b)] ?? 3));
  return `<section class="running" aria-label="Running sessions">${live.map((s) => {
    const p = ps.find((x) => x.name === s.project) || { name: s.project }, [label, hh] = TOOL_NAMES[s.tool];
    const state = sessionState(s);
    const info = workbench
      ? `<b>${esc(s.name || label)}</b><small>${esc(pretty(s.project))}</small><em><i></i>${STATE[state] || 'starting'}</em>`
      : `${glyph(p)}<span><b>${esc(pretty(s.project))}</b><em><i></i>${label}${state ? ' · ' + STATE[state] : ''}</em></span>`;
    return `<span class="run-item"><button type="button" class="run-chip" data-go="${s.id}" data-state="${state}" style="--th:${hh}">${info}</button><button type="button" class="run-close" data-kill="${s.id}" aria-label="Close ${esc(s.name || label)} in ${esc(pretty(s.project))}" title="Close session">×</button></span>`;
  }).join('')}</section>`;
}
// Themes (drafts): UI tokens live in style.css under html.desktop[data-theme]; here, each one's terminal palette.
// Catppuccin Mocha is your Rex theme. Order: fg, cursor, cursorAccent, selection, then the 16 ANSI colours.
const THEMES = {
  catppuccin: ['Catppuccin Mocha', '#cdd6f4', '#f5e0dc', '#1e1e2e', '#585b70', '#45475a #f38ba8 #a6e3a1 #f9e2af #89b4fa #f5c2e7 #94e2d5 #bac2de #585b70 #f38ba8 #a6e3a1 #f9e2af #89b4fa #f5c2e7 #94e2d5 #a6adc8'],
  'tokyo-night': ['Tokyo Night Neon', '#e6e8f5', '#00e5ff', '#040406', '#2c2c44', '#1a1a24 #ff4d6d #39ff88 #ffd23f #5c9dff #c77dff #00e5ff #c8cbe0 #4a4a5e #ff7a8f #7dffb0 #ffe27a #8ab8ff #dba8ff #6ff0ff #ffffff'],
  cyberpunk: ['Cyberpunk', '#eaf2ff', '#fcee0a', '#090912', '#3a3a6e', '#1b1b33 #ff2a6d #00ff9f #fcee0a #05d9e8 #d300c5 #00f0ff #c1cbe6 #3a3a6e #ff5c8a #5cffbe #fff35c #5ce8f2 #ff4df0 #7df9ff #ffffff'],
};
const ANSI = ['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white', 'brightBlack', 'brightRed', 'brightGreen', 'brightYellow', 'brightBlue', 'brightMagenta', 'brightCyan', 'brightWhite'];
const termTheme = (name) => {
  const [, foreground, cursor, cursorAccent, selectionBackground, ansi] = workbench ? THEMES.catppuccin : THEMES[name] || THEMES.catppuccin;
  return { background: 'rgba(0,0,0,0)', foreground, cursor, cursorAccent, selectionBackground, selectionForeground: foreground, ...Object.fromEntries(ansi.split(' ').map((c, i) => [ANSI[i], c])) };
};
let theme = localStorage.getItem('workspace-theme') || 'tokyo-night';
function setTheme(name) {
  theme = THEMES[name] ? name : 'tokyo-night';
  document.documentElement.dataset.theme = workbench ? 'workbench' : theme;
  localStorage.setItem('workspace-theme', theme);
  for (const s of sessions.values()) if (s.term) s.term.options.theme = termTheme(theme);
}
setTheme(theme); // switch in the quick switcher (⌘K, type "theme"; desktop app)
// Your Rex terminal settings: JetBrainsMono Nerd Font Mono 18, steady block cursor; colours from the theme.
const REX_TERM = { fontFamily: '"JetBrainsMono Nerd Font Mono", "JetBrains Mono", Menlo, monospace', fontSize: 18, cursorStyle: 'block', cursorBlink: false };

// Your Rex keys for sessions: ⌘T new, ⌘W close, ⌘1–9 go to; Ctrl-S prefix: c new, h/l previous/next, 1–9, x or & close,
// Ctrl-S again sends Ctrl-S. ⌘T and Ctrl-S c start Claude, the session this app is for.
let prefix = false;
function sessionKey(e) {
  const m = location.hash.match(/^#\/p\/(.+)$/);
  if (!m) return false;
  const project = decodeURIComponent(m[1]), list = [...sessions.values()].filter((s) => s.project === project);
  const i = list.findIndex((s) => s.id === activeSession[project]);
  const go = (s) => { if (s) { activeSession[project] = s.id; mountSessions(project, true); } };
  const close = () => closeSession(list[i], true);
  if (prefix) {
    prefix = false;
    if (e.ctrlKey && e.key === 's') { if (list[i]) desk.write(list[i].id, '\x13'); }
    else if (e.key === 'c') newSession(project, 'claude');
    else if (/^[1-9]$/.test(e.key)) go(list[+e.key - 1]);
    else if (e.key === 'x' || e.key === '&') close();
    else if (e.key === 'z') toggleFull();
    else return false;
    return true;
  }
  if (e.ctrlKey && !e.metaKey && e.key === 's') return (prefix = true);
  if (fullSessions && e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey && ['H', 'L'].includes(e.key)
      && !e.target.closest?.('input, dialog, [contenteditable]')) {
    const live = list.filter(s => !s.exited);
    if (live.length < 2) return false;
    go(neighbor(live, list[i], e.key === 'L' ? 1 : -1));
    return true;
  }
  if (!e.metaKey || e.ctrlKey || e.altKey) return false;
  if (e.key.toLowerCase() === 'f' && e.shiftKey) { if (list.length) toggleFull(); }
  else if (e.key === 't') newSession(project, 'claude');
  else if (e.key === 'w') close();
  else if (/^[1-9]$/.test(e.key)) go(list[+e.key - 1]);
  else return false;
  return true;
}
// xterm asks before it handles a key: false means "not yours".
const appKey = (e) => {
  if (['Shift', 'Control', 'Meta', 'Alt'].includes(e.key)) return false;
  if (e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && e.key === 'r') {
    if (e.target.closest?.('.term') && sessions.get(activeSession[cur?.name])?.tool !== 'codex') return false;
    if (!e.repeat) refresh();
    return true;
  }
  if (leaderKey(e)) return true;
  if (e.metaKey && !e.ctrlKey && !e.altKey && (e.key === 'k' || e.key === 'p')) return palette(), true;
  if (prefix && (e.key === 'h' || e.key === 'l')) return (prefix = false), stepPin(e.key === 'l' ? 1 : -1), true;
  if (desk && sessionKey(e)) return true;
  if (prefix) return (prefix = false);
  if (e.ctrlKey && !e.metaKey && !e.altKey && e.key === 's') return (prefix = true); // Rex's prefix, on every page
  return false;
};
const rexKeys = (e) => !(e.type === 'keydown' && appKey(e) && (e.preventDefault(), true));
addEventListener('keydown', (e) => {
  if (e.target.closest?.('.term')) return; // the terminal's keys go through rexKeys; its Esc stays the agent's (interrupt, rewind)
  if (e.key === 'Escape' && fullSessions && !e.target.closest?.('input, textarea, dialog')) return toggleFull(false);
  if (appKey(e)) e.preventDefault();
});

// ---------- quick switcher: ⌘K or ⌘P, as in Rex ----------
let projectList = [];
async function palette() {
  if (document.querySelector('.palette')) return;
  if (!projectList.length) projectList = workbench ? teamProjects : (await cached('api/projects')).projects;
  const groups = Object.fromEntries(TABS);
  const all = [...(workbench ? [] : [{ name: '', label: 'Home', sub: 'all projects' }]), ...projectList.map((p) => {
    const running = [...sessions.values()].filter((s) => s.project === p.name && !s.exited).length;
    return { p, name: p.name, label: pretty(p.name), sub: running ? `▶ ${running} running` : groups[p.group] || '' };
  }), ...(desk && here() ? Object.entries(TOOL_NAMES).map(([t, [l]]) => ({ tool: t, name: 'new session ' + l, label: `New ${l} session`, sub: pretty(here()) })) : []),
  ...(desk && !workbench ? Object.entries(THEMES).map(([k, [label]]) => ({ theme: k, name: 'theme ' + label, label: `Theme: ${label}`, sub: k === theme ? 'current' : '' })) : [])];
  if (workbench) all.push({name:'workspace', label:'Workspace', sub:'Pinned'});
  if (workbench) all.unshift(...Object.keys(teamPages).map(key => ({name:key, label:teamPages[key][0], sub:'Workbench', route:teamLink(key)})));
  const dlg = document.createElement('dialog');
  dlg.className = 'palette';
  dlg.innerHTML = `<input type="text" placeholder="Go to project…" aria-label="Go to project" spellcheck="false" autocomplete="off">
    <ul role="listbox"></ul><div class="hint"><span><kbd>↑</kbd> <kbd>↓</kbd> move</span><span><kbd>↵</kbd> open</span><span><kbd>esc</kbd> close</span></div>`;
  if (workbench) dlg.querySelector('input').placeholder = 'Find a page or project…';
  document.body.append(dlg);
  const input = dlg.querySelector('input'), ul = dlg.querySelector('ul');
  let items = all, sel = 0;
  const render = () => {
    ul.innerHTML = items.map((it, i) => `<li role="option" data-i="${i}" aria-selected="${i === sel}">${it.p ? glyph(it.p) : `<span class="glyph">${it.theme ? '◐' : it.tool ? '▶' : '⌂'}</span>`}${esc(it.label)}<span>${esc(it.sub)}</span></li>`).join('')
      || '<li class="none">No project matches</li>';
    ul.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  };
  const go = (it) => { dlg.close(); if (it?.route) desk.navigateWorkbench(it.name); else if (it?.tool) newSession(here(), it.tool); else if (it?.theme) setTheme(it.theme); else if (it) location.hash = it.name ? '#/p/' + encodeURIComponent(it.name) : '#/'; };
  input.addEventListener('input', () => { const q = input.value.toLowerCase().replace(/\s+/g, ''); items = all.filter((it) => (it.label + it.name).toLowerCase().replace(/\s+/g, '').includes(q)); sel = 0; render(); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % Math.max(items.length, 1); render(); }
    else if (e.key === 'Enter') { e.preventDefault(); go(items[sel]); }
  });
  ul.addEventListener('click', (e) => { const li = e.target.closest('[data-i]'); if (li) go(items[+li.dataset.i]); });
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); }); // click outside
  dlg.addEventListener('close', () => dlg.remove());
  render();
  dlg.showModal();
}

const refreshSessions = () => { const m = location.hash.match(/^#\/p\/(.+)$/); if (m) mountSessions(decodeURIComponent(m[1])); };

function closeSession(s, focus) {
  if (!s) return;
  if (!s.exited && s.tool !== 'shell') closing.set(s.id, s.project);
  resetCall(s);
  if (!s.exited) desk.kill(s.id);
  s.term?.dispose();
  sessions.delete(s.id);
  paintSessions();
  if (here() !== s.project) return;
  if (fullSessions && !liveSessions().some(other => other.project === s.project)) return toggleFull(false);
  mountSessions(s.project, focus);
}

async function newSession(project, tool, opts) {
  try {
    const s = await desk.spawn(project, tool, opts);
    sessions.set(s.id, { ...s, pending: '' });
    pinAgents([s]);
    activeSession[project] = s.id;
    if (here() === project) mountSessions(project, true);
    else paintSessions();
  } catch (e) { toast(`Couldn't start it: ${e.message}`); }
}

function openProjects() {
  const live = new Set(liveSessions().map(s => s.project));
  return [...new Set([...visiblePins().filter(n => live.has(n)), ...live])];
}
function neighbor(items, current, direction) {
  const i = items.indexOf(current);
  if (i < 0) return items.at(direction > 0 ? 0 : -1);
  return items[(i + direction + items.length) % items.length];
}
function switchProject(name) {
  if (!name) return;
  const active = sessions.get(activeSession[name]);
  if (!active || active.exited) activeSession[name] = liveSessions().find(s => s.project === name)?.id;
  location.hash = '#/p/' + encodeURIComponent(name);
  mountSessions(name, true);
}

async function mountSessions(project, focus) {
  const box = document.getElementById('sessions');
  if (!box) return;
  const list = [...sessions.values()].filter((s) => s.project === project);
  box.classList.toggle('full', fullSessions);
  document.documentElement.classList.toggle('sess-full', fullSessions);
  box.hidden = !list.length && !fullSessions;
  if (box.hidden) return desk.seen(null);
  let cur = sessions.get(activeSession[project]);
  if (list.length && (!cur || cur.project !== project)) cur = list[list.length - 1], activeSession[project] = cur.id;
  if (!list.length) cur = null;
  if (document.hasFocus()) desk.seen(cur?.id ?? null);
  nameSessions();
  const all = cache.get('api/projects')?.projects || [], with_ = (n) => liveSessions().filter((s) => s.project === n).length;
  const g = (n) => glyph(all.find((x) => x.name === n) || { name: n });
  const projects = fullSessions ? `<nav class="session-projects" aria-label="Projects with open sessions">${openProjects().map(n =>
    `<button type="button" data-proj="${esc(n)}" aria-current="${n === project}" style="--h:${hue(n)}" title="${esc(pretty(n))} · Ctrl-S then H / L">${g(n)}<b>${esc(pretty(n))}</b><em>${with_(n)}</em></button>`).join('')}</nav>` : '';
  box.innerHTML = `${projects}<div class="ph">${fullSessions && with_(project) ? '' : `<h2>${fullSessions ? esc(pretty(project)) : 'Sessions'}</h2>`}<div class="stabs" role="tablist">${list.map((s) => {
    const hh = TOOL_NAMES[s.tool][1];
    return `<span class="stab ${s === cur ? 'on' : ''} ${s.exited ? 'done' : ''}" data-id="${s.id}" data-state="${sessionState(s)}" style="--th:${hh}"><button type="button" role="tab" data-sid="${s.id}" title="${s.approval ? 'Approval needed' : 'Double-click to rename'}"><i></i>${esc(s.name)}${s.bell ? icon('bell') : ''}</button><button type="button" class="x" data-kill="${s.id}" title="Close session" aria-label="Close session">×</button></span>`;
  }).join('')}<button type="button" class="stab-add" title="New shell here" aria-label="New shell">+</button></div>${cur && !cur.exited && cur.tool === 'orchestrate' ? `<button type="button" class="mic-btn call-btn" title="Speak one prompt (--voice)" aria-label="Speak one prompt">${icon('mic')}</button>` : cur && !cur.exited && VOICE_CALL[cur.tool] ? `<button type="button" class="mic-btn call-btn" data-call="${cur.id}">${icon('mic')}</button>` : ''}${VOICE && desk.listen ? `<button type="button" class="mic-btn listen-btn" aria-pressed="${listening}" title="${listening ? 'Listening: start with a tab\'s name (&quot;Claude 2, run the tests&quot;). Click to stop' : 'Listen: say a tab\'s name, then what it should do'}">${icon('mic')}</button>` : ''}${cur && cur.tool !== 'shell' && !cur.exited ? `<button type="button" class="bell-btn" aria-pressed="${!!cur.bell}" title="${cur.bell ? 'Phone notifications on for this session: click to turn off' : 'Notify my phone for command approvals'}">${icon('bell')}</button>` : ''}<button type="button" class="full-btn" title="${fullSessions ? 'Exit full screen (Ctrl-S z, ⌘⇧F, or Esc outside the terminal)' : 'Full screen (Ctrl-S z)'}" aria-pressed="${fullSessions}">${icon(fullSessions ? 'shrink' : 'expand')}</button></div><div class="term-slot"></div>`;
  box.querySelector('.full-btn').addEventListener('click', () => toggleFull());
  box.querySelector('.listen-btn')?.addEventListener('click', () => listen(!listening));
  if (cur && VOICE_CALL[cur.tool]) paintCall(cur);
  box.querySelector('.call-btn')?.addEventListener('click', () => toggleCall(cur));
  box.querySelector('.stab-add').addEventListener('click', () => newSession(project, 'shell'));
  box.querySelector('.bell-btn')?.addEventListener('click', async () => {
    const s = cur, on = !s.bell, r = await desk.bell(s.id, on, `${pretty(project)} · ${s.name}`).catch(() => null);
    if (r?.bell === undefined) return toast('Could not update phone notifications.');
    s.bell = r.bell; toast(on ? `Phone alerts for command approvals in ${pretty(project)} · ${s.name}.` : 'Phone notifications off for this session.');
    mountSessions(project, true);
  });
  box.querySelectorAll('[data-proj]').forEach(b => b.addEventListener('click', () => switchProject(b.dataset.proj)));
  box.querySelector('[data-proj][aria-current="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  if (!cur) {
    box.querySelector('.term-slot').innerHTML = `<div class="sess-empty"><p>No sessions in ${esc(pretty(project))} yet.</p><div class="launch">${Object.entries(TOOL_NAMES).map(([t, [l, hh]]) =>
      `<button type="button" data-start="${t}" style="--th:${hh}"><i></i>${l}</button>`).join('')}</div></div>`;
    box.querySelectorAll('[data-start]').forEach((b) => b.addEventListener('click', () => newSession(project, b.dataset.start)));
    return;
  }
  box.querySelectorAll('[data-sid]').forEach((b) => b.addEventListener('click', (e) => {
    const s = sessions.get(+b.dataset.sid);
    if (e.detail === 2) return renameSession(b, s, project); // double-click: type a name; empty puts the default back
    if (activeSession[project] !== s.id) { activeSession[project] = s.id; mountSessions(project, true); }
  }));
  box.querySelectorAll('[data-kill]').forEach((b) => b.addEventListener('click', () => {
    closeSession(sessions.get(+b.dataset.kill));
  }));
  const slot = box.querySelector('.term-slot');
  if (!cur.term) await xterm;
  if (!slot.isConnected) return; // another tab won while xterm loaded
  if (!cur.term) {
    cur.el = document.createElement('div'); cur.el.className = 'term';
    cur.term = new Terminal({ ...REX_TERM, theme: termTheme(theme), scrollback: 5000, allowTransparency: true, allowProposedApi: true });
    // Unicode 11 widths, as Claude Code and Codex count them: with xterm's older table, symbols like ⏵ took the wrong
    // width, so status lines drifted, dropping letters and leaving stray ones behind.
    cur.term.loadAddon(new Unicode11Addon.Unicode11Addon()); cur.term.unicode.activeVersion = '11';
    cur.term.attachCustomKeyEventHandler(rexKeys);
    cur.term.onSelectionChange(() => { const t = cur.term.getSelection(); if (t) navigator.clipboard.writeText(t).catch(() => {}); }); // copy on select, as in Rex
    cur.fit = new FitAddon.FitAddon(); cur.term.loadAddon(cur.fit);
    const id = cur.id;
    cur.term.onData((d) => desk.write(id, d));
    cur.term.onResize(({ cols, rows }) => desk.resize(id, cols, rows));
    slot.append(cur.el); cur.term.open(cur.el);
    cur.term.onWriteParsed(() => checkApproval(cur));
    cur.term.write(cur.pending); cur.pending = '';
  } else slot.append(cur.el);
  const fit = () => { if (cur.el.isConnected) cur.fit.fit(); };
  fit(); new ResizeObserver(fit).observe(slot);
  if (focus || cur.restoreFocus) cur.term.focus();
  cur.restoreFocus = false;
}

function renameSession(b, s, project) {
  const input = document.createElement('input');
  input.className = 'stab-name'; input.value = s.name; input.size = Math.max(s.name.length, 6); input.setAttribute('aria-label', 'Session name');
  b.replaceWith(input); input.focus(); input.select();
  let done = false;
  const end = (save) => { if (done) return; done = true; if (save) s.title = input.value.trim().slice(0, 40); mountSessions(project, true); };
  input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') end(true); else if (e.key === 'Escape') end(false); });
  input.addEventListener('input', () => { input.size = Math.max(input.value.length, 6); });
  input.addEventListener('blur', () => end(true));
}

// Commit and push: Claude reads the changes and says what they do in plain words, writes the message; you confirm.
async function commitDialog(name) {
  const dlg = document.createElement('dialog');
  dlg.className = 'commit-dlg';
  dlg.innerHTML = `<h3>Commit &amp; push · ${esc(pretty(name))}</h3><div class="body"><p class="reading"><span class="spin"></span>Reading your changes…</p></div>`;
  document.body.append(dlg);
  dlg.addEventListener('close', () => dlg.remove());
  dlg.addEventListener('click', (e) => { if (e.target === dlg && !dlg.dataset.busy) dlg.close(); });
  dlg.showModal();
  const post = async (path, body) => {
    const r = await fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return r.json().catch(() => ({ error: `HTTP ${r.status}` }));
  };
  const c = await post('api/changes', { project: name });
  const body = dlg.querySelector('.body');
  if (c.error || !c.files?.length) { body.innerHTML = `<p>${esc(c.error || 'Nothing to commit.')}</p><div class="actions"><button type="button" class="ghost">Close</button></div>`; body.querySelector('button').onclick = () => dlg.close(); return; }
  body.innerHTML = `<p class="summary">${esc(c.summary)}</p>
    <label>Message<input name="msg" value="${esc(c.message)}" spellcheck="true" autocomplete="off"></label>
    <details><summary>${c.files.length} file${c.files.length > 1 ? 's' : ''}</summary><ul>${c.files.map((f) => `<li><em class="${f.status}">${f.status}</em><code>${esc(f.path)}</code></li>`).join('')}</ul></details>
    ${c.held.length ? `<p class="held">${icon('lock')}Left out: ${c.held.map((h) => `<code>${esc(h.path)}</code> (${esc(h.why)})`).join(', ')}</p>` : ''}
    <p class="err" role="alert"></p>
    <div class="actions"><button type="button" class="ghost">Cancel</button><button type="button" class="go">${icon('upload')}Commit &amp; push</button></div>`;
  const input = body.querySelector('input'), go = body.querySelector('.go'), err = body.querySelector('.err');
  body.querySelector('.ghost').onclick = () => dlg.close();
  input.focus(); input.select();
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') go.click(); });
  go.onclick = async () => {
    go.disabled = input.disabled = true; dlg.dataset.busy = '1'; err.textContent = '';
    const r = await post('api/commit', { project: name, message: input.value });
    delete dlg.dataset.busy;
    if (r.error) { err.textContent = r.error; go.disabled = input.disabled = false; return; }
    dlg.close();
    toast(r.pushed ? `Committed ${r.sha} and pushed to ${r.branch}` : `Committed ${r.sha}. ${r.note || ''}`);
    cache.delete('api/project/' + encodeURIComponent(name)); cache.delete('api/projects');
    project(name);
  };
}

// New project in the open tab: the button turns into a name field; Enter creates the folder, Esc cancels.
function newProject(btn) {
  const group = filter, form = document.createElement('form');
  form.className = 'new-form';
  form.innerHTML = `<input name="n" placeholder="folder-name" aria-label="New project folder name" spellcheck="false" autocomplete="off"><span class="err" role="alert"></span>`;
  btn.replaceWith(form);
  const input = form.n, err = form.querySelector('.err');
  input.focus();
  const cancel = () => home(false, true);
  input.addEventListener('keydown', (e) => { if (e.key === 'Escape') cancel(); });
  input.addEventListener('blur', () => { if (!input.value.trim() && !input.disabled) cancel(); });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    input.disabled = true;
    try {
      const r = await fetch(base + 'api/new', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: input.value.trim(), group }) });
      const res = await r.json().catch(() => ({ error: `HTTP ${r.status}` }));
      if (res.error) throw new Error(res.error);
      if (res.warning) toast(res.warning);
      cache.set('api/projects', await api('api/projects', true));
      location.hash = '#/p/' + encodeURIComponent(res.name);
    } catch (x) { err.textContent = x.message; input.disabled = false; input.focus(); }
  });
}

// ---------- pinned tabs: projects pinned to the top bar, like Rex's tabs (Ctrl-S h / l) ----------
let pins = JSON.parse(localStorage.getItem('workspace-pins') || '[]');
const here = () => { const m = location.hash.match(/^#\/p\/(.+)$/); return m ? decodeURIComponent(m[1]) : ''; };
const pinButton = (name) => fixedPin(name) ? '' : `<button type="button" class="pin-btn" data-pin="${esc(name)}" aria-pressed="${pins.includes(name)}" title="${pins.includes(name) ? 'Unpin' : 'Pin to the top bar'}" aria-label="${pins.includes(name) ? 'Unpin' : 'Pin'} ${esc(pretty(name))}">${icon('pin')}</button>`;
function pinAgents(list) {
  const next = new Set(pins);
  for (const s of list) if (!s.exited && s.tool !== 'shell') next.add(s.project);
  if (next.size > pins.length) setPins([...next]);
}
function setPins(next) {
  pins = next; localStorage.setItem('workspace-pins', JSON.stringify(pins));
  renderPins();
  for (const container of [document, popouts.get('overview')?.root]) container?.querySelectorAll('.pin-btn').forEach((b) => { const on = pins.includes(b.dataset.pin); b.setAttribute('aria-pressed', on); b.title = on ? 'Unpin' : 'Pin to the top bar'; b.setAttribute('aria-label', (on ? 'Unpin ' : 'Pin ') + pretty(b.dataset.pin)); });
  if (!workbench && here()) crumbs.innerHTML = pins.includes(here()) ? '' : `<span>/</span><b>${esc(pretty(here()))}</b>${pinButton(here())}`;
}
const visiblePins = () => workbench ? ['workspace', ...pins.filter(n => !fixedPin(n) && visibleProject(n))] : pins;
function renderPins() {
  pinsNav.innerHTML = visiblePins().map((n) => `<span class="pin${n === here() ? ' on' : ''}" data-project="${esc(n)}" style="--h:${hue(n)}">
    <a ${fixedPin(n) ? 'draggable="false"' : ''} href="#/p/${encodeURIComponent(n)}" ${n === here() ? 'aria-current="page"' : ''}><i></i>${esc(pretty(n))}</a>
    ${fixedPin(n) ? '' : `<button type="button" class="unpin" data-unpin="${esc(n)}" aria-label="Unpin ${esc(pretty(n))}" title="Unpin">×</button>`}</span>`).join('');
  paintPinApprovals();
}
function paintPinApprovals() {
  const pending = new Set();
  for (const s of sessions.values()) if (sessionState(s) === 'approval') pending.add(s.project);
  pinsNav.querySelectorAll('.pin').forEach((pin) => {
    const project = pin.dataset.project;
    const approval = pending.has(project);
    pin.classList.toggle('approval', approval);
    pin.querySelector('a').title = (approval ? 'Approval needed · ' : '') + (fixedPin(project) ? 'Always pinned in Workbench' : 'Drag or use Option + ← / → to reorder');
  });
}
function movePin(from, to) {
  const visible = [...visiblePins()];
  if (fixedPin(visible[from]) || fixedPin(visible[to]) || from < 0 || to < 0 || to >= visible.length || from === to) return;
  visible.splice(to, 0, visible.splice(from, 1)[0]);
  let i = workbench ? 1 : 0;
  setPins(pins.map(name => visibleProject(name) && !fixedPin(name) ? visible[i++] : name));
  pinsNav.children[to].querySelector('a').focus();
}
const pinIndex = (el) => visiblePins().indexOf(el?.closest('.pin')?.dataset.project);
let draggedPin;
function clearDrag() {
  draggedPin = null;
  pinsNav.querySelector('.drop-left, .drop-right')?.classList.remove('drop-left', 'drop-right');
}
pinsNav.addEventListener('dragstart', (e) => {
  draggedPin = e.target.closest('.pin')?.dataset.project;
  if (fixedPin(draggedPin)) { e.preventDefault(); return clearDrag(); }
  if (!draggedPin) return;
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', draggedPin);
});
pinsNav.addEventListener('dragover', (e) => {
  if (!draggedPin) return;
  e.preventDefault();
  const target = e.target.closest('.pin');
  if (!target) return;
  pinsNav.querySelector('.drop-left, .drop-right')?.classList.remove('drop-left', 'drop-right');
  const to = pinIndex(target);
  const from = visiblePins().indexOf(draggedPin);
  if (from !== to) target.classList.add(from < to ? 'drop-right' : 'drop-left');
});
pinsNav.addEventListener('drop', (e) => {
  if (!draggedPin) return;
  e.preventDefault();
  const target = e.target.closest('.pin') || pinsNav.querySelector('.drop-left, .drop-right');
  if (target) movePin(visiblePins().indexOf(draggedPin), pinIndex(target));
  clearDrag();
});
pinsNav.addEventListener('dragend', clearDrag);
pinsNav.addEventListener('keydown', (e) => {
  if (!e.altKey || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
  e.preventDefault();
  const from = pinIndex(e.target);
  movePin(from, from + (e.key === 'ArrowLeft' ? -1 : 1));
});
// home, then the pins in order; wraps around like Rex's tabs
function stepPin(d) {
  if (fullSessions && here()) return switchProject(neighbor(openProjects(), here(), d));
  const ring = ['', ...visiblePins()], i = Math.max(0, ring.indexOf(here()));
  const n = ring[(i + d + ring.length) % ring.length];
  location.hash = n ? '#/p/' + encodeURIComponent(n) : '#/';
}
addEventListener('click', pinClick, true);
function pinClick(e) {
  const site = e.target.closest('.site-btn');
  if (site) { e.preventDefault(); e.stopPropagation(); window.open(site.dataset.site, '_blank', 'noopener'); return; } // a resource's website, straight from its card
  const pin = e.target.closest('.pin-btn'), un = e.target.closest('.unpin');
  if (!pin && !un) return;
  e.preventDefault(); e.stopPropagation(); // the pin sits inside a card link
  const n = pin ? pin.dataset.pin : un.dataset.unpin;
  setPins(pins.includes(n) ? pins.filter((x) => x !== n) : [...pins, n]);
}

// Space-led sequences, as in Neovim: Space b d closes the pinned tab you're on (like :bd), outside text fields and terminals.
const LEADER = { ' bd': closePin };
let leader = '', leaderTimer;
function leaderKey(e) {
  if (e.metaKey || e.ctrlKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(e.target?.tagName || '') || e.target?.isContentEditable) return (leader = ''), false;
  const seq = leader + e.key;
  clearTimeout(leaderTimer);
  if (LEADER[seq]) return (leader = ''), LEADER[seq](), true;
  if (Object.keys(LEADER).some((k) => k.startsWith(seq))) { leader = seq; leaderTimer = setTimeout(() => (leader = ''), 1500); return true; }
  return (leader = ''), false;
}
function closePin() {
  const n = here();
  if (fixedPin(n) || !pins.includes(n)) return;
  const visible = visiblePins(), index = visible.indexOf(n);
  const next = visible[index - 1] ?? visible[index + 1] ?? ''; // the tab to its left, like Neovim's next buffer
  setPins(pins.filter((x) => x !== n));
  location.hash = next ? '#/p/' + encodeURIComponent(next) : '#/';
}

// ---------- commit ----------
// A unified diff → files of hunks of lines, each line with its old and new number.
function parseDiff(patch) {
  return patch.split(/^diff --git /m).slice(1).map((chunk) => {
    const lines = chunk.split('\n'), head = lines[0], f = { hunks: [], add: 0, del: 0, status: 'M' };
    const [, a, b] = head.match(/^a\/(.*) b\/(.*)$/) || [, head, head];
    f.old = a; f.path = b;
    let i = 1, hunk = null, o = 0, n = 0;
    for (; i < lines.length && !lines[i].startsWith('@@'); i++) {
      const l = lines[i];
      if (l.startsWith('new file')) f.status = 'A';
      else if (l.startsWith('deleted file')) f.status = 'D';
      else if (l.startsWith('rename from ')) { f.old = l.slice(12); f.status = 'R'; }
      else if (l.startsWith('rename to ')) f.path = l.slice(10);
      else if (l.startsWith('Binary files')) f.binary = true;
      else if (l.startsWith('--- a/')) f.old = l.slice(6);
      else if (l.startsWith('+++ b/')) f.path = l.slice(6);
    }
    for (; i < lines.length; i++) {
      const l = lines[i], m = l.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@(.*)/);
      if (m) { o = +m[1]; n = +m[2]; f.hunks.push(hunk = { head: l, rows: [] }); continue; }
      if (!hunk || (l === '' && i === lines.length - 1)) continue;
      const t = l[0], text = l.slice(1);
      if (t === '+') { hunk.rows.push(['add', '', n++, text]); f.add++; }
      else if (t === '-') { hunk.rows.push(['del', o++, '', text]); f.del++; }
      else if (t === '\\') hunk.rows.push(['note', '', '', l]);
      else hunk.rows.push(['ctx', o++, n++, text]);
    }
    return f;
  });
}

const BIG = 400; // changed lines past which a file starts folded, as GitHub does
const LOCKS = /(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|Cargo\.lock|poetry\.lock|uv\.lock|Gemfile\.lock|go\.sum)$/;
async function commitPage(name, sha) {
  const hash = location.hash;
  const c = await cached(`api/commit/${encodeURIComponent(name)}/${sha}`);
  if (hash !== location.hash) return;
  if (app.querySelector(`.commit-page[data-sha="${c.sha}"]`)) return; // a commit never changes: keep its folds and place
  document.documentElement.style.setProperty('--h', hue(name));
  crumbs.innerHTML = `<span>/</span><a href="#/p/${encodeURIComponent(name)}">${esc(pretty(name))}</a><span>/</span><b class="mono">${esc(c.sha.slice(0, 7))}</b>`;
  renderPins();
  document.title = `${c.subject} · ${pretty(name)}`;
  const files = parseDiff(c.patch), add = files.reduce((t, f) => t + f.add, 0), del = files.reduce((t, f) => t + f.del, 0);
  const bar = (a, d) => { const t = a + d || 1, g = Math.round(5 * a / t), r = a + d ? Math.round(5 * d / t) : 0;
    return `<span class="dbar">${'<i class="a"></i>'.repeat(g)}${'<i class="d"></i>'.repeat(r)}${'<i></i>'.repeat(Math.max(0, 5 - g - r))}</span>`; };
  const STAT = { A: ['added', 'ok'], D: ['deleted', 'bad'], R: ['renamed', 'info'], M: ['modified', 'warn'] };
  const when = new Date(c.at);
  const fileHtml = (f, i) => {
    const big = f.add + f.del > BIG || LOCKS.test(f.path);
    const rows = f.hunks.map((h) => `<tr class="hunk"><td colspan="3">${esc(h.head)}</td></tr>`
      + h.rows.map(([t, o, n, text]) => `<tr class="${t}"><td class="ln">${o}</td><td class="ln">${n}</td><td class="code">${t === 'note' ? esc(text) : `<span class="sign">${t === 'add' ? '+' : t === 'del' ? '−' : ' '}</span>${esc(text)}`}</td></tr>`).join('')).join('');
    return `<details class="dfile" id="f${i}"${big ? '' : ' open'}>
      <summary><span class="pill ${STAT[f.status][1]}" title="${STAT[f.status][0]}">${f.status}</span>
        <span class="path">${f.status === 'R' ? `${esc(f.old)} → ` : ''}${esc(f.path)}</span>
        <span class="dstat"><b class="a">+${f.add}</b><b class="d">−${f.del}</b>${bar(f.add, f.del)}</span>
        <button type="button" class="copy" data-copy="${esc(f.path)}" title="Copy the path">copy path</button></summary>
      ${f.binary ? '<div class="dnote">Binary file, not shown</div>' : !f.hunks.length ? `<div class="dnote">${f.status === 'R' ? 'Renamed, no changes inside' : 'No changes to show (mode change or empty file)'}</div>`
        : `<div class="dscroll"><table class="diff">${rows}</table></div>`}
    </details>`;
  };
  showRepository(`<div class="fade-in commit-page" data-sha="${c.sha}" style="--h:${hue(name)}">
    <header class="c-hero">
      <a class="back" href="#/p/${encodeURIComponent(name)}">← ${esc(pretty(name))}</a>
      <h1>${esc(c.subject)}</h1>
      ${c.body ? `<pre class="c-body">${esc(c.body)}</pre>` : ''}
      <div class="chips">
        <span class="pill">${esc(c.author)}${c.committer && c.committer !== c.author ? ` · committed by ${esc(c.committer)}` : ''}</span>
        <span class="pill" title="${esc(when.toString())}">${when.toLocaleString('en', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })} · ${rel(c.at)}</span>
        <button type="button" class="pill mono copy" data-copy="${esc(c.sha)}" title="Copy the full sha">${esc(c.sha.slice(0, 12))} ⧉</button>
        ${c.parents.length ? `<span class="pill">${c.parents.length > 1 ? 'merge of ' : 'parent '}${c.parents.map((x) => `<a class="mono" href="#/c/${encodeURIComponent(name)}/${x}">${x.slice(0, 7)}</a>`).join(' + ')}</span>` : '<span class="pill">first commit</span>'}
        ${c.branches.map((b) => `<span class="pill acc">⎇ ${esc(b)}</span>`).join('')}
        ${c.tags.map((t) => `<span class="pill info">${esc(t)}</span>`).join('')}
        <span class="pill ${c.pushed ? 'ok' : 'warn'}">${c.pushed ? 'pushed' : 'not pushed'}</span>
        ${c.repo && c.pushed ? `<a class="pill acc" href="https://github.com/${esc(c.repo)}/commit/${c.sha}" target="_blank" rel="noopener">↗ GitHub</a>` : ''}
      </div>
    </header>
    <section class="panel">
      <div class="ph"><h2>${files.length} file${files.length === 1 ? '' : 's'} changed</h2><span class="count"><b class="a">+${add}</b> <b class="d">−${del}</b></span>
        <span class="right"><button type="button" class="pill" data-fold="1">Expand all</button> <button type="button" class="pill" data-fold="0">Collapse all</button></span></div>
      <ul class="list dtoc">${files.map((f, i) => `<li><span class="pill ${STAT[f.status][1]}">${f.status}</span><a class="grow mono" href="#f${i}" data-jump="${i}">${esc(f.path)}</a><span class="dstat"><b class="a">+${f.add}</b><b class="d">−${f.del}</b>${bar(f.add, f.del)}</span></li>`).join('')}</ul>
      ${c.cut ? '<div class="dnote">This diff is very large: the end of it is cut off here. GitHub has the rest.</div>' : ''}
    </section>
    ${files.map(fileHtml).join('')}
  </div>`);
  app.querySelectorAll('[data-fold]').forEach((b) => b.addEventListener('click', () => app.querySelectorAll('.dfile').forEach((d) => d.open = b.dataset.fold === '1')));
  app.querySelectorAll('[data-jump]').forEach((a) => a.addEventListener('click', (e) => { // in-page jump: the hash is the route
    e.preventDefault(); const d = document.getElementById('f' + a.dataset.jump); d.open = true; d.scrollIntoView({ behavior: 'smooth', block: 'start' }); }));
  app.querySelectorAll('.copy').forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); navigator.clipboard.writeText(b.dataset.copy); toast('Copied ' + b.dataset.copy); }));
}

// ---------- router ----------
async function route(keepScroll) {
  const m = location.hash.match(/^#\/p\/(.+)$/), cm = location.hash.match(/^#\/c\/([^/]+)\/([0-9a-f]{4,40})$/);
  const hash = location.hash, y = scrollY;
  if (!keepScroll) {
    expanded.clear();
    desk?.seen?.(null);
  }
  try {
    if (workbench) {
      await discoverTeam();
      if (!workbench || hash !== location.hash) return;
    }
    if (workbench && (cm || m)) {
      const name = decodeURIComponent((cm || m)[1]);
      if (!visibleProject(name)) {
        if (desk?.onWorkbenchPage) { location.hash = '#/'; return; }
        selectWorkspace('personal');
      }
    }
    const dashboard = workbench && !cm && !m;
    if (dashboard) {
      if (keepScroll && app.querySelector('textarea, input:focus, .pipe-run[open], .diagram-canvas')) return;
      teamDashboard();
    }
    else if (cm) await commitPage(decodeURIComponent(cm[1]), cm[2]);
    else if (m) {
      await project(decodeURIComponent(m[1]));
      if (!workbench && cache.has('api/projects')) warmAll(cache.get('api/projects'));
    }
    else { document.documentElement.style.removeProperty('--h'); await home(); }
  } catch (e) {
    if (hash !== location.hash) return;
    showRepository(`<div class="empty">Couldn't read that: ${esc(e.message)}. ${owner ? ' Is <code>python3 serve.py</code> still running?' : ''}</div>`);
  }
  if (hash !== location.hash) return;
  if (keepScroll) scrollTo(0, y); else scrollTo(0, 0);
  window.bootDone?.(); // the first page is in: the loading screen goes
}
addEventListener('hashchange', () => route(false));
// Refresh asks the server for new data, not its cached copy.
const refresh = async () => {
  if (!workbench || !onHome()) return refreshProject(here());
  if (app.querySelector('.task-dialog[open]')) return;
  const hash = location.hash;
  try {
    await discoverTeam();
    if (workbench && hash === location.hash) teamDashboard(true);
  } catch { toast('Couldn’t load Workbench repositories. Restart Workspace to load the updated server.'); }
};
document.getElementById('team-search').addEventListener('click', palette);
async function refreshProject(name) {
  const path = name ? 'api/project/' + encodeURIComponent(name) : 'api/projects';
  try {
    const data = await api(path, true);
    cache.set(path, data);
    if (name !== here()) return;
    if (!name) return onHome() ? home(false) : route(true);
    cur = data;
    return project(name, true);
  } catch (e) { toast(`Couldn't refresh: ${e.message}`); }
};
document.getElementById('refresh').addEventListener('click', refresh);
addEventListener('keydown', (e) => { if (e.key === 'r' && !e.metaKey && !e.ctrlKey && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) refresh(); });
addEventListener('focus', () => { if (Date.now() - lastFetch > 30000) route(true); });
ready.then(() => route(false));
