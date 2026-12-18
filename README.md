# Workspace

A live, local dashboard of every project in `~/Documents/GitHub`. It shows activity calendars, branches, uncommitted work, unpushed commits, PRs, CI, STATUS/README docs and the orchestrator's runs from `.orchestrate/`.

```sh
python3 serve.py   # → http://localhost:4747
```

Read-only and local-only: the server binds to 127.0.0.1 and refuses requests from other hosts. Every project folder next to this one shows up automatically. It needs no dependencies beyond Python 3, git and (optionally) `gh`.

## Public snapshot

Every commit runs `.githooks/pre-commit` (enable once with `git config core.hooksPath .githooks`), which writes `docs/`: a read-only snapshot of the **public** GitHub repos only, served by GitHub Pages. Private repos, and any repo whose visibility `gh` can't confirm, are left out, and home-folder paths become `~`. Visitors can browse it but get no launch buttons. To use the buttons from the public page, open it once with `?owner` while `serve.py` runs on your machine. The page then reads from and launches through `localhost:4747`. `?owner=0` turns that off. Or just use `http://localhost:4747`.
