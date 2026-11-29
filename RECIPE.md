# Agent Lens

A Herdr workspace for watching, understanding and reviewing what your AI coding agents do.
A sidebar with your Projects and The Crew (every agent and its status); session tabs; and a
mode bar that switches the work area between a rich live view of the agent's session (Build),
plain-language explanations of the current change (Understand), a diff reviewer (Changes) and
the agent's timeline (Activity), with a context panel that follows the mode. ported from the Figma Make design "Redesign Herdr Workspace", then unslopped: graphite, one accent.

## What you see

- **Theme** `themes/agent-lens.json` (unslopped 2026-11-29): graphite neutrals, sidebar/panel
  `#0f0f10`, canvas `#141415`, surface `#19191b`, popover `#1f1f21`, raised `#232325`, terminal
  `#111112`, borders `#232325` / `#2c2c2f`, text `#ededed` / `#a1a1a6` / `#85858b`. One accent,
  cobalt `#6e9bff` (text on it `#0b1430`; `c.pink` in code is this accent), used only for the main action, the selection and focus. Cyan, purple, champagne
  and coral live in ANSI and appear only in content (code highlighting, Git graph lanes, file
  states), never in the chrome; status: working cyan, blocked `#e9b66f`, done `#4cc38a`. Fonts:
  Manrope (UI, weights 400/500, 600 rare) and JetBrains Mono (figures, meta); `F.display` is an
  alias of Manrope. Sentence case everywhere, no tracked caps, no glows.
- **Focus:** the agent you are watching and the active tab are a raised surface with a hairline
  outline; no other marks.
- **Radius:** keycaps and tags 4, controls and rows 8, segmented tracks 10, cards 12, big cards 16.
- **States:** every control has hover (a 4–5% white step) and press (`.active`, a deeper step);
  primary buttons darken on press. GPUI transitions only opacity and size, so colors switch
  instantly.
- **Sidebar** 240px: brand row 60px (flat cobalt sunset mark 28px, "Agent Lens" 15px, collapse button
  on hover); Projects (32px rows, 18px mono letter tiles, accent bar + neutral fill on the active
  one, "N active" and a status dot); The crew (48px rows: 26px tile with status dot, name +
  vendor, "Running · task", context tokens on the right); footer 184px: Machines, Add machine,
  Settings. Below 160px it is a rail of tiles.
- **Header** 52px: project chip (current space), session tabs (32px pills), +, a 244px search
  box that opens the command palette, panel toggle.
- **Mode bar** 48px: segmented Build / Understand / Changes / Activity; the shown agent, its
  status and running time, and the branch.
- **Context panel** 344px: header with Context / Files / Git; Context shows Session (Build),
  Learn (Understand), Review (Changes) or Details (Activity). Files is Herdr's own panel; Git is
  Agent Lens's (`gitpanel.js`, below).

## How it behaves

- Agent status: working = cyan "Running" with a pulsing dot, blocked = amber "Needs input",
  done = green "Done", idle = grey.
- Build shows the **rich session view** (`live.js`) for a Claude Code tab: your prompts, the
  agent's messages, grouped reads, edit cards (line diff of the edit, line numbers when the new
  text is still in the file, Explain / Copy / Open in Changes), command blocks (status, exit code,
  duration, output), the plan, the live "working…" line read from the terminal screen
  (`hc read`), a Needs-input card (numbered choices pressed with `hc keys` when the screen shows
  them) and the design's composer (`hc send` to send, `hc keys esc` to interrupt, `hc keys
  shift+tab` for the permission mode). Build picks its child by itself (`syncBuild` in
  `ctx.js`): the focused pane runs any agent → rich view (`live`); a shell or a dev server →
  the real terminal (`build`, which gets the keyboard). Claude Code and Codex are drawn as cards
  from their own session logs (`agentlog.js`, `codexlog.js`: `~/.codex/sessions/**/rollout-*.jsonl`,
  matched by folder); other agents from their live screen.
- Composer settings (`agents.js`): Model / Effort / Mode dropdowns, per agent. Claude Code:
  `/model <alias>`, `/effort <level>`, Shift+Tab until the screen shows the mode (back to the
  start if it never does). Codex: its own model list (`~/.codex/models_cache.json`), `/model`
  then its two menus, `/approvals` (else `/permissions`) for Read only / Auto / Full access,
  Shift+Tab for plan mode; only between turns. Commands are typed, and Enter is pressed only
  when the agent's command menu lists them; otherwise they're erased. Other agents: no settings.
- Understand/Changes/Activity are stack children
  (`layout.select {stack: "workbench"}`), also in the palette as "Agent Lens: … mode".
- Changes: `git status`/`git diff HEAD` of the shown tab's folder; split or unified; per-file
  review marks are personal (`shared("lens.reviews")`), never commits.
- Understand: summary from git; "Explain these changes", code actions (Explain this code,
  function, line by line, why, what if removed, dependencies, example, edge cases), hunk notes,
  "Ask about changes" and file explanations run `claude -p` only on click, read-only
  (`--tools Read,Grep,Glob`, hooks off, no session saved), labelled AI-generated.
- Activity, Session and Details read the agent's Claude Code transcript
  (`~/.claude/projects/<folder>/<session>.jsonl`, found by the running session's ID: `hc get`
  gives the terminal's foreground pid, `~/.claude/sessions/<pid>.json` its `sessionId`; if that
  is unknown, matched by the session title only, never just the newest in the folder). Other agents show "Not reported by this agent".

## Built from

`layouts/agent-lens.json` (root row: `sidebar` column [brand, projects, crew, footer] | `work`
column [header, `work-body` row [`workbench-col` [modebar, `workbench` stack: build (tab
active) / understand / review / activity] | `panel` [panel-head, `panel-body` stack: intel /
files / changes]]]). One mod, `agent-lens`, with `props.role`. `projects.js`, `crew.js` and
`header.js` are restyled copies of the shipped `spaces`, `agents` and `tabs` mods (their logic
unchanged). Data: `git.js`, `store.js` (git), `agentlog.js`, `codexlog.js`, `session.js` (session
logs), `agents.js` (per-agent settings and the screen reader),
`ai.js` (headless Claude). Art: `art/brandmark.svg` (flat, one color). Fonts: OFL TTFs in
`fonts/`. Icons: Lucide (ISC) in `icons/`.

## Watch out

- GPUI has no CSS gradients on elements or letter spacing; the look uses neither (no glows, no
  tracked caps).
- Diffs over 3,000 lines are cut; 400 rows show until "Show all".
- Switching projects: the tab's reported folder lags the switch by a moment, so Changes and
  Understand re-check the folder on every redraw (`refresh` in `store.js`), and only the newest
  read may write (`S.gen`): an older read of the previous folder never lands on top of it.
- Claude Code doesn't record its context window size, so context is shown in tokens, not %.
- Herdr can't restyle text inside a terminal; the rich view is a separate drawing of the same
  session from its transcript, so it lags the terminal by about a second.
- The design's Workspace switcher, Mission History, machine latency, "Auto mode" toggle and a
  separate agent composer have no Herdr equivalent and are left out.

## Composer (Build's message box)

- Empty box = key mode: the view holds the keyboard and ↑ ↓ ← → Enter Esc Tab Shift+Tab
  Backspace Ctrl+C (and a menu's numbers when the agent's screen shows one) go to the agent with
  `hc keys`; typing a letter starts a message. A click on the view (no draft) returns to key mode.
- "/" opens the agent's commands (`commandsOf` in `agents.js`: Claude Code's built-ins plus
  your `~/.claude` and project commands and skills; Codex's built-ins). Tab/click completes,
  ↑ ↓ choose, Enter sends. Simple commands are typed key by key (`sendText`), the rest pasted.
- After a slash command: `/clear`, `/new` (`CLEARS`) empty the view until the agent's new log
  appears; a picker or panel it opens (`panelOpen`: Claude Code's prompt box is gone, or a
  numbered menu) shows the real terminal (`showTerminalFor`) until its prompt is back
  (`watchRaw`, every second), then the log is looked up again (a resumed session). The view's
  Terminal button keeps the terminal until "Rich view" in the mode bar. A menu found open
  otherwise gets a banner with "Open terminal". Command output shows as a "›" card.
- Claude Code calls its default permission mode "Manual" ("manual mode on").
- Attachments: paperclip (`pickFiles`), drop on the view (`on_drop`), ⌘V in key mode or an
  image/file paste into the box (`paste_other`) → `readClipboard` (JXA: copied files, else the
  image saved to `data/agent-lens/pasted/`, kept a week). Sent with the message by
  `withAttachments`: Claude Code gets `@"path"` mentions **first** (a message ending in an @-token
  leaves Claude's file menu open and Enter doesn't send; `hc send` then says `started: false`);
  other agents get the paths. Remote agents: files go beside them with `hc put`.
- AI explanations run `claude -p` through `sh -c 'exec claude "$@" </dev/null'`: with stdin
  left open it waits for input until killed. Code panels draw 200 lines a page ("Show more").
- **Never change an InputState's text from its own `change` handler**, and clear it with
  `set_value("")`: `replace()` only swaps the selection, so `replace("")` on "/" changed nothing,
  fired `change` again, and looped forever (the 79 GB hang of 2026-11-28).

## Keep it light (optimised 2026-11-28 after the window hung the laptop)

Scripts run in QuickJS on the UI thread, every copy re-renders on any live change, and each
redraw repaints the whole window. So:

- Hidden views (a mode not shown, the panel hidden or on Files/Git) render an empty box.
- Polls redraw only when the data changed (`sessionStamp()`, the store's change stamp); the
  screen poll redraws on the parsed working line / mode / question, the timer text at most
  every 3 s; a working agent's screen is read every 2 s, its transcript at most every 2 s.
- Transcripts: one process per poll (size + new bytes), titles grepped only from new bytes,
  context tokens skipped when the file didn't grow. Untracked line counts: one `grep -c -I`.
- `highlight()` caches each line's colored runs and merges same-colored tokens; `lineDiff`
  trims shared lines before its LCS. Answers persist only when one changed (`ai.version()`).

## Git panel (`gitpanel.js`, `gitsync.js`)

The context panel's Git tab, laid out like VS Code's Source Control view: one scrolling column,
flat rows, collapsible CAPS sections (open/closed remembered in `localStorage("git.sections")`).
Top to bottom:

- **Title bar:** "SOURCE CONTROL" (11px, bold) with Fetch (`git fetch --all --prune`), Pull
  (`--ff-only`; `pull --rebase` when diverged, aborted and reported on conflict) and Push / Publish
  Branch icons. Under it the branch, like VS Code's status-bar item: branch icon, `main` (mono),
  `0↓ 1↑` or a green cloud-check (in sync) or grey cloud-upload (unpublished); tooltip "Last fetched
  5m ago"; click opens Branches. A 2px accent line breathes while an action runs.
- **Message box + main button** (28px, accent, 5px corners). The button is VS Code's action button:
  "✓ Commit" with a ▾ half (menu: Commit, Commit & Push, Commit & Sync) while there are changes;
  "⟳ Sync Changes 1↓ 2↑" when clean and ahead/behind; "Publish Branch" (`push -u`) when the branch
  has no upstream; a disabled Commit otherwise. Enter in the box runs the button. Commit takes only
  the staged files when any are staged, else every change (`git add -A` first: VS Code's smart
  commit); a grey line says which. Sync = fetch, pull (`--ff-only`, or `--rebase --autostash` when
  both sides moved, aborted on conflict), push. Results show as a green/red note (Dismiss).
- **Publish to GitHub** (only with no remote): accent-edged card. GitHub CLI signed in (`gh auth
  status`, checked a minute at most, local repos): name box, Public / Private, Publish → `gh repo
  create <name> --public|--private --source . --remote origin --push`, warning that public means
  anyone can see it. Otherwise two steps: Open github.com/new (name and visibility filled), paste
  the URL, Connect & push (`git remote add origin <url>`, `git push -u origin <branch>`).
- **STAGED CHANGES** (only when something is staged) and **CHANGES**, each with a round count pill.
  File rows 22px: file-type icon (Lucide shape, language color), name colored by state (modified
  champagne, untracked/added green, deleted red and struck through, renamed cyan), dim folder,
  status letter on the right (M, U, A, D, R, ! for conflicts; staged rows use the index side,
  Changes the work tree side, from porcelain v2's XY). Hover shows row actions: Changes → Discard
  (↺; a second click on "Discard?" / "Delete?" for new files runs `git restore --worktree` or
  `git clean -f -d`), Stage (+, `git add -A -- <path>`); Staged → Unstage (−, `git restore --staged`,
  or `git rm --cached` before the first commit). Section header hover: Review All, Discard All
  (asks), Stage All / Unstage All. Pathspecs are literal (`--literal-pathspecs`, `--`). Click a row:
  opens Changes (review mode) on that file. Up to 300 rows per section.
- **GRAPH** (VS Code's Source Control Graph, `graph.js`): an "All / Current" chip (every branch,
  or HEAD and its upstream) and Fetch. A one-line legend (● pushed, ○ not pushed, amber ○ to pull).
  `git log --topo-order` 60 at a time with parents; rows 26px: lanes 12px wide, 1.5px lines,
  rounded elbows (6px corner, two borders: GPUI has no canvas), accent (cobalt) lane first then champagne,
  cyan, coral, purple, green, blue; the leftmost line keeps its lane and color through
  merges. Dots: filled = pushed, ring = not pushed, amber ring = not pulled, 10px = HEAD, 6px =
  merge. Then the subject (bold on HEAD), the author dim, and ref badges as pills: a local branch
  filled in its lane color with a branch icon (a check for HEAD's), a cloud icon added when its
  remote copy is at the same commit (one badge, as VS Code does), remote-only branches tinted
  with a cloud, tags champagne. Tooltip: hash, author, age, pushed state. Click a row: hash,
  message, files with icons and +/−, Copy hash, Open on GitHub (pushed only); the lanes continue
  beside it. "Load more commits…" at the end. The lane layout is computed once per load.
- **BRANCHES** (closed at first): a "Create new branch…" box (`check-ref-format`, `switch -c`);
  local branch rows (current one tinted, check icon) with `1↓ 2↑`, "local", "gone" and the age;
  click switches (`git switch`); hover × then "Delete?" runs `git branch -d` (refuses unmerged
  work). REMOTE ONLY rows: click checks out (`switch --track`).
- **GITHUB** (GitHub remotes, closed at first): owner/repo beside the title; the branch's pull
  request card (state, checks, review via `gh pr view`, local repos only, cached a minute) or
  "Create Pull Request for <branch>" (the compare page); link rows to Repository, Commits,
  Pull Requests, Actions, Issues (`open`/`xdg-open`, github.com URLs only). Without `gh`: an
  install line.
- **No repository** (VS Code's welcome view): "Initialize Repository" (`git init`, never in a home
  folder or `/`) and "Clone Repository".
- **Clone** (only on the no-repository screen of a new project, and "Git: Clone" in the palette): a quick pick of your GitHub repositories
  (`gh repo list`), or a typed URL / owner/name; then the OS folder picker ("Select as Repository
  Destination"; on a remote machine a typed absolute path). `gh repo clone` for GitHub when the CLI
  is here (private repos use your login), `git clone` otherwise; refuses an existing folder. Then
  "Open" (`space.new {name, folder}`) or "New tab" (`tab.new {folder}`).
- **"…" More Actions** (title bar), VS Code's menu, floating (a `Popover`: outside click and Esc close it): Pull, Push, Checkout to…, Fetch, then
  submenus Commit (Commit Staged / All, Undo Last Commit, the three Amends; refused once pushed),
  Changes (Stage / Unstage / Discard All), Pull, Push (Sync, Pull (Rebase), Pull from…, Push to…,
  Push (Force) = `--force-with-lease` after a confirm, Fetch (Prune), Fetch From…), Branch (Merge…,
  Rebase Branch…, Create Branch / From…, Rename…, Delete…, Delete Remote Branch…, Publish), Remote
  (Add / Remove), Stash (Stash, Include Untracked, Staged, Apply / Pop Latest, Apply / Pop / Drop
  Stash…, Drop All), Tags (Create, Delete, Delete Remote, Push Tags), GitHub (Checkout Pull
  Request…, Create Pull Request, Open on GitHub). Choices that need input use the panel's quick
  pick, floating under the title bar (a `Popup`, so nothing moves) (filter box + list, ↑ ↓ Enter, Esc closes; `listOf()` in `gitsync.js` reads the list on
  demand). Destructive ones ask first.
- **MERGE CHANGES** (unmerged files) with Current / Incoming (`checkout --ours/--theirs` + add) and
  Stage per file; a "Merge (Rebase, Cherry-pick, Revert) in progress" box with Continue (refused
  while conflicts remain) and Abort. The state comes from the same process as the fetch time.
- **STASHES** (closed at first): `git stash list`, Apply / Pop / Drop per row.
- **Graph commit:** Checkout (Detached), Create Branch…, Create Tag…, Cherry Pick, Revert (asks),
  Copy Commit ID, Open on GitHub. **Branch rows:** Merge into / Rebase onto the current branch,
  Rename, Delete; remote rows: Delete on the remote (asks). A refused unmerged delete offers
  "Force delete".
- **GitHub:** open pull requests (`gh pr list`, once a minute while open) with Checkout.
- Every action runs with `GIT_EDITOR=true` so nothing waits for an editor.
- **Mode bar:** the branch chip shows ↑N (accent, not pushed), ↓N (amber, to pull), a green
  cloud-check when pushed, a grey cloud-upload when unpublished; tooltip in words; click opens the
  Git panel. Fed by `shared("lens.sync")`, written only when it changes.

Cost: one `git status --porcelain=v2 --branch -z` answers branch, upstream, ahead/behind and files
(every 3 s while the panel shows, 15 s otherwise, doubled in lite mode); `git remote -v` once a
minute; history and branches only while their section is open and HEAD/upstream moved. While the panel
shows and you've fetched before, it fetches quietly every 10 minutes. Actions run one at a time,
on a click only, with `GIT_TERMINAL_PROMPT=0` (a missing login fails with a hint instead of
hanging); git's errors are rewritten in plain words.

**Commit safety (Git panel):** a repository whose root is a home folder (`~`, `/Users/<name>`,
`/home/<name>`, `/root`) or `/` gets a red "This is your whole home folder" card with the
`rm -rf "<root>/.git"` undo, and no commit, push, publish or connect (refused in the actions too).
Before committing (or staging), the change list is read again; files that look private (`.ssh/`, `.aws/`,
`.gnupg/`, `id_rsa`/`id_ed25519`, `.env*` except `.env.example`-style, `.netrc`, `.npmrc`,
`credentials`, `*.pem`/`*.key`/`*.p12`, shell histories, Keychains) stop the commit with their
names and a .gitignore hint, and the commit box shows them in red with Commit off. More than
2,000 changed files also stops it ("check you're in the right folder").

## Lite mode (low-end laptops)

`perf.js`. Palette: "Agent Lens: Lite mode automatic / on / off" (`agent-lens.lite-*`, handled by the
mode bar copy's `nextCommand()`); the choice is `shared("lens.lite")`. Automatic (the default) turns
it on when the machine has 4 or fewer CPU cores or under 8 GB of memory (`lens.lowEnd`, read once
per start with `sysctl` on macOS, `nproc` and `/proc/meminfo` on Linux). Lite mode:

- No always-on animation: status dots stay still, spinners show a fixed ✻, the crew's working
  ring doesn't turn, placeholders and the "working…" line don't pulse, meters jump instead of
  sliding. Each of those repaints the whole window every frame.
- Polls run about half as often (`skipTick`, `age()`): the Build view every 2 s (a pending
  question still every 1 s), the sidebar's git check once a second, session and git refreshes
  at twice the age, the crew's context every 40 s.
- A transcript is first read from its last 1 MB instead of 3 MB.
- Every timer skips its work while the window is hidden.

## Safe on other people's repositories

- Git reads run with `core.fsmonitor=false`, `--no-optional-locks`, `--no-ext-diff` and
  `--no-textconv`, so a repository's config can't make Agent Lens run its programs.
- `claude -p` explanations: `--tools Read,Grep,Glob`, no Bash/Edit/Write/Web/Task,
  `--strict-mcp-config` (no MCP servers), `--setting-sources user` (a project's
  `.claude/settings*.json` and `.mcp.json` are ignored), hooks off, no session saved.
- Shell scripts take paths as `"$1"`/`"$@"` arguments, never spliced into the script text.
- The mod makes no web requests (no `fetch`). Outside programs it runs: `git`, `hc`, `sh`,
  `osascript` (clipboard paste, macOS), `open`/`xdg-open` (GitHub links, https://github.com only),
  `gh` if installed (read-only `pr view`), and `claude` only when you click an Explain/Ask action.
  Git talks to your remote on Fetch/Pull/Push clicks and the quiet 10-minute fetch.
  Files go to another machine only when you attach them to an agent running there (`hc put`).

## Done when

`herdr-app check mods/agent-lens` passes; `layout.switch {name: "agent-lens"}` shows the sidebar,
header and mode bar; each mode renders with real data in a git repo; ⌘⇧L returns to `main`.
