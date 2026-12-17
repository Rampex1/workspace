# Workspace

A live, local dashboard of every project in `~/Documents/GitHub`. It shows activity calendars, branches, uncommitted work, unpushed commits, PRs, CI, STATUS/README docs and the orchestrator's runs from `.orchestrate/`.

```sh
python3 serve.py   # → http://localhost:4747
```

Read-only and local-only: the server binds to 127.0.0.1 and refuses requests from other hosts. Every project folder next to this one shows up automatically. It needs no dependencies beyond Python 3, git and (optionally) `gh`.
