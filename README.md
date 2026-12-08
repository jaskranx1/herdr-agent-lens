# Agent Lens for Herdr

See what your AI coding agents are doing, understand what they changed, and review it before
you keep it. Agent Lens is a [Herdr](https://herdr.dev) workspace:

- **Office**: a pixel-art office across the window (the default view). Each project is a team of
  desks, each agent a developer with a name of their own, the agent's logo on their monitor and a
  face that says how it's doing: thinking while it works, happy when it's done, cross when it
  needs you or a command failed, worn out after a long run, asleep when idle. Click a developer
  to open the agent in a window over the office; click a free desk to start an agent or a
  terminal there. A tab with no agent (a shell, a dev server) gets a desk of its own.
- **Terminal**: a rich, live view of a Claude Code or Codex session (prompts, edits as diffs,
  commands and their output, the plan), with a composer to talk to the agent, or the agent's
  real terminal.
- **Understand**: plain-language explanations of the current change, pitched at beginner,
  intermediate or advanced level (on click, AI-generated and labelled as such).
- **Changes**: a split or unified diff reviewer with personal per-file review marks; opens when
  you click a changed file in the Git panel.
- **Editor**: open any file with **⌘P** (or search them all with **⌘⇧F**), edit it, save with
  **⌘S**. It warns when an agent changed the file meanwhile.
- **Activity**: the agent's timeline, step by step.
- **Git panel**, laid out like VS Code's Source Control: a message box and one main button
  (Commit, with Commit & Push / Commit & Sync, Commit Staged / All and the Amends; Sync Changes
  1↓ 2↑ or Publish Branch when there's nothing to commit), Merge Changes, Staged Changes and
  Changes with stage / unstage / discard per file, a Graph of every branch (colored lanes, forks
  and merges, each commit marked pushed / not pushed / to pull; checkout, branch, tag, cherry-pick
  or revert any commit), Branches (switch, create, rename, merge, rebase, delete), Stashes (apply,
  pop, drop), Publish to GitHub, and GitHub: the branch's pull request with reviews and checks, the
  open pull requests with Checkout (with the GitHub CLI), plus links to the repo, Actions and issues.
  The mode bar shows ↑ not pushed / ↓ to pull next to the branch everywhere.
- **"…" More Actions**: VS Code's menu with Commit, Changes, Pull / Push (Pull from…, Push to…,
  Push (Force), Fetch From…), Branch, Remote, Stash, Tags and GitHub submenus. Anything that needs
  a choice opens a VS Code-style quick pick. Merges and rebases that stop on conflicts show
  Continue / Abort, and each conflicted file can keep the current or incoming version.
- **Clone Repository**: a new project with no repository offers Initialize Repository and Clone
  Repository (pick one of your GitHub repositories or paste a URL, pick a folder, open it as a
  project). Also **Git: Clone** in the command palette, with other **Git: …** commands.
- **Publish to GitHub**: a project with no remote gets a Publish card: one click with the GitHub CLI
  (public or private), or create it on github.com and paste the URL.

The classic view (a sidebar with your Projects and The crew, every agent and its status) is
one click away, bottom right of the office, or **Agent Lens: Classic view** in the command
palette. Warm charcoal look: rounded panels on a dark frame, amber for what's active, teal for selections, violet for AI,
and white primary buttons; the Git graph's branches each get their own color.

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

Optional keys: add this section to `~/.config/herdr-app/keys.json` (it only applies while Agent
Lens is the layout): **⌘⇧C** clean terminal copy, **⌘S** save in the Editor, **⌘P** open a file,
**⌘⇧F** search in files. Without them, use the command palette (**Agent Lens: …**).

```json
"layout:agent-lens": {
  "cmd-shift-c": "agent-lens.copy-clean",
  "cmd-s": "agent-lens.save",
  "cmd-p": "agent-lens.quick-open",
  "cmd-shift-f": "agent-lens.search-files"
}
```

Don't overwrite a `agent-lens` you already have: rename the folder and the `mod` names in the
layout first. Back to Herdr's own look any time with **⌘⇧L** (`layout.switch --name main`).

## Update

Already installed? Ask an agent in Herdr: *"update Agent Lens from
github.com/jaskranx1/herdr-agent-lens"*, or by hand from the folder you cloned it into (clone it
again if you deleted it):

```sh
cd herdr-agent-lens
git pull
cp layouts/agent-lens.json layouts/agent-lens.svg ~/.config/herdr-app/layouts/
cp themes/agent-lens.json ~/.config/herdr-app/themes/
cp -R mods/agent-lens ~/.config/herdr-app/mods/
herdr-app check ~/.config/herdr-app/mods/agent-lens
herdr-app do layout.switch --name agent-lens
```

- Your data stays: review marks, panel and section choices, Lite mode and pasted images live in
  Herdr's own `shared.json`, `localStorage` and `data/agent-lens/`, which the update doesn't touch.
- If you edited files in `~/.config/herdr-app/mods/agent-lens/`, back them up first: `cp -R`
  overwrites them.
- Files an update no longer uses (like the old glow and skyline art) are left in place and do
  nothing. For a clean copy, delete `~/.config/herdr-app/mods/agent-lens/` before the `cp -R`.
- If the window still looks old, switch away and back (**⌘⇧L**, then the `layout.switch` line
  above) or restart Herdr.

### What's new

- **Pixel office:** the sidebar and the full-width terminal give way to one open office at
  night, in deep purple, dark wood and warm lamp light: a plank floor under a plum wall of
  windows on a violet city, hanging lamps, a glass door; a team of desks per project (its sign
  shows the name, machine, branch, how many agents and the most urgent state), and around them
  planning boards, a kitchen, a lounge with a purple sofa, a meeting table with a screen, a
  library with a cat asleep and a copy corner (the floor scrolls when they need the room). It is
  lit like a room at night: warm pools under the hanging lamps and around lit desks, moonlight
  from the windows across the planks, floor lamps and a lava lamp glowing, the floor darker in
  between (still light, also in Lite mode). The art is drawn on a fine grid, two pixels per art
  pixel each way, so small things keep real detail. The
  wall clock shows the real time; a light by the title blinks when an agent needs you. Developers keep their name and desk across restarts (rename with F2 or the desk
  menu). The office lives a little: a "…" that types while an agent works, a zzz over a sleeper,
  a bob when one needs you, steam over hot drinks, the server rack's lights, city windows going
  dark, the cat breathing, the lava lamp; a hop, a shake or an arrival when a face changes. It steps like a flip-book, natively:
  Herdr draws the office again at most twice a second for it, and not at all while the office
  isn't on screen; Lite mode keeps the office still. Arrows,
  Enter, F2, Shift+F10 and Esc work in the office. All the pixel art is original, drawn in code
  by `extras/office-art`.
- **Terminals in the office:** the menu of a free desk or a team's **+** starts a **Terminal**
  as well as an agent, laid out like Herdr's own + menu (Terminal, a line, then the agents). A tab
  with no agent in it (a shell, a dev server) gets a desk of its own: lit, nobody in the chair, a
  terminal sign on the monitor, its name on the card. Click it to open it in the window;
  right-click for Herdr's tab menu (rename, close); F2 renames it.
- **The agent in a window:** clicking a developer opens a window over the office: their
  portrait, name and state with Stop, Restart, Rename and Close, then Terminal (the rich view,
  or the real terminal while it asks you something), Understand and Activity. It takes most of
  the window and everything behind it dims a little; a click on the dimmed part closes it, as do
  ✕ and Esc in the office. Drag it anywhere: it opens there next time. Enter hands the keyboard
  to the agent. Changes opens in it from the Git panel.
- **Editor, ⌘P, ⌘⇧F:** open files by name or search their text, edit, ⌘S saves. A file an agent
  changed while you edit asks before anything is overwritten; files on another machine, binary
  or over 1 MB open read-only or not at all, with the reason.
- **Buttons say why they're off:** every control that can't work right now (Stop with nothing
  running, Restart while it works, Commit with no changes or no message, Explain without Claude
  Code, …) is dimmed with the reason in its tooltip, from one set of rules (`visibility.js`).
- **Fixes:** a step picked in the Agent panel opens and scrolls into view in Activity; Explain on
  an edit step opens Understand at that file; palette Git commands wait for the Git panel instead
  of being dropped; the branch chip always opens the branch picker; the sidebar's collapse
  tooltips no longer claim ⌘B; Understand's ask arrow is off while the box is empty.

- **Three-pane merge, like PyCharm:** on a wide panel a conflicted file opens as Current |
  Result | Incoming, one scroll so the three stay lined up. **»** puts current in the result,
  **«** puts incoming (both = both, in the order you click), **×** ignores a side, the pencil
  lets you type the result, the bulb takes the suggested choice. Nothing is written until
  **Apply**, which also marks the file resolved once no conflict is left. The card view is one
  click away (header toggle) and stays the view on narrow panels. "Open" now works on Linux too.

- **Resolve merge conflicts in Changes:** while a merge, rebase or cherry-pick has conflicts, a
  merge bar shows what's going on (Abort, Commit merge / Continue) and conflicted files come first.
  Each conflict shows Current and Incoming side by side with one-click Accept current / incoming /
  both (either order) / base, ↑ ↓ between conflicts, Undo, Accept all, and **Resolve simple**,
  which settles conflicts where only one side changed, both made the same change, or each changed
  different lines. Mark as resolved stages the file once no markers are left; files deleted on one
  side get Keep / Delete. Edits made elsewhere are never overwritten. Nothing changes when there's
  no merge.

- **This session beside the conversation:** in Build, right of Claude Code (rich view or real
  terminal): time working, last reply, when it started and the branch. It hides while the panel's
  Agent tab is open (that shows the same), and folds away with its button (bring it back from the
  mode bar).
- **"Agent" tab:** the panel's first tab in Build is now called Agent (it was Session); same content.
- **Copy and paste:** select any text in a reply and a small Copy · Quote bar appears (Quote puts
  it in your message as "> …"); ⌘C copies a selection in the rich view; every message, command
  and command output has a Copy button. In the terminal, **⌘⇧C** copies a clean version of the
  selection: no ⏺ ⎿ marks or box edges, no extra indent, wrapped lines joined (⌘C still copies
  exactly). Needs the key in your `keys.json` (see Install), or use "Agent Lens: Copy clean text"
  in the command palette.
- **Narrow windows:** the message box's toolbar shortens its pills when the conversation is narrow
  instead of cutting them off.
- **No more blank conversation:** switching between agents, or Agent Lens reloading, used to show
  an empty view for a few seconds while the session log was read again; it now shows the last
  known conversation at once and updates it. A big step in the log (a screenshot) no longer wipes
  the earlier conversation, and image data is skipped when reading.
- **Usage limits with your own status line:** the limits script can now run your existing status
  line after it (see Usage limits).

- **Much lighter on CPU:** nothing loops any more. Pulsing status dots, "breathing" lines and the
  spinning ring in the crew list each repainted the whole window ~30 times a second; with a big
  repository open that kept Herdr at 50–86% of a core (measured on a 1920 px window). Now the one
  working spinner steps 4 times a second, and Herdr idles at 3–16%.
- **Build feels faster:** new steps appear within about a quarter second (Agent Lens watches the
  session log's folder instead of polling every 2 s), and only the three newest edit cards start
  open (older ones open with a click), so each frame has far less to lay out.
- **Lite mode switch** in the sidebar, above Settings (see Lite mode below).
- **Usage limits instead of the model** in the Session card: your Claude plan's 5-hour and weekly
  limits, each with a meter and its reset time (needs a one-time setup, see Usage limits below).
- **Plain-language errors:** git, terminal and Claude failures say what happened, why and what to
  do (`humanize.js`), with the raw text small underneath, and Fetch/Pull/Push again or Try again
  where it helps.
- **A draft per agent:** text you type for one session no longer follows you to another.
- **Changes:** diffs refresh when a file's content changes even if its line counts don't; switching
  between terminals in one repository keeps everything; untracked files are capped at 500 (an
  unignored virtualenv stays fast); file names like `[id].vue` are taken literally; review marks
  lapse when the file changes again; "Explain" sits in each hunk's header; one line of totals.
- **Understand:** an explanation stays visible (marked "Written for an earlier version", with
  Update) when the agent keeps editing; replies with code blocks parse; the Learn panel updates
  when an explanation finishes; double-clicked questions run once; very large or non-English
  diffs fit; explanations run `claude -p` at medium effort (faster, lighter on your plan).
- **Activity:** messages that start with pasted text show; a compaction shows as "Conversation
  compacted", not as your message; the timeline keeps following new events past 250; coming back
  after a long absence starts cleanly from the end of the log; no duplicate events.
- **Git panel:** an action finishes in the repository it started in even if you switch tabs; the
  private-file guard sees files inside new folders; the graph opens on the current branch in
  repositories with more than 50 branches and never draws a commit on another lane; history caps
  at 500 commits; a failed background fetch backs off instead of retrying; amend/undo are refused
  once HEAD is on any remote; Push (Force) adds `--force-if-includes`; a deleted upstream branch is
  said plainly; Pull (Rebase) uses `--autostash` and aborts only a rebase it started; the commit
  message stays until a commit succeeds; Enter never pushes; switching branches asks first;
  Initialize refuses inside an existing repository; sentence-case headers and one quiet branch
  label per commit row.
- **Linux:** session logs are read correctly (GNU `stat` first), and shortcut hints show Ctrl+Shift
  rather than ⌘.

- **Look:** warm charcoal panels with rounded corners on a dark frame, one amber accent for tabs
  and selection, white primary buttons, green status pills, underline tabs; no glows or skyline;
  a flat brand mark; Geist and JetBrains Mono (both ship with Herdr); hover and press states on
  every control.
- **Git panel:** Clone Repository and Initialize Repository, the "…" More Actions menu (floating),
  Merge Changes with Continue / Abort, Stashes, commit actions in the Graph, branch merge / rebase
  / rename, open pull requests with Checkout, and **Git: …** palette commands.
- **Build / Activity:** a Claude Code tab now shows its own running session (found by its process),
  never another conversation from the same folder.
- **Changes / Understand:** follow a project switch at once instead of showing the previous
  project's folder for a while.
- **Agents:** each agent shows its company's logo: Claude for Claude Code, OpenAI (ChatGPT) for
  Codex, Gemini's sparkle, and Copilot, Cursor, Grok, Kimi and the rest from Herdr's own icons.
  They sit in dark round tiles in the crew and the session card, and before the agent's messages.
- **Conversation:** the Build view reads like a chat: your messages in light speech bubbles on
  the right (attached images and files as named chips, not long paths), the agent's in dark
  bubbles beside its logo, each with its name and time. Everything you say is a bubble: messages
  you send while the agent is still working, the options you pick when it asks you a question, and
  what you type when you turn a step down (before, these showed with no box or not at all).
- **Questions in the terminal:** a menu without numbers (like Claude Code's "Do you trust this
  folder?") now shows as options you can click in Build, not only as screen text.
- **Message box:** a large rounded box whose text area grows with your message (up to 8 lines;
  Enter sends, Shift+Enter adds a line) and one toolbar of pills (attach, agent, Model, Effort,
  Mode, Actions); the round main button is Send, or Stop while the agent works.
- **Glass menus:** menus, pickers and dropdowns float as frosted-looking glass (a translucent
  tint, a light top edge and a soft shadow).
- **Session panel:** a raised white card with the agent, its live context and your plan's usage limits, then the
  numbers you check most (time working, last reply) as tiles, the current task and plan, and recent
  activity. It fits on one screen with no scrollbar: Recent activity shows as many steps as fit, and
  **View all** opens the rest in Activity.
- **Composer:** a message with pasted images or attached files now sends. Before, Claude Code
  could still be turning the images into attachments when Enter arrived, so the message stayed in
  its prompt; Agent Lens now presses Enter again once the agent is idle. A message you already sent
  no longer comes back into the box when Agent Lens reloads.

**Remove:** switch back to `main`, then delete `layouts/agent-lens.*`, `themes/agent-lens.json`,
`mods/agent-lens/` and `data/agent-lens/` from `~/.config/herdr-app/`.

## Requirements

- Herdr (desktop app). macOS is the main target; Linux works except pasting images/files from
  the clipboard (that uses macOS `osascript`).
- `git` for Changes and Understand.
- Optional: the [GitHub CLI](https://cli.github.com) (`gh`, signed in) for pull request status,
  checks and the pull request list, one-click Publish, Checkout Pull Request, and your repository
  list in Clone (cloning by URL works without it).
- Optional: [Claude Code](https://claude.com/claude-code) (rich Build view, Activity, and the
  on-click AI explanations) and Codex (rich Build view). Other agents show their live screen.

## Try the merge conflict resolver

![Resolving a merge in Changes, beside the Git panel](preview-merge.png)

`extras/merge-conflict-demo.sh` makes a small project stopped in the middle of a merge, with every
kind of conflict the resolver handles. Run it again any time to start over.

```sh
sh extras/merge-conflict-demo.sh            # makes ~/merge-demo (or give another folder)
herdr-app do space.new --name merge-demo --folder ~/merge-demo
```

Then click a conflicted file in the Git panel (it opens **Changes**). What to try:

0. **Three panes (wide panel):** in `token.ts`, press **»** then **«** on conflict 1: the result
   gets both, in that order. Pencil to type it, ↺ to start over, then **Apply and mark resolved**.
   The steps below use the card view (toggle in the header).
1. **`src/auth/token.ts`, conflict 1:** both sides rewrote `isExpired`. Compare Current and
   Incoming, show the base (clock icon), then pick Current, Incoming, Both or ⇅ (both, incoming
   first). **Undo** puts it back.
2. **`token.ts` conflict 2 and `src/config.ts`:** each side changed a different line. The card
   says so; **Accept merged** or **Resolve simple** takes both edits line by line.
3. **Accept all ▾:** one side in every conflict, or one side's whole file.
4. **Mark as resolved** turns on once a file has no conflicts left; the file leaves the list.
5. **`web/legacy-login.md`:** deleted on the incoming branch, changed on main: Keep file or Delete file.
6. **Commit merge** turns on when no file has conflicts. Or **Abort merge** (press twice) to go back.
7. Edit `token.ts` in an editor while it's open, then press a choice: Agent Lens refuses to
   overwrite your edit and reads the file again.

The demo commits as "Demo <demo@example.com>" inside its own folder only. Delete the folder (and
close its project in Herdr) when you're done.

## Lite mode (low-end laptops)

Agent Lens has no looping animations (each one repaints the whole window about 30 times a
second; only a face's little move in the office runs one, for under a second). The office's
motion steps like a flip-book instead, at most twice a second: measured on a Mac, Herdr used
14.0% of a core with the office moving, 12.3% with it still (30.9% when an earlier office's
motion ran as loops). Lite mode goes further: the office stands still (no steam, lights, cat or
moving bubbles, faces change without their little move; the clock still keeps time), the working
spinner stands still, agents and git are checked about half as often, and long session logs
are read from their last 1 MB instead of 3 MB. On a machine with 4 or fewer CPU cores or under 8 GB of memory
it turns on by itself.

Turn it on or off with the **Lite mode** switch (bottom right of the office, or in the sidebar
above Settings; "Auto" next to it means it's chosen for this computer), or from the command palette: **Agent Lens: Lite mode on /
off / automatic**.

## Usage limits (optional)

The Agent card shows your Claude plan's 5-hour and weekly limits. Claude Code reports them only
to status line scripts, so set one up once:

```sh
cp extras/usage-limits-statusline.sh ~/.claude/
chmod +x ~/.claude/usage-limits-statusline.sh
```

Then add this to `~/.claude/settings.json` (it needs `jq`):

```json
"statusLine": { "type": "command", "command": "~/.claude/usage-limits-statusline.sh" }
```

The script prints nothing (your terminal looks the same) and saves the latest figures to
`~/.claude/usage-limits.json`. They appear after Claude's next reply, on Claude.ai plans only.

**Already have a status line?** Keep it: put the script in front of your command, and it passes
the same input on and shows your status line as before:

```json
"statusLine": { "type": "command", "command": "sh ~/.claude/usage-limits-statusline.sh bash ~/.claude/my-statusline.sh" }
```

## What it can access

Herdr mods are trusted code, so read this before installing. Agent Lens:

- **Runs programs:** `git` (reads take no locks and turn off a repository's fsmonitor / external
  diff / textconv programs; it only writes when you click a Git panel action), `gh` if installed
  (`gh pr view`, `gh pr list`, `gh repo list` and `gh auth status` to read; `gh repo create`,
  `gh repo clone` and `gh pr checkout` only when you click Publish, Clone or Checkout),
  `open`/`xdg-open` for GitHub links, `hc` (Herdr's own CLI: reads agent screens, and types into
  an agent only when you send from the composer), `sh` for small read-only file scripts, and
  `osascript` when you paste into the composer (macOS).
- **Reads files outside its folder:** your plan's usage limits (`~/.claude/usage-limits.json`, if
  you set up the status line script), agent session logs (`~/.claude/projects/`, watched for
  changes while Build shows them,
  `~/.claude/sessions/` to tell which session a terminal runs, `~/.codex/sessions/`,
  `~/.codex/models_cache.json`), your Claude Code command and skill
  names (`~/.claude/commands`, `~/.claude/skills`, and the project's `.claude/`), and the git
  repository of the tab you're in.
- **Writes:** Herdr's own folder (pasted images go to `~/.config/herdr-app/data/agent-lens/pasted/`
  and are deleted after 7 days), and git repositories only through the Git panel's buttons and
  **Git: …** commands: commit and amend (refused once pushed), undo last commit, push, pull, fetch,
  sync, merge and rebase (left for you to Continue or Abort on a conflict), cherry-pick, revert,
  stash, tags, remotes, branches (`git branch -d` refuses unmerged work; Force delete and deleting
  a remote branch or tag ask first), keeping the current or incoming side of a conflicted file,
  `git init` (never in a home folder) and `git clone` into a folder you pick. Discard and Discard
  All ask first. It force-pushes only from **Push (Force)**, after a confirm, with
  `--force-with-lease --force-if-includes` (it refuses if the remote has commits you haven't
  integrated, even after a background fetch). It never edits your
  files' contents itself.
- **Network:** the mod makes no web requests itself. Git talks to your remote when you click
  Fetch/Pull/Push/Clone (and fetches quietly every 10 minutes while the Git panel is open, once you've
  fetched before). Git never prompts for a password from the panel: a missing login fails with a
  hint. Clicking an Explain / Ask button runs
  `claude -p` locally (at medium effort), which talks to Anthropic with your own Claude Code login. That run is
  read-only (`Read`, `Grep`, `Glob` only; no shell, edits, web, subagents or MCP servers; the
  repository's own `.claude/` settings and `.mcp.json` are ignored; hooks off; not saved).
- Files you attach to an agent on another machine are copied there with `hc put`.

See [SECURITY.md](SECURITY.md) to report a problem.

## How it's built

[RECIPE.md](RECIPE.md) describes every region, behaviour and file, so an agent can rebuild it
from scratch. One mod (`mods/agent-lens/`), one role per layout block (`props.role`).
`projects.js`, `crew.js` and `header.js` are restyled copies of Herdr's shipped `spaces`,
`agents` and `tabs` mods. The office is `office.js` (faces from `mood.js`, people from
`store.js`), the agent window `ctx.js` (`openPopup`) and `sheet.js`, the rules `visibility.js`,
the Editor `editor.js` and `finder.js`. The office's sprites are drawn by `extras/office-art`
(Node 18+, no packages): run `node extras/office-art` to redraw `mods/agent-lens/office/*.png`
(the sprites and the see-through layers the office animates), or `node extras/office-art
preview.png` for a picture of an office.

## Credits and licenses

- Code and art: see [LICENSE](LICENSE). The office's pixel art is original, drawn in code by
  `extras/office-art` (no game or asset-pack art).
- Pixel-art helpers: the [codixel](https://github.com/mankidev/codixel) core, MIT
  (`extras/codixel/pixel.js`, `extras/codixel/LICENSE`).
- Fonts: Geist and JetBrains Mono, which ship with Herdr.
- Icons: [Lucide](https://lucide.dev), ISC (`mods/agent-lens/icons/LICENSE-Lucide.txt`).
- Agent logos (Claude, OpenAI, Gemini): [LobeHub icons](https://github.com/lobehub/lobe-icons),
  MIT (`mods/agent-lens/logos/LICENSE-LobeHub.txt`). The marks belong to their companies and are
  shown only to say which agent is running.
- `projects.js`, `crew.js`, `header.js` are derived from Herdr's shipped mods; Herdr's own terms
  apply to those parts.
