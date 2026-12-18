# Workspace: development

Workspace is a live, local dashboard of every project in `~/Documents/GitHub`. It shows activity calendars, branches, uncommitted work, unpushed commits, PRs, CI, STATUS/README docs and the orchestrator's runs from `.orchestrate/`. Click a commit's sha (in Recent commits or on a project page) to review it: its message, author, date, parents, the branches and tags that hold it, whether it's pushed, and its diff file by file, with line numbers (big files and lockfiles start folded). The public snapshot has no diffs, so there a sha opens GitHub.

Commands run from the repo root unless noted.

```sh
python3 serve.py   # → http://localhost:4747
```

Read-only and local-only: the server binds to 127.0.0.1 and refuses requests from other hosts. Every project folder next to this one shows up automatically. It needs no dependencies beyond Python 3, git and (optionally) `gh`.

`orchestrator/` is the `orchestrate` command behind the Orchestrator button (copied from the workflow repo; installed with `uv tool install --editable orchestrator`, so edits here apply right away). `agents/` holds what every coding agent shares: skills, subagents and hooks (phone notifications included). `config/` holds the terminal setup that runs alongside it (Neovim, Ghostty, the nightsky screensaver).

## Parts with their own docs

- [orchestrator/README.md](../orchestrator/README.md): the `orchestrate` command (install, use, how it decides)
- [agents/README.md](../agents/README.md): shared skills, subagents and hooks, phone notifications
- [config/README.md](../config/README.md): Neovim, Ghostty and nightsky setup
- [logos/](../logos/): logos drawn for projects that don't ship their own

## Public snapshot

`python3 serve.py --publish` writes a read-only snapshot of every project with a GitHub repo, private and team repos included (summary, docs and history; private code stays private on GitHub) and pushes it to the `gh-pages` branch, which GitHub Pages serves. It skips the push when nothing changed. Repos whose visibility `gh` can't confirm are left out; home-folder paths become `~`, and emails and student IDs are blanked. The desktop app runs it on start and every 2 minutes, so the site follows this machine within a few minutes (Pages caches pages for up to 10 more). It's built in a temp folder, so `master` and your working tree are never touched. Visitors can browse the site; the session buttons show, locked, with a note on what they do. To use the buttons from the public page, open it once with `?owner` while `serve.py` runs on your machine (`?owner=0` turns that off), or just use `http://localhost:4747`.

## Desktop app

```sh
cd desktop && npm install && npm start
```

To open it from Spotlight or the Dock, make a launcher once, then run `sh desktop/brand.sh` to give it the app's icon (it does that again after every `npm install`):

```sh
osacompile -o ~/Applications/Workspace.app -e 'do shell script "/bin/zsh -lc \"cd ~/Documents/GitHub/workspace/desktop && nohup npm start >/dev/null 2>&1 &\""'
```

An Electron window around the same dashboard. It starts `serve.py` if it isn't already running. On a project page, ⌘K → **New … session** (or ⌘T / Ctrl-S c for Claude) opens Claude, Codex, the orchestrator or a plain shell, running in a terminal inside the app in that project's folder. **Commit & push** on a project with uncommitted work has Claude (Haiku, through your `claude` CLI) read the changes and say what they do in plain words, and suggest a message; you confirm, and it commits everything and pushes. Files that look like secrets (`.env`, keys) or are over 50 MB are left out and listed. The ⤢ button on the sessions panel (or Ctrl-S z, or ⌘⇧F) takes the sessions full screen. **Agent runs** lists past Claude and Codex sessions from their local transcripts, with what you asked, its last message and a Resume button. Sessions live in a small background process (`desktop/ptyd.js`), so they keep running when you reload, switch projects or quit and reopen the app; it exits by itself a minute after the last session closes. When an agent goes quiet after working, its tab turns amber, the home page lists it first under the running sessions, and if you aren't looking you get a notification and a count on the Dock icon. Each tab's name (double-click to rename; yours survive an app restart) is also written to `~/.workspace/sessions/<WORKSPACE_SESSION>`, so the agent inside can read what you call it; a line in `~/.claude/CLAUDE.md` and `~/.codex/AGENTS.md` tells Claude and Codex to look there. On a voice call (the mic button), that ding is skipped: the call's voice tells you. The bell on a Codex or orchestrator session sends a plain "finished" to your phone when its tab goes quiet (no Continue button or replies). The bell on a Claude session sends its finishes to your phone through the Telegram hook (`agents/hooks/notify-phone.sh`): messages are titled with the project and session, and tapping Continue or replying wakes that session. The mic button on a Claude or Codex session starts that agent's own voice call, as if you'd typed `/voice call` (Claude) or `/voice` (Codex; it needs a message sent first), and stays lit; click it again to hang up (`/voice hangup`, or `/voice` again). Always-on listening is parked for now (hidden, the code kept; `VOICE = true` in `web/app.js` brings it back). When on, a second mic button makes the app listen all the time: start with a tab's name and say what it should do ("Claude 2, run the tests"), and only that tab gets it, typed in and sent; speech that names no tab goes nowhere. It uses the orchestrator's speech model through ffmpeg and whisper.cpp, on this Mac (`WORKSPACE_VOICE_GATE`, default 3, sets how much louder than the room counts as talking). Turn off Claude Code's own voice call in those sessions, or every one of them answers. Changes to `web/` show up after a reload (⌘R). Only changes to `desktop/` need an app restart.
