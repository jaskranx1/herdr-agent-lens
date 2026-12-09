// Rich Build view: the live Claude Code session drawn in the design's style (Figma:
// modes/BuildView.tsx + shell/Composer.tsx). Herdr can't restyle text inside a terminal, so this
// view reads the agent's transcript (what it said, read, edited and ran) and the terminal's screen
// (the working line, the permission mode, a pending question) and draws them as blocks. The
// composer types into the same agent through herdr-core (hc send / hc keys). The raw terminal is
// one click away and keeps running underneath.

import { div, svg, image } from "gpui-kit";
import { h_flex, v_flex, InputState, Input, TextareaState, Textarea, ScrollHandle, TextView, Popover } from "gpui-base";
import { hc, readTextFile, watchFolder, openOverlay, closeOverlay, props, shared, setShared, run, window, checking, notify, pickFiles, settings } from "herdr";
import { C, A, F, ic, dot, badge, aiBadge, button, iconButton, kbd, skeleton, spinner, breathe, statusOf, agentTile, agentGlyph, splitPath, clock, highlight, stop, glass, problem } from "./kit.js";
import { humanizeHc } from "./humanize.js";
import { skipTick } from "./perf.js";
import { mode, setMode, activeContext, level, showTerminalFor, officeShown } from "./ctx.js";
import { session, refreshSession, sessionStamp, sessionMoved, REASONS, sessionSnapshot, restoreSnapshot } from "./session.js";
import { store, selectFile, revealInGit } from "./store.js";
import { readScreen, agentKind, adapterOf, loadCodexModels, commandsOf, loadCustomCommands, sendText, panelOpen, CLEARS, readClipboard, placeFiles, withAttachments } from "./agents.js";
import { dur } from "./activity.js";
import * as ai from "./ai.js";
import { setRichSelection, richSelection, copyText, wasCopied } from "./clip.js";
import { settingRule, canSend } from "./visibility.js";
import { loadDrafts, keptDraft, putDraft, flushDrafts } from "./drafts.js";

export const QUICK_ACTIONS = [
  { id: "review", label: "Review latest changes", icon: "list-checks", prompt: "Review the latest changes for correctness, error handling and test gaps." },
  { id: "bugs", label: "Find possible bugs", icon: "bug", prompt: "Look for possible bugs in the files changed this session." },
  { id: "tests", label: "Generate tests", icon: "flask-conical", prompt: "Generate tests for the untested paths in the latest changes." },
  { id: "docs", label: "Create documentation", icon: "book-open-text", prompt: "Write documentation for the code changed in this session." },
  { id: "summary", label: "Summarize session", icon: "scroll-text", prompt: "Summarize what this session has done so far in five bullet points." },
  { id: "next", label: "Suggest next steps", icon: "route", prompt: "Suggest the next steps after the current plan, ordered by impact." },
  { id: "commit", label: "Generate commit message", icon: "git-commit-horizontal", prompt: "Write a conventional commit message for the changes in this session. Do not commit." },
  { id: "explain", label: "Explain what you just did", icon: "lightbulb", prompt: "Explain what you just changed and why, as if I'm learning this codebase. Walk through the important lines." },
];

const PREVIEW = 12;
const DIFFS = new Map(); // event id -> diff rows (an edit never changes once recorded)

/** Lines of a change: unchanged, removed, added (longest common subsequence of lines). */
export function lineDiff(a, b) {
  const A = a ? a.split("\n") : [], B = b ? b.split("\n") : [];
  // Lines both sides share at the start and end are unchanged: only the middle needs the LCS
  // table (it runs in QuickJS on the UI thread, so it is kept as small as possible).
  let lo = 0, hiA = A.length, hiB = B.length;
  while (lo < hiA && lo < hiB && A[lo] === B[lo]) lo++;
  while (hiA > lo && hiB > lo && A[hiA - 1] === B[hiB - 1]) { hiA--; hiB--; }
  const head = A.slice(0, lo).map((code) => ({ sign: " ", code }));
  const tail = A.slice(hiA).map((code) => ({ sign: " ", code }));
  const MA = A.slice(lo, hiA), MB = B.slice(lo, hiB);
  if (MA.length * MB.length > 90000) return [...head, ...MA.map((code) => ({ sign: "-", code })), ...MB.map((code) => ({ sign: "+", code })), ...tail];
  const n = MA.length, m = MB.length;
  const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = MA[i] === MB[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const out = head;
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (MA[i] === MB[j]) { out.push({ sign: " ", code: MA[i] }); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) out.push({ sign: "-", code: MA[i++] });
    else out.push({ sign: "+", code: MB[j++] });
  }
  while (i < n) out.push({ sign: "-", code: MA[i++] });
  while (j < m) out.push({ sign: "+", code: MB[j++] });
  for (const r of tail) out.push(r);
  return out;
}

/** What hc said went wrong, in words: its JSON error's message and hint, else what it printed. */
export class Live {
  init(_props, cx) {
    this.tight = 0; // the composer toolbar's compactness, from the view's width (measure)
    if (props()?.actionsMenu) return;
    this.scroll = ScrollHandle.new();
    this.open = new Set();
    this.closed = new Set();
    this.opened = new Set(); // edit cards opened by hand (older ones start closed: see blocks)
    this.full = new Set();
    this.lineStart = new Map(); // event id -> first line in the current file, or null
    this.limit = 30;
    this.screen = null;
    // A text area that grows with the message (1 to 8 lines, then it scrolls). Enter sends and
    // Shift+Enter adds a line: the view catches plain Enter before the text area (onKey).
    this.input = TextareaState.new({ placeholder: "Message the agent   ·   / commands", rows: 1 });
    try { this.input.set_auto_grow(1, 8); this.input.set_soft_wrap(true); } catch {}
    // The view itself can hold the keyboard ("key mode"): then arrows, Enter, Esc, Tab and a
    // menu's numbers go straight to the agent, and typing a letter starts a message.
    try { this.keyFocus = cx.focus_handle(); } catch { this.keyFocus = null; }
    this.slashSel = 0;
    this.slashHits = null;
    this.attach = {}; // address -> files attached to the next message: [{ path, name, image }]
    this.pending = []; // messages sent from here that the agent's log doesn't show yet (pendingBubbles)
    // Each agent has its own draft: the box holds the shown agent's (`draftFor`), the others are
    // kept in drafts.js (address -> text and files). One shared draft used to follow you to every
    // other session. Drafts outlive closing the agent window, a reload of the mod and a restart:
    // drafts.js keeps them in shared state (this view's localStorage is new with every window).
    this.draftFor = null;
    this.legacyDraft = null;
    let legacy = null;
    try {
      const saved = JSON.parse(localStorage.getItem("lens.draft") ?? "null");
      if (saved?.drafts && typeof saved.drafts === "object") legacy = saved; // kept here before: read once
      else if (typeof saved?.text === "string" && saved.text) this.legacyDraft = saved.text; // one draft from before: the first agent shown gets it
    } catch {}
    const kept = loadDrafts(legacy);
    this.attach = kept.attach;
    this.seenAt = kept.at; // the newest kept drafts this view has (render takes newer ones from other views)
    // Cmd+V of an image or copied files into the text box: the box gets no text, so it says so here.
    this.input.on("paste_other", (_e, cx) => this.paste(cx, false));
    this.overrides = {}; // address -> { model|effort|mode: { id, label, at, was } } set from here, until the log shows it
    this.switching = null; // { address, what } while a setting is being changed
    this.menuOpen = null; // which settings dropdown is open
    // Never change the text from here: a change made in the change handler fires it again
    // (that loop froze the window and grew memory without end). Redraw only when what the
    // composer shows changes (empty or not, the command being typed), not on every key.
    this.input.on("change", (_e, cx) => {
      const val = this.input.value();
      this.keepDraft(val);
      const word = val.startsWith("/") && !/\s/.test(val) ? val : "";
      const state = `${val.trim() ? 1 : 0}|${word}`;
      if (val === "" && this.typing) this.keyFocus?.focus(); // emptied: keys go to the agent again
      if (state !== this.inputState) { this.inputState = state; this.slashSel = 0; cx.notify(); }
    });
    this.input.on("submit", (e, cx) => {
      // Shift+Enter is a new line, not a send. (Plain Enter is normally caught in onKey first.)
      if (e?.shift) return;
      this.submitInput(cx);
    });
    this.input.on("focus", (_e, cx) => { this.typing = true; cx.notify(); });

    this.input.on("blur", (_e, cx) => { this.typing = false; cx.notify(); });
    this.atEnd = true;
    this.count = 0;
    if (checking()) return;
    // Kept drafts go to shared state once the typing pauses for 0.6 s (a write redraws every mod).
    cx.timer.every(500, () => flushDrafts(600));
    this.choice = {}; // tab -> the pane the person picked to watch
    // After a reload of the mod: the conversation as it was, drawn at once (the read below updates it).
    try { const j = localStorage.getItem("lens.session"); if (j) restoreSnapshot(j); } catch {}
    refreshSession(cx, 0);
    this.poll(cx);
    this.tick = 0;
    cx.timer.every(1000, (cx) => {
      const w = window();
      if (w?.visible === false || mode() !== "live") return;
      this.tick++;
      const v = this.view();
      if (v.logged) {
        const st = v.agent.status;
        // Lite mode: every other second, except while the agent waits for an answer.
        if (st !== "blocked" && skipTick(this.tick)) return;
        // A pending question is checked every second; a working agent's screen only feeds the
        // "working…" line, so every other second is plenty. The transcript is re-read at most
        // every 2 s while the agent is busy (each read is a process plus a parse on the UI thread).
        refreshSession(cx, st === "working" || st === "blocked" ? 2000 : 6000);
        this.watchLog(cx); // new steps show as soon as the agent writes them (the poll is the fallback)
        // Idle: a look every 3 s, to notice a picker or panel open in its terminal.
        if (st === "blocked" || (st === "working" && this.tick % 2 === 0) || this.tick % 3 === 0 || this.screen?.address !== v.address) this.poll(cx);
        // New transcript data that another view fetched: draw it.
        if (sessionStamp() !== this.drawnStamp) cx.notify();
        // Keep a copy for the next reload, at most every 5 s and only when it changed.
        if (sessionStamp() !== this.savedStamp && Date.now() - (this.savedAt ?? 0) > 5000) {
          this.savedStamp = sessionStamp(); this.savedAt = Date.now();
          try { const j = sessionSnapshot(); if (j) localStorage.setItem("lens.session", j); } catch {}
        }
      } else if (v.address && !skipTick(this.tick) && (w?.active !== false || this.tick % 3 === 0)) this.poll(cx); // other programs: their screen is the view
    });
  }

  /** What Build shows: the tab's chosen terminal pane, and whether it's a Claude Code session. */
  view() {
    // One read of each host list: every read copies the whole list into JS.
    const ctx = activeContext();
    const ps = ctx.panes.filter((p) => p.terminal);
    const ag = ctx.agents;
    const pick = ps.find((p) => p.pane === this.choice?.[ctx.tab?.id]);
    // The focused pane first: Build shows this view only when that pane runs Claude Code.
    const pane = ps.find((p) => p.focused) ?? pick ?? (ctx.agent && ps.find((p) => p.pane === ctx.agent.pane)) ?? ps[0] ?? null;
    const agent = pane ? ag.find((a) => a.pane === pane.pane) ?? null : null;
    const kind = agentKind(agent);
    // `logged`: an agent whose own session log Agent Lens reads (Claude Code, Codex): drawn as cards.
    // Other agents are drawn from their live screen.
    return { ctx, ps, pane, agent, kind, address: agent?.address ?? pane?.terminal ?? null, logged: kind === "claude" || kind === "codex" };
  }

  /** Watches the folder of the shown agent's session log (this computer only): a new step is read
   *  within about a quarter second of the agent writing it, instead of at the next 2 s poll.
   *  At most four reads a second; if the watch is refused (too many watched folders), the poll
   *  carries on alone. */
  watchLog(cx) {
    const f = session().found?.file ?? null;
    const dir = f && !activeContext().on ? f.slice(0, f.lastIndexOf("/")) : null;
    if (dir === this.watchDir) return;
    this.watchDir = dir;
    try { this.watch?.cancel(); } catch {}
    this.watch = null;
    if (!dir || checking()) return;
    cx.spawn(async (cx) => {
      try {
        for (;;) {
          const w = watchFolder(dir);
          this.watch = w;
          const paths = await w;
          if (this.watchDir !== dir || !paths.length) return; // another agent shown, or cancelled
          const file = session().found?.file;
          if (paths.some((p) => p === file || p === dir)) refreshSession(cx, 0);
          await new Promise((done) => cx.timer.after(250, () => done()));
        }
      } catch {
        if (this.watchDir === dir) this.watch = null; // refused: the 1 s poll still runs
      }
    });
  }

  poll(cx) {
    const v = this.view();
    if (!v.address || this.reading) return;
    this.reading = true;
    cx.spawn(async (cx) => {
      try {
        const r = await hc(["read", v.address, "--json", ...(v.logged ? [] : ["--lines", "400"])]);
        const text = JSON.parse(r.stdout).text ?? "";
        if (this.screen?.address !== v.address || this.screen?.text !== text) {
          const prev = this.screen;
          this.screen = { address: v.address, text, ...readScreen(text) };
          this.screen.panel = v.logged && v.agent?.status !== "blocked" && panelOpen(v.kind, text);
          // A Claude Code session shows only the parsed parts of its screen (working line,
          // permission mode, a pending question): redraw when those change, not on every
          // spinner frame. The elapsed-time/token counter alone redraws at most every 3 s.
          let redraw = !v.logged || prev?.address !== v.address;
          if (!redraw) {
            const s = this.screen, blocked = v.agent?.status === "blocked";
            const sig = JSON.stringify([s.working?.text, s.perm, s.choice, s.panel, blocked && !s.choice ? text : null]);
            const meta = s.working?.meta ?? null;
            if (sig !== this.screenSig) redraw = true;
            else if (meta !== this.screenMeta && Date.now() - (this.metaAt ?? 0) > 3000) redraw = true;
            if (redraw) { this.screenSig = sig; this.screenMeta = meta; this.metaAt = Date.now(); }
          }
          if (redraw) cx.notify();
        }
      } catch {}
      this.reading = false;
    });
  }

  actions() {
    openOverlay({ mod: "agent-lens", kind: "popup", width: 320, frame: "none", props: { role: "live", actionsMenu: true } });
  }

  send(cx) {
    const v = this.view();
    // The box still holds another agent's draft (the switch lands a frame later): show this one's.
    if (v.address && v.address !== this.draftFor) { this.switchDraft(v.address); return; }
    const text = this.input.value().trim();
    const files = text.startsWith("/") ? [] : this.attach[v.address] ?? [];
    if ((!text && !files.length) || !v.address) return;
    const message = withAttachments(v.kind, text, files);
    if (files.length) delete this.attach[v.address];
    // Shown at once as yours (sending, then queued while the agent works) until its log has it.
    if (v.logged && /^\/\S+\s+\S/.test(text)) this.lastSlash = { address: v.address, text, at: Date.now() };
    const pend = v.logged && !text.startsWith("/") ? { address: v.address, body: message, at: Date.now(), sending: true } : null;
    if (pend) this.pending.push(pend);
    this.input.set_value(""); this.keepDraft("");
    this.atEnd = true;
    this.keyFocus?.focus();
    cx.spawn(async (cx) => {
      let r;
      try { r = await sendText(cx, v.address, message, { files: files.length }); } catch (e) { r = { code: 1, stderr: String(e?.message ?? e), stdout: "" }; }
      if (pend) { pend.sending = false; if (r.code !== 0) this.pending = this.pending.filter((p) => p !== pend); }
      if (r.code !== 0) {
        // Back to its own agent's draft (you may be looking at another agent by now).
        if (!this.textFor(v.address)) this.setTextFor(v.address, text);
        if (files.length && !this.attach[v.address]?.length) { this.attach[v.address] = files; this.persist(v.address); }
        // What went wrong and what to do, in words (hc's own text only as the last resort).
        const h = humanizeHc(r, "send the message", { agent: v.agent?.program?.name });
        notify({ title: h.title, body: h.body, level: "error" });
        if (v.address === this.draftFor) this.input.focus(); // the text is back in the box: fix it or press Enter to try again
      } else if (text.startsWith("/")) await this.afterCommand(cx, v, text);
      if (v.logged) refreshSession(cx, 0);
      this.poll(cx);
      cx.notify();
    });
  }

  /** After a slash command: a new conversation empties the view; a picker or panel it opened
   *  (/resume, /model, /config…) is shown in the real terminal until it closes. */
  async afterCommand(cx, v, text) {
    const name = text.slice(1).split(/\s/)[0].toLowerCase();
    sessionMoved(v.address, { cleared: (CLEARS[v.kind] ?? []).includes(name) });
    for (let i = 0; i < 5; i++) {
      await cx.sleep(i ? 300 : 400);
      try {
        const r = await hc(["read", v.address, "--json"]);
        if (panelOpen(v.kind, JSON.parse(r.stdout).text ?? "")) {
          // Whatever was picked there (another session, say) is looked up again afterwards.
          showTerminalFor(v.address, () => sessionMoved(v.address));
          return;
        }
      } catch { return; }
    }
  }

  keys(cx, ...k) {
    const v = this.view();
    if (!v.address) return;
    cx.spawn(async (cx) => { await hc(["keys", v.address, ...k]); this.poll(cx); });
  }

  /** Answers a choice the agent shows: its number, or (a menu without numbers) ↑/↓ to the
   *  option, then Enter. */
  answer(cx, ch, o) {
    if (o.key) return this.keys(cx, o.key);
    const at = Math.max(0, ch.options.findIndex((x) => x.selected));
    const d = ch.options.indexOf(o) - at;
    this.keys(cx, ...Array(Math.abs(d)).fill(d > 0 ? "down" : "up"), "enter");
  }

  // ── Attachments ─────────────────────────────────────────────────────────────

  addFiles(address, files) {
    if (!files.length) return;
    const have = this.attach[address] ?? [];
    this.attach[address] = [...have, ...files.filter((f) => !have.some((h) => h.path === f.path))].slice(0, 20);
    this.keepDraft();
  }

  /** Cmd+V: copied files or an image become attachments; text goes into the message box. */
  paste(cx, fromKeys) {
    const v = this.view();
    if (!v.address) return;
    cx.spawn(async (cx) => {
      const clip = await readClipboard();
      const paths = clip.files?.length ? clip.files : clip.image ? [clip.image] : [];
      if (paths.length) this.addFiles(v.address, await placeFiles(v.address, v.ctx.on, paths));
      else if (fromKeys && clip.text) {
        const t = this.textFor(v.address) + clip.text;
        this.setTextFor(v.address, t);
        if (v.address === this.draftFor) {
          this.input.set_selected_range({ start: t.length, end: t.length });
          this.input.focus();
        }
      } else if (!clip.text) notify({ title: clip.error ? "Couldn't paste" : "Nothing to paste", body: clip.error || "The clipboard has no text, image or file to paste.", level: "info" });
      cx.notify();
    });
  }

  /** The paperclip: pick files to attach to the next message. */
  pickAttachments(cx) {
    const v = this.view();
    if (!v.address) return;
    cx.spawn(async (cx) => {
      let paths = null;
      try { paths = await pickFiles({ prompt: "Attach", multiple: true }); } catch {}
      if (paths?.length) this.addFiles(v.address, await placeFiles(v.address, v.ctx.on, paths));
      this.input.focus();
      cx.notify();
    });
  }

  attachRow(c, v) {
    const files = this.attach[v.address] ?? [];
    if (!files.length) return null;
    return h_flex().flex_wrap().gap(6).px(14).pt(12)
      .children(files.map((f, i) => h_flex().id(`lens-att-${i}`).h(30).pl(10).pr(6).gap(6).items_center().rounded_full().max_w(260)
        .border(1).border_color(c.w(0.08)).bg(c.w(0.05)).text_size(12.5).text_color(c.fg2).tooltip(f.path)
        .child(ic(f.image ? "image" : "file-text", 13, f.image ? c.cyan : c.fg3))
        .child(div().min_w(0).truncate().child(f.name))
        .child(div().id(`lens-att-x-${i}`).size(20).flex_none().rounded_full().flex().items_center().justify_center().cursor_pointer()
          .hover((s) => s.bg(c.w(0.08))).on_mouse_down("left", stop)
          .on_click((_e, cx) => { this.attach[v.address] = files.filter((x) => x !== f); this.keepDraft(); cx.notify(); })
          .child(ic("x", 11, c.fg3)))));
  }

  /** Keys while this view has the keyboard. In key mode they drive the agent like its terminal;
   *  while typing, ↑ ↓ Tab move through the suggested commands. */
  /** Something to send in the composer: text, or files attached for this agent. */
  hasDraft(address = this.view().address) {
    return this.textFor(address).trim().length > 0 || Boolean(this.attach[address]?.length);
  }

  /** An agent's draft text: what's in the box for the agent it shows, else what was kept for it. */
  textFor(address) {
    return address && address === this.draftFor ? this.input.value() : keptDraft(address).text;
  }

  /** Sets an agent's draft: in the box when that agent is shown, else kept for it. */
  setTextFor(address, text) {
    if (!address) return;
    if (address === this.draftFor) { this.input.set_value(text); this.keepDraft(text); return; }
    this.persist(address, text);
  }

  /** Shows `address`'s draft in the box; the agent shown before keeps its own. Call from a task,
   *  timer or handler, never during render (setting the text fires the change handler). */
  switchDraft(address) {
    if (!address || address === this.draftFor) return;
    const prev = this.draftFor, now = this.input.value();
    const kept = keptDraft(address);
    let next = kept.text;
    // The agent shown before keeps its draft: every change was kept as it was typed (keepDraft),
    // so nothing is saved for it here (a box that's behind, in another view, would wipe it).
    // The first agent after a reload: text typed before it was known, or the one old shared draft.
    if (!prev && now) next = next || now;
    else if (!prev && this.legacyDraft) next = next || this.legacyDraft;
    this.legacyDraft = null;
    if (kept.attach?.length) this.attach[address] = kept.attach;
    this.seenAt = Math.max(this.seenAt ?? 0, loadDrafts().at);
    this.draftFor = address;
    if (next !== now) this.input.set_value(next);
    this.keepDraft(next);
  }

  /** Keeps the shown agent's draft (text and attachments) as it is typed, so closing the window,
   *  a reload or a restart doesn't lose it. Never touches the input. */
  keepDraft(text = this.input.value()) {
    if (this.draftFor) this.persist(this.draftFor, text);
  }

  /** Keeps one agent's draft: `text`, else what's kept for it; its attachments from here. */
  persist(address, text = address === this.draftFor ? this.input.value() : keptDraft(address).text) {
    if (!address) return;
    const at = putDraft(address, text, this.attach[address] ?? null); // written to shared once typing pauses (init's timer)
    if (at) this.seenAt = at;
  }

  /** The window or the mod closing: the drafts are written now, not after the pause. */
  async close() {
    flushDrafts();
  }

  /** Enter in the message box: a half-typed command picks the highlighted suggestion first. */
  submitInput(cx) {
    const val = this.input.value().replace(/\n+$/, "");
    const hit = this.slashHits?.[this.slashSel];
    if (hit && /^\/\S*$/.test(val) && val !== `/${hit.name}` && !this.slashHits.some((x) => `/${x.name}` === val)) { this.fillCommand(hit.name, cx); return; }
    this.send(cx);
  }

  onKey(e, cx) {
    const k = e.keystroke;
    if (!this.keyFocus?.is_focused()) {
      // Writing a message: plain Enter sends; Shift+Enter falls through to the text area (new line).
      if (k === "enter" && this.typing) { this.submitInput(cx); cx.stop_propagation(); return; }
      const hits = this.slashHits;
      if (!hits?.length) return;
      if (k === "tab") { this.fillCommand(hits[this.slashSel]?.name ?? hits[0].name, cx); cx.stop_propagation(); }
      else if (k === "down" || k === "up") { this.slashSel = (this.slashSel + (k === "down" ? 1 : hits.length - 1)) % hits.length; cx.stop_propagation(); cx.notify(); }
      return;
    }
    const KEYS = { up: "up", down: "down", left: "left", right: "right", enter: "enter", escape: "esc", tab: "tab", "shift-tab": "shift+tab",
      backspace: "backspace", "ctrl-c": "ctrl+c", "ctrl-d": "ctrl+d", pageup: "pageup", pagedown: "pagedown", home: "home", end: "end" };
    // A message is waiting in the box, but the keyboard is on the view (a click on the conversation
    // or a failed send put it here): Enter sends the message. Pressing Enter in the agent instead
    // did nothing at an empty prompt, or answered whatever it was asking.
    if (k === "enter" && this.hasDraft()) { this.submitInput(cx); cx.stop_propagation(); return; }
    if (KEYS[k]) { this.keys(cx, KEYS[k]); cx.stop_propagation(); return; }
    if (k === "cmd-v") { this.paste(cx, true); cx.stop_propagation(); return; }
    // ⌘C with text selected in a reply: the view holds the keyboard, so copy it here.
    if (k === "cmd-c") { const sel = richSelection(); if (sel) { cx.write_to_clipboard(sel.text); cx.stop_propagation(); } return; }
    const ch = e.key_char;
    const m = e.modifiers ?? {};
    if (!ch || m.control || m.platform || m.function || m.alt) return; // app shortcuts pass by
    // A menu on the agent's screen: its numbers pick an option there.
    if (/^[0-9]$/.test(ch) && this.screen?.choice?.numbered) { this.keys(cx, ch); cx.stop_propagation(); return; }
    // Anything else starts a message (or a "/" command) in the composer, after any draft.
    const t = this.input.value() + ch;
    this.input.set_value(t); this.keepDraft(t);
    this.input.set_selected_range({ start: t.length, end: t.length });
    this.input.focus();
    cx.stop_propagation();
  }

  /** A click on the message box outside its text line and buttons (its padding, the toolbar's
   *  gaps) puts the keyboard in the text box. Without this the click reached the view, which took
   *  the keyboard (key mode), so Enter then went to the agent instead of sending. */
  focusBox(cx) {
    cx.stop_propagation();
    this.input.focus();
  }

  /** How tight the composer's toolbar is (0 roomy, 1 values only, 2 no agent pill too), from the
   *  view's width; redraws only when that changes. */
  measure(size, cx) {
    const w = size.width / (settings()?.zoom || 1);
    const t = w < 600 ? 2 : w < 820 ? 1 : 0;
    if (t !== this.tight) { this.tight = t; cx.notify(); }
  }

  /** The keyboard goes to the agent when the view or its empty parts are clicked. */
  keyRoot(el) {
    if (!this.keyFocus) return el;
    return el.track_focus(this.keyFocus).on_key_down((e, cx) => this.onKey(e, cx))
      .on_drop((e, cx) => {
        const v = this.view();
        if (!v.address || !e?.paths?.length) return;
        cx.spawn(async (cx) => { this.addFiles(v.address, await placeFiles(v.address, v.ctx.on, e.paths)); this.input.focus(); cx.notify(); });
      })
      // A click on the view (not the text box) gives the keyboard back to the agent, unless a
      // draft is waiting; redraw only when that actually changes something.
      .on_mouse_down("left", (_e, cx) => {
        if (this.input.value() || this.keyFocus.is_focused()) return;
        const was = this.typing;
        this.keyFocus.focus();
        if (!was) cx.notify(); // a blur from the text box redraws by itself
      });
  }

  fillCommand(name, cx) {
    const t = `/${name}${name ? " " : ""}`;
    this.input.set_value(t); this.keepDraft(t);
    this.input.set_selected_range({ start: t.length, end: t.length });
    this.input.focus();
    cx?.notify();
  }

  /** Commands matching what's typed after "/", from the agent's own list (agents.js). */
  slashList(c, v) {
    const val = this.input.value();
    if (!val.startsWith("/") || /\s/.test(val)) { this.slashHits = null; return null; }
    const cwd = v.pane?.cwd ?? v.ctx.cwd ?? null, on = v.ctx.on ?? null;
    const key = `${v.kind}|${on ?? ""}|${cwd ?? ""}`;
    if (v.kind === "claude" && this.customAsked !== key) {
      this.customAsked = key;
      this.cx?.spawn(async (cx) => { await loadCustomCommands(v.kind, cwd, on); cx.notify(); });
    }
    const q = val.slice(1).toLowerCase();
    const all = commandsOf(v.kind, cwd, on);
    const hits = [...all.filter((x) => x.name.startsWith(q)), ...all.filter((x) => !x.name.startsWith(q) && x.name.includes(q))].slice(0, 8);
    this.slashHits = hits;
    if (this.slashSel >= hits.length) this.slashSel = 0;
    if (!hits.length) {
      return div().px(14).py(8).border_b(1).border_color(c.lineSoft).text_size(12).text_color(c.fg3)
        .child(all.length ? "No matching command. Enter sends it to the agent as typed." : `${v.agent?.program?.name ?? "This agent"}'s commands aren't known here. Enter sends it as typed.`);
    }
    return v_flex().px(6).py(6).border_b(1).border_color(c.lineSoft)
      .children(hits.map((x, i) => h_flex().id(`lens-cmd-${i}`).h(28).px(8).gap(12).items_center().rounded(8).cursor_pointer()
        .bg(i === this.slashSel ? c.w(0.06) : A(c.surface, 0)).hover((s) => s.bg(c.w(0.05)))
        .on_mouse_down("left", stop).on_click((_e, cx) => this.fillCommand(x.name, cx))
        .child(div().flex_none().font_family(F.mono).text_size(13).text_color(i === this.slashSel ? c.secondary : c.fg).child(`/${x.name}`))
        .child(div().min_w(0).truncate().text_size(12).text_color(c.fg3).child(x.desc))))
      .child(div().px(8).pt(4).text_size(11).text_color(A(c.fg3, 0.8)).child("Tab or click to complete · Enter sends · ↑ ↓ choose"));
  }

  /** Key buttons: how to drive prompts and full-screen programs without the raw terminal. */
  keyRow(c, list = [["↑", "up"], ["↓", "down"], ["Tab", "tab"], ["Enter", "enter"], ["Esc", "esc"], ["Ctrl+C", "ctrl+c"]]) {
    return h_flex().gap(4).items_center().children(list.map(([label, key]) => div().id(`key-${key}`).h(22).min_w(26).px(6).flex().items_center().justify_center().rounded(6)
      .border(1).border_color(c.w(0.07)).bg(c.w(0.04)).font_family(F.mono).text_size(11).text_color(c.fg2).cursor_pointer()
      .hover((s) => s.bg(c.w(0.08)).text_color(c.fg)).tooltip(`Press ${label} in this terminal`)
      .on_mouse_down("left", stop).on_click((_e, cx) => this.keys(cx, key)).child(label)));
  }

  /** The tab's terminals, when it has more than one: which one Build shows. */
  panePicker(c, v) {
    if (v.ps.length < 2) return null;
    const ag = v.ctx.agents;
    return h_flex().gap(4).items_center().flex_none().children(v.ps.map((p) => {
      const on = p.pane === v.pane?.pane;
      const a = ag.find((x) => x.pane === p.pane);
      return h_flex().id(`pp-${p.pane}`).h(24).px(8).gap(6).items_center().rounded(6).font_family(F.sans).text_size(11.5).font_weight(500).cursor_pointer()
        .bg(on ? c.float : A(c.term, 0)).border(1).border_color(on ? c.w(0.06) : A(c.term, 0)).text_color(on ? c.fg : c.fg3)
        .hover((s) => s.text_color(c.fg2))
        .on_click((_e, cx) => { this.choice[v.ctx.tab.id] = p.pane; this.screen = null; this.count = -1; run("pane.focus", { pane: p.pane }); this.poll(cx); cx.notify(); })
        .child(agentGlyph(c, p.program, 12, on ? c.fg : c.fg3))
        .child(div().max_w(160).truncate().child(p.name ?? a?.program?.name ?? p.program?.name ?? p.title ?? "Terminal"));
    }));
  }

  // ── Actions popup (Figma: Composer ActionsMenu) ─────────────────────────────

  menu() {
    const c = C();
    const name = activeContext().agent?.program?.name ?? "the agent";
    return glass(c, v_flex().size_full().p(6), { radius: 14, shadow: false })
      .child(v_flex().px(8).pt(4).pb(6)
        .child(div().text_size(12).font_weight(600).text_color(c.fg2).child("Quick actions"))
        .child(div().text_size(11.5).text_color(c.fg3).child(`Fills the composer for ${name}. Nothing runs until you send.`)))
      .children(QUICK_ACTIONS.map((q) => h_flex().id(`qa-${q.id}`).gap(10).px(8).py(7).rounded(8).items_center().text_size(13).font_weight(500).text_color(c.fg2).cursor_pointer()
        .hover((s) => s.bg(c.w(0.05)).text_color(c.fg))
        .on_click(() => { setShared("lens.composerFill", { text: q.prompt, at: Date.now() }); closeOverlay(props().overlay); })
        .child(ic(q.icon, 14, c.fg3)).child(div().flex_1().child(q.label))));
  }

  render(cx) {
    if (props()?.actionsMenu) return this.menu();
    this.cx = cx; // only for spawning this render's line-number lookups
    const c = C();
    // Hidden behind another mode: skip building the transcript (Herdr re-renders every copy on
    // each live change). Showing Build again changes the layout, which redraws this in full.
    const shown = mode() === "live";
    if (!shown && !checking()) { this.focusKey = null; return div().id("root").size_full().bg(c.term); } // shown again: the composer takes the keyboard
    this.drawnStamp = sessionStamp();
    const fill = shared("lens.composerFill");
    // Applied after this render: changing the text fires its change handler, which redraws.
    // Only a fill picked just now: after a reload an old one must not replace the draft.
    // A quote (the selection bar's Quote) goes in front of the draft, with the cursor after it.
    if (fill && fill.at !== this.filledAt && Date.now() - fill.at < 10000) { this.filledAt = fill.at; cx.timer.after(16, () => { try { const to = this.view().address; if (to) this.switchDraft(to); const text = fill.prepend ? fill.text + this.input.value() : fill.text; this.input.set_value(text); this.keepDraft(text); this.input.set_selected_range({ start: fill.text.length, end: fill.text.length }); this.input.focus(); } catch {} }); }
    const v = this.view();
    const ctx = v.ctx;
    // Typing goes to the composer: the raw terminal isn't shown in this layout.
    // Another agent shown: the box shows its own draft (after this frame: setting the text
    // during render isn't allowed). Scheduled once per switch.
    if (shown && v.address && v.address !== this.draftFor && v.address !== this.draftSwitch) {
      const to = v.address;
      this.draftSwitch = to;
      cx.timer.after(16, () => { try { if (this.draftSwitch === to) { this.draftSwitch = null; this.switchDraft(to); } } catch {} });
    } else if (shown && v.address && v.address === this.draftFor && !this.typing && !this.draftSync) {
      // Another view kept a newer draft (the classic view and the agent window both show this
      // agent): this box takes it, unless it's being typed in here.
      const k = loadDrafts();
      if (k.at > (this.seenAt ?? 0)) {
        this.seenAt = k.at;
        const text = k.drafts[v.address] ?? "";
        if (text !== this.input.value()) {
          this.draftSync = true;
          cx.timer.after(16, () => { this.draftSync = false; try { if (!this.typing && this.draftFor === v.address) this.input.set_value(text); } catch {} });
        }
      }
    }
    const focusKey = `${ctx.tab?.id}:${v.pane?.pane}`;
    // Beside the office, opening an agent leaves the keyboard in the office (Esc there closes the
    // sheet; here Esc would stop the agent): it comes here on a click, or Enter in the office.
    const handed = shared("lens.focusAgent") ?? 0;
    const handOver = shown && handed !== this.handSeen && Date.now() - handed < 5000;
    this.handSeen = handed;
    if ((focusKey !== this.focusKey && shown && !officeShown()) || handOver) {
      // A draft keeps the text box; otherwise the keyboard drives the agent (key mode). The shown
      // agent's own draft decides, not the box (it may still hold the previous agent's).
      // After this frame: focus() throws while rendering (a spawn's body runs right away, in render).
      const to = v.address;
      cx.timer.after(16, () => { try { if (this.textFor(to) || !this.keyFocus) this.input.focus(); else this.keyFocus.focus(); } catch {} });
    }
    if (shown) this.focusKey = focusKey;
    if (!v.address) return this.noTerminal(c, ctx);
    if (!v.logged) return this.shellView(c, v, cx);
    const a = v.agent;
    const S = session();
    const d = S.address === a.address ? S.data : null;
    const scr = this.screen?.address === a.address ? this.screen : null;
    const blocks = d ? this.blocks(c, d, a) : [];
    const items = [this.header(c, v, d), ...blocks];
    if (!d) items.push(div().pt(40).child(S.reason && REASONS[S.reason]
      ? v_flex().gap(4).text_size(13).line_height(1.5)
        .child(div().font_weight(500).text_color(c.fg2).child(REASONS[S.reason][0]))
        .child(div().text_color(c.fg3).child(REASONS[S.reason][1]))
      : skeleton(c, 4)));
    items.push(...this.pendingBubbles(c, a, d));
    this.restoreDropped(a, d);
    if (scr?.panel && a.status !== "blocked") items.push(this.panelCard(c, v, a));
    if (a.status === "blocked") items.push(this.needsInput(c, scr, a));
    else if (a.status === "working") items.push(this.workingLine(c, scr, d));
    else if (d && d.events.length) items.push(this.doneRow(c, d));
    // Follow the end while the person is there; leave them be when they scroll up.
    if (items.length !== this.count) {
      this.count = items.length;
      if (this.atEnd) this.scroll.scroll_to_item(items.length - 1);
    }
    return this.keyRoot(v_flex().id("root").size_full().bg(c.term).on_size_change((size, cx) => this.measure(size, cx)))
      .child(v_flex().id("lens-live-scroll").flex_1().min_h(0).overflow_y_scrollbar().track_scroll(this.scroll)
        .on_scroll_wheel((_e, cx) => {
          const o = this.scroll.offset(), v = this.scroll.viewport_size(), s = this.scroll.content_size();
          this.atEnd = o.y + v.height >= s.height - 60;
        })
        .children(items.map((el, k) => h_flex().w_full().justify_center().px(32).when(k === 0, (e) => e.pt(20)).when(k === items.length - 1, (e) => e.pb(24))
          .child(div().w_full().max_w(960).child(el)))))
      .child(this.composer(c, a, d, scr, cx, v));
  }

  noTerminal(c, ctx) {
    return v_flex().size_full().bg(c.term).items_center().justify_center().gap(14)
      .child(div().size(44).rounded(12).border(1).border_color(c.lineSoft).bg(c.surface).flex().items_center().justify_center().child(ic("square-terminal", 18, c.fg3)))
      .child(div().text_size(15).font_weight(500).text_color(c.fg).child(ctx.tab ? "No terminal in this tab" : "No space open"))
      .child(div().max_w(420).text_center().text_size(13).line_height(1.55).text_color(c.fg3).child("Start an agent or a shell with +."))
      .child(button(c, "lens-new-session", "secondary", [ic("plus", 13), "New session"], () => openOverlay({ mod: "new-menu", kind: "popup", width: 250, height: 512 })));
  }

  // Any program that isn't a Claude Code session (a shell, a dev server, Codex, an editor): its
  // live screen and history, styled, with a command box and key buttons.
  shellView(c, v, cx) {
    const scr = this.screen?.address === v.address ? this.screen : null;
    const prog = v.agent?.program?.name ?? v.pane?.program?.name ?? "Terminal";
    // Linear trims only: terminal screens are padded with long runs of spaces.
    if (scr && scr.text !== this.shellText) {
      this.shellText = scr.text;
      const all = scr.text.split("\n").map((l) => l.trimEnd());
      while (all.length && !all[all.length - 1]) all.pop();
      this.shellLines = all.slice(-400);
    }
    const lines = scr ? this.shellLines ?? [] : [];
    const raw = lines.join("\n");
    const st = v.agent ? statusOf(c, v.agent.status) : null;
    const tone = (l) => /\b(error|failed|fatal|exception|traceback|panic)\b|✗|✘/i.test(l) ? c.error
      : /\b(warn|warning|deprecated)\b|⚠/i.test(l) ? c.warning
      : /(✓|✔|\bready\b|\bcompiled\b|\bsuccess|\bpassed\b|\blistening\b)/i.test(l) ? c.success
      : /^\s*\S*[$%❯➜#]\s/.test(l) ? c.fg : c.fg2;
    const head = h_flex().mb(16).gap(8).items_center().font_family(F.mono).text_size(11.5).text_color(c.fg3)
      .child(agentGlyph(c, v.agent?.program ?? v.pane?.program, 13, c.fg2))
      .child(div().flex_none().font_family(F.sans).text_size(13).font_weight(500).text_color(c.fg2).child(prog))
      .when(Boolean(st), (e) => e.child(dot(st.color, st.pulse)).child(div().flex_none().font_family(F.sans).text_size(12).text_color(st.color).child(st.label)))
      .child(ic("folder-git-2", 12).ml(8)).child(div().min_w(0).truncate().child((v.pane?.cwd ?? v.ctx.cwd ?? "").replace(/^\/Users\/[^/]+/, "~")))
      .when(Boolean(v.pane?.branch), (e) => e.child(ic("git-branch", 12).ml(8)).child(div().flex_none().child(v.pane.branch)))
      .child(div().ml_auto().flex_none().child(this.panePicker(c, v) ?? div()))
      .child(iconButton(c, "lens-copy-out", this.copied === "screen" ? "check" : "copy", (_e, cx) => { cx.write_to_clipboard(raw); this.copied = "screen"; cx.notify(); }, { label: "Copy the output", size: 24, iconSize: 13 }));
    const rows = lines.map((l) => div().whitespace_nowrap().text_color(tone(l)).child(l || " "));
    const items = [head, ...(rows.length ? rows : [div().text_color(c.fg3).child(scr ? "(empty screen)" : "Reading the terminal…")])];
    const sig = `${v.address}:${lines.length}:${lines.at(-1) ?? ""}`;
    if (sig !== this.shellSig) { this.shellSig = sig; if (this.atEnd) this.scroll.scroll_to_item(items.length - 1); }
    const blocked = v.agent?.status === "blocked";
    return this.keyRoot(v_flex().id("root").size_full().bg(c.term))
      .child(v_flex().id("lens-shell-scroll").flex_1().min_h(0).overflow_y_scrollbar().track_scroll(this.scroll).font_family(F.mono).text_size(13).line_height(1.6)
        .on_scroll_wheel((_e, cx) => {
          const o = this.scroll.offset(), vs = this.scroll.viewport_size(), s = this.scroll.content_size();
          this.atEnd = o.y + vs.height >= s.height - 60;
        })
        .children(items.map((el, k) => h_flex().w_full().justify_center().px(32).when(k === 0, (e) => e.pt(20)).when(k === items.length - 1, (e) => e.pb(16))
          .child(div().w_full().max_w(960).child(el)))))
      .when(blocked && Boolean(scr?.choice), (e) => e.child(h_flex().w_full().justify_center().px(32).pb(8).child(div().w_full().max_w(960).child(this.choiceList(c, scr.choice)))))
      .child(this.shellComposer(c, v, prog));
  }

  shellComposer(c, v, prog) {
    const has = this.hasDraft(v?.address ?? this.view().address);
    const shell = v.pane?.program?.shell;
    const keyMode = Boolean(this.keyFocus?.is_focused());
    const main = div().id("lens-run").size(36).flex_none().rounded_full().flex().items_center().justify_center()
      .bg(has ? c.solid : c.w(0.08)).text_color(has ? c.solidFg : c.fg3)
      .when(has, (x) => x.cursor_pointer().hover((s) => s.bg(A(c.solid, 0.88))).active((s) => s.bg(A(c.solid, 0.76))))
      .tooltip(shell ? "Run (types it and presses Enter)" : "Send (types it and presses Enter)")
      .on_mouse_down("left", stop).on_click((_e, cx) => has && this.send(cx))
      .child(ic(shell ? "corner-down-left" : "arrow-up", 16));
    return v_flex().flex_none().px(16).pb(16).pt(8).bg(c.term)
      .child(v_flex().rounded(24).border(1).border_color(this.typing ? c.w(0.18) : keyMode ? A(c.secondary, 0.45) : c.w(0.07)).bg(c.raised)
        .on_mouse_down("left", (_e, cx) => this.focusBox(cx))
        .child(this.slashList(c, v) ?? div())
        .child(this.attachRow(c, v) ?? div())
        .child(div().id("lens-cmd").mx(18).mt(14).min_h(28).cursor_text().on_mouse_down("left", stop)
          .child(Textarea.new(this.input).w_full().font_family(F.mono).text_size(13.5).line_height(1.5).text_color(c.fg)))
        .child(h_flex().h(54).pl(10).pr(9).gap(6).items_center()
          .child(iconButton(c, "lens-attach", "plus", (_e, cx) => this.pickAttachments(cx), { label: "Attach files (or drop them here, or paste with ⌘V)", size: 34, iconSize: 17 }).rounded_full())
          .child(h_flex().h(34).flex_none().px(12).gap(8).items_center().rounded_full().border(1).border_color(c.w(0.08)).text_size(13).font_weight(500).text_color(c.fg2)
            .child(agentGlyph(c, v.agent?.program ?? v.pane?.program, 15, c.fg2)).child(prog))
          .child(div().min_w(0).overflow_hidden().text_size(12).text_color(c.fg3).child(this.keyRow(c)))
          .child(div().flex_1())
          .when(keyMode, (x) => x.child(div().flex_none().mr(4).text_size(12).text_color(c.secondary).child("Keys go to the program · type to write")))
          .child(main)));
  }

  choiceList(c, ch) {
    return v_flex().gap(8).mx(-12).px(12).py(10).rounded(10).bg(A(c.warning, 0.05)).border(1).border_color(A(c.warning, 0.15))
      .when(Boolean(ch.question), (x) => x.child(div().font_family(F.mono).text_size(13).line_height(1.6).text_color(c.fg).child(ch.question)))
      .child(v_flex().w(560).max_w_full().rounded(10).border(1).border_color(c.lineSoft).py(4)
        .children(ch.options.map((o, i) => h_flex().id(`opt-${o.key ?? `n${i}`}`).px(12).py(4).items_center().font_family(F.sans).text_size(13).cursor_pointer()
          .bg(o.selected ? A(c.warning, 0.07) : A(c.term, 0)).text_color(o.selected ? c.fg : c.fg2)
          .hover((s) => s.bg(A(c.warning, 0.1)).text_color(c.fg))
          .tooltip(o.key ? `Press ${o.key}` : "Choose this (moves with ↑/↓, then Enter)")
          .on_click((_e, cx) => this.answer(cx, ch, o))
          .child(div().w(16).text_color(o.selected ? c.warning : A(c.term, 0)).child("›"))
          .when(Boolean(o.key), (y) => y.child(div().w(24).font_family(F.mono).text_color(c.fg3).child(`${o.key}.`)))
          .child(div().min_w(0).truncate().child(o.label)))));
  }

  header(c, v, d) {
    const ctx = v.ctx;
    const started = d?.started ? new Date(d.started) : null;
    return h_flex().mb(20).gap(8).items_center().font_family(F.mono).text_size(11.5).text_color(c.fg3)
      .child(ic("folder-git-2", 12)).child(div().min_w(0).truncate().child((ctx.pane?.cwd ?? ctx.cwd ?? "").replace(/^\/Users\/[^/]+/, "~")))
      .when(Boolean(ctx.branch), (e) => e.child(ic("git-branch", 12).ml(8)).child(div().flex_none().child(ctx.branch)))
      .when(Boolean(started), (e) => e.child(div().text_color(A(c.fg3, 0.5)).child("·")).child(div().flex_none().child(`started ${started.toTimeString().slice(0, 5)} on ${ctx.on ?? "this computer"}`)))
      .child(div().ml_auto().flex_none().child(this.panePicker(c, v) ?? div()))
      .child(h_flex().id("lens-to-terminal").ml(8).h(24).px(8).gap(6).items_center().rounded(6).flex_none().font_family(F.sans).text_size(11.5).font_weight(500)
        .text_color(c.fg3).cursor_pointer().hover((s) => s.bg(c.w(0.05)).text_color(c.fg2)).on_mouse_down("left", stop)
        .tooltip("Show the real terminal (back to this view with Rich view in the mode bar)")
        .on_click(() => showTerminalFor(v.address, null, true)).child(ic("square-terminal", 12)).child("Terminal"));
  }

  blocks(c, d, a) {
    // Consecutive reads fold into one "Read N files" line, as in the design.
    const groups = [];
    for (const e of d.events) {
      if (e.kind === "read" && groups.at(-1)?.kind === "reads") groups.at(-1).items.push(e);
      else if (e.kind === "read") groups.push({ kind: "reads", id: e.id, items: [e] });
      else groups.push(e);
    }
    const shown = groups.slice(-this.limit);
    const out = [];
    if (groups.length > shown.length) {
      out.push(div().id("lens-earlier").mb(12).text_size(12).font_weight(500).text_color(c.fg3).cursor_pointer().hover((s) => s.text_color(c.fg2))
        .on_click((_e, cx) => { this.limit += 30; cx.notify(); }).child(`Show ${Math.min(30, groups.length - shown.length)} earlier steps`));
    }
    let lastPlan = -1;
    shown.forEach((g, k) => { if (g.kind === "plan") lastPlan = k; });
    // Only the three newest edit cards start open: every open card is ~100 elements Herdr lays
    // out on each frame (the working spinner redraws 4 times a second), and older ones are
    // rarely read. A click opens any of them.
    this.recentEdits = new Set(shown.filter((g) => g.kind === "edit").slice(-3).map((g) => g.id));
    shown.forEach((g, k) => {
      const el = g.kind === "reads" ? this.reads(c, g)
        : g.kind === "prompt" ? this.prompt(c, g)
        : g.kind === "warning" ? this.warning(c, g, a)
        : g.kind === "agent" ? this.agentText(c, g, a)
        : g.kind === "edit" ? this.edit(c, g)
        : g.kind === "command" ? this.command(c, g)
        : g.kind === "plan" ? this.plan(c, g, a, k === lastPlan)
        : this.note(c, g);
      out.push(div().when(k > 0 || out.length > 0, (e) => e.mt(16)).child(el));
    });
    return out;
  }

  /** The agent's mark before its messages: its logo. */
  glyph(c, a, color) {
    return div().w(28).flex_none().pt(4).child(agentGlyph(c, a?.program, 16, color ?? c.fg3));
  }

  /** "Name · 14:34" over a message, as in the design's conversation, with a quiet Copy after it
   *  (a check for a moment once copied). */
  byline(c, who, time, copy = null) {
    return h_flex().h(20).gap(6).mb(6).items_center().text_size(12).text_color(c.fg3)
      .child(div().child(who))
      .when(Boolean(time), (x) => x.child(div().child("·")).child(div().font_family(F.mono).child(clock(time))))
      .when(Boolean(copy?.text), (x) => x.child(this.copyButton(c, copy.id, copy.text, copy.label)));
  }

  /** A 20px copy icon; `cx.stop_propagation` so a clickable row under it doesn't toggle too. */
  copyButton(c, id, text, label) {
    const done = wasCopied(id);
    return iconButton(c, id, done ? "check" : "copy", (_e, cx) => { cx.stop_propagation(); copyText(cx, id, text); }, { label: done ? "Copied" : label, size: 20, iconSize: 12 }).rounded(6);
  }

  /** A settled selection in a reply: remembered for ⌘C, and the Copy · Quote bar beside it. */
  selected(s, id, cx) {
    if (!s) {
      if (this.selFrom === id) { setRichSelection(null); this.closeSelBar(); }
      return;
    }
    setRichSelection({ text: s.text, id });
    this.selFrom = id;
    this.closeSelBar();
    // A mouse selection (select-all has no position): the bar under where it ended.
    if (s.position && s.text.trim().length > 1) {
      this.selBar = openOverlay({ mod: "agent-lens", kind: "popup", frame: "none", width: 184, height: 36,
        at: { x: Math.max(8, s.position.x - 92), y: s.position.y + 12 }, props: { role: "selbar", selbar: { text: s.text } } });
    }
  }
  closeSelBar() {
    if (!this.selBar) return;
    try { closeOverlay(this.selBar); } catch {}
    this.selBar = null;
  }

  /** "@path" mentions at the front of a message (how attachments are sent) and the text after. */
  mentions(body) {
    const files = [];
    let rest = body ?? "";
    const re = /^\s*@(?:"([^"]+)"|(\S+))/;
    for (let m; (m = re.exec(rest));) {
      const p = m[1] ?? m[2];
      if (!/[/.]/.test(p)) break; // "@someone": words, not a file
      files.push(p);
      rest = rest.slice(m[0].length);
    }
    return { files, text: rest.trim() };
  }

  /** Claude Code's warning in the conversation. "Unknown command: /x" means it dropped the whole
   *  message that started with /x: the model never got it. */
  warning(c, e, a) {
    const cmd = /^Unknown (?:command|skill): (\/?[^\s.]+)/.exec(e.title)?.[1] ?? null;
    const name = a?.program?.name ?? "The agent";
    return v_flex().gap(4).text_size(13).line_height(1.55)
      .child(h_flex().items_start()
        .child(div().w(28).flex_none().pt(3).child(ic("triangle-alert", 14, c.warning)))
        .child(div().min_w(0).text_color(c.fg2).child(cmd
          ? `Not sent: ${name} doesn't have a ${cmd} command, so it dropped the whole message. Check the command's name, or send the message without it.`
          : e.title)))
      .when(Boolean(e.args), (x) => x.child(div().pl(28).text_color(c.fg3).child(`What was dropped: "${e.args}"`)));
  }

  /** Your message: a light speech bubble on the right (a small corner toward you), attachments as
   *  chips with their names instead of long paths, then the text. */
  prompt(c, e) {
    const { files, text } = this.mentions(e.body);
    const shown = text.length > 1600 ? text.slice(0, 1600) + "…" : text;
    const ink = c.solidFg;
    const chip = (p, i) => {
      const name = p.split("/").pop();
      const img = /\.(png|jpe?g|gif|webp|heic|svg)$/i.test(name);
      return h_flex().id(`lens-pm-${e.id}-${i}`).h(28).pl(8).pr(10).gap(6).flex_none().items_center().rounded_full().max_w(260)
        .bg(A(ink, 0.07)).tooltip(p)
        .child(ic(img ? "image" : "file-text", 13, A(ink, 0.6)))
        .child(div().min_w(0).truncate().text_size(12.5).text_color(A(ink, 0.82)).child(name));
    };
    return v_flex().w_full().items_end().pl(96)
      .child(this.byline(c, "You", e.time, e.time ? { id: `cpm-${e.id}`, text: text || e.body, label: "Copy your message" } : null))
      .child(v_flex().max_w(620).px(16).py(12).gap(10).rounded(18).rounded_br(6).bg(c.solid)
        .when(files.length > 0, (x) => x.child(h_flex().flex_wrap().gap(6).children(files.map(chip))))
        .when(Boolean(shown), (x) => x.child(div().text_size(14.5).line_height(1.55).text_color(ink).child(shown))));
  }

  /** A "/command words" message the agent dropped as an unknown command (its log says so): the
   *  text goes back in the empty box, so it can be sent again without the command. */
  restoreDropped(a, d) {
    const s = this.lastSlash;
    if (!s || s.address !== a.address) return;
    if (Date.now() - s.at > 60000) { this.lastSlash = null; return; }
    const hit = d?.events.some((e) => e.kind === "warning" && /^Unknown (command|skill)/.test(e.title) && e.time && Date.parse(e.time) >= s.at - 3000);
    if (!hit) return;
    this.lastSlash = null;
    // After this render: changing the text fires its change handler, which redraws.
    this.cx?.spawn(async () => {
      if (this.textFor(a.address).trim()) return; // something new is being written: leave it
      this.setTextFor(a.address, s.text);
      if (a.address !== this.draftFor) return;
      this.input.set_selected_range({ start: 0, end: s.text.indexOf(" ") + 1 });
      this.input.focus();
    });
  }

  /** Messages sent from the composer that the agent's log doesn't show yet: "Sending…", then,
   *  while the agent works, "Queued" until it takes them in at its next step. Without these the box
   *  emptied and nothing showed (sometimes for minutes), which looked like a lost message, and the
   *  send button had turned back into Stop. */
  pendingBubbles(c, a, d) {
    const mine = this.pending.filter((p) => p.address === a.address);
    if (!mine.length) return [];
    // The log's own copies (your lines and queued commands) filed since the first one went out.
    let seen = (d?.events ?? []).filter((e) => e.kind === "prompt" && e.time && Date.parse(e.time) >= mine[0].at - 3000).length;
    const now = Date.now(), busy = a.status === "working" || a.status === "blocked";
    const left = mine.filter((p) => {
      if (!p.sending && seen > 0) { seen--; return false; }
      // Not in the log yet: kept while the agent is busy (up to 15 min), else 20 s at most.
      return p.sending || now - p.at < (busy ? 15 * 60000 : 20000);
    });
    this.pending = this.pending.filter((p) => p.address !== a.address || left.includes(p));
    const name = a.program?.name ?? "The agent";
    return left.map((p) => v_flex().w_full().items_end()
      .child(div().w_full().opacity(0.6).child(this.prompt(c, { id: `pending-${p.at}`, body: p.body, time: null })))
      .child(h_flex().mt(6).gap(6).items_center().text_size(11.5).text_color(c.fg3)
        .child(p.sending ? spinner(c) : ic(a.status === "working" ? "history" : "check", 12, c.fg3))
        .child(p.sending ? "Sending…" : a.status === "working" ? `Queued: ${name} reads it after its current step` : "Sent")));
  }

  /** The agent's message: a dark bubble beside its logo, its name and time above. Short plain
   *  replies size to their text; longer ones (markdown, code) take the bubble's full width. */
  agentText(c, e, a) {
    const body = e.body ?? "";
    const short = body.length <= 160 && !/[\n`*#|>\[]/.test(body);
    const bubble = div().px(16).py(12).rounded(18).rounded_tl(6).bg(c.raised).text_size(14).line_height(1.6).text_color(c.fg);
    // Every reply is selectable text (⌘C, or the Copy · Quote bar). A short one keeps hugging its
    // text: GPUI can't measure it, so its width is estimated (Geist 14px, about 6.6px a character; 6.9 leaves room).
    const text = TextView.markdown(`lens-live-${e.id}`, body.length > 8000 ? body.slice(0, 8000) + "\n\n…" : body).selectable(true)
      .on_selection_change((s, cx) => this.selected(s, e.id, cx));
    return h_flex().w_full().items_start().gap(10).pr(48)
      .child(div().pt(24).flex_none().child(agentTile(c, a?.program, 28)))
      .child(v_flex().flex_1().min_w(0).when(short, (x) => x.items_start())
        .child(this.byline(c, a?.program?.name ?? "Agent", e.time, { id: `cpa-${e.id}`, text: body, label: "Copy the reply (Markdown)" }))
        .child(short ? bubble.w(Math.min(780, Math.ceil(body.length * 6.9) + 36)).max_w_full().child(text) : bubble.max_w(780).child(text)));
  }

  note(c, e) {
    return div().pl(28).font_family(F.mono).text_size(12).text_color(c.fg3).child(e.kind === "tool" ? e.title : e.title === "Interrupted" ? "⎿ Interrupted by you" : `⎿ ${e.title}`);
  }

  reads(c, g) {
    const open = this.open.has(g.id);
    const running = g.items.some((x) => x.status === "running");
    const label = g.items.length === 1 ? (g.items[0].detail ? splitPath(g.items[0].detail).name : g.items[0].title) : `${g.items.length} files`;
    const verb = g.items.every((x) => x.tool === "Read") ? "Read" : g.items.length === 1 ? (g.items[0].tool === "Grep" ? "Search" : g.items[0].tool === "Glob" ? "Find" : g.items[0].tool) : "Read";
    return v_flex().font_family(F.mono).text_size(13).line_height(1.75)
      .child(h_flex().id(`rg-${g.id}`).items_center().cursor_pointer()
        .on_click((_e, cx) => { open ? this.open.delete(g.id) : this.open.add(g.id); cx.notify(); })
        .child(div().w(28).flex_none().text_size(9).text_color(running ? c.cyan : c.success).child("●"))
        .child(div().font_weight(500).text_color(c.fg).child(verb))
        .child(div().ml(10).min_w(0).truncate().text_color(c.cyan).child(g.items.length === 1 && !g.items[0].detail ? g.items[0].title.replace(/^\S+\s/, "") : label))
        .child(ic(open ? "chevron-down" : "chevron-right", 13, c.fg3).ml(6)))
      .when(open, (x) => x.children(g.items.map((r) => h_flex().pl(28)
        .child(div().w(20).flex_none().text_color(A(c.fg3, 0.6)).child("⎿"))
        .child(div().min_w(0).truncate().text_color(c.fg2).child(r.detail ?? r.title))
        .when(Boolean(r.meta), (y) => y.child(div().ml(12).flex_none().text_color(c.fg3).child(r.meta))))));
  }

  edit(c, e) {
    const S = store();
    const path = e.detail ?? "";
    const rel = S.root && path.startsWith(S.root + "/") ? path.slice(S.root.length + 1) : null;
    const inDiff = rel && Boolean(S.data?.paths?.has(rel));
    const { dir, name } = splitPath(rel ?? path.replace(/^\/Users\/[^/]+/, "~"));
    let diff = DIFFS.get(e.id);
    if (!diff) {
      const r = e.rows ?? lineDiff(e.before ?? "", e.after ?? "");
      diff = { rows: r, add: r.filter((x) => x.sign === "+").length, del: r.filter((x) => x.sign === "-").length };
      DIFFS.set(e.id, diff);
      if (DIFFS.size > 300) DIFFS.delete(DIFFS.keys().next().value);
    }
    const { rows, add, del } = diff;
    const open = this.opened.has(e.id) || (!this.closed.has(e.id) && Boolean(this.recentEdits?.has(e.id)));
    const full = this.full.has(e.id) || rows.length <= PREVIEW + 3;
    const shownRows = full ? rows : rows.slice(0, PREVIEW);
    // Line numbers only when the new text is still in the file (read once, local files only).
    if (!this.lineStart.has(e.id) && e.after && e.detail && !store().on) {
      this.lineStart.set(e.id, null);
      this.findLines(e, this.cx);
    }
    const start = this.lineStart.get(e.id);
    let n = start ?? null;
    const key = `edit:${e.id}:${level()}`;
    const ans = ai.answer(key);
    const header = h_flex().h(36).pl(6).pr(6).gap(8).items_center().border_b(1).border_color(c.lineSoft).bg(c.w(0.015))
      .child(iconButton(c, `ec-${e.id}`, open ? "chevron-down" : "chevron-right", (_e, cx) => {
        if (open) { this.closed.add(e.id); this.opened.delete(e.id); } else { this.opened.add(e.id); this.closed.delete(e.id); }
        cx.notify();
      }, { label: open ? "Hide the change" : "Show the change", size: 24, iconSize: 13 }))
      .child(ic("file-code-2", 13, c.fg3))
      .child(h_flex().min_w(0).font_family(F.mono).text_size(12)
        .when(Boolean(dir), (x) => x.child(div().min_w(0).truncate().text_color(c.fg3).child(`${dir}/`)))
        .child(div().flex_none().text_color(c.fg).child(name)))
      .child(div().flex_none().text_size(11.5).font_weight(500).text_color(c.fg3).child(e.created ? "Created" : "Updated"))
      .child(h_flex().flex_none().gap(6).font_family(F.mono).text_size(11.5)
        .when(add > 0, (x) => x.child(div().text_color(c.success).child(`+${add}`)))
        .when(del > 0, (x) => x.child(div().text_color(c.error).child(`−${del}`))))
      .when(e.status === "error", (x) => x.child(badge(c, c.error, "Failed")))
      .child(h_flex().ml_auto().gap(2).items_center()
        .child(h_flex().id(`ex-${e.id}`).h(24).px(8).mr(4).gap(6).items_center().rounded(6).text_size(11.5).font_weight(500).text_color(c.fg2).cursor_pointer()
          .hover((s) => s.bg(c.w(0.05)).text_color(c.fg))
          .tooltip("Explain this edit (runs Claude, read-only)")
          .on_click((_e, cx) => ai.ask(key, { prompt: ai.codeActionPrompt("explain", { path: rel ?? path, startLine: start ?? 1, endLine: (start ?? 1) + Math.max(0, add - 1), code: (e.after ?? "").slice(0, 12000), level: level() }) + (e.before ? `\n\nIt replaced this code:\n\`\`\`\n${e.before.slice(0, 6000)}\n\`\`\`` : ""), cwd: S.root ?? activeContext().cwd, on: S.on }, cx))
          .child(ic("lightbulb", 12)).child("Explain"))
        .child(iconButton(c, `cp-${e.id}`, this.copied === e.id ? "check" : "copy", (_e, cx) => { cx.write_to_clipboard(e.after ?? ""); this.copied = e.id; cx.notify(); }, { label: this.copied === e.id ? "Copied" : "Copy the new code", size: 24, iconSize: 13 }))
        .when(Boolean(inDiff), (x) => x.child(iconButton(c, `op-${e.id}`, "arrow-up-right", () => revealInGit(S.root, rel), { label: "Show in the Git panel (click it there to see the change)", size: 24, iconSize: 14 }))));
    const body = v_flex().id(`eb-${e.id}`).py(6).font_family(F.mono).text_size(12).line_height(1.67).overflow_x_scrollbar()
      .children(shownRows.map((r) => {
        const num = r.sign === "-" ? null : n;
        if (r.sign !== "-" && n != null) n++;
        const plus = r.sign === "+", minus = r.sign === "-";
        return h_flex().min_w_full().flex_none().pr(16)
          .when(plus, (x) => x.bg(A(c.success, 0.06)).border_l(2).border_color(A(c.success, 0.5)))
          .when(minus, (x) => x.bg(A(c.error, 0.06)).border_l(2).border_color(A(c.error, 0.5)))
          .when(!plus && !minus, (x) => x.border_l(2).border_color(A(c.term, 0)))
          .child(div().w(40).flex_none().pr(12).text_right().text_color(A(c.fg3, 0.6)).child(num == null ? "" : String(num)))
          .child(div().w(16).flex_none().text_color(plus ? c.success : minus ? c.error : c.fg3).child(plus ? "+" : minus ? "−" : ""))
          .child(highlight(c, r.code, minus));
      }));
    return v_flex().ml(28).gap(8)
      .child(v_flex().rounded(10).border(1).border_color(c.lineSoft).bg("#0c0a12").overflow_hidden()
        .child(header)
        .when(open, (x) => x.child(body)
          .when(!full, (y) => y.child(h_flex().id(`more-${e.id}`).py(6).gap(6).justify_center().items_center().border_t(1).border_color(c.lineSoft)
            .text_size(12).font_weight(500).text_color(c.fg3).cursor_pointer().hover((s) => s.bg(c.w(0.02)).text_color(c.fg2))
            .on_click((_e, cx) => { this.full.add(e.id); cx.notify(); })
            .child(ic("chevron-down", 13)).child(`Show ${rows.length - PREVIEW} more lines`)))))
      .when(Boolean(ans), (x) => x.child(v_flex().rounded(10).border(1).border_color(c.line).bg(A(c.surface, 0.8)).p(14)
        .child(h_flex().gap(8).items_center().child(ic("lightbulb", 14, c.fg3)).child(div().text_size(13).font_weight(500).text_color(c.fg).child(`Explain ${name}`))
          .child(div().ml_auto().child(ans.status === "done" ? aiBadge(c) : div()))
          .child(iconButton(c, `exx-${e.id}`, "x", (_e, cx) => { ai.forget(key); cx.notify(); }, { label: "Dismiss", size: 22, iconSize: 12 })))
        .child(div().mt(8)
          .when(ans.status === "loading", (y) => y.child(skeleton(c, 3)))
          .when(ans.status === "error", (y) => y.child(problem(c, ans)))
          .when(ans.status === "done", (y) => y.child(div().text_size(13).line_height(1.6).text_color(c.fg2).child(TextView.markdown(`lens-exans-${e.id}`, ans.text)))))));
  }

  findLines(e, cx) {
    // A missing or changed file just leaves the numbers off.
    if (!cx) return;
    cx.spawn(async (cx) => {
      try {
        const text = await readTextFile(e.detail);
        const at = text ? text.indexOf(e.after) : -1;
        if (at >= 0) { this.lineStart.set(e.id, text.slice(0, at).split("\n").length); cx.notify(); }
      } catch {}
    });
  }

  command(c, e) {
    const open = this.open.has(e.id);
    const tone = e.status === "running" ? c.cyan : e.status === "error" ? c.error : c.success;
    const icon = e.status === "error" ? "circle-x" : "circle-check";
    const summary = e.status === "running" ? "Running…" : e.status === "error" ? `Failed${e.exit != null ? ` · exit ${e.exit}` : ""}` : e.exit != null && e.exit !== 0 ? `exit ${e.exit}` : "Done";
    const first = (e.cmd ?? "").split("\n")[0];
    return v_flex().font_family(F.mono).text_size(13).line_height(1.75)
      .when(e.status === "error", (x) => x.mx(-12).px(12).py(6).rounded(10).bg(A(c.error, 0.045)).border(1).border_color(A(c.error, 0.15)))
      .child(h_flex().id(`cmd-${e.id}`).w_full().items_center().cursor_pointer()
        .on_click((_e, cx) => { this.open.has(e.id) ? this.open.delete(e.id) : this.open.add(e.id); cx.notify(); })
        .child(div().w(28).flex_none().child(e.status === "running" ? spinner(c) : ic(icon, 14, tone)))
        .child(div().flex_none().text_color(c.fg3).child(e.tool === "Slash" ? "›" : "$"))
        .child(div().ml(8).min_w(0).truncate().text_color(c.fg).tooltip(e.title ?? "").child(first.length > 140 ? first.slice(0, 140) + "…" : first))
        .child(div().ml(12).flex_none().font_family(F.sans).text_size(13).font_weight(500).text_color(tone).child(summary))
        .when(e.duration != null, (x) => x.child(div().ml(8).flex_none().text_size(11.5).text_color(c.fg3).child(dur(e.duration))))
        .child(h_flex().ml_auto().flex_none().gap(4).items_center()
          .when(Boolean(e.cmd), (y) => y.child(this.copyButton(c, `cpc-${e.id}`, e.cmd, "Copy the command")))
          .child(ic(open ? "chevron-down" : "chevron-right", 13, c.fg3))))
      .when(open && Boolean(e.output), (x) => x.child(h_flex().ml(28).mt(4).pl(14).h(24).gap(6).items_center().font_family(F.sans).text_size(12).text_color(c.fg3)
        .child(div().child("Output"))
        .child(div().font_family(F.mono).child(`${e.output.split("\n").length} lines`))
        .child(div().flex_1())
        .child(h_flex().id(`cpo-${e.id}`).h(24).px(8).gap(6).items_center().rounded(6).cursor_pointer().font_weight(500)
          .hover((s) => s.bg(c.w(0.05)).text_color(c.fg2)).tooltip("Copy the whole output")
          .on_mouse_down("left", stop).on_click((_e, cx) => { cx.stop_propagation(); copyText(cx, `cpo-${e.id}`, e.output); })
          .child(ic(wasCopied(`cpo-${e.id}`) ? "check" : "copy", 12)).child(wasCopied(`cpo-${e.id}`) ? "Copied" : "Copy output"))))
      .when(open, (x) => x.child(v_flex().id(`out-${e.id}`).ml(28).mt(4).pl(14).border_l(1).border_color(c.line).max_h(360).overflow_y_scrollbar()
        .when(Boolean(e.title) && e.title !== first, (y) => y.child(div().font_family(F.sans).text_size(12).text_color(c.fg3).child(e.title)))
        .children((e.output ?? (e.status === "running" ? "…" : "(no output)")).split("\n").map((l) => div().whitespace_nowrap().text_color(c.fg2).child(l || " ")))));
  }

  plan(c, e, a, latest) {
    const todos = e.todos ?? [];
    if (!latest) return div().pl(28).font_family(F.mono).text_size(12).text_color(c.fg3).child(`⎿ Plan updated · ${todos.filter((t) => t.status === "completed").length}/${todos.length} done`);
    return h_flex().items_start()
      .child(this.glyph(c, a))
      .child(v_flex().flex_1().gap(4)
        .child(div().text_size(13).font_weight(500).text_color(c.fg2).child("Plan"))
        .children(todos.map((t) => h_flex().gap(10).items_center().text_size(14).line_height(1.55)
          .child(h_flex().w(14).flex_none().justify_center().child(t.status === "completed" ? ic("circle-check", 14, c.success) : t.status === "in_progress" ? spinner(c) : ic("circle", 14, A(c.fg3, 0.6))))
          .child(div().text_color(t.status === "completed" ? c.fg2 : t.status === "in_progress" ? c.fg : c.fg3).child(t.status === "in_progress" ? t.activeForm ?? t.content : t.content)))));
  }

  workingLine(c, scr, d) {
    const w = scr?.working;
    return h_flex().mt(16).items_center().font_family(F.mono).text_size(13)
      .child(div().w(28).flex_none().child(spinner(c)))
      .child(breathe(div().text_color(c.fg)).child(w?.text ?? "Working…"))
      .when(Boolean(w?.meta), (x) => x.child(div().ml(12).text_color(c.fg3).child(`(${w.meta})`)))
      .child(div().id("lens-esc").ml(12).flex().gap(6).items_center().text_color(c.fg3).cursor_pointer().hover((s) => s.text_color(c.fg2))
        .tooltip("Press Esc in the agent's terminal").on_click((_e, cx) => this.keys(cx, "esc"))
        .child(kbd(c, "esc")).child("interrupt"));
  }

  /** The agent shows a picker or panel in its terminal that this view can't draw. */
  panelCard(c, v, a) {
    const name = a.program?.name ?? "The agent";
    return v_flex().mt(16).mx(-12).px(12).py(12).rounded(10).bg(A(c.cyan, 0.05)).border(1).border_color(A(c.cyan, 0.18)).gap(10)
      .child(h_flex().gap(8).items_center()
        .child(ic("square-terminal", 14, c.cyan))
        .child(div().text_size(14).font_weight(500).text_color(c.cyan).child(`${name} has a menu open in its terminal`))
        .child(h_flex().ml_auto().gap(8).items_center()
          .child(this.keyRow(c, [["↑", "up"], ["↓", "down"], ["Enter", "enter"], ["Esc", "esc"]]))
          .child(button(c, "lens-open-panel", "secondary", [ic("square-terminal", 13), "Open terminal"], () => showTerminalFor(v.address, () => sessionMoved(v.address))))))
      .child(div().text_size(13).text_color(c.fg3).child("Pickers like /resume or /config are drawn by the agent itself. Open its terminal to use it; this view comes back when it closes."));
  }

  needsInput(c, scr, a) {
    const ch = scr?.choice;
    return v_flex().mt(16).mx(-12).px(12).py(12).rounded(10).bg(A(c.warning, 0.05)).border(1).border_color(A(c.warning, 0.15)).gap(10)
      .child(h_flex().gap(8).items_center()
        .child(ic("triangle-alert", 14, c.warning))
        .child(div().text_size(14).font_weight(500).text_color(c.warning).child(`${a.program?.name ?? "The agent"} needs your input`))
        .child(div().ml_auto().child(this.keyRow(c, [["↑", "up"], ["↓", "down"], ["Enter", "enter"], ["Esc", "esc"]]))))
      .when(Boolean(ch?.question), (x) => x.child(div().font_family(F.mono).text_size(13).line_height(1.6).text_color(c.fg).child(ch.question)))
      .when(Boolean(ch), (x) => x.child(v_flex().w(520).max_w_full().rounded(10).border(1).border_color(c.lineSoft).py(4)
        .children(ch.options.map((o, i) => h_flex().id(`opt-${o.key ?? `n${i}`}`).px(12).py(4).items_center().text_size(13).cursor_pointer()
          .bg(o.selected ? A(c.warning, 0.07) : A(c.term, 0)).text_color(o.selected ? c.fg : c.fg2)
          .hover((s) => s.bg(A(c.warning, 0.1)).text_color(c.fg))
          .tooltip(o.key ? `Press ${o.key} in the agent's terminal` : "Choose this in the agent's terminal (↑/↓, then Enter)")
          .on_click((_e, cx) => this.answer(cx, ch, o))
          .child(div().w(16).text_color(o.selected ? c.warning : A(c.term, 0)).child("›"))
          .when(Boolean(o.key), (y) => y.child(div().w(24).font_family(F.mono).text_color(c.fg3).child(`${o.key}.`)))
          .child(div().min_w(0).truncate().child(o.label))))))
      // No numbered choice to parse: show what the agent's screen says, answer with the composer or keys.
      .when(!ch, (x) => x.child(v_flex().font_family(F.mono).text_size(12).line_height(1.55).text_color(c.fg2)
        .children(((scr?.text ?? "").split("\n").map((l) => l.replace(/[│╭╮╰╯]/g, "").replace(/─{3,}/g, "").trimEnd()).filter((l) => l.trim()).slice(-12)).map((l) => div().whitespace_nowrap().child(l)))));
  }

  doneRow(c, d) {
    const last = d.events.at(-1);
    const n = store().data?.files.length ?? 0;
    const failed = last?.status === "error";
    return h_flex().mt(16).items_center().gap(0)
      .child(div().w(28).flex_none().child(ic(failed ? "circle-x" : "circle-check", 15, failed ? c.error : c.success)))
      .child(div().text_size(14).font_weight(500).text_color(failed ? c.error : c.success).child(failed ? "Stopped after an error" : `Turn complete${n ? ` · ${n} file${n === 1 ? "" : "s"} changed` : ""}`))
      .when(n > 0, (x) => x.child(h_flex().id("lens-understand-built").ml(12).h(24).px(10).gap(6).items_center().rounded_full().border(1).border_color(c.line).bg(c.w(0.05))
        .text_size(12).font_weight(500).text_color(c.fg).cursor_pointer().hover((s) => s.bg(c.w(0.05)))
        .on_click(() => setMode("understand")).child(ic("lightbulb", 12)).child("Understand what was built")));
  }

  // ── Composer (Figma: shell/Composer.tsx, agent target) ──────────────────────

  composer(c, a, d, scr, cx, v) {
    const has = this.hasDraft(v?.address ?? this.view().address);
    const keyMode = Boolean(this.keyFocus?.is_focused());
    const name = a.program?.name ?? "the agent";
    // The main action follows the state: Send with something to send; Stop (Esc, the agent's own
    // interrupt) while it works and the box is empty; otherwise a quiet, disabled Send.
    const stopping = a.status === "working" && !has;
    const live = has || stopping;
    const main = div().id("lens-send").size(36).flex_none().rounded_full().flex().items_center().justify_center()
      .bg(live ? c.solid : c.w(0.08)).text_color(live ? c.solidFg : c.fg3)
      .when(live, (x) => x.cursor_pointer().hover((s) => s.bg(A(c.solid, 0.88))).active((s) => s.bg(A(c.solid, 0.76))))
      .tooltip(stopping ? `Stop ${name} (Esc)` : has ? `Send to ${name} (⏎)` : canSend(has).why)
      .on_mouse_down("left", stop)
      .on_click((_e, cx) => (stopping ? this.keys(cx, "esc") : has ? this.send(cx) : null))
      .child(stopping ? ic("stop", 16) : ic("arrow-up", 17));
    const pill = (id) => h_flex().id(id).h(34).flex_none().px(12).gap(8).items_center().rounded_full()
      .border(1).border_color(c.w(0.08)).text_size(13).font_weight(500).text_color(c.fg2);
    return v_flex().flex_none().px(16).pb(16).pt(8).bg(c.term)
      .child(v_flex().rounded(24).border(1).border_color(this.typing ? c.w(0.18) : keyMode ? A(c.secondary, 0.45) : c.w(0.07)).bg(c.raised)
        .on_mouse_down("left", (_e, cx) => this.focusBox(cx))
        .child(this.slashList(c, v) ?? div())
        .child(this.attachRow(c, v) ?? div())
        // The message gets its own full-width line.
        .child(div().id("lens-msg").mx(18).mt(14).min_h(28).cursor_text().on_mouse_down("left", stop)
          .child(Textarea.new(this.input).w_full().text_size(14.5).line_height(1.5).text_color(c.fg)))
        // One toolbar: attach, who gets it and how, quick actions; the main action at the far right.
        .child(h_flex().h(54).pl(10).pr(9).gap(6).items_center()
          .child(iconButton(c, "lens-attach", "plus", (_e, cx) => this.pickAttachments(cx), { label: "Attach files or images (or drop them here, or paste with ⌘V)", size: 34, iconSize: 17 }).rounded_full())
          // Narrow (the agent rail or the panel beside it): the agent pill is its logo, then gone.
          .when(this.tight < 2, (x) => x.child(pill("lens-agent-chip").when(this.tight === 1, (p) => p.w(34).px(0).justify_center()).tooltip(`Messages go to this ${name} session`).on_mouse_down("left", stop)
            .child(agentGlyph(c, a.program, 15)).when(!this.tight, (p) => p.child(a.program?.name ?? "Agent"))))
          .child(div().min_w(0).overflow_hidden().on_mouse_down("left", stop).child(this.settings(c, v, d, scr) ?? div()))
          .child(iconButton(c, "lens-actions", "list-checks", () => this.actions(), { label: "Quick actions: ready-made prompts", size: 34, iconSize: 16 }).rounded_full())
          .child(div().flex_1())
          .when(keyMode && !this.tight, (x) => x.child(div().flex_none().mr(4).text_size(12).text_color(c.working)
            .tooltip(`↑ ↓ ← → Enter Esc Tab and a menu's numbers go to ${name}; typing starts a message`).child("Keys → agent")))
          .child(main)));
  }

  // ── Agent settings (Model / Effort / Mode), per agent: agents.js ───────────

  /** What a setting shows: what we just set (until the agent's log or screen catches up), else what it reports. */
  shown(address, what, cur) {
    const o = this.overrides[address]?.[what];
    if (!o) return cur;
    const now = cur?.id ?? null;
    if (now === o.id || now !== o.was || Date.now() - o.at > 600000) { delete this.overrides[address][what]; return cur; }
    return o;
  }

  settings(c, v, d, scr) {
    const ad = adapterOf(v.kind);
    if (!ad || !v.agent) return null;
    const on = v.ctx.on ?? null;
    if (v.kind === "codex" && this.codexAsked !== (on ?? "")) {
      this.codexAsked = on ?? "";
      this.cx?.spawn(async (cx) => { await loadCodexModels(on); cx.notify(); });
    }
    const cur = ad.current(d, scr, on);
    const model = this.shown(v.address, "model", cur.model);
    const effort = this.shown(v.address, "effort", cur.effort);
    const mode = this.shown(v.address, "mode", cur.mode);
    // Each one's rule (visibility.js): its reason shows as the tooltip when it's off.
    const sw = this.switching?.address === v.address ? this.switching.what : null;
    const off = (what, listed = true) => {
      const r = settingRule({ name: ad.name, status: v.agent.status, idleOnly: ad.idleOnly, listed, switching: sw && sw !== what ? sw : null });
      return r.disabled ? r.why : null;
    };
    const pick = (what) => (it, cx) => this.apply(cx, v, what, it);
    return h_flex().gap(6).items_center().min_w(0)
      .child(this.dropdown(c, v, "model", "Model", ad.models(on), model, pick("model"), off("model", ad.models(on).length > 0)))
      .child(this.dropdown(c, v, "effort", "Effort", ad.efforts(on, model?.id), effort, pick("effort"), off("effort")))
      .child(this.dropdown(c, v, "mode", "Mode", ad.modes(on), mode, pick("mode"), off("mode")));
  }

  dropdown(c, v, key, title, items, value, onPick, disabled) {
    const open = this.menuOpen === key && !disabled;
    const busy = this.switching?.address === v.address && this.switching.what === key;
    const trigger = h_flex().id(`lens-dd-${key}`).h(34).px(12).gap(6).items_center().rounded_full().flex_none()
      .border(1).border_color(open ? c.w(0.16) : c.w(0.08)).text_size(12.5).bg(open ? c.w(0.06) : A(c.surface, 0))
      .when(!disabled, (x) => x.cursor_pointer().hover((s) => s.bg(c.w(0.05))).active((s) => s.bg(c.w(0.08))))
      .when(Boolean(disabled), (x) => x.opacity(0.55).tooltip(disabled))
      .when(!disabled, (x) => x.tooltip(`${title}: change it in ${v.agent?.program?.name ?? "the agent"}`))
      .when(!this.tight, (x) => x.child(div().text_color(c.fg3).child(title)))
      .child(busy ? spinner(c, c.secondary) : div().max_w(150).truncate().font_weight(500).text_color(open ? c.fg : c.fg2).child(value?.label ?? "—"))
      .child(ic("chevron-down", 11, c.fg3));
    if (disabled || !items.length) return trigger;
    const rows = [];
    let group = null;
    for (const it of items) {
      if (it.group && it.group !== group) {
        group = it.group;
        rows.push(div().px(8).pt(rows.length ? 8 : 2).pb(2).text_size(11.5).font_weight(500).text_color(c.fg3).child(group));
      }
      const on = value?.id === it.id || (!value?.id && value?.label === it.label);
      rows.push(h_flex().id(`lens-dd-${key}-${it.id}`).gap(10).px(8).py(6).rounded(8).items_center().cursor_pointer()
        .hover((s) => s.bg(c.w(0.05)))
        .on_click((_e, cx) => { this.menuOpen = null; if (!on) onPick(it, cx); cx.notify(); })
        .child(v_flex().flex_1().min_w(0)
          .child(div().text_size(13).font_weight(500).text_color(on ? c.fg : c.fg2).child(it.label))
          .when(Boolean(it.hint), (x) => x.child(div().text_size(11).text_color(c.fg3).truncate().child(it.hint))))
        .child(on ? ic("check", 13, c.secondary) : div().w(13).flex_none()));
    }
    const list = glass(c, v_flex().id(`lens-dd-list-${key}`).w(280).max_h(360).overflow_y_scrollbar().p(6))
      .child(div().px(8).pt(2).pb(6).text_size(11.5).text_color(c.fg3).child(`${title} for ${v.agent?.program?.name ?? "this agent"}`))
      .children(rows);
    return Popover.new(`lens-pop-${key}`).anchor("bottom_left").open(open)
      .on_open_change((o, cx) => { this.menuOpen = o ? key : null; cx.notify(); })
      .trigger(trigger).content(list);
  }

  /** Changes a setting in the agent's own terminal (agents.js does it, checking the screen). */
  apply(cx, v, what, item) {
    const ad = adapterOf(v.kind);
    if (!ad || !v.address || this.switching) return;
    const address = v.address, on = v.ctx.on ?? null;
    const S = session();
    const d = S.address === address ? S.data : null;
    const cur = ad.current(d, this.screen?.address === address ? this.screen : null, on);
    const model = this.shown(address, "model", cur.model);
    const effort = this.shown(address, "effort", cur.effort);
    this.switching = { address, what };
    cx.notify();
    cx.spawn(async (cx) => {
      let ok = false;
      try {
        if (what === "model") ok = await ad.setModel(cx, address, item.id, { on, effort: effort?.id });
        else if (what === "effort") ok = await ad.setEffort(cx, address, item.id, { on, model: model?.id });
        else ok = await ad.setMode(cx, address, item.id);
      } catch { ok = false; }
      this.switching = null;
      if (ok) (this.overrides[address] ??= {})[what] = { id: item.id, label: item.label, at: Date.now(), was: cur[what]?.id ?? null };
      else notify({ title: `Couldn't change the ${what === "mode" ? "mode" : what}`, level: "error",
        body: `Agent Lens couldn't switch ${ad.name} to “${item.label}”. Nothing was changed. Open its terminal and pick it there if you still want it.` });
      refreshSession(cx, 0);
      this.poll(cx);
      cx.notify();
    });
  }
}
