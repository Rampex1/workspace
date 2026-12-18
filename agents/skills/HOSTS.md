# Where a skill runs

`/design`, `/feature` and `/onboarding` run in three places. The skill says *what* to do; this file says *with what*, wherever you are. Work out where you're running first.

| You're in | How to tell |
| --- | --- |
| **Orchestrator** | the request ends with `[orchestrator: cross-agent]` (the `orchestrate` command started you, in Claude Code) |
| **Claude Code** | you have the Agent tool |
| **Codex** | you're Codex: you spawn agents with `spawn_agent` |

**The request.** In Claude Code it's in the skill's `$ARGUMENTS`. In Codex `$ARGUMENTS` shows as is: the request is what the user wrote with `$<skill>`.

**Project instructions.** Read `CLAUDE.md` and `AGENTS.md` at the repo root, whichever exist. Lessons the skill proposes go to the one your host reads (`CLAUDE.md` for Claude Code, `AGENTS.md` for Codex) unless the user says otherwise.

## Roles

A skill names roles. The five named ones are the same agents in both hosts: `researcher`, `reviewer`, `test-writer`, `critic` and `breaker` are defined once in the workspace repo's `agents/subagents/`, and installed for Claude Code (`~/.claude/agents/`) and Codex (`~/.codex/agents/`, by `agents/subagents/to-codex.py`).

| Role in the skill | Claude Code | Codex |
| --- | --- | --- |
| `researcher`, `reviewer`, `test-writer`, `critic`, `breaker` | that subagent | that agent |
| general-purpose agent with a role brief, "a fresh agent" | a general-purpose subagent | a `default` agent |
| launch them "in parallel, in one message" | several Agent calls in one message | spawn them together and wait for all |

A plain "where is X" lookup that needs no judgement can go to the host's own fast searcher instead, which is cheaper: Claude's `Explore`, Codex's `explorer`. Keep `researcher` for answers that need code read in full, the web, history or a recommendation.

If a named one is missing (another machine), use a general-purpose agent and start its task with the brief from `agents/subagents/<role>.md`. A spawned agent knows only its task either way: goal, files, what to return.

## The other vendor

Where a skill asks for "another vendor's model" (a second design sketch, a devil's advocate, a second-opinion review), use the other CLI, read-only, if it's installed:

- **From Claude Code:** `command -v codex`, then `codex exec -s read-only -C <repo> "<brief>" -o <file>`.
- **From Codex:** `command -v claude`, then `cd <repo> && claude -p --permission-mode plan "<brief>" > <file>`.

If the other CLI isn't there, or stops on a usage limit, use a fresh agent of your own with the same brief, and say so in the report.

## The /feature stop gate

`/feature` writes its "done means" checks to `research/.gate`. **Claude Code** runs it on every stop (the skill's Stop hook) and won't let you finish while it fails. **Codex** has no such hook for a skill: before you finish, run `sh research/.gate` yourself and keep fixing while it fails, at most 5 rounds, then stop under the skill's stop list. Delete it before the report either way, as the skill says.

## Orchestrator mode: both vendors, every step

Started by the orchestrator, you have Claude and Codex both, and the user wants both used. Everything above still holds, and:

- **Every "other vendor, if available" step is required.** Both design sketches, the devil's advocate, a Codex reviewer in every review round.
- **Split independent work across vendors.** Give about half of the research questions to `codex exec -s read-only` runs (each with its own `-o` file), the rest to Claude subagents, launched together.
- **Whoever writes code, the other vendor reviews it.** You (Claude) implement; Codex reviews each task's diff and the whole change, alongside the Claude reviewers.
- **Out of quota?** If one vendor stops on a usage limit, carry on with the other and say so in the report.
- The orchestrator messages your phone itself; don't set up notifications.
