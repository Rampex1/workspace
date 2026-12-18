# Workspace

A live, local dashboard of every project in `~/Documents/GitHub`. It shows activity calendars, branches, uncommitted work, unpushed commits, PRs, CI, STATUS/README docs and the orchestrator's runs from `.orchestrate/`.

```sh
python3 serve.py   # → http://localhost:4747
```

Read-only and local-only: the server binds to 127.0.0.1 and refuses requests from other hosts. Every project folder next to this one shows up automatically. It needs no dependencies beyond Python 3, git and (optionally) `gh`.

## Public snapshot

`python3 serve.py --publish` writes a read-only snapshot of every project with a GitHub repo, private and team repos included (summary, docs and history; private code stays private on GitHub) and pushes it to the `gh-pages` branch, which GitHub Pages serves. It skips the push when nothing changed. Repos whose visibility `gh` can't confirm are left out; home-folder paths become `~`, and emails and student IDs are blanked. The desktop app runs it on start and every 2 minutes, so the site follows this machine within a few minutes (Pages caches pages for up to 10 more). It's built in a temp folder, so `master` and your working tree are never touched. Visitors can browse the site; the session buttons show, locked, with a note on what they do. To use the buttons from the public page, open it once with `?owner` while `serve.py` runs on your machine (`?owner=0` turns that off), or just use `http://localhost:4747`.

## Desktop app

```sh
cd desktop && npm install && npm start
```

An Electron window around the same dashboard. It starts `serve.py` if it isn't already running. On a project page, **New session** opens Claude, Codex, the orchestrator or a plain shell, running in a terminal inside the app in that project's folder. These replace the Open in Rex buttons. Sessions keep running when you refresh the page or switch projects. They end when the app quits. Changes to `web/` show up after a reload (⌘R). Only changes to `desktop/` need an app restart.
