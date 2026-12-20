#!/usr/bin/env python3
"""Workspace: a live, local dashboard of every project next to this folder.

    python3 serve.py            # → http://localhost:4747

Reads git, the orchestrator's .orchestrate/ runs, STATUS/README files and `gh` (PRs, CI).
Reads Claude Code and Codex transcripts for each project's agent runs (shown only to the owner, never exported).
Binds to 127.0.0.1, rejects foreign Host headers, and only answers its own page's Origin and the public snapshot's (PAGES).

    python3 serve.py --export DIR    # read-only snapshot of the public repos into DIR
    python3 serve.py --publish       # export, and push it to the gh-pages branch (GitHub Pages) if it changed
"""
import json
import os
import re
import hashlib
import shutil
import subprocess
import time
from collections import Counter
import sys
import tempfile
import threading
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlparse

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
PORT = int(os.environ.get("PORT", 4747))
PAGES = "https://rampex1.github.io"  # the published snapshot: its page talks to this server when the owner runs it
ORIGINS = {f"http://localhost:{PORT}", f"http://127.0.0.1:{PORT}", PAGES}
LANGS = {
    ".py": "Python", ".ts": "TypeScript", ".tsx": "TypeScript", ".js": "JavaScript", ".mjs": "JavaScript", ".jsx": "JavaScript",
    ".gd": "GDScript", ".gdshader": "Shader", ".astro": "Astro", ".html": "HTML", ".css": "CSS", ".scss": "CSS", ".sh": "Shell",
    ".tex": "TeX", ".ipynb": "Jupyter", ".java": "Java", ".c": "C", ".h": "C", ".cpp": "C++", ".go": "Go", ".rs": "Rust",
    ".swift": "Swift", ".kt": "Kotlin", ".sql": "SQL", ".vue": "Vue", ".svelte": "Svelte", ".lua": "Lua", ".rb": "Ruby",
}
IMAGES = {".png", ".jpg", ".jpeg", ".gif", ".svg", ".webp"}
SESSION_NAMES = {"faceless-yt": "Youtube"}  # project folder → existing Rex session label, where they differ
TOOLS = {"claude": ("Claude", "claude"), "codex": ("Codex", "codex"), "orchestrate": ("Orchestrator", "orchestrate")}  # tool → (tab name, command)


def sh(cwd, *args, timeout=15):
    try:
        return subprocess.run(args, cwd=cwd, capture_output=True, text=True, timeout=timeout).stdout
    except (OSError, subprocess.SubprocessError):
        return ""


def git(p, *args):
    return sh(p, "git", *args)


_cache = {}


def cached(key, ttl, fn):
    hit = _cache.get(key)
    if hit and time.time() - hit[0] < ttl:
        return hit[1]
    val = fn()
    _cache[key] = (time.time(), val)
    return val


def projects():
    return sorted((d for d in ROOT.iterdir() if d.is_dir() and not d.name.startswith(".")), key=lambda d: d.name.lower())


def read(p, limit=200_000):
    try:
        return p.read_text(errors="replace")[:limit]
    except OSError:
        return ""


def first_paragraph(md):
    md = re.sub(r"\A---\n.*?\n---\n", "", md, flags=re.S)  # front matter
    md = re.sub(r"<!--.*?-->", "", md, flags=re.S)
    for block in re.split(r"\n\s*\n", md):
        b = block.strip()
        if not b or b.startswith(("#", "!", "[!", "<", "|", "```", "---", ">")):
            continue
        text = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", " ".join(b.split()))
        return re.sub(r"[*_`]", "", text)[:260]
    return ""


def describe(p):
    for f in [p / n for n in ("README.md", "PRODUCT.md", "CLAUDE.md")] + sorted(p.glob("*/README.md")):
        d = first_paragraph(read(f, 20_000))
        if d:
            return d
    return ""


LOGO_PATHS = ("logo.svg", "icon.svg", "favicon.svg", "public/logo.svg", "public/favicon.svg", "public/icon.svg",
              "img/icon.svg", "assets/brand/logo.svg", "assets/brand/logo.png", "logo.png", "icon.png")


def logo(p):
    """The project's own logo if it has one, else one drawn for it in workspace/logos/, else None (a letter)."""
    rel = next((r for r in LOGO_PATHS if (p / r).is_file()), None)
    if rel:
        return f"raw/{p.name}/{rel}"
    return f"raw/{HERE.name}/logos/{p.name}.svg" if (HERE / "logos" / f"{p.name}.svg").is_file() else None


def repo_of(url):
    m = re.search(r"github\.com[:/]([^/\s]+/[^/\s]+?)(?:\.git)?/?$", url.strip())
    return m.group(1) if m else None


def gh(repo):
    def fetch():
        prs = sh(ROOT, "gh", "pr", "list", "-R", repo, "--limit", "20", "--json", "number,title,isDraft,headRefName,updatedAt,url,reviewDecision", timeout=12)
        runs = sh(ROOT, "gh", "run", "list", "-R", repo, "-L", "8", "--json", "status,conclusion,workflowName,headBranch,createdAt,url,displayTitle", timeout=12)
        public, site = (sh(ROOT, "gh", "repo", "view", repo, "--json", "visibility,homepageUrl", "-q", '.visibility + " " + .homepageUrl', timeout=12).split() + ["", ""])[:2]
        public = public == "PUBLIC"
        # its website: the repo's homepage, else its GitHub Pages site
        site = site or sh(ROOT, "gh", "api", f"repos/{repo}/pages", "-q", ".html_url", timeout=12).strip()
        site = site if site.startswith("https://") else ""
        try:
            return {"prs": json.loads(prs or "[]"), "runs": json.loads(runs or "[]"), "public": public, "site": site}
        except ValueError:
            return {"prs": [], "runs": [], "public": public, "site": site}
    return cached("gh:" + repo, 300, fetch)


def languages(p):
    sizes = Counter()
    for f in git(p, "ls-files", "-z").split("\0"):
        lang = LANGS.get(os.path.splitext(f)[1].lower())
        if lang:
            try:
                sizes[lang] += (p / f).stat().st_size
            except OSError:
                pass
    total = sum(sizes.values()) or 1
    return [{"name": k, "pct": round(v * 100 / total, 1)} for k, v in sizes.most_common(6)]


CLAUDE_DIR, CODEX_DIR = Path.home() / ".claude" / "projects", Path.home() / ".codex"
_agent_cache = {}  # transcript path → (size, mtime, summary)


def _prompt(text):
    """A typed prompt, or None for the harness's own injected text (<tags>, AGENTS.md, caveats)."""
    t = (text or "").strip()
    return None if not t or t.startswith(("<", "# AGENTS.md", "Caveat:", "[Request interrupted", "This session is being continued")) else t


def _role_title(t):
    """A title for one of the orchestrator's agents, from the role and the goal in its prompt."""
    def after(head):
        rest = t.split(head, 1)[1] if head in t else ""
        return next((l.strip() for l in rest.splitlines() if l.strip()), "")
    if t.startswith("You are a planner"):
        return "Plan: " + after("Goal:")
    if t.startswith("You are reviewing work"):
        return "Review: " + after("## The task it was given")
    if t.startswith("You are the front desk"):
        return "Front desk: " + (after("## The user's message") or "reply")
    return None


def _summary(f, read):
    try:
        st = f.stat()
    except OSError:
        return None
    hit = _agent_cache.get(f)
    if hit and hit[:2] == (st.st_size, st.st_mtime):
        return hit[2]
    try:
        out = read(f)
    except (OSError, ValueError):
        out = None
    _agent_cache[f] = (st.st_size, st.st_mtime, out)
    return out


def _claude(f):
    first = last = title = prompt = cwd = branch = reply = None
    n, headless = 0, False
    with open(f, errors="replace") as fh:
        for line in fh:
            if '"type":"assistant"' in line and not '"isSidechain":true' in line:
                if '"type":"text"' in line:
                    reply = line  # parsed once, at the end: the agent's last word
                continue
            if '"ai-title"' not in line and '"type":"user"' not in line:  # skip the bulk without parsing it
                if '"timestamp"' in line and (m := re.search(r'"timestamp":"([^"]+)"', line)):
                    last = m.group(1)
                continue
            d = json.loads(line)
            if d.get("type") == "ai-title":
                title = d.get("aiTitle") or title
                continue
            last = d.get("timestamp") or last
            if d.get("type") != "user" or d.get("isSidechain") or d.get("isMeta"):
                continue
            c = d.get("message", {}).get("content")
            text = c if isinstance(c, str) else " ".join(x.get("text", "") for x in c or [] if isinstance(x, dict) and x.get("type") == "text")
            if (t := _prompt(text)):
                n += 1
                prompt = prompt or t
                first = first or d.get("timestamp")
                cwd, branch = cwd or d.get("cwd"), branch or d.get("gitBranch")
                headless = headless or d.get("entrypoint") == "sdk-cli"  # `claude -p`: one of the orchestrator's agents
    if reply:
        reply = " ".join(x.get("text", "") for x in json.loads(reply).get("message", {}).get("content") or [] if x.get("type") == "text")
    return n and {"reply": reply, "agent": "orchestrate" if headless else "claude", "via": "claude", "id": f.stem, "title": (headless and _role_title(prompt)) or title, "prompt": prompt[:1500], "prompts": n, "at": first, "end": last, "cwd": cwd, "branch": branch}


def _codex(f):
    first = last = prompt = cwd = sid = branch = reply = None
    n, headless = 0, False
    with open(f, errors="replace") as fh:
        for line in fh:
            d = json.loads(line)
            last = d.get("timestamp") or last
            pl = d.get("payload") or {}
            if d.get("type") == "session_meta":
                cwd, sid, branch = pl.get("cwd"), pl.get("id"), (pl.get("git") or {}).get("branch")
                if isinstance(pl.get("source"), dict):
                    return None  # Codex's own sub-agents (guardian reviews), not a run of yours
                headless = pl.get("originator") == "codex_exec"  # `codex exec`: one of the orchestrator's agents
            elif d.get("type") == "response_item" and pl.get("type") == "message" and pl.get("role") == "assistant":
                reply = " ".join(x.get("text", "") for x in pl.get("content") or [] if x.get("type") == "output_text") or reply
            elif d.get("type") == "response_item" and pl.get("type") == "message" and pl.get("role") == "user":
                for t in filter(None, (_prompt(x.get("text")) for x in pl.get("content") or [] if x.get("type") == "input_text")):
                    n += 1
                    prompt, first = prompt or t, first or d.get("timestamp")
    return n and {"reply": reply, "agent": "orchestrate" if headless else "codex", "via": "codex", "id": sid, "title": headless and _role_title(prompt) or None, "prompt": prompt[:1500], "prompts": n, "at": first, "end": last, "cwd": cwd, "branch": branch}


def _codex_meta_cwd(f):
    with open(f, errors="replace") as fh:
        pl = json.loads(fh.readline()).get("payload") or {}
    return pl.get("cwd")


def agent_runs(p, limit=40):
    """Claude Code and Codex sessions started in this project (or a folder inside it), newest first, from their local transcripts."""
    root = str(p)
    inside = lambda cwd: bool(cwd) and (cwd == root or cwd.startswith(root + "/"))
    key = re.sub(r"[^A-Za-z0-9]", "-", root)
    files = [f for d in CLAUDE_DIR.glob(key + "*") if d.name == key or d.name.startswith(key + "-") for f in d.glob("*.jsonl")]
    files += [f for f in CODEX_DIR.glob("sessions/*/*/*/*.jsonl") if inside(_codex_cwd(f))]
    files.sort(key=lambda f: f.stat().st_mtime, reverse=True)
    names = {}
    try:
        for line in (CODEX_DIR / "session_index.jsonl").read_text().splitlines():
            d = json.loads(line)
            names[d.get("id")] = d.get("thread_name")
    except (OSError, ValueError):
        pass
    out = []
    for f in files:
        r = _summary(f, _codex if f.is_relative_to(CODEX_DIR) else _claude)
        if r and inside(r["cwd"]):
            r = dict(r, title=r["title"] or names.get(r["id"]))
            cwd = r.pop("cwd")
            r["sub"] = cwd[len(root) + 1:] or None  # a worktree or subfolder, if not the project itself
            r["reply"] = (r["reply"] or "").strip()[:1200] or None
            out.append(r)
            if len(out) == limit:
                break
    return out


_codex_cwds = {}


def _codex_cwd(f):
    if f not in _codex_cwds:
        try:
            _codex_cwds[f] = _codex_meta_cwd(f)
        except (OSError, ValueError):
            _codex_cwds[f] = None
    return _codex_cwds[f]


def runs(p, limit):
    """The orchestrator's runs: .orchestrate/<YYYYMMDD-HHMMSS>/{plan,results,spent,*.reviewN}.json"""
    base = p / ".orchestrate"
    if not base.is_dir():
        return []
    out = []
    for d in sorted((d for d in base.iterdir() if d.is_dir() and re.match(r"\d{8}-\d{6}$", d.name)), reverse=True)[:limit]:
        def load(name):
            try:
                return json.loads((d / name).read_text())
            except (OSError, ValueError):
                return {}
        plan, results, spent = load("plan.json"), load("results.json"), load("spent.json")
        tasks = []
        for t in plan.get("tasks", []):
            r = results.get(t.get("id"), {})
            reviews = sorted(d.glob(f"{t.get('id')}.review*.json"))
            verdict = ""
            if reviews:
                try:
                    verdict = json.loads(reviews[-1].read_text()).get("verdict", "")
                except (OSError, ValueError):
                    pass
            tasks.append({"id": t.get("id"), "title": t.get("title", t.get("id")), "skill": t.get("skill"), "complexity": t.get("complexity"),
                          "status": r.get("status", "pending" if not results else "not run"), "cli": r.get("cli"), "model": r.get("model"),
                          "verdict": verdict, "reviews": len(reviews)})
        tokens = sum(v.get("input", 0) + v.get("cached", 0) + v.get("output", 0) for v in spent.get("tokens", {}).values())
        out.append({"id": d.name, "at": datetime.strptime(d.name, "%Y%m%d-%H%M%S").isoformat(), "name": plan.get("name") or "Untitled run",
                    "goal": plan.get("goal", ""), "planner": plan.get("planner"), "tasks": tasks, "tokens": tokens,
                    "tools": sorted(spent.get("tokens", {}).keys())})
    return out


CODE = re.compile(r"\.(py|js|mjs|cjs|ts|tsx|jsx|gd|go|rs|java|kt|swift|c|cc|cpp|h|hpp|cs|rb|php|lua|sh|zsh|sql|css|scss|vue|svelte)$")
SKIP = re.compile(r"(^|/)(docs|research|vendor|node_modules|dist|build)/|\.min\.|lock")


def lines_written(p):
    """Lines of code you added in the last year: your commits on any branch, code files only
    (no HTML mockups, docs, research, vendored or generated files). ponytail: matches author by git user.name."""
    me = git(HERE, "config", "user.name").strip()
    out = git(p, "log", "--all", "--no-merges", "--since=1.year", f"--author={me}", "--numstat", "--format=") if me else ""
    return sum(int(a) for a, _, f in (l.split("\t", 2) for l in out.splitlines() if l.count("\t") >= 2)
               if a.isdigit() and CODE.search(f) and not SKIP.search(f))


def summary(p):
    s = {"name": p.name, "path": str(p), "desc": describe(p), "git": (p / ".git").exists(), "logo": logo(p)}
    if not s["git"]:
        return s
    remote = git(p, "remote", "get-url", "origin").strip()
    status = git(p, "status", "--porcelain=v1", "--branch").splitlines()
    head = status[0] if status else ""
    ahead = re.search(r"ahead (\d+)", head)
    behind = re.search(r"behind (\d+)", head)
    log = [line.split("\x1f") for line in git(p, "log", "--all", "-n", "6", "--format=%h\x1f%s\x1f%aI\x1f%an").splitlines()]
    s.update(
        branch=git(p, "branch", "--show-current").strip() or "detached",
        remote=remote, repo=repo_of(remote),
        days=dict(Counter(git(p, "log", "--all", "--since=1.year", "--format=%ad", "--date=short").split())),
        commits=int(git(p, "rev-list", "--all", "--count").strip() or 0),
        first=git(p, "log", "--all", "--reverse", "--format=%aI").split("\n", 1)[0],
        recent=[{"sha": c[0], "msg": c[1], "at": c[2], "author": c[3]} for c in log if len(c) == 4],
        dirty=max(0, len(status) - 1), ahead=int(ahead.group(1)) if ahead else 0, behind=int(behind.group(1)) if behind else 0,
        upstream="..." in head,
        langs=languages(p),
        written=lines_written(p),
        runs=runs(p, 1),
        has_status=any((p / f).exists() for f in ("docs/STATUS.md", "STATUS.md")),
    )
    if s["repo"]:
        g = gh(s["repo"])
        s["prs"] = len(g["prs"])
        s["public"] = g["public"]
        s["site"] = g["site"]
        s["ci"] = next(({"conclusion": r.get("conclusion") or r.get("status"), "name": r.get("workflowName"), "url": r.get("url")} for r in g["runs"]), None)
    return s


def detail(p):
    s = summary(p)
    docs = {}
    for label, names in (("Status", ("docs/STATUS.md", "STATUS.md")), ("README", ("README.md",)), ("Product", ("PRODUCT.md",)), ("Design", ("DESIGN.md",))):
        for n in names:
            if (p / n).exists():
                docs[label] = {"path": n, "text": read(p / n)}
                break
    s["docs"] = docs
    if not s["git"]:
        return s
    fmt = "%(refname:short)\x1f%(committerdate:iso-strict)\x1f%(upstream:short)\x1f%(upstream:track)\x1f%(contents:subject)"
    s["branches"] = [dict(zip(("name", "at", "upstream", "track", "msg"), b.split("\x1f")))
                     for b in git(p, "for-each-ref", "refs/heads", "--sort=-committerdate", f"--format={fmt}").splitlines()]
    s["changes"] = [{"code": line[:2], "path": line[3:]} for line in git(p, "status", "--porcelain=v1").splitlines()][:300]
    s["stashes"] = git(p, "stash", "list", "--format=%gd\x1f%s").splitlines()
    wt, cur = [], {}
    for line in git(p, "worktree", "list", "--porcelain").splitlines() + [""]:
        if not line:
            if cur:
                wt.append(cur)
            cur = {}
        elif line.startswith("worktree "):
            cur["path"] = line[9:]
        elif line.startswith("branch "):
            cur["branch"] = line[7:].removeprefix("refs/heads/")
    s["worktrees"] = wt[1:]  # the first is the project itself
    s["unpushed"] = [dict(zip(("sha", "msg", "at"), c.split("\x1f"))) for c in git(p, "log", "--branches", "--not", "--remotes", "-n", "30", "--format=%h\x1f%s\x1f%aI").splitlines()]
    # by: the author, then Co-authored-by names (no emails), so the page can show who made each commit
    s["log"] = [dict(zip(("sha", "msg", "at", "author", "refs"), f[:5]), by=list(dict.fromkeys([f[3], *(re.sub(r"\s*<.*", "", x).strip() for x in f[5].split("\x1e") if x.strip())])))
                for f in (c.split("\x1f") for c in git(p, "log", "--all", "-n", "60", "--format=%h\x1f%s\x1f%aI\x1f%an\x1f%D\x1f%(trailers:key=Co-authored-by,valueonly,separator=%x1e)").splitlines())]
    s["me"] = git(HERE, "config", "user.name").strip()
    s["files"] = len(git(p, "ls-files").splitlines())
    s["runs"] = runs(p, 20)
    s["agents"] = agent_runs(p)
    if s.get("repo"):
        s["gh"] = gh(s["repo"])
    return s


ACRONYMS = {"ai": "AI", "yt": "YT", "modelspec": "ModelSpec", "api": "API", "ui": "UI", "ml": "ML", "llm": "LLM"}


def pretty(name):
    """Display name, same rule as the page: 'system-design' → 'System Design'. (Keep in step with app.js.)"""
    words = re.split(r"[-_\s]+", re.sub(r"([a-z])([A-Z])", r"\1 \2", name))
    return " ".join(ACRONYMS.get(w.lower(), w[:1].upper() + w[1:]) for w in words if w)


def rex(*args):
    r = subprocess.run(["rex", *args], capture_output=True, text=True, timeout=20)
    if r.returncode:
        raise RuntimeError((r.stderr or r.stdout).strip()[:300] or "rex failed")
    return r.stdout


def launch(p, tool):
    """New tab running TOOL in the Rex session named after the project (created if missing), then show it."""
    tab, cmd = TOOLS[tool]
    want = {SESSION_NAMES.get(p.name, pretty(p.name)).lower(), p.name.lower()}  # also finds sessions named after the folder
    session = next((s for s in json.loads(rex("ls", "--json"))["sessions"] if s.get("label", "").lower() in want), None)
    if session:
        sid, label = session["session_id"], session["label"]
        block = json.loads(rex("window", "new", tab, "-s", sid, "-c", str(p), "--json"))["block_ids"][0]
    else:
        label = SESSION_NAMES.get(p.name, pretty(p.name))
        made = json.loads(rex("new", label, "-c", str(p), "--window", tab, "--json"))
        sid, block = made["session_id"], made["initial_windows"][0]["block_ids"][0]
    # -s: rex resolves blocks in the caller's own session unless told which one
    rex("send", "-s", sid, "-b", block, cmd)  # typed into a shell, so the tab survives the tool exiting
    rex("send-key", "-s", sid, "-b", block, "enter")
    try:
        rex("do", "session.select", f"session_id={sid}")
        shown = True
    except (RuntimeError, subprocess.SubprocessError):
        shown = False  # Rex's Remote Control is off, or several apps are connected
    return {"session": label, "created": session is None, "shown": shown, "tab": tab}


def listing():
    try:  # tab → folder names (dev, resources, archive); anything unlisted is under projects
        groups = json.loads((HERE / "groups.json").read_text())
    except (OSError, ValueError):
        groups = {}
    with ThreadPoolExecutor(8) as pool:
        ps = list(pool.map(summary, projects()))
    for s in ps:
        s["group"] = next((g for g, names in groups.items() if s["name"] in names), "projects")
    return {"root": str(ROOT), "projects": ps}


_listing = {"at": 0.0, "data": None, "busy": False}
_lock = threading.Lock()


def cached_listing(fresh=False):
    """The last listing, at once, rebuilt behind when older than 10 s: git and gh over every repo take seconds,
    and the page shouldn't wait for them. fresh=True (the refresh button) waits for a new one."""
    def rebuild():
        data = listing()
        with _lock:
            _listing.update(at=time.time(), data=data, busy=False)
        return data
    with _lock:
        data = _listing["data"]
        if data is not None and not fresh and time.time() - _listing["at"] > 10 and not _listing["busy"]:
            _listing["busy"] = True
            threading.Thread(target=rebuild, daemon=True).start()
    return data if data is not None and not fresh else rebuild()


_details = {}  # name → {"at", "data", "busy"}


def cached_detail(name, fresh=False):
    """A project page as cached_listing does the listing: the last one at once, rebuilt behind when older than 10 s,
    one rebuild at a time per project. Building one runs git and gh for seconds, and every click asked for a new one,
    so clicking around queued them up and a page could wait on them. fresh=True (refresh) waits for a new one."""
    def rebuild():
        try:
            data = detail(ROOT / name)
        except Exception:
            with _lock:
                _details[name]["busy"] = False
            raise
        with _lock:
            _details[name].update(at=time.time(), data=data, busy=False)
        return data
    with _lock:
        d = _details.setdefault(name, {"at": 0.0, "data": None, "busy": False})
        data = d["data"]
        if data is not None and not fresh and time.time() - d["at"] > 10 and not d["busy"]:
            d["busy"] = True
            threading.Thread(target=rebuild, daemon=True).start()
    return data if data is not None and not fresh else rebuild()


SHA = re.compile(r"[0-9a-f]{4,40}")
PATCH_CAP = 3_000_000  # characters of diff sent to the page; a vendored or generated blob past that is cut


def commit_view(p, sha):
    """One commit for the review page: who, when, its message, parents, the branches and tags that hold it, and its
    diff against its first parent (a merge shows what it brought in), renames found."""
    meta = git(p, "show", "-s", "--format=%H%x1f%P%x1f%an%x1f%aI%x1f%cn%x1f%cI%x1f%s%x1f%b", sha, "--").split("\x1f")
    if len(meta) < 8:
        return None
    full = meta[0].strip()
    patch = sh(p, "git", "show", "--format=", "--patch", "-M", "--diff-merges=first-parent", "--no-color", "--no-ext-diff", full, timeout=30)
    names = lambda *a: [b for b in git(p, *a, "--contains", full).split() if not b.endswith("/HEAD")]
    remote = git(p, "remote", "get-url", "origin").strip()
    return {
        "sha": full, "parents": meta[1].split(), "author": meta[2], "at": meta[3], "committer": meta[4], "committed": meta[5],
        "subject": meta[6], "body": meta[7].strip(), "repo": repo_of(remote),
        "branches": names("branch", "--format=%(refname:short)"), "pushed": bool(names("branch", "-r", "--format=%(refname:short)")),
        "tags": names("tag"),
        "patch": patch[:PATCH_CAP], "cut": len(patch) > PATCH_CAP,
    }


NEW_NAME = re.compile(r"[A-Za-z0-9][A-Za-z0-9._-]{0,63}")


# ---------- one-click commit and push ----------
SECRETISH = re.compile(r"(^|/)(\.env(\..*)?|.*\.(pem|key|p12|pfx)|id_(rsa|ed25519|ecdsa)|credentials[^/]*\.json|.*secret[^/]*|\.npmrc|\.netrc)$", re.I)
BIG = 50 * 1024 * 1024  # GitHub refuses files over 100 MB; anything this big is left for you to decide


def _changed(p):
    """Every changed or new file (ignored ones excluded), and the ones held back: secret-looking or too big."""
    files, held = [], []
    for line in git(p, "status", "--porcelain", "-uall", "-z").split("\0"):
        if len(line) < 4:
            continue
        st, rel = line[:2].strip() or "?", line[3:]
        if st.startswith("R"):
            continue  # the rename's old name follows as its own entry; git add -A handles both
        f = p / rel
        size = f.stat().st_size if f.is_file() else 0
        if st != "D" and SECRETISH.search(rel):
            held.append({"path": rel, "why": "looks like a secret"})
        elif size > BIG:
            held.append({"path": rel, "why": f"{size // 1048576} MB"})
        else:
            files.append({"path": rel, "status": {"??": "new", "A": "new", "D": "deleted"}.get(st, "changed")})
    return files, held


def changes(p):
    """What would be committed, with a plain-words summary and a commit message written by Claude."""
    files, held = _changed(p)
    if not files:
        return {"files": [], "held": held, "summary": "Nothing to commit.", "message": ""}
    has_head = bool(git(p, "rev-parse", "--verify", "-q", "HEAD").strip())
    diff = git(p, "diff", "HEAD", "--stat") + "\n" + git(p, "diff", "HEAD")[:60_000] if has_head else ""
    new = [f["path"] for f in files if f["status"] == "new"]
    for rel in new:  # untracked files aren't in git diff: show the start of the small text ones
        if len(diff) > 60_000:
            break
        try:
            f = p / rel
            if f.stat().st_size < 100_000:
                diff += f"\n--- new file: {rel}\n" + "\n".join(f.read_text(errors="strict").splitlines()[:40])
        except (OSError, UnicodeDecodeError):
            pass
    prompt = ("Below are the uncommitted changes in a project. Reply with JSON only, no code fence: "
              '{"summary": "<2 short sentences in plain words: what this work does, for someone who did not read the code>", '
              '"message": "<a git commit message: one line under 72 characters, imperative mood>"}\n\n'
              f"Project: {p.name}\nNew files ({len(new)}): {', '.join(new[:80])}\n\n{diff}")
    summary, message = None, None
    try:
        r = subprocess.run(["claude", "-p", "--model", "haiku"], input=prompt, capture_output=True, text=True, timeout=120, cwd=p)
        out = re.search(r"\{.*\}", r.stdout, re.S)
        if out:
            d = json.loads(out.group(0))
            summary, message = d.get("summary"), d.get("message")
    except (OSError, subprocess.SubprocessError, ValueError):
        pass
    n = len(files)
    return {"files": files, "held": held, "summary": summary or f"{n} file{'s' if n > 1 else ''} changed.",
            "message": (message or f"Update {n} file{'s' if n > 1 else ''}").strip().splitlines()[0][:200]}


def commit_push(p, msg):
    files, held = _changed(p)
    if not files:
        return {"error": "Nothing to commit"}
    # Stage everything except what's held back, then make sure none of that slipped in.
    if subprocess.run(["git", "add", "-A", "--", ".", *[f":(exclude,literal){h['path']}" for h in held]], cwd=p, capture_output=True).returncode:
        return {"error": "git add failed"}
    staged = set(git(p, "diff", "--cached", "--name-only", "-z").split("\0"))
    if staged & {h["path"] for h in held}:
        subprocess.run(["git", "reset", "-q"], cwd=p)
        return {"error": "A held-back file was staged, so nothing was committed"}
    r = subprocess.run(["git", "commit", "-q", "-m", msg], cwd=p, capture_output=True, text=True)
    if r.returncode:
        return {"error": (r.stderr or r.stdout).strip().splitlines()[-1] if (r.stderr or r.stdout).strip() else "git commit failed"}
    sha, branch = git(p, "rev-parse", "--short", "HEAD").strip(), git(p, "branch", "--show-current").strip()
    out = {"sha": sha, "branch": branch, "files": len(files), "held": held}
    if not git(p, "remote").strip():
        return {**out, "pushed": False, "note": "No GitHub remote, so it's committed here only"}
    upstream = git(p, "rev-parse", "--abbrev-ref", "@{u}").strip()
    r = subprocess.run(["git", "push", "-q"] if upstream else ["git", "push", "-q", "-u", "origin", "HEAD"], cwd=p, capture_output=True, text=True, timeout=120)
    if r.returncode:
        last = (r.stderr.strip().splitlines() or ["git push failed"])[-1]
        return {**out, "pushed": False, "note": f"Committed, but the push failed: {last}"}
    _listing["at"] = 0.0  # the cards should show it right away
    return {**out, "pushed": True}


def new_project(name, group):
    """A new folder under ROOT with a README and a git repo, filed under a tab (groups.json)."""
    d = ROOT / name
    d.mkdir()  # FileExistsError if it's taken
    (d / "README.md").write_text(f"# {pretty(name)}\n")
    git(d, "init", "-q")
    git(d, "add", "README.md")
    git(d, "commit", "-q", "-m", f"Start {pretty(name)}")
    if group != "projects":  # projects is the default tab: not listed in groups.json
        f = HERE / "groups.json"
        groups = json.loads(f.read_text()) if f.exists() else {}
        groups.setdefault(group, []).append(name)
        f.write_text("{\n" + ",\n".join(f"  {json.dumps(k)}: {json.dumps(v)}" for k, v in groups.items()) + "\n}\n")
    # a private GitHub repo with the first commit pushed (the public site shows it either way, code stays private)
    r = subprocess.run(["gh", "repo", "create", name, "--private", "--source", ".", "--remote", "origin", "--push"],
                       cwd=d, capture_output=True, text=True, timeout=60)
    if r.returncode:
        return {"name": name, "warning": "Made locally, but not on GitHub: " + (r.stderr.strip().splitlines() or ["gh failed"])[-1]}
    return {"name": name, "repo": r.stdout.strip().splitlines()[-1] if r.stdout.strip() else None}


def export(out):
    """Read-only snapshot for GitHub Pages: the page plus the data of every GitHub repo here, public or private
    (a private repo's code stays private on GitHub; the site shows its summary, docs and history). Folders with
    no GitHub repo, or whose visibility gh can't confirm, are left out. Home-folder paths become ~."""
    out = Path(out).resolve()
    data = listing()
    del data["root"]
    data["projects"] = [p for p in data["projects"] if p.get("public") is not None]  # gh confirmed the visibility
    with ThreadPoolExecutor(8) as pool:
        details = list(pool.map(lambda p: detail(ROOT / p["name"]), data["projects"]))
    shutil.rmtree(out, ignore_errors=True)
    shutil.copytree(HERE / "web", out)
    (out / ".nojekyll").touch()  # serve api/ files as they are
    # Pages caches files 10 min: a new name whenever they change gets past that (and same files → same snapshot)
    v = hashlib.sha1((HERE / "web" / "app.js").read_bytes() + (HERE / "web" / "style.css").read_bytes()).hexdigest()[:10]
    index = out / "index.html"
    index.write_text(read(index).replace('href="style.css"', f'href="style.css?v={v}"').replace('src="app.js"', f'src="app.js?v={v}"'))
    (out / "api" / "project").mkdir(parents=True)
    home = json.dumps(str(Path.home()))[1:-1]
    email = re.compile(r"[\w.+-]+@(?!anthropic\.com|users\.noreply)[\w-]+(?:\.[\w-]+)+")  # no one's address on the public site
    student_id = re.compile(r"\b26\d{7}\b")  # McGill student numbers in team READMEs
    dump = lambda f, obj: f.write_text(student_id.sub("[id]", email.sub("[email]", json.dumps(obj).replace(home, "~"))))
    dump(out / "api" / "projects", data)
    for p, d in zip(data["projects"], details):
        d.pop("agents", None)  # session transcripts hold your prompts: they stay on this machine
        dump(out / "api" / "project" / p["name"], d)
        if p["logo"]:
            (out / p["logo"]).parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(ROOT / p["logo"][4:], out / p["logo"])
    print(f"Exported {len(details)} public projects → {out}")


def publish():
    """Push the snapshot as the one commit of the gh-pages branch, which Pages serves; skip it if nothing changed.
    Built in a temp folder, so this repo's working tree, index and history are never touched."""
    url = git(HERE, "remote", "get-url", "origin").strip()
    with tempfile.TemporaryDirectory() as tmp:
        site = Path(tmp) / "site"
        export(site)
        subprocess.run(["node", HERE / "check.js", site], check=True)  # never push a page that crashes for visitors
        run = lambda *a: subprocess.run(["git", *a], cwd=site, check=True, capture_output=True, text=True).stdout.strip()
        run("init", "-q")
        run("add", "-A")
        try:
            run("fetch", "-q", "--depth", "1", url, "gh-pages")
            if run("rev-parse", "FETCH_HEAD^{tree}") == run("write-tree"):
                return print("Snapshot unchanged, nothing to publish")
        except subprocess.CalledProcessError:
            pass  # no gh-pages yet
        # Keep automatic Pages snapshots off the developer's contribution graph.
        bot = "Workspace Snapshot Bot"
        email = "snapshot@workspace.invalid"
        subprocess.run(["git", "commit", "-q", "--no-verify", "-m", "Snapshot"], cwd=site, check=True,
                       env=dict(os.environ, GIT_AUTHOR_NAME=bot, GIT_AUTHOR_EMAIL=email,
                                GIT_COMMITTER_NAME=bot, GIT_COMMITTER_EMAIL=email))
        run("push", "-q", "--force", url, "HEAD:gh-pages")  # a deploy branch: only ever the latest snapshot
        print("Published snapshot to gh-pages")


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=str(HERE / "web"), **k)

    def local(self):
        return self.headers.get("Host", "").rsplit(":", 1)[0] in ("localhost", "127.0.0.1")

    def end_headers(self):
        if self.headers.get("Origin") == PAGES:  # the public page, opened by the owner on this machine
            self.send_header("Access-Control-Allow-Origin", PAGES)
            self.send_header("Access-Control-Allow-Private-Network", "true")
        self.send_header("Cache-Control", "no-cache")  # always revalidate: a cached index.html with a new app.js breaks the page
        super().end_headers()

    def do_OPTIONS(self):  # CORS / local-network preflight from the public page
        if not self.local() or self.headers.get("Origin") != PAGES:
            return self.send_error(403)
        self.send_response(204)
        self.send_header("Access-Control-Allow-Methods", "GET, POST")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def do_POST(self):
        # Only our own pages may launch: other sites can't forge Origin, and the Host check stops DNS rebinding.
        if not self.local() or self.headers.get("Origin") not in ORIGINS:
            return self.send_error(403)
        path = urlparse(self.path).path
        if path not in ("/api/launch", "/api/new", "/api/changes", "/api/commit"):
            return self.send_error(404)
        try:
            body = json.loads(self.rfile.read(min(int(self.headers.get("Content-Length") or 0), 10_000)))
        except ValueError:
            return self.send_error(400)
        if path == "/api/new":
            name, group = str(body.get("name", "")).strip(), body.get("group")
            if not NEW_NAME.fullmatch(name) or group not in ("projects", "dev", "resources"):
                return self.json({"error": "Use letters, numbers, dots, dashes or underscores"}, 400)
            try:
                return self.json(new_project(name, group))
            except FileExistsError:
                return self.json({"error": f"{name} already exists"}, 409)
            except OSError as e:
                return self.json({"error": str(e)}, 500)
        if path in ("/api/changes", "/api/commit"):
            name = body.get("project")
            if name not in {d.name for d in projects()}:
                return self.send_error(400)
            if path == "/api/changes":
                return self.json(changes(ROOT / name))
            msg = str(body.get("message", "")).strip()
            if not msg:
                return self.json({"error": "Write a commit message"}, 400)
            return self.json(commit_push(ROOT / name, msg))
        name, tool = body.get("project"), body.get("tool")
        if name not in {d.name for d in projects()} or tool not in TOOLS:
            return self.send_error(400)
        try:
            return self.json(launch(ROOT / name, tool))
        except (RuntimeError, OSError, ValueError, KeyError, subprocess.SubprocessError) as e:
            return self.json({"error": str(e)}, 502)

    def do_GET(self):
        if not self.local():
            return self.send_error(403)
        path = unquote(urlparse(self.path).path)
        names = {d.name for d in projects()}
        if path == "/api/projects":
            return self.json(cached_listing(fresh="fresh" in urlparse(self.path).query))
        if path.startswith("/api/project/"):
            name = path.split("/", 3)[3]
            if name not in names:
                return self.send_error(404)
            return self.json(cached_detail(name, fresh="fresh" in urlparse(self.path).query))
        if path.startswith("/api/commit/"):  # /api/commit/<project>/<sha>: the commit review page
            name, _, sha = path[12:].partition("/")
            view = commit_view(ROOT / name, sha) if name in names and SHA.fullmatch(sha) else None
            return self.json(view) if view else self.send_error(404)
        if path.startswith("/raw/"):  # images referenced by READMEs
            name, _, rel = path[5:].partition("/")
            if name in names:
                f = (ROOT / name / rel).resolve()
                if f.is_relative_to(ROOT / name) and f.suffix.lower() in IMAGES and f.is_file():
                    self.send_response(200)
                    self.send_header("Content-Type", "image/svg+xml" if f.suffix == ".svg" else "image/" + f.suffix[1:].replace("jpg", "jpeg"))
                    self.end_headers()
                    return self.wfile.write(f.read_bytes())
            return self.send_error(404)
        return super().do_GET()

    def json(self, obj, code=200):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *a):
        pass


if __name__ == "__main__":
    if sys.argv[1:2] == ["--export"] and len(sys.argv) > 2:
        sys.exit(export(sys.argv[2]))
    if sys.argv[1:2] == ["--publish"]:
        sys.exit(publish())
    print(f"Workspace → http://localhost:{PORT}  (reading {ROOT})")
    threading.Thread(target=cached_listing, daemon=True).start()  # warm the cache before the page asks
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
