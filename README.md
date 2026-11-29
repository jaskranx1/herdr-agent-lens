# Agent Lens for Herdr

See what your AI coding agents are doing, understand what they changed, and review it before
you keep it. Agent Lens is a [Herdr](https://herdr.dev) workspace with four modes:

- **Build**: a rich, live view of a Claude Code or Codex session (prompts, edits as diffs,
  commands and their output, the plan), with a composer to talk to the agent.
- **Understand**: plain-language explanations of the current change, pitched at beginner,
  intermediate or advanced level (on click, AI-generated and labelled as such).
- **Changes**: a split or unified diff reviewer with personal per-file review marks.
- **Activity**: the agent's timeline, step by step.
- **Git panel**, laid out like VS Code's Source Control: a message box and one main button
  (Commit, with Commit & Push / Commit & Sync; Sync Changes 1↓ 2↑ or Publish Branch when there's
  nothing to commit), Staged Changes and Changes with stage / unstage / discard per file, a Graph of
  every branch (colored lanes, forks and merges, each commit marked pushed / not pushed / to pull),
  Branches (switch, create, delete merged), Publish to GitHub, and GitHub: the branch's pull
  request, reviews and checks (with the GitHub CLI), plus links to the repo, Actions and issues.
  The mode bar shows ↑ not pushed / ↓ to pull next to the branch everywhere.
- **Publish to GitHub**: a project with no remote gets a Publish card: one click with the GitHub CLI
  (public or private), or create it on github.com and paste the URL.

A sidebar lists your Projects and The Crew (every agent and its status). Dusk-toned look.

![Agent Lens](preview.png)

## Install

Ask an agent in Herdr: *"add the layout from github.com/jaskranx1/herdr-agent-lens"*, or by hand:

```sh
git clone https://github.com/jaskranx1/herdr-agent-lens
cd herdr-agent-lens
cp layouts/agent-lens.json layouts/agent-lens.svg ~/.config/herdr-app/layouts/
cp themes/agent-lens.json ~/.config/herdr-app/themes/
cp -R mods/agent-lens ~/.config/herdr-app/mods/
herdr-app check ~/.config/herdr-app/mods/agent-lens
herdr-app do layout.switch --name agent-lens
```

Don't overwrite a `agent-lens` you already have: rename the folder and the `mod` names in the
layout first. Back to Herdr's own look any time with **⌘⇧L** (`layout.switch --name main`).

**Remove:** switch back to `main`, then delete `layouts/agent-lens.*`, `themes/agent-lens.json`,
`mods/agent-lens/` and `data/agent-lens/` from `~/.config/herdr-app/`.

## Requirements

- Herdr (desktop app). macOS is the main target; Linux works except pasting images/files from
  the clipboard (that uses macOS `osascript`).
- `git` for Changes and Understand.
- Optional: the [GitHub CLI](https://cli.github.com) (`gh`, signed in) for pull request status
  and checks in the Git panel.
- Optional: [Claude Code](https://claude.com/claude-code) (rich Build view, Activity, and the
  on-click AI explanations) and Codex (rich Build view). Other agents show their live screen.

## Lite mode (low-end laptops)

On a machine with 4 or fewer CPU cores or under 8 GB of memory, Agent Lens switches to lite mode
by itself: no always-on animations (each one repaints the whole window every frame), polls about
half as often, and smaller first reads of long session logs. Force it from the command palette:
**Agent Lens: Lite mode on / off / automatic**.

## What it can access

Herdr mods are trusted code, so read this before installing. Agent Lens:

- **Runs programs:** `git` (reads take no locks and turn off a repository's fsmonitor / external
  diff / textconv programs; it only writes when you click Commit, Push, Pull, Fetch or a branch
  action), `gh` if installed (`gh pr view` to read; `gh repo create` only when you click Publish), `open`/`xdg-open` for GitHub links, `hc` (Herdr's own CLI: reads agent screens, and types into
  an agent only when you send from the composer), `sh` for small read-only file scripts, and
  `osascript` when you paste into the composer (macOS).
- **Reads files outside its folder:** agent session logs (`~/.claude/projects/`,
  `~/.codex/sessions/`, `~/.codex/models_cache.json`), your Claude Code command and skill
  names (`~/.claude/commands`, `~/.claude/skills`, and the project's `.claude/`), and the git
  repository of the tab you're in.
- **Writes:** Herdr's own folder (pasted images go to `~/.config/herdr-app/data/agent-lens/pasted/`
  and are deleted after 7 days), and your repository only through the Git panel's buttons:
  commit (`git add -A` + `git commit`), push, pull (fast-forward, or rebase that's aborted on a
  conflict), fetch, switch/create branches, and `git branch -d` (refuses unmerged branches).
  It never edits your files and never force-pushes.
- **Network:** the mod makes no web requests itself. Git talks to your remote when you click
  Fetch/Pull/Push (and fetches quietly every 10 minutes while the Git panel is open, once you've
  fetched before). Git never prompts for a password from the panel: a missing login fails with a
  hint. Clicking an Explain / Ask button runs
  `claude -p` locally, which talks to Anthropic with your own Claude Code login. That run is
  read-only (`Read`, `Grep`, `Glob` only; no shell, edits, web, subagents or MCP servers; the
  repository's own `.claude/` settings and `.mcp.json` are ignored; hooks off; not saved).
- Files you attach to an agent on another machine are copied there with `hc put`.

See [SECURITY.md](SECURITY.md) to report a problem.

## How it's built

[RECIPE.md](RECIPE.md) describes every region, behaviour and file, so an agent can rebuild it
from scratch. One mod (`mods/agent-lens/`), one role per layout block (`props.role`).
`projects.js`, `crew.js` and `header.js` are restyled copies of Herdr's shipped `spaces`,
`agents` and `tabs` mods.

## Credits and licenses

- Code and art: see [LICENSE](LICENSE).
- Fonts: Manrope and Space Grotesk, SIL Open Font License (`mods/agent-lens/fonts/OFL-*.txt`).
- Icons: [Lucide](https://lucide.dev), ISC (`mods/agent-lens/icons/LICENSE-Lucide.txt`).
- `projects.js`, `crew.js`, `header.js` are derived from Herdr's shipped mods; Herdr's own terms
  apply to those parts.
