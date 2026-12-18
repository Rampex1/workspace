# Workspace

A live, local dashboard of every project in `~/Documents/GitHub`. It shows activity calendars, branches, uncommitted work, unpushed commits, PRs, CI, STATUS/README docs and the orchestrator's runs from `.orchestrate/`.

```sh
python3 serve.py   # → http://localhost:4747
```

Read-only and local-only: the server binds to 127.0.0.1 and refuses requests from other hosts. Every project folder next to this one shows up automatically. It needs no dependencies beyond Python 3, git and (optionally) `gh`.

## Public snapshot

Every commit runs `.githooks/pre-commit` (enable once with `git config core.hooksPath .githooks`), which writes `docs/`: a read-only snapshot of the **public** GitHub repos only, served by GitHub Pages. Private repos, and any repo whose visibility `gh` can't confirm, are left out, and home-folder paths become `~`. Visitors can browse it but get no launch buttons. To use the buttons from the public page, open it once with `?owner` while `serve.py` runs on your machine. The page then reads from and launches through `localhost:4747`. `?owner=0` turns that off. Or just use `http://localhost:4747`.

## Desktop app

```sh
cd desktop && npm install && npm start
```

An Electron window around the same dashboard. It starts `serve.py` if it isn't already running. On a project page, **New session** opens Claude, Codex, the orchestrator or a plain shell, running in a terminal inside the app in that project's folder. These replace the Open in Rex buttons. Sessions keep running when you refresh the page or switch projects. They end when the app quits. Changes to `web/` show up after a reload (⌘R). Only changes to `desktop/` need an app restart.
