#!/usr/bin/env python3
"""Install these subagents for Codex too: each <name>.md becomes ~/.codex/agents/<name>.toml with the same brief.
Rerun after editing one. Codex can't make an agent read-only (it shares the session's sandbox), so the brief's
"never edit" is an instruction there, not a lock as in Claude Code."""
import json, pathlib, re

out = pathlib.Path.home() / ".codex" / "agents"
out.mkdir(parents=True, exist_ok=True)
for md in sorted(pathlib.Path(__file__).parent.glob("*.md")):
    head, body = re.match(r"^---\n(.*?)\n---\n(.*)$", md.read_text(), re.S).groups()
    meta = dict(line.split(": ", 1) for line in head.splitlines() if ": " in line)
    toml = f'name = {json.dumps(meta["name"])}\ndescription = {json.dumps(meta["description"])}\ndeveloper_instructions = {json.dumps(body.strip())}\n'
    (out / f"{meta['name']}.toml").write_text(toml)  # JSON strings are valid TOML basic strings
    print("→", out / f"{meta['name']}.toml")
