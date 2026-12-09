# Agent Lens

A Herdr workspace for watching, understanding and reviewing what your AI coding agents do.
By default a pixel office fills the window (one team of desks per project, one developer per
agent; see "Office view"), and an agent opens in a window over it. The classic view: a sidebar
with your Projects and The Crew (every agent and its status); session tabs; and a mode bar that switches the work area between a rich live view of the agent's session (Build),
plain-language explanations of the current change (Understand), a diff reviewer (Changes) and
the agent's timeline (Activity), with a context panel that follows the mode. ported from the Figma Make design "Redesign Herdr Workspace", restyled warm: charcoal panels, one amber accent.

## What you see

- **Theme** `themes/agent-lens.json` (warm, from the person's reference shots, 2026-11-29): window
  frame and cards `#14130f`, panels `#1a1814`, controls `#262420`, popover `#23221e`, selected row
  `#31302c`, borders `#2a2824` / `#34322e`; text `#f2efe8` / `#a8a49c` / `#8b8985`. Three accents, each
  with a job (`c.primary` / `c.secondary` / `c.tertiary` in `kit.js`): amber `#edb843` (primary;
  `c.pink` is the same) only for the chosen mode in the switchers (its dark
  `accent_foreground`, `c.primaryFg`, on it) and the dots that need you (unexplained changes,
  an update ready); teal `#7fc4c9` (secondary) for selections and current items (current branch,
  your pull request, the highlighted command or pick, selected code lines, menu checks, the Git
  busy line); violet `#a99bd6` (tertiary) for AI and learning (the code question box, the learning
  meter, your prompts in Activity). Menu hovers and the input field stay neutral. Primary buttons
  are near-white `#f7f5f0` with dark text (`solid`). Status: working green `#4ad07f` (shown as a
  soft pill, text on a 14% tint), blocked coral `#f08a5d`, done blue `#8ab4f8`. Code is nearly
  monochrome (keywords `#a8a49c`, literals sand `#e3c48f`); diff rows green 11% / red 14% tints.
  Fonts: Geist (UI, shipped with Herdr) and JetBrains Mono; `F.display` is an alias.
- **Frame:** the root has 8px padding and gaps: the sidebar, the workbench and the context panel
  are separate panels (16px corners, 1px `border`), the top bar sits on the frame with no fill.
  The mode bar and panel head round their own top corners (15px) so nothing pokes out.
- **Agents:** every agent shows its company's logo. Claude Code shows Claude's coral starburst,
  Codex the OpenAI (ChatGPT) mark in warm white, Gemini its four-color sparkle: `logos/*.svg`
  (LobeHub icons, MIT, `logos/LICENSE-LobeHub.txt`), mapped by `program.key` in `BRAND` in
  `kit.js`. Every other agent uses Herdr's own program icon (`program.icon`, already its real
  logo: Copilot, Cursor, Grok, Kimi, Kiro, Amp…): full-color ones as they are, one-color ones in
  their brand tint (`program.tile` when it isn't the plain `#1c1d21`) or warm white
  (`agentGlyph`). In the crew and the session card the logo sits in a dark round tile
  (`agentTile`, 32px / 40px) with the status dot on it; the live view marks the agent's messages
  with the 16px logo. Shells and other programs keep a quiet one-color icon.
- **Conversation (Build's rich view):** your messages are near-white speech bubbles on the right
  (`solid`, dark text, 18px corners with a 6px corner at the bottom right, at most 620px) under
  "You · 14:35"; "@path" attachments at the front of the message show as chips (image or file
  icon and the file name, the path in a tooltip) above the text. The agent's are dark `raised`
  bubbles (6px corner at the top left, toward its logo) beside its logo tile (28px) under
  "Claude Code · 14:34". Short plain replies
  size to their text; longer ones (markdown, code) fill the bubble up to 780px. Reads, edits and
  commands stay as compact rows between them. Every message you send is a bubble, whatever way
  Claude Code filed it: a plain user line; a message typed while the agent works (an
  `attachment` line with `type: "queued_command"` and `origin.kind: "human"` or `humanTurn`;
  notifications and sub-agent hand-backs come the same way and are skipped); the options you
  picked in an AskUserQuestion (`toolUseResult.answers`, "Header: choice" per line, plus notes);
  and what you typed when rejecting a tool call ("…the user said:\n<text>", but not Claude Code's
  own "wants to clarify" text). A queued message that later arrives as a normal line shows once.
  The composer is a 16px-corner `raised` box: agent
  chip, a sans-serif input, attach, Actions and a white "Send" button with the paper-plane icon
  ("Run" with a return arrow for a shell), with the Model / Effort / Mode row under it.
- **Composer (UX pass):** a 24px-corner `raised` box (neutral border, lighter while you type):
  attachments as round chips, then the message in a text area that grows with it from 1 to 8
  lines (`TextareaState.set_auto_grow(1, 8)`, soft wrap; placeholder "Message the agent ·
  / commands", no key hints). Plain Enter is caught by the view's key handler (`onKey`)
  and sends (or picks the highlighted command); Shift+Enter reaches the text area as a new line.
  then one toolbar: + (attach), the agent pill (logo + name), the Model / Effort / Mode pills
  (34px, round), Actions, and the main button at the far right: a 36px round white Send (↑)
  with something to send, a white Stop (■, presses Esc, the agent's interrupt) while it works
  and the box is empty, quiet otherwise. Key hints live in the placeholder and tooltips. Drop
  files on it to attach (Herdr reports no drag-over, so there's no drop-zone highlight).
- **Session card (UX pass):** header (44px logo tile, name, status pill, vendor), details
  (Model, Machine, Branch, Started) under a hairline; "This session" as three tiles (Context,
  Working for / Session, Last reply: figure first, unit or age under it, explanations in ⓘ
  tooltips) and one quiet "From <agent>'s session log" line.
- **Agent tab, main card** (the panel's first tab in Build, called "Agent" since 2026-11-30: it shows
  the agent running in this tab; the top bar's tabs are the sessions): the one bright thing in the panel: a near-white card with 28px
  corners set in a thin off-white bezel (a 4px ring of `solid` at 12% with a 22% edge, 32px
  corners, `shadow_2xl`). Its fill shifts from `#ffffff` to warm off-white `#e8e3d9`
  (`vGradient` in `kit.js`: GPUI paints no gradients on elements and draws images "contain", so
  it's thin bands between two solid strips twice the radius tall, because GPUI caps a corner at
  half an element's height). Dark ink (`solid_foreground`): the logo in a 44px dark circle with
  the 18px name and vendor beside it; "Context ⓘ" with the status pill at the right of the same
  line; the live context as a 42px figure ("829.9k tokens", or "% of window" with a dark meter);
  under a hairline, the plan's usage limits in two columns (`limits.js`): "5-hour limit" and
  "Weekly limit", each a 20px figure, a 4px meter (ink; `#b5502a` at 80%+) and "Resets 23:00" /
  "Resets Thu 02:30". Read from `~/.claude/usage-limits.json`, written by
  `extras/usage-limits-statusline.sh` set as Claude Code's statusLine (Claude Code reports
  `rate_limits` only to status line scripts). Honest states: Reading…, Not reported yet, Reset at…,
  and "<Agent> doesn't report usage limits" for other agents.
- **Agent tab, "This session" (secondary):** a raised dark tray (`raised`, 24px corners, 8px
  padding, 7% hairline) holding two inset tiles (`surface`, 16px corners): Working for (with a
  still green dot while the agent works; "Session" otherwise) and Last reply (28px figure,
  "tokens" beside it, its age under it, ⓘ tooltip). Side by side when the panel is 400px or
  wider, stacked otherwise. Under them quiet rows with icons: Started (history), Branch.
  Figures and units share a baseline by hand (bottom-aligned at line height 1, unit lifted
  2 to 3px) since GPUI doesn't align text baselines.
- **Agent tab fits one screen (no scrollbar):** the person asked for the whole Session view
  without scrolling. Session mode's root is `overflow_hidden` (Learn, Review and Details still
  scroll); the main card is compact (16px padding, 36px logo, 16px name, 34px figure, 26px model
  pill); the two tiles are always side by side (12px padding, 22px figures); "From session log"
  sits at the right of the "This session" title; Current task is at most 150 characters with the
  plan shown as 4 steps around the one in progress (the last 4 once all are done) and a done/total
  count; Recent activity takes the rest (`flex_1`, `min_h(0)`) and shows as many 32px rows as fit,
  counted in its `on_size_change` (window px ÷ `settings().zoom`), notifying only when the count
  changes (its height doesn't depend on its rows, so it settles at once).
- **Floating surfaces** (`glass()` in `kit.js`, the name kept): the Git "…" menu, quick pick and
  Commit ▾ menu, the composer's Model / Effort / Mode dropdowns, the Copy · Quote bar, and the
  Actions, crew-sort and review popups. Solid `popover` (one step lighter than the panels), a 10%
  white hairline, a 12% light line along the top edge, a large soft shadow; rows inside have 8px
  corners (14 outer less 6 padding). They were 84% see-through "glass" until 2026-11-30: GPUI can't
  blur what lies behind an element (Herdr's only blur, the layout's `window_blur`, shows the desktop
  through the whole window), so the page just showed through and read as broken. Popups open with
  `frame: "none"` so Herdr's frame doesn't cover them. Herdr's own menus keep Herdr's look.
- **Tabs:** the mode bar (Terminal · Understand · Activity, Editor and Changes while open) and
  the context panel's head (Agent · Files · Git) are the same segmented switcher
  (`segmented(..., {track: true})` in `kit.js`): a round-ended track (4% white, hairline, 3px
  inset) and the chosen one lifted off it in the primary color with its dark foreground
  (`shadow_md`, a 1px light line along its top edge, 14px ends: the track's 18 less its inset),
  13px labels, no icons. Marks on the chosen segment take its foreground (the Editor's unsaved
  dot, Changes' ✕). In the agent window the mode bar has no line under it and
  is laid out as a page bar: the chosen mode's name (14/500) and the branch chip on the left,
  the switcher on the right ("Rich view", when the raw terminal shows, just before it). (`underlineTabs` is
  unused now.)
- **Focus:** the agent you are watching and the active tab are a raised surface with a hairline
  outline; no other marks.
- **Radius:** keycaps 4, buttons and inputs 10, rows 12, cards and panels 16, chips full.
- **States:** every control has hover (a 4–5% white step) and press (`.active`, a deeper step);
  primary buttons darken on press. GPUI transitions only opacity and size, so colors switch
  instantly.
- **Sidebar** 240px: brand row 60px (flat amber sunset mark 28px, "Agent Lens" 15px, collapse button
  on hover); Projects (32px rows, 18px mono letter tiles, a `#31302c` fill on the active
  one, "N active" and a status dot); The crew ("Running (1)" group labels; 52px rows: 32px round avatar with status dot, name +
  vendor, "Running · task", context tokens on the right); footer 216px: Machines, Add machine,
  Lite mode (feather icon, "Auto" caption while automatic, a 28×16 switch with the amber track
  when on), Settings. Below 160px it is a rail of tiles.
- **Header** 52px: project chip (current space), session tabs (32px pills), +, a 244px search
  box that opens the command palette, panel toggle.
- **Mode bar** 48px: segmented Build / Understand / Changes / Activity; the shown agent, its
  status and running time, and the branch.
- **Context panel** 344px: header with Agent / Files / Git; the first tab shows Agent (Build),
  Learn (Understand), Review (Changes) or Details (Activity). Files is Herdr's own panel; Git is
  Agent Lens's (`gitpanel.js`, below).

- **This session beside the conversation** (`rail.js`, layout block `rail` beside the `workbench`
  stack in `workbench-row`, 288px, 256–360, drag the edge): only the Agent tab's "This session" tray
  (Working for, Last reply, Started, Branch), with the fold button (`panel-right-close`, 24px) at
  the right of its title, for the rich view and the real terminal alike. Same background as the
  conversation (`term`) and no border, so it reads as a card beside it, not another panel; 16px
  from the top, 8px from the conversation, 16px from the edge; 15px bottom-right corner (the
  workbench's). The white Context + limits card stays only in the Agent tab (the person asked for
  "This session" here, not the whole tab). `syncRail` (ctx.js, with `syncBuild`) shows it in Build
  when the tab has an agent, it isn't folded (`shared("lens.sessionRail")`), and the context panel is
  closed: on the Agent tab it would be the same tray twice, and on Files or Git it goes away too.
  Folded: a `panel-right` button at the right of
  the mode bar brings it back.
- **Copy and paste** (`clip.js`):
  - Rich view: every reply is selectable Markdown (`TextView`), short ones too (their bubble width
    is estimated at 6.9px a character, capped at the column). A settled mouse selection opens a
    floating Copy · Quote bar under it (a `frame: "none"` popup, role `selbar`, `glass()`); Quote
    puts the selection in the message box as "> …" lines in front of the draft
    (`lens.composerFill` with `prepend`). ⌘C copies the selection while the view holds the
    keyboard (`richSelection()`), and from the bar. Bylines ("Claude Code · 14:34", "You · 14:32")
    end with a 20px Copy (the reply as Markdown, your message as typed), command rows have
    Copy the command, and an open command shows "Output · N lines" with Copy output. A copied
    button shows a check for 2 s.
  - Terminal: ⌘C copies exactly (Herdr's `terminal.copy`); ⌘⇧C (`keys.json` `layout:agent-lens`,
    and the palette's "Agent Lens: Copy clean text") copies the selection cleaned by
    `cleanTerminalText`: Claude Code's ⏺ ⎿ ✻ marks and │ ╭─╮ box edges gone, the shared indent
    removed, lines the terminal's width broke joined again (code fences, lists, headings, tables
    and `$` lines kept as they are). A toast says how many lines.
- **Narrow conversation** (rail or panel beside it): the composer measures the view
  (`on_size_change`); under 820px the Model / Effort / Mode pills show only their values and the
  agent pill only its logo; under 600px the agent pill goes (the mode bar names the agent).

## How it behaves

- Agent status: working = cyan "Running" with a still dot (the crew row shows the stepped ✻
  spinner), blocked = amber "Needs input",
  done = green "Done", idle = grey.
- Build shows the **rich session view** (`live.js`) for a Claude Code tab: your prompts, the
  agent's messages, grouped reads, edit cards (line diff of the edit, line numbers when the new
  text is still in the file, Explain / Copy / Open in Changes), command blocks (status, exit code,
  duration, output), the plan, the live "working…" line read from the terminal screen
  (`hc read`), a Needs-input card (numbered choices pressed with `hc keys` when the screen shows
  them; a menu without numbers, like Claude Code's folder-trust prompt "❯ No, exit / Yes, I
  trust this folder", is read from the lines lined up with the "❯" line's text and answered with
  ↑/↓ then Enter; the agent's own prompt box never counts because it has no such neighbours) and the design's composer (`hc send` to send, `hc keys esc` to interrupt, `hc keys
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
- Changes: `git status`/`git diff HEAD` of the shown tab's folder; split or unified; no review
  marks (the mark dropdown, Mark as reviewed, the Reviewed meter and the list's mark icons were removed
  on 2026-11-30 at the person's request). Long lines wrap in both layouts and in Understand's code
  (`highlight(…, wrap)`): nothing scrolls sideways, a line keeps its number on its first row and
  both sides of a split row share its height. A line over 48 characters breaks where text may
  (after spaces, `/ ? & , ; = (`), one over 600 is plain text (minified code), past 4,000 it says
  how many characters are left out. Split pages count rows, not lines: a rewritten block shows its
  removed and added lines side by side on the first page.
- Understand: summary from git; "Explain these changes", code actions (Explain this code,
  function, line by line, why, what if removed, dependencies, example, edge cases), hunk notes,
  "Ask about changes" and file explanations run `claude -p` only on click, read-only
  (`--tools Read,Grep,Glob`, hooks off, no session saved), labelled AI-generated.
- Understand is about the shown agent's own changes by default: "<name>'s changes · N | All
  changes · M" (`lens.understandScope`). Its changes come from its session logs (`authored.js`,
  one grep over the bytes added since the last look, big strings blanked on its machine): Claude
  Code's Edit/MultiEdit/Write results (sub-agent logs too) and Codex's applied patches, split by
  hunk where someone else changed the same file (a hunk with a line it wrote or removed is its).
  A file one of its commands changed counts whole: it last changed while the command ran (its
  folder, for a deleted, new or moved file) and the command names it, or a package manager ran
  and it's a manifest or lock file ("By a command" on the file, with the command). Its earlier
  logs (before a /clear) count while Herdr runs. Explain gets only its hunks; Ask gets them first,
  then every other change, so any change can be asked about. Its files' other hunks: "N more
  changes in this file aren't <name>'s · Show all changes". None of its own: an empty state with
  "Show all N changes". An agent whose log isn't read (Gemini CLI), no log yet, or a log that
  couldn't be read: every change, with a one-line note why.
- Activity, Session and Details read the agent's Claude Code transcript
  (`~/.claude/projects/<folder>/<session>.jsonl`, found by the running session's ID: `hc get`
  gives the terminal's foreground pid, `~/.claude/sessions/<pid>.json` its `sessionId`, and one
  shell call reads it and finds the transcript in any project folder, skipping that search while
  the session is the one already found; if that is unknown, matched by the session title only,
  never just the newest in the folder). Other agents show "Not reported by this agent".

## Built from

`layouts/agent-lens.json` (root row: `sidebar` column [brand, projects, crew, footer] | `work`
column [header, `work-body` row [`workbench-col` [modebar, `workbench-row` row [`workbench` stack: build (tab
active) / live / understand / review / activity | `rail`]] | `panel` [panel-head, `panel-body` stack: intel /
files / changes]]]). One mod, `agent-lens`, with `props.role`. `projects.js`, `crew.js` and
`header.js` are restyled copies of the shipped `spaces`, `agents` and `tabs` mods (their logic
unchanged, except: New project, in the office and the sidebar, is `ctx.js newProject`, which
starts the space in the machine's home (`home()`, or `pwd` there through `exec {on}`), as a
fresh terminal does: `space.new` with no folder starts in the focused terminal's folder, so it
opened the project you were in again; and a top-bar tab click in the office opens the tab). Data: `git.js`, `store.js` (git), `agentlog.js`, `codexlog.js`, `session.js` (session
logs), `agents.js` (per-agent settings and the screen reader),
`ai.js` (headless Claude). Art: `art/brandmark.svg` (flat, one color). Fonts: Geist and JetBrains Mono ship with Herdr. Icons: Lucide (ISC) in `icons/`.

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

## Office view (`office.js`, `mood.js`, `store.js`, `extras/office-art/`)

- **Layout:** the `office` block (weight 1, min 320, radius 16, no border or fill) sits first in
  `work-body`. `setView("office")` (ctx.js) shows it and hides `sidebar` and `workbench-col`;
  `setView("classic")` does the reverse and closes the agent window. Herdr remembers which nodes
  are hidden. The hidden workbench still matters: its stack's active child is `mode()`, the view
  the agent window shows.
- **One floor:** the office draws a single element as wide as the block (`on_size_change`,
  divided by `settings().zoom`) and as tall as its content or the block, whichever is taller,
  inside a vertical scroll. `room()` tiles the back wall along the top (480 x 112 each: a plum
  wall, windows on a violet night city, black pendant lamps throwing warm light down the wall;
  `wallAt(i)`: `wall-0` a print and a hanging plant, `wall-1` the clock over a small shelf,
  second from the left so there is one, `wall-4` a glass door with an exit sign, `wall-3` a
  pegboard, then `wall-0`, `wall-2` a "Design Build Grow" poster, `wall-3` again) and
  `office/floor.png` (480 x 384, red-brown planks) under everything; `FLOOR_BG` fills while tiles
  load. The clock's face has no hands: `clockHands()` draws them as 1px squares (one fine pixel
  each, `FP`: half an art pixel; pixel-perfect lines: hour 8, minute 12, a dark hub with a red
  pin) at `CLOCK` from the time now; a timer draws
  the office again 0.3 s after each new minute starts (also for the durations on labels and
  faces), in Lite mode too. No room boxes, no borders. The night (`room()`, light.js): a plum shade
  over the whole floor (`NIGHT`), then `office/floor-light-<v>.png` (240 x 48 art px, at the
  wall's foot under each wall tile: the baseboard's shadow, the pendant lamp's pool, moonlight
  from the windows); a lit desk (agent or terminal) puts `desk-light` first in its cell
  (`DESK_LIGHT`: from 18 art px left of the workstation, under chair, desk and card); `LIGHTS`
  puts `lamp-light`, `lava-light` and `counter-light` under their pieces, before every piece.
  All still, in Lite mode too.
- **Teams** (`zone()`): a sign row (40px) holding one plate, no wider than the team: color
  square, name (selects the project), machine and branch shrinking first, a divider, the most
  urgent status dot with the agent count (narrow: just the number; none: "No agents", a lone "0"
  read as a glitch), and + for a new agent; right-click opens Herdr's own space menu. Then cells
  of 168 x 158: the workstation (128 x 112) and a name card, a plate the same width on every
  desk (`CARD_W` 164 x 32), one line: logo, the name (up to 72px), then at the right the status
  dot in its tone with quiet words (`CARD_WORDS`: "Working long" is "Long run" and "Command
  failed" is "Failed" there; the tooltip and the window's head keep the full words). The
  project is on the sign above and in the tooltip. A terminal's card: its name, "● Terminal";
  a free desk's: "Free desk", "Start" (or "Away"). The cells are 168 wide so one line fits.
  Up to 4 desks a row (`maxCols`): the agents' seats (a gap is a free desk), then one desk per
  terminal (`terminalDesk`: a tab with no agent and a terminal pane, from `zonesNow`; lit desk,
  empty chair, terminal sign on the monitor; click `openTerminal`, right-click Herdr's tab menu),
  then always one free desk; the sign counts "2 agents · 1 terminal". The last row's free cells
  hold props (`PROPS`: a low bookcase, a plant, the server rack, a coat rack, a snake plant;
  each at most 58 art pixels tall so it never reaches the sign). `place()` puts teams left to right with 56px between them and
  wraps (32px between rows), from 28px margins under the wall.
- **Corners** (`CORNERS`, each once, in order): planning boards (a workflow whiteboard, a task
  board); the kitchen (water dispenser, a counter with an espresso machine, jars, mugs and a
  drinks fridge, a double fridge, a bin); the lounge (tall plant, purple sofa on a rug with a
  coffee table, beanbag, floor lamp); the meeting table (sprint board, a table with six chairs and
  a screen); the library (two tall bookcases, a floor lamp, a letter board, a cat asleep in its
  bed); the copy corner (copier, filing cabinet, plant, lava lamp). `corners()` places them
  piece by piece (12px apart in a set, 40px between sets): first in the floor a row of teams
  leaves free on its right (a set may go on beside the next row), then in rows of their own under
  the last team, spread down the floor the block shows (up to 120px apart); when they don't fit,
  the floor grows and scrolls. Art only. Moving parts (`propArt`, never in Lite mode): the rack's
  lights, steam over the espresso cup (`CUP_AT`), the cat breathing (`cat-breath`), the lava
  lamp's blobs (`lava-flow`): see-through layers of only the pixels that change.
- **Floating controls:** dark pills over the art (`pill()`): title with counts (top left), New
  project (top right), machines with Add machine (bottom left), Lite mode / Settings / Classic
  view (bottom right). Ids the tests use: `office-new-project`, `office-m-<name|local>`,
  `office-add-machine`, `office-lite`, `office-settings`, `office-classic`, `desk-<address>`,
  `term-<pane>`, `free-<space>-<seat>`, `zone-sign-/zone-name-/zone-status-/zone-add-<space>`,
  and in the new-desk menu `office-new-terminal`, `office-new-<agent>`.
- **New-desk menu** (`newAgentIn`, `renderNew`): "New in <project>", **Terminal** (Herdr's
  `tab.new` key as its hint) first, a line, "Start an agent" and the installed agents, then how
  many aren't installed. Terminal runs `tab.new {space}` and opens the window on the new pane
  once Herdr has made it (`startTerminal` looks every 80 ms, up to 2.4 s).
- **A workstation** is four layers in one 128 x 112 box: `chair-<color>.png` (the project's color
  as trim), `dev-<look>-<face>.png`, `desk-<n>.png` (lamp on; `desk-<n>-off.png` for a free desk),
  then the agent's logo on the monitor's plate (`PLATE`) and a bubble (`bubble-*.png`, `zzz.png`)
  beside the head. The card's border is lavender (`LAV`, the office's own accent) for the agent
  the window shows, softer for the keyboard's desk; desks hover lavender too.
- **People** (`store.js`, `localStorage("office.people")`): `{name, look, zone, seat, seen}` per
  agent address. Names are random human names and never imply a look; seats are stable; a
  restart hands its name and seat to the new address (`reserveSeat`). `LOOKS` in
  `extras/office-art/people.js` is indexed by the stored `look`: append to it, never reorder.
- **Faces** (`mood.js` `expressionOf`, `office.js` `faceOf`): thinking while working, happy when
  done, angry when it needs you or a command failed, tired after 45 minutes or near a context or
  plan limit (`limits.js`), sleeping when idle (away after 30 minutes). The same face and words
  show in the agent window's head.
- **Motion:** none in Lite mode (`lite()` is read in `render`). The scene steps like a flip-book,
  never with a loop: a gpui `loop` draws the whole window about 30 times a second while it shows
  (measured with the office open: Herdr at 30.9% of a core with loops, 13.7% stepped, 11.1%
  still). `flip(pic, w, h, pattern, step)` puts a picture after a run of text in a clipped box of
  its own size; `frames()` steps that text natively (render never runs for it; one clock for
  every view, so steps line up and survive redraws) between "" (the picture shows) and a run of
  invisible "M"s wider than the box (it pushes the picture out). Steps are `STEP` (500 ms) or
  twice that, so Herdr draws the office at most twice a second. `FLIPS` ("#" shown): a "…"
  bubble is `bubble-think-1` with `think-dot-2` / `-3` coming in (one dot, two, three); the zzz
  shows at four heights in turn, 2px apart, fainter as it rises; the needs-you bubble at three
  (a bob); a working face (thinking or tired) gets `glow-<look>-<face>` (the screen's light) at
  60%, and the same again on an irregular pattern (what the screen shows changes), turned by the
  look; steam on desks 0, 2, 3 (`STEAM_AT`) and the espresso cup (`CUP_AT`): `steam-0`, then
  `steam-1`; the rack's `rack-leds-0` / `-1`; each wall tile's `wall-<n>-lights` (some city
  windows dark) in 1 s steps, turned by the tile; `cat-breath` (1 s in, 2 s out) and `lava-flow`
  (4 s, 4 s) in 1 s steps; the title's needs-you light (`blink`, steady in Lite mode). A face
  change (`reactions()`) moves smoothly, for under a second: happy hops (`loop` top 0 to -6,
  420 ms, two hops), angry shakes (left ±2, 200 ms, 650 ms), a new agent rises in (drawn at +18px
  and 40% for one frame, then moved to 0 and 100% with 360 ms transitions); one `timer.after`
  ends a hop or a shake. No blinks: a short close needs a step of its own.
- **Keyboard** (the office takes focus on click): arrows move over desks in reading order, Enter
  opens the agent or terminal (or, with the window open, hands the keyboard to it), F2 renames
  (a terminal: its tab), Shift+F10 or the menu key opens the desk menu (a terminal: Herdr's tab
  menu), Esc closes the agent window, else clears the selection.
- **Art:** `node extras/office-art [preview.png]` (Node 18+, no packages) writes every sprite,
  with the [codixel](https://github.com/mankidev/codixel) core vendored in `extras/codixel/`
  (MIT). The look: one light for the whole room, from the top left; a hue-shifted ramp per
  material (darks lean cool, lights warm, all muted); round things shaded round, flat things toned
  by their own structure (plank seams, panels, book spines, a rug's pattern); dither only in a
  thin strip where two bands meet; outlines from each part's own dark, lighter toward the light;
  shadows and lamp or screen light see-through. The people keep the shapes and faces they were
  first drawn with (`people.js` was ported from the first art script and checked pixel for
  pixel); `refined()` shades them, and `developerFine()` takes them to the fine grid (EPX on the
  big shapes only, so eyes, glasses and mouths keep their pixels; then one-pixel glints, outline
  and lit edges, hair strands, shirt creases). Layout is in art pixels (units); every sprite is
  drawn on a grid twice as fine (`Fine` in lib.js: 2 x 2 fine pixels a unit, `fset`/`fR`/`fline`
  for fine pixels; outlines, edges, lines and writing one fine pixel thin; signs in a 5 x 7
  face). A fine pixel is a 2 x 2 block of device pixels shown at 1 logical px, a unit at 2 (`PX`
  in office.js): one to one on a 2x screen, exactly half on a 1x one. A
  workstation is 64 x 56 art px; `DEV_AT` (people.js), `MONITOR` and `PLATE` (workstation.js)
  must match `PLATE` and the "+" position in office.js. Portraits for the window's head are
  24 x 24 crops (shown 48 x 48). `FLOOR_BG` in office.js is the floor tile's average color.
  `light.js` draws the night's light (see-through floor layers: pools, moonlight, halos; flat
  alpha steps, dither only where two meet) and `grade()`, which leans the furniture's darks plum
  (people, wall, floor and lights keep their colors; `gradeOf` in index.js says how much).
  Everything is original and drawn in code: no game or asset-pack art.

## The agent window (`ctx.js` `openPopup`, `sheet.js`)

- **What opens:** `openOverlay({kind: "window", key: "agent-lens.agent", width: 0.8, height:
  0.9, frame: "none", layout})`, a column of the head (role `sheethead`, 64px), the mode bar
  (role `modebar`, 48px) and the body.
- **Its frame is Lens's** (`POP_FRAME` in ctx.js): Herdr's window frame has a fixed radius, so
  the layout's root draws it: 20px corners, 1px `border`, shadow `lg`. Herdr doesn't clip
  blocks to a rounded node (checked 2026-12-08: square block fills poke out of the curve), so
  the head and the mode bar draw no fill in the window (the root's shows, rounded) and the body
  sits in a column with 8px padding: its square corners stay inside the curve (6px put the
  corner on the border's curve). The root's fill is the body's own color (the terminal and the
  rich view: `background`; the other views: `canvas`; theme names), so that margin doesn't show:
  one color, no box around the body (a border on it read as a box). Hairlines under the head
  and the mode bar.
- **The head** (sheet.js): the portrait (48px; an agent's logo, centered, when there's no
  person), the name (15px, 500), the status as a pill in its tone (12% fill), then the project
  as a chip (24px, hairline, its color square) and the program and machine in quiet 12px text;
  the desk actions and ✕ on the right. A shell: its icon, "zsh · no agent in this tab" and the
  branch chip. In the window a faint light line runs along the head's top edge (clear of the
  corners) so the window lifts off the dim (its `lg` shadow barely shows on it). The body follows the mode: Terminal shows the rich view (role `live`) or
  the agent's real terminal (`{terminal: address}`: a picker is open, you asked for it, or it's a
  shell; `openTerminal` passes a terminal desk's address); Understand, Activity, Changes and the
  Editor show their role. Mods inside get
  `props().popup` and `props().overlay`.
- **Changing what it shows:** layout commands can't reach a window's nodes (`layout.select`
  fails there), so a new body opens the window again under the same key: Herdr replaces it in
  place, where it was dropped. `POP {gen, key, id}` in module scope remembers the open one;
  `shared("lens.popup") = {gen}` tells every view (the office's Esc and Enter, the card rings).
  `syncPopup` (run with `syncBuild`) reopens it when Terminal flips between the rich view and the
  real terminal or the agent changes under a terminal. Another rich-view agent needs no reopen:
  the rich view and the head follow the focused pane. What counts as "the agent" there is
  `paneAgent()`: the agent in the tab's focused terminal pane, never the tab's other agent. A
  shell or dev server (no agent) gets only Terminal, its real terminal: no rich view, and the
  mode bar drops Understand and Activity (in the agent window it goes altogether, `popBar`: the
  terminal takes its 48px and the head shows the branch chip, `modebar.js branchChip`; it comes
  back with the Editor or Changes, whose tabs are the way back; `POP.key` includes it); `syncBuild` and `popBody` turn either into Terminal
  when no agent is shown, and `openTerminal` opens on Terminal.
- **Closing:** the head's ✕ closes by the window's own id (`closeSheet(props().overlay)`); Esc in
  the office and the classic view close it too. When Herdr closes it (its terminal ended, a
  layout switch, a newer one in its place) the head's `close()` calls `popupGone(gen)`, which
  ignores a gen that's no longer current. A mod reload forgets `POP`, not the window: the head's
  `init` re-registers it (`notePopup`). If `lens.popup` is cleared while the window is open, its
  head closes it (`closeIfDropped`), except right after `closePopup` already did.
- **The dim behind it** (`openScrim`, sheet.js `Scrim`): Herdr dims only behind dialogs, and a
  dialog would take Esc from the agent's terminal and can't be dragged, so the dim is a window of
  its own: `{kind: "window", width: 1, height: 1, at: {x: 0, y: scrimTop()}, frame: "none"}`, role
  `scrim`, 60% black (Herdr has no backdrop blur: `window_blur` blurs only the desktop behind the
  app's own window). It starts below the top bar (`scrimTop`: the layout's padding and the `tabs`
  block, at the zoom; checked: a window there runs off the bottom, clipped), so the bar's tabs
  still take clicks: in the office a tab click opens that tab in the agent window
  (header.js -> office.js `openTab`: its agent, else its terminal), where a plain `tab.select`
  showed nothing (the workbench is hidden). It opens only with a new agent window, just before it: Herdr puts the window opened
  later on top, and a window replaced under its key stays there (popups and dialogs show above
  both; checked 2026-12-07). A press on the dim closes the agent window (stopped, so Herdr doesn't
  drag the dim); the dim closes itself once `lens.popup` is cleared, or 2.5 s after it opened if
  it never saw an agent window (left over from a reload).
- **Keyboard:** the window doesn't take the keyboard when it opens; the office keeps it. Enter in
  the office hands it to the agent (`lens.focusAgent` focuses the composer; for a real terminal
  `pane.focus {terminal}`). In the window's terminal Esc is the agent's own key.
- **Dragging:** Herdr drags a window by presses its mods don't stop. The head and mode bar drag
  it; main.js wraps every other role in the window in a mouse-down `stop`, so selecting text or
  clicking in the body doesn't move it. Its controls stop their own presses.
- **Head** (`SheetHead`): the developer's portrait with the face at their desk, name, status,
  project, machine and agent; Stop, Restart, Rename and Close (the desk menu's actions, each off
  with its reason from `visibility.js`), then ✕.

## Visibility rules (`visibility.js`)

Every show / hide / disable rule lives here and returns `{show, disabled, why}`; a control that's
off shows `why` as its tooltip (and is dimmed), one that can't apply is hidden. Office and window:
`canStop` (only while working or asking), `canRestart` (idle, done or away; its machine connected;
Herdr knows how to start it), `canStartAgent` (the project's machine connected), `sheetOpen`,
`officeKeys` (what Enter and Esc do now). Editor and finder: `canSave`, `finderRule`, `searchRule`
(2+ characters). Git panel: `gitIdle`, `canCommit` (changed files, no private file held back, a
message), `canPush`, `canContinue`. Explain: `checkClaude` / `canExplain` (Claude Code installed on
that machine). Composer: `settingRule`, `canSend`.

## Editor and finder (`editor.js`, `finder.js`)

- **Finder** (overlay): ⌘P matches file names fuzzily (`git ls-files`, else `find`), ⌘⇧F searches
  their text (`rg`, else `git grep`, else `grep`), results grouped by file; Enter opens the
  Editor at the line.
- **Editor** (workbench child `editor`, a tab in the mode bar while a file is open): Herdr's code
  editor. ⌘S saves through `writeTextFile(path, text, expected)`, which refuses when the file
  changed since it was read: then it asks, overwrite or load theirs. An unsaved dot shows on the
  file and the tab; closing unsaved work asks Save / Don't save / Cancel. An untouched file follows
  the disk; an edited one warns, naming the agent that's working. Files on another machine and
  files near 1 MB are read-only; binary files and files over 1 MiB aren't opened; each says why.
- **Keys:** ⌘S, ⌘P, ⌘⇧F (and ⌘⇧C) need `keys.json` entries under `"layout:agent-lens"` (README);
  the palette has every one. Commands reach shown copies only: the office listens too, since the
  mode bar is hidden in the office view.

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
- **Drafts survive reloads and closing the window:** Herdr restarts every view of the mod when
  one of its files is saved (the chat blinks), and every agent window's views are new ones. A
  view's `localStorage` is its own (a store file per view: a new one for every window), so a
  draft kept there was gone when the window opened again. `drafts.js` keeps every agent's text
  and attachments in `shared("lens.drafts")` `{drafts, attach, at}` (persisted, every view
  reads it) and in module scope between writes: `putDraft` from the change handler (without
  touching the input) and when files are added or removed; the write to shared waits for 0.6 s
  without typing (a timer in `init`: a `setShared` redraws every mod) or the view closing
  (`close`). `init` reads them back (an old `localStorage("lens.draft")` only when none are
  kept). Switching agents saves nothing for the one before (every change was kept as typed; a
  box that's behind, in another view, would wipe it); a box shown takes a newer draft another
  view kept (`seenAt`), unless it's being typed in. Code that sets the text
  itself (`set_value`: clearing after Send, a pasted path, a picked command) saves the draft
  too, since `set_value` doesn't fire `change`; otherwise a sent message came back on the next
  reload. A quick-action fill
  (`shared("lens.composerFill")`) applies only within 10 seconds of being picked, so a reload
  never replaces the draft with an old one.
- **Never change an InputState's text from its own `change` handler**, and clear it with
  `set_value("")`: `replace()` only swaps the selection, so `replace("")` on "/" changed nothing,
  fired `change` again, and looped forever (the 79 GB hang of 2026-11-28).

## No blank conversation (2026-11-30)

The whole mod shares one "shown session" (`session.js`). Switching agents used to empty it until
the new agent's log was found and read (seconds while the Git panel or a big log loaded), and a
reload of the mod (saving any of its files) emptied every view the same way. Now:

- `MEMO`: each agent's last session (up to 8) is put back at once when it's shown again, and the
  read underneath brings it up to date. A find that misses once, or a read that fails, keeps what
  is drawn.
- `sessionSnapshot()` / `restoreSnapshot()`: the rich view saves the shown session (newest 80 steps,
  under 500 KB) to `localStorage("lens.session")` at most every 5 s when it changed, and puts it
  back in `init`, so a reload draws the conversation at once.
- `agentlog.js`: more than the first-read window (3 MB, 1 MB in lite mode) arriving at once (a
  screenshot read by the agent) skips to the newest window but keeps the history parsed so far
  (before, the parser started over and showed only the last few steps). Lines over 100 KB have
  their base64 image data removed before `JSON.parse`.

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

## Merge conflicts in Changes (`merge.js`, `conflicts.js`, 2026-11-30)

Shown only while git has a merge, rebase, cherry-pick or revert in progress, or unmerged files
(a conflicting `stash pop`); otherwise Changes looks as before. Built from what the best tools do:
VS Code's merge editor (Accept Current / Incoming / Both, conflicts remaining, Complete Merge),
JetBrains' merge dialog (resolve simple conflicts, accept a whole side, undo) and GitHub's web
resolver (one click per conflict, Mark as resolved).

- **Detecting:** `git diff HEAD` shows a conflicted file as plain "M" (or not at all when the
  worktree still matches HEAD), so `changes()` in `git.js` also reads `git ls-files -u -z` (index
  only, cheap): each path's stages (1 base, 2 current, 3 incoming) → `status: "conflict"`,
  `stages: "123"`. The branch read became one `sh` that also prints the operation in progress and
  what it's about (MERGE_MSG's first line, or the branch a rebase moves): `data.merge = { op, about,
  conflicts }`. `FILE_STATUS.conflict` = "Conflict", "!", coral.
- **Merge bar** (above the totals): a 32px round badge (git-merge, warning tint; green check when
  all resolved), "Merge in progress" 14px, "Merge branch 'x' · 2 files with conflicts" 12.5px;
  Abort merge (secondary; a second press within 4 s aborts) and Commit merge / Continue rebase
  (primary, off until no file has conflicts; `git commit --no-edit`, `git <op> --continue`, with
  `GIT_EDITOR=true`). Results as a status card under it.
- **File list:** "Conflicts N" first (44px two-line rows: coral dot, name, folder; the count left
  once the file was opened, a green ✓ at 0), then "Changed files". A conflicted file is shown first.
- **A conflicted file** replaces its diff with the resolver. Header: Conflict badge, path, "N
  conflicts left" with ↑ ↓, Undo (this session's resolutions, newest first), Resolve simple (N),
  Accept all ▾ (a floating menu: current / incoming in every conflict, keeping what merged cleanly;
  or one side's whole file via `git checkout --ours|--theirs` + add), Mark as resolved (primary,
  off while markers remain; `git add`). Body: unchanged text with line numbers, folded to 3 lines
  each side of a conflict ("N unchanged lines" opens it); each conflict a 12px card: "Conflict 2 of
  5", its line, a hint when one choice is obvious, then Accept merged (when the hint is a line merge),
  Accept current (teal dot), Accept incoming (blue dot), Accept both, ⇅ both incoming first, and the
  base toggle (history icon). Current (`secondary`, teal) and Incoming (`done`, blue) side by side
  from 720px wide, stacked below; lines on a 6% tint with a 2px edge of their color; the marker
  labels (HEAD, the branch) beside the side names. The base shows under them with Accept base.
- **Three panes** (2026-12-06, the user asked for PyCharm's merge window): from 900px wide the
  default view (header toggle columns-3 / rows-2 → `localStorage("mergeView")`; cards below 900).
  Pane titles Current (marker label) | Result | Incoming (marker label), then ONE scroll of rows so
  the panes can't drift: unchanged text in all three (folded like the cards), each conflict a row
  of five: current, 30px gutter (» chevrons-right in teal, × ignore), result, gutter (« / ×),
  incoming. State is a draft per conflict (`merge.js`: `{ cur, inc: none|applied|ignored, order,
  edited }`, `draftStep` / `draftLines` / `draftFromPick`): applied sides join the result in click
  order, both ignored = base, pencil = a shared TextareaState (typed lines get "\r" back in CRLF
  files, sides applied after typing are appended). Unresolved result shows the base faded. Handled
  sides fade (60% applied, 40% ignored). Nothing writes until **Apply** (`applyDrafts`: one
  `applyPicks` with `{ lines }` picks, then `markResolved` when none is left; Undo still works).
  Drafts are tied to the text read: a file changed on disk drops them with a note. Resolve simple
  / Accept all fill drafts in this view instead of writing.
- **Resolve simple** (JetBrains): both sides the same → that; only one side changed the base →
  that side; same line count everywhere and each line changed by at most one side → line by line
  ("Each side changed different lines", the usual conflict git leaves for neighbouring edits).
- **Base:** when markers have no base (git's default style), one `git merge-file -p --diff3` of the
  index's three stages per file, on demand, matched to the file's conflicts by their two sides.
- **Delete/modify, binary, too large:** a card says what happened ("Incoming deleted this file,
  current changed it") with two choices (Keep file / Delete file, Keep incoming's version, or one
  side's whole file).
- **Safe writes:** `writeTextFile(path, text, expected)`: a file changed meanwhile (an editor, the
  agent) is never overwritten; the card says so and it's read again. Undo writes back only if the
  file is still what Agent Lens wrote. CRLF files keep CRLF; conflicts left alone keep their exact
  lines. Remote projects: whole-file choices only.
- **Light:** a file is read and parsed only when shown and again only when its content hash
  changes; nothing polls; unchanged runs fold; at most 30 conflict cards are drawn (↑ ↓ and
  "Show N more" widen it) and 400 lines per side ("Show all"); files over 4 MB get whole-file
  choices only.
- **Every button uses its own click's cx** (2026-12-01 fix): the card choices, Resolve simple and
  Accept all once called the cx saved from the render, which Herdr rejects later ("cx is no longer
  valid: it was captured during an earlier call and used later"); the step had already marked
  itself busy, so the buttons greyed out with nothing running. `run()` now asks for its timer
  before marking anything busy, so a bad cx can't lock the buttons. Mark as resolved reads the
  file again and refuses while conflict markers remain.
- **Tested through Herdr** (2026-12-01, 17 checks): a temporary overlay mod renders the resolver on
  a throwaway demo, keeps the callbacks the buttons get, and calls them later from timer callbacks
  (a fresh cx, as a click has): Accept incoming / merged / both, Undo, Mark as resolved (refused
  with markers, then staged), Accept all, Use current's whole file, Keep file, Commit merge (two
  parents), Abort (first press asks, second aborts). A hidden window draws no frames, so the test
  forced frames with `herdr-app shot`.
- **Never stuck:** one step runs at a time; while it does, the merge bar shows a spinner and
  "Working…". A step that hasn't answered in 45 s (5½ min for commit / continue / abort) lets go of
  the buttons with a note; its late answer, if any, only refreshes the list.
- **Narrow:** under ~1100px the choices drop "Accept" (Current, Incoming, Both, Merged; full words
  in their tooltips) and the hint truncates, so each card's header stays one line.
- **Demo:** `extras/merge-conflict-demo.sh [folder]` (default `~/merge-demo`) builds a project
  mid-merge with a real choice, two line-by-line conflicts, a delete/modify file and a clean
  incoming change; the README's "Try the merge conflict resolver" walks through it.
- **Tested** (2026-11-30, real repositories): both-modified with base, accept each side, both,
  undo, a refused stale write, the line-by-line merge, CRLF, delete/modify keep and delete, whole
  sides, Abort, a rebase continued to the end, and a merge committed (37 checks).

## Git panel (`gitpanel.js`, `gitsync.js`)

The context panel's Git tab, laid out like VS Code's Source Control view: one scrolling column,
flat rows, collapsible sentence-case sections (open/closed remembered in `localStorage("git.sections")`).
Top to bottom:

- **Title bar:** "Source control" (12px, 500) with Fetch (`git fetch --all --prune`), Pull
  (`--ff-only`; `pull --rebase` when diverged, aborted and reported on conflict) and Push / Publish
  Branch icons. Under it the branch, like VS Code's status-bar item: branch icon, `main` (mono),
  `0↓ 1↑` or a green cloud-check (in sync) or grey cloud-upload (unpublished); tooltip "Last fetched
  5m ago"; click opens Branches. A 2px accent line shows while an action runs.
- **Message box + main button** (28px, accent, 5px corners). The button is VS Code's action button:
  "✓ Commit" with a ▾ half (menu: Commit, Commit & Push, Commit & Sync) while there are changes;
  "⟳ Sync Changes 1↓ 2↑" when clean and ahead/behind; "Publish Branch" (`push -u`) when the branch
  has no upstream; a disabled Commit otherwise. Enter in the box runs the button. Commit takes only
  the staged files when any are staged, else every change (`git add -A` first: VS Code's smart
  commit); a grey line says which. Sync = fetch, pull (`--ff-only`, or `--rebase --autostash` when
  both sides moved, aborted on conflict), push. Results show as a status card (`statusCard`: `raised`, 12px corners, hairline, the icon in a 28px
  round badge tinted 14% with its color, title 13px 500, words 12px, actions under the words, × at the
  top right); the private-files and detached warnings and the merge-in-progress box use the same card.
  The ▾ half opens the Commit menu floating under it (a `Popover`, 236px, rows 28px): it takes no room.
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
  rounded elbows (6px corner, two borders: GPUI has no canvas), lanes amber, teal, violet,
  coral, green, blue, sand; the leftmost line keeps its lane and color through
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

`perf.js`. Sidebar switch above Settings (`chrome.js`; flipping it posts a toast saying what changed,
  since nothing on screen moves much: measured 2026-11-30 on a 10-core Mac with an agent working,
  Herdr averaged 19.0% CPU with lite off and 14.5% with it on), or the palette: "Agent Lens: Lite mode automatic / on / off" (`agent-lens.lite-*`, handled by the
mode bar copy's `nextCommand()`); the choice is `shared("lens.lite")`. Automatic (the default) turns
it on when the machine has 4 or fewer CPU cores or under 8 GB of memory (`lens.lowEnd`, read once
per start with `sysctl` on macOS, `nproc` and `/proc/meminfo` on Linux). Lite mode:

- The stepped ✻ spinner (every 260 ms; `frames`, one shared clock) shows a fixed ✻, the office
  stands still (no flips, no reactions), and meters jump instead of sliding. Nothing loops in
  either mode (an office reaction runs a `loop` for under a second): `loop` and `spin`
  repaint the whole window ~30 times a second while drawn (status dots, "breathing" lines and the
  crew's spinning ring kept Herdr at 50–86% of a core with a big repository open).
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

`herdr-app check mods/agent-lens` passes; `layout.switch {name: "agent-lens"}` shows the office
(or, in the classic view, the sidebar, header and mode bar); a click on a developer opens the
agent window and ✕ closes it; each mode renders with real data in a git repo; ⌘⇧L returns to `main`.
