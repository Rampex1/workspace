<img src="logos/workspace.svg" width="88" alt="Workspace logo">

# Workspace

A personal home base for coding: every project at a glance, and the AI coding agents that work on them, in one window.

**[See the live snapshot](https://rampex1.github.io/workspace/)**

## What it is

When you juggle many projects at once, it's easy to lose track: which one moved today, what's half-finished, what never got pushed, which AI agent is waiting on you. Workspace is a dashboard and desktop app that answers that at a glance. It's built for one developer (its owner) working across a folder of projects, with AI coding agents (Claude, Codex) doing a lot of the work.

## What it does

- **All projects on one page.** A year of activity as a heatmap, a card per project with its recent rhythm, and a feed of the latest commits across everything.
- **A page per project.** Its story (README and status notes), its history, work not yet saved or shared, open pull requests and test results.
- **Agents in the app.** Start Claude, Codex or a plain terminal right inside a project, as live tabs that keep running in the background. When one goes quiet you get a notification, and finished work can be sent to your phone.
- **One-click commit.** An AI reads your unsaved changes, explains them in plain words and suggests a message before anything is pushed.
- **An orchestrator.** Give it a goal; it splits the work into tasks and hands each to the best-value AI model.
- **A public window.** A read-only snapshot of the dashboard is published online and kept up to date, with private details left out.
- **Shared toolkit.** The agent skills, helpers and terminal setup that go with it live here too.

## Screenshots

The home page: activity across all projects, project cards and recent commits.

![Workspace home page](docs/screenshots/home.png)

A project page: summary, quick-start buttons for agent sessions, stats and activity.

![A project page](docs/screenshots/project.png)

Built with Python, plain HTML/CSS/JavaScript and Electron.

## For developers

Setup, the desktop app, the public snapshot and how the pieces fit: [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).
