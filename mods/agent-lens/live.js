// Rich Build view: the live Claude Code session drawn in the design's style (Figma:
// modes/BuildView.tsx + shell/Composer.tsx). Herdr can't restyle text inside a terminal, so this
// view reads the agent's transcript (what it said, read, edited and ran) and the terminal's screen
// (the working line, the permission mode, a pending question) and draws them as blocks. The
// composer types into the same agent through herdr-core (hc send / hc keys). The raw terminal is
// one click away and keeps running underneath.

import { div, svg, image } from "gpui-kit";
import { h_flex, v_flex, InputState, Input, ScrollHandle, TextView, Popover } from "gpui-base";
import { hc, readTextFile, openOverlay, closeOverlay, props, shared, setShared, run, window, checking, notify, pickFiles } from "herdr";
import { C, A, F, ic, dot, badge, aiBadge, button, iconButton, kbd, skeleton, spinner, breathe, statusOf, agentTile, agentGlyph, splitPath, clock, highlight, stop } from "./kit.js";
import { skipTick } from "./perf.js";
import { mode, setMode, activeContext, level, showTerminalFor } from "./ctx.js";
import { session, refreshSession, sessionStamp, sessionMoved, REASONS } from "./session.js";
import { store, selectFile } from "./store.js";
import { readScreen, agentKind, adapterOf, loadCodexModels, commandsOf, loadCustomCommands, sendText, panelOpen, CLEARS, readClipboard, placeFiles, withAttachments } from "./agents.js";
import { dur } from "./activity.js";
import * as ai from "./ai.js";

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

export class Live {
  init(_props, cx) {
    if (props()?.actionsMenu) return;
    this.scroll = ScrollHandle.new();
    this.open = new Set();
    this.closed = new Set();
    this.full = new Set();
    this.lineStart = new Map(); // event id -> first line in the current file, or null
    this.limit = 30;
    this.screen = null;
    this.input = InputState.new({ placeholder: "Message the agent…   / for commands" });
    // The view itself can hold the keyboard ("key mode"): then arrows, Enter, Esc, Tab and a
    // menu's numbers go straight to the agent, and typing a letter starts a message.
    try { this.keyFocus = cx.focus_handle(); } catch { this.keyFocus = null; }
    this.slashSel = 0;
    this.slashHits = null;
    this.attach = {}; // address -> files attached to the next message: [{ path, name, image }]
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
      const word = val.startsWith("/") && !/\s/.test(val) ? val : "";
      const state = `${val.trim() ? 1 : 0}|${word}`;
      if (val === "" && this.typing) this.keyFocus?.focus(); // emptied: keys go to the agent again
      if (state !== this.inputState) { this.inputState = state; this.slashSel = 0; cx.notify(); }
    });
    this.input.on("submit", (_e, cx) => {
      // Enter on a half-typed command picks the highlighted suggestion first.
      const val = this.input.value();
      const hit = this.slashHits?.[this.slashSel];
      if (hit && /^\/\S*$/.test(val) && val !== `/${hit.name}` && !this.slashHits.some((x) => `/${x.name}` === val)) { this.fillCommand(hit.name, cx); return; }
      this.send(cx);
    });
    this.input.on("focus", (_e, cx) => { this.typing = true; cx.notify(); });
    this.input.on("blur", (_e, cx) => { this.typing = false; cx.notify(); });
    this.atEnd = true;
    this.count = 0;
    if (checking()) return;
    this.choice = {}; // tab -> the pane the person picked to watch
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
        // Idle: a look every 3 s, to notice a picker or panel open in its terminal.
        if (st === "blocked" || (st === "working" && this.tick % 2 === 0) || this.tick % 3 === 0 || this.screen?.address !== v.address) this.poll(cx);
        // New transcript data that another view fetched: draw it.
        if (sessionStamp() !== this.drawnStamp) cx.notify();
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
    openOverlay({ mod: "agent-lens", kind: "popup", width: 320, props: { role: "live", actionsMenu: true } });
  }

  send(cx) {
    const text = this.input.value().trim();
    const v = this.view();
    const files = text.startsWith("/") ? [] : this.attach[v.address] ?? [];
    if ((!text && !files.length) || !v.address) return;
    const message = withAttachments(v.kind, text, files);
    if (files.length) delete this.attach[v.address];
    this.input.set_value("");
    this.atEnd = true;
    this.keyFocus?.focus();
    cx.spawn(async (cx) => {
      let r;
      try { r = await sendText(cx, v.address, message); } catch (e) { r = { code: 1, stderr: String(e?.message ?? e), stdout: "" }; }
      if (r.code !== 0) {
        if (!this.input.value()) this.input.set_value(text);
        if (files.length && !this.attach[v.address]?.length) this.attach[v.address] = files;
        notify({ title: "Couldn't send the message", body: (r.stderr || r.stdout || "").trim().slice(0, 200), level: "error" });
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

  // ── Attachments ─────────────────────────────────────────────────────────────

  addFiles(address, files) {
    if (!files.length) return;
    const have = this.attach[address] ?? [];
    this.attach[address] = [...have, ...files.filter((f) => !have.some((h) => h.path === f.path))].slice(0, 20);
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
        const t = this.input.value() + clip.text;
        this.input.set_value(t);
        this.input.set_selected_range({ start: t.length, end: t.length });
        this.input.focus();
      } else if (!clip.text) notify({ title: "Nothing to paste", body: clip.error || "The clipboard has no text, image or file.", level: "info" });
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
    return h_flex().flex_wrap().gap(6).px(10).pt(8)
      .children(files.map((f, i) => h_flex().id(`lens-att-${i}`).h(26).pl(8).pr(4).gap(6).items_center().rounded(7).max_w(260)
        .border(1).border_color(c.lineSoft).bg(c.w(0.04)).text_size(12).text_color(c.fg2).tooltip(f.path)
        .child(ic(f.image ? "image" : "file-text", 13, f.image ? c.cyan : c.fg3))
        .child(div().min_w(0).truncate().child(f.name))
        .child(div().id(`lens-att-x-${i}`).size(18).flex_none().rounded(5).flex().items_center().justify_center().cursor_pointer()
          .hover((s) => s.bg(c.w(0.08))).on_mouse_down("left", stop)
          .on_click((_e, cx) => { this.attach[v.address] = files.filter((x) => x !== f); cx.notify(); })
          .child(ic("x", 11, c.fg3)))));
  }

  /** Keys while this view has the keyboard. In key mode they drive the agent like its terminal;
   *  while typing, ↑ ↓ Tab move through the suggested commands. */
  onKey(e, cx) {
    const k = e.keystroke;
    if (!this.keyFocus?.is_focused()) {
      const hits = this.slashHits;
      if (!hits?.length) return;
      if (k === "tab") { this.fillCommand(hits[this.slashSel]?.name ?? hits[0].name, cx); cx.stop_propagation(); }
      else if (k === "down" || k === "up") { this.slashSel = (this.slashSel + (k === "down" ? 1 : hits.length - 1)) % hits.length; cx.stop_propagation(); cx.notify(); }
      return;
    }
    const KEYS = { up: "up", down: "down", left: "left", right: "right", enter: "enter", escape: "esc", tab: "tab", "shift-tab": "shift+tab",
      backspace: "backspace", "ctrl-c": "ctrl+c", "ctrl-d": "ctrl+d", pageup: "pageup", pagedown: "pagedown", home: "home", end: "end" };
    if (KEYS[k]) { this.keys(cx, KEYS[k]); cx.stop_propagation(); return; }
    if (k === "cmd-v") { this.paste(cx, true); cx.stop_propagation(); return; }
    const ch = e.key_char;
    const m = e.modifiers ?? {};
    if (!ch || m.control || m.platform || m.function || m.alt) return; // app shortcuts pass by
    // A menu on the agent's screen: its numbers pick an option there.
    if (/^[0-9]$/.test(ch) && this.screen?.choice) { this.keys(cx, ch); cx.stop_propagation(); return; }
    // Anything else starts a message (or a "/" command) in the composer, after any draft.
    const t = this.input.value() + ch;
    this.input.set_value(t);
    this.input.set_selected_range({ start: t.length, end: t.length });
    this.input.focus();
    cx.stop_propagation();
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
    this.input.set_value(t);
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
      .children(hits.map((x, i) => h_flex().id(`lens-cmd-${i}`).h(28).px(8).gap(12).items_center().rounded(7).cursor_pointer()
        .bg(i === this.slashSel ? c.w(0.06) : A(c.surface, 0)).hover((s) => s.bg(c.w(0.05)))
        .on_mouse_down("left", stop).on_click((_e, cx) => this.fillCommand(x.name, cx))
        .child(div().flex_none().font_family(F.mono).text_size(12.5).text_color(i === this.slashSel ? c.pink : c.fg).child(`/${x.name}`))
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
      return h_flex().id(`pp-${p.pane}`).h(24).px(8).gap(6).items_center().rounded(6).font_family(F.sans).text_size(11.5).font_weight(600).cursor_pointer()
        .bg(on ? c.float : A(c.term, 0)).border(1).border_color(on ? c.w(0.06) : A(c.term, 0)).text_color(on ? c.fg : c.fg3)
        .hover((s) => s.text_color(c.fg2))
        .on_click((_e, cx) => { this.choice[v.ctx.tab.id] = p.pane; this.screen = null; this.count = -1; run("pane.focus", { pane: p.pane }); this.poll(cx); cx.notify(); })
        .child(agentGlyph(c, p.program, 12, on ? c.pink : c.fg3))
        .child(div().max_w(160).truncate().child(p.name ?? a?.program?.name ?? p.program?.name ?? p.title ?? "Terminal"));
    }));
  }

  // ── Actions popup (Figma: Composer ActionsMenu) ─────────────────────────────

  menu() {
    const c = C();
    const name = activeContext().agent?.program?.name ?? "the agent";
    return v_flex().w_full().p(6).bg(c.float)
      .child(v_flex().px(8).pt(4).pb(6)
        .child(div().text_size(12).font_weight(700).text_color(c.fg2).child("Quick actions"))
        .child(div().text_size(11.5).text_color(c.fg3).child(`Fills the composer for ${name}. Nothing runs until you send.`)))
      .children(QUICK_ACTIONS.map((q) => h_flex().id(`qa-${q.id}`).gap(10).px(8).py(7).rounded(7).items_center().text_size(13).font_weight(500).text_color(c.fg2).cursor_pointer()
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
    if (fill && fill.at !== this.filledAt) { this.filledAt = fill.at; cx.spawn(async () => { this.input.set_value(fill.text); this.input.set_selected_range({ start: fill.text.length, end: fill.text.length }); this.input.focus(); }); }
    const v = this.view();
    const ctx = v.ctx;
    // Typing goes to the composer: the raw terminal isn't shown in this layout.
    const focusKey = `${ctx.tab?.id}:${v.pane?.pane}`;
    if (focusKey !== this.focusKey && shown) {
      this.focusKey = focusKey;
      // A draft keeps the text box; otherwise the keyboard drives the agent (key mode).
      cx.spawn(async () => { if (this.input.value() || !this.keyFocus) this.input.focus(); else this.keyFocus.focus(); });
    }
    if (!v.address) return this.noTerminal(c, ctx);
    if (!v.logged) return this.shellView(c, v, cx);
    const a = v.agent;
    const S = session();
    const d = S.address === a.address ? S.data : null;
    const scr = this.screen?.address === a.address ? this.screen : null;
    const blocks = d ? this.blocks(c, d, a) : [];
    const items = [this.header(c, v, d), ...blocks];
    if (!d) items.push(div().pt(40).child(S.reason && REASONS[S.reason] ? div().text_size(13).text_color(c.fg3).child(REASONS[S.reason][1]) : skeleton(c, 4)));
    if (scr?.panel && a.status !== "blocked") items.push(this.panelCard(c, v, a));
    if (a.status === "blocked") items.push(this.needsInput(c, scr, a));
    else if (a.status === "working") items.push(this.workingLine(c, scr, d));
    else if (d && d.events.length) items.push(this.doneRow(c, d));
    // Follow the end while the person is there; leave them be when they scroll up.
    if (items.length !== this.count) {
      this.count = items.length;
      if (this.atEnd) this.scroll.scroll_to_item(items.length - 1);
    }
    return this.keyRoot(v_flex().id("root").size_full().bg(c.term))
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
      .child(div().font_family(F.display).text_size(15).font_weight(600).text_color(c.fg).child(ctx.tab ? "No terminal in this tab" : "No space open"))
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
      .child(agentGlyph(c, v.agent?.program ?? v.pane?.program, 13, c.pink))
      .child(div().flex_none().font_family(F.sans).text_size(12.5).font_weight(600).text_color(c.fg2).child(prog))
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
      .child(v_flex().id("lens-shell-scroll").flex_1().min_h(0).overflow_y_scrollbar().track_scroll(this.scroll).font_family(F.mono).text_size(12.5).line_height(1.6)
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
    const has = this.input.value().trim().length > 0 || Boolean(this.attach[v?.address ?? this.view().address]?.length);
    const shell = v.pane?.program?.shell;
    const keyMode = Boolean(this.keyFocus?.is_focused());
    return v_flex().flex_none().px(16).pb(14).pt(8).bg(c.term)
      .child(v_flex().rounded(12).border(1).border_color(this.typing ? A(c.pink, 0.35) : keyMode ? A(c.cyan, 0.3) : c.line).bg(c.surface)
        .child(this.slashList(c, v) ?? div())
        .child(this.attachRow(c, v) ?? div())
        .child(h_flex().h(48).pl(8).pr(8).gap(10).items_center()
          .child(h_flex().h(32).flex_none().px(10).gap(8).items_center().rounded(8).bg(c.w(0.04)).text_size(12.5).font_weight(600).text_color(c.fg2)
            .child(agentGlyph(c, v.agent?.program ?? v.pane?.program, 14, c.pink)).child(prog))
          .child(div().id("lens-cmd").flex_1().min_w(0).h(32).flex().items_center().cursor_text().on_mouse_down("left", stop)
            .child(Input.new(this.input).w_full().h_full().font_family(F.mono).text_size(13).text_color(c.fg)))
.child(iconButton(c, "lens-attach", "paperclip", (_e, cx) => this.pickAttachments(cx), { label: "Attach files (or drop them here, or paste an image with ⌘V)", size: 32, iconSize: 15 }))
          .child(div().id("lens-run").size(32).flex_none().rounded(8).flex().items_center().justify_center()
            .bg(has ? c.pink : c.w(0.04)).text_color(has ? (c.t.accent_foreground ?? "#2a0f1c") : c.fg3)
            .when(has, (x) => x.cursor_pointer().hover((s) => s.bg(A(c.pink, 0.88))))
            .tooltip(shell ? "Run (types it and presses Enter)" : "Send (types it and presses Enter)")
            .on_mouse_down("left", stop).on_click((_e, cx) => this.send(cx))
            .child(ic("arrow-up", 15))))
        .child(h_flex().h(36).px(12).gap(12).items_center().border_t(1).border_color(c.lineSoft).text_size(12).text_color(c.fg3)
          .child(div().flex_none().child("Keys"))
          .child(this.keyRow(c))
          .child(h_flex().ml_auto().gap(6).items_center().text_color(keyMode ? c.cyan : c.fg3)
            .child(keyMode ? "Keys go to the program · type to write" : [kbd(c, "⏎"), shell ? "run" : "send"]))));
  }

  choiceList(c, ch) {
    return v_flex().gap(8).mx(-12).px(12).py(10).rounded(10).bg(A(c.warning, 0.05)).border(1).border_color(A(c.warning, 0.15))
      .when(Boolean(ch.question), (x) => x.child(div().font_family(F.mono).text_size(12.5).line_height(1.6).text_color(c.fg).child(ch.question)))
      .child(v_flex().w(560).max_w_full().rounded(10).border(1).border_color(c.lineSoft).py(4)
        .children(ch.options.map((o) => h_flex().id(`opt-${o.key}`).px(12).py(4).items_center().font_family(F.sans).text_size(13).cursor_pointer()
          .bg(o.selected ? A(c.warning, 0.07) : A(c.term, 0)).text_color(o.selected ? c.fg : c.fg2)
          .hover((s) => s.bg(A(c.warning, 0.1)).text_color(c.fg))
          .tooltip(`Press ${o.key}`)
          .on_click((_e, cx) => this.keys(cx, o.key))
          .child(div().w(16).text_color(o.selected ? c.warning : A(c.term, 0)).child("›"))
          .child(div().w(24).font_family(F.mono).text_color(c.fg3).child(`${o.key}.`))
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
      .child(h_flex().id("lens-to-terminal").ml(8).h(24).px(8).gap(6).items_center().rounded(6).flex_none().font_family(F.sans).text_size(11.5).font_weight(600)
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
      out.push(div().id("lens-earlier").mb(12).text_size(12).font_weight(600).text_color(c.fg3).cursor_pointer().hover((s) => s.text_color(c.fg2))
        .on_click((_e, cx) => { this.limit += 30; cx.notify(); }).child(`Show ${Math.min(30, groups.length - shown.length)} earlier steps`));
    }
    let lastPlan = -1;
    shown.forEach((g, k) => { if (g.kind === "plan") lastPlan = k; });
    shown.forEach((g, k) => {
      const el = g.kind === "reads" ? this.reads(c, g)
        : g.kind === "prompt" ? this.prompt(c, g)
        : g.kind === "agent" ? this.agentText(c, g, a)
        : g.kind === "edit" ? this.edit(c, g)
        : g.kind === "command" ? this.command(c, g)
        : g.kind === "plan" ? this.plan(c, g, a, k === lastPlan)
        : this.note(c, g);
      out.push(div().when(k > 0 || out.length > 0, (e) => e.mt(16)).child(el));
    });
    return out;
  }

  glyph(c, a, color) {
    return div().w(28).flex_none().pt(4).child(agentGlyph(c, a?.program, 14, color ?? c.fg3));
  }

  prompt(c, e) {
    return h_flex().mx(-12).px(12).py(10).rounded(10).bg(A(c.surface, 0.8)).border(1).border_color(c.w(0.04)).items_start()
      .child(div().w(28).flex_none().pt(16).font_family(F.mono).text_size(15).font_weight(600).text_color(c.pink).child("›"))
      .child(v_flex().flex_1().min_w(0)
        .child(h_flex().gap(8).text_size(11).font_weight(700).text_color(c.fg3).child("You").child(div().font_family(F.mono).font_weight(400).child(clock(e.time))))
        .child(div().mt(2).text_size(14).line_height(1.57).text_color(c.fg).child((e.body ?? "").length > 1600 ? e.body.slice(0, 1600) + "…" : e.body)));
  }

  agentText(c, e, a) {
    const body = e.body ?? "";
    return h_flex().items_start()
      .child(this.glyph(c, a))
      .child(div().flex_1().min_w(0).max_w(780).text_size(14).line_height(1.64).text_color(A(c.fg, 0.9))
        .child(TextView.markdown(`lens-live-${e.id}`, body.length > 8000 ? body.slice(0, 8000) + "\n\n…" : body).selectable(true)));
  }

  note(c, e) {
    return div().pl(28).font_family(F.mono).text_size(12).text_color(c.fg3).child(e.kind === "tool" ? e.title : e.title === "Interrupted" ? "⎿ Interrupted by you" : `⎿ ${e.title}`);
  }

  reads(c, g) {
    const open = this.open.has(g.id);
    const running = g.items.some((x) => x.status === "running");
    const label = g.items.length === 1 ? (g.items[0].detail ? splitPath(g.items[0].detail).name : g.items[0].title) : `${g.items.length} files`;
    const verb = g.items.every((x) => x.tool === "Read") ? "Read" : g.items.length === 1 ? (g.items[0].tool === "Grep" ? "Search" : g.items[0].tool === "Glob" ? "Find" : g.items[0].tool) : "Read";
    return v_flex().font_family(F.mono).text_size(12.5).line_height(1.75)
      .child(h_flex().id(`rg-${g.id}`).items_center().cursor_pointer()
        .on_click((_e, cx) => { open ? this.open.delete(g.id) : this.open.add(g.id); cx.notify(); })
        .child(div().w(28).flex_none().text_size(9).text_color(running ? c.coral : c.success).child("●"))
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
    const inDiff = rel && S.data?.files.some((f) => f.path === rel);
    const { dir, name } = splitPath(rel ?? path.replace(/^\/Users\/[^/]+/, "~"));
    let diff = DIFFS.get(e.id);
    if (!diff) {
      const r = e.rows ?? lineDiff(e.before ?? "", e.after ?? "");
      diff = { rows: r, add: r.filter((x) => x.sign === "+").length, del: r.filter((x) => x.sign === "-").length };
      DIFFS.set(e.id, diff);
      if (DIFFS.size > 300) DIFFS.delete(DIFFS.keys().next().value);
    }
    const { rows, add, del } = diff;
    const open = !this.closed.has(e.id);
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
      .child(iconButton(c, `ec-${e.id}`, open ? "chevron-down" : "chevron-right", (_e, cx) => { open ? this.closed.add(e.id) : this.closed.delete(e.id); cx.notify(); }, { label: open ? "Collapse" : "Expand", size: 24, iconSize: 13 }))
      .child(ic("file-code-2", 13, c.fg3))
      .child(h_flex().min_w(0).font_family(F.mono).text_size(12)
        .when(Boolean(dir), (x) => x.child(div().min_w(0).truncate().text_color(c.fg3).child(`${dir}/`)))
        .child(div().flex_none().text_color(c.fg).child(name)))
      .child(div().flex_none().text_size(11.5).font_weight(600).text_color(c.fg3).child(e.created ? "Created" : "Updated"))
      .child(h_flex().flex_none().gap(6).font_family(F.mono).text_size(11.5)
        .when(add > 0, (x) => x.child(div().text_color(c.success).child(`+${add}`)))
        .when(del > 0, (x) => x.child(div().text_color(c.error).child(`−${del}`))))
      .when(e.status === "error", (x) => x.child(badge(c, c.error, "Failed")))
      .child(h_flex().ml_auto().gap(2).items_center()
        .child(h_flex().id(`ex-${e.id}`).h(24).px(8).mr(4).gap(6).items_center().rounded(6).text_size(11.5).font_weight(600).text_color(A(c.champagne, 0.9)).cursor_pointer()
          .hover((s) => s.bg(A(c.champagne, 0.08)).text_color(c.champagne))
          .tooltip("Explain this edit (runs Claude, read-only)")
          .on_click((_e, cx) => ai.ask(key, { prompt: ai.codeActionPrompt("explain", { path: rel ?? path, startLine: start ?? 1, endLine: (start ?? 1) + Math.max(0, add - 1), code: (e.after ?? "").slice(0, 12000), level: level() }) + (e.before ? `\n\nIt replaced this code:\n\`\`\`\n${e.before.slice(0, 6000)}\n\`\`\`` : ""), cwd: S.root ?? activeContext().cwd, on: S.on }, cx))
          .child(ic("lightbulb", 12)).child("Explain"))
        .child(iconButton(c, `cp-${e.id}`, this.copied === e.id ? "check" : "copy", (_e, cx) => { cx.write_to_clipboard(e.after ?? ""); this.copied = e.id; cx.notify(); }, { label: this.copied === e.id ? "Copied" : "Copy the new code", size: 24, iconSize: 13 }))
        .when(Boolean(inDiff), (x) => x.child(iconButton(c, `op-${e.id}`, "arrow-up-right", () => { selectFile(S.root, rel); setMode("review"); }, { label: "Open in Changes", size: 24, iconSize: 14 }))));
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
            .text_size(12).font_weight(600).text_color(c.fg3).cursor_pointer().hover((s) => s.bg(c.w(0.02)).text_color(c.fg2))
            .on_click((_e, cx) => { this.full.add(e.id); cx.notify(); })
            .child(ic("chevron-down", 13)).child(`Show ${rows.length - PREVIEW} more lines`)))))
      .when(Boolean(ans), (x) => x.child(v_flex().rounded(10).border(1).border_color(A(c.champagne, 0.15)).bg(A(c.surface, 0.8)).p(14)
        .child(h_flex().gap(8).items_center().child(ic("lightbulb", 13, c.champagne)).child(div().text_size(13).font_weight(600).text_color(c.fg).child(`Explain ${name}`))
          .child(div().ml_auto().child(ans.status === "done" ? aiBadge(c) : div()))
          .child(iconButton(c, `exx-${e.id}`, "x", (_e, cx) => { ai.forget(key); cx.notify(); }, { label: "Dismiss", size: 22, iconSize: 12 })))
        .child(div().mt(8)
          .when(ans.status === "loading", (y) => y.child(skeleton(c, 3)))
          .when(ans.status === "error", (y) => y.child(div().text_size(12.5).text_color(c.error).child(ans.text)))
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
    const tone = e.status === "running" ? c.coral : e.status === "error" ? c.error : c.success;
    const icon = e.status === "error" ? "circle-x" : "circle-check";
    const summary = e.status === "running" ? "Running…" : e.status === "error" ? `Failed${e.exit != null ? ` · exit ${e.exit}` : ""}` : e.exit != null && e.exit !== 0 ? `exit ${e.exit}` : "Done";
    const first = (e.cmd ?? "").split("\n")[0];
    return v_flex().font_family(F.mono).text_size(12.5).line_height(1.75)
      .when(e.status === "error", (x) => x.mx(-12).px(12).py(6).rounded(10).bg(A(c.error, 0.045)).border(1).border_color(A(c.error, 0.15)))
      .child(h_flex().id(`cmd-${e.id}`).w_full().items_center().cursor_pointer()
        .on_click((_e, cx) => { this.open.has(e.id) ? this.open.delete(e.id) : this.open.add(e.id); cx.notify(); })
        .child(div().w(28).flex_none().child(e.status === "running" ? spinner(c) : ic(icon, 14, tone)))
        .child(div().flex_none().text_color(c.fg3).child(e.tool === "Slash" ? "›" : "$"))
        .child(div().ml(8).min_w(0).truncate().text_color(c.fg).tooltip(e.title ?? "").child(first.length > 140 ? first.slice(0, 140) + "…" : first))
        .child(div().ml(12).flex_none().font_family(F.sans).text_size(12.5).font_weight(600).text_color(tone).child(summary))
        .when(e.duration != null, (x) => x.child(div().ml(8).flex_none().text_size(11.5).text_color(c.fg3).child(dur(e.duration))))
        .child(div().ml_auto().flex_none().child(ic(open ? "chevron-down" : "chevron-right", 13, c.fg3))))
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
        .child(div().text_size(13).font_weight(600).text_color(c.fg2).child("Plan"))
        .children(todos.map((t) => h_flex().gap(10).items_center().text_size(13.5).line_height(1.55)
          .child(h_flex().w(14).flex_none().justify_center().child(t.status === "completed" ? ic("circle-check", 14, c.success) : t.status === "in_progress" ? spinner(c) : ic("circle", 14, A(c.fg3, 0.6))))
          .child(div().text_color(t.status === "completed" ? c.fg2 : t.status === "in_progress" ? c.fg : c.fg3).child(t.status === "in_progress" ? t.activeForm ?? t.content : t.content)))));
  }

  workingLine(c, scr, d) {
    const w = scr?.working;
    return h_flex().mt(16).items_center().font_family(F.mono).text_size(12.5)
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
        .child(div().text_size(13.5).font_weight(600).text_color(c.cyan).child(`${name} has a menu open in its terminal`))
        .child(h_flex().ml_auto().gap(8).items_center()
          .child(this.keyRow(c, [["↑", "up"], ["↓", "down"], ["Enter", "enter"], ["Esc", "esc"]]))
          .child(button(c, "lens-open-panel", "secondary", [ic("square-terminal", 13), "Open terminal"], () => showTerminalFor(v.address, () => sessionMoved(v.address))))))
      .child(div().text_size(12.5).text_color(c.fg3).child("Pickers like /resume or /config are drawn by the agent itself. Open its terminal to use it; this view comes back when it closes."));
  }

  needsInput(c, scr, a) {
    const ch = scr?.choice;
    return v_flex().mt(16).mx(-12).px(12).py(12).rounded(10).bg(A(c.warning, 0.05)).border(1).border_color(A(c.warning, 0.15)).gap(10)
      .child(h_flex().gap(8).items_center()
        .child(ic("triangle-alert", 14, c.warning))
        .child(div().text_size(13.5).font_weight(600).text_color(c.warning).child(`${a.program?.name ?? "The agent"} needs your input`))
        .child(div().ml_auto().child(this.keyRow(c, [["↑", "up"], ["↓", "down"], ["Enter", "enter"], ["Esc", "esc"]]))))
      .when(Boolean(ch?.question), (x) => x.child(div().font_family(F.mono).text_size(12.5).line_height(1.6).text_color(c.fg).child(ch.question)))
      .when(Boolean(ch), (x) => x.child(v_flex().w(520).max_w_full().rounded(10).border(1).border_color(c.lineSoft).py(4)
        .children(ch.options.map((o) => h_flex().id(`opt-${o.key}`).px(12).py(4).items_center().text_size(13).cursor_pointer()
          .bg(o.selected ? A(c.warning, 0.07) : A(c.term, 0)).text_color(o.selected ? c.fg : c.fg2)
          .hover((s) => s.bg(A(c.warning, 0.1)).text_color(c.fg))
          .tooltip(`Press ${o.key} in the agent's terminal`)
          .on_click((_e, cx) => this.keys(cx, o.key))
          .child(div().w(16).text_color(o.selected ? c.warning : A(c.term, 0)).child("›"))
          .child(div().w(24).font_family(F.mono).text_color(c.fg3).child(`${o.key}.`))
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
      .child(div().text_size(13.5).font_weight(600).text_color(failed ? c.error : c.success).child(failed ? "Stopped after an error" : `Turn complete${n ? ` · ${n} file${n === 1 ? "" : "s"} changed` : ""}`))
      .when(n > 0, (x) => x.child(h_flex().id("lens-understand-built").ml(12).h(24).px(10).gap(6).items_center().rounded_full().border(1).border_color(A(c.champagne, 0.25)).bg(A(c.champagne, 0.06))
        .text_size(12).font_weight(600).text_color(c.champagne).cursor_pointer().hover((s) => s.bg(A(c.champagne, 0.12)))
        .on_click(() => setMode("understand")).child(ic("lightbulb", 12)).child("Understand what was built")));
  }

  // ── Composer (Figma: shell/Composer.tsx, agent target) ──────────────────────

  composer(c, a, d, scr, cx, v) {
    const has = this.input.value().trim().length > 0 || Boolean(this.attach[v?.address ?? this.view().address]?.length);
    const hint = (k, label, id, fn, tip) => h_flex().id(id).gap(6).items_center().cursor_pointer().hover((s) => s.text_color(c.fg2))
      .tooltip(tip).on_mouse_down("left", stop).on_click(fn).child(kbd(c, k)).child(label);
    const keyMode = Boolean(this.keyFocus?.is_focused());
    const name = a.program?.name ?? "the agent";
    return v_flex().flex_none().px(16).pb(14).pt(8).bg(c.term)
      .child(v_flex().rounded(12).border(1).border_color(this.typing ? A(c.pink, 0.35) : keyMode ? A(c.cyan, 0.3) : c.line).bg(c.surface)
        .child(this.slashList(c, v) ?? div())
        .child(this.attachRow(c, v) ?? div())
        .child(h_flex().h(48).pl(8).pr(8).gap(10).items_center()
          .child(h_flex().id("lens-agent-chip").h(32).flex_none().px(10).gap(8).items_center().rounded(8).bg(c.w(0.04)).text_size(12.5).font_weight(600).text_color(c.fg2)
            .tooltip(`Messages go to this ${a.program?.name ?? "agent"} session`).on_mouse_down("left", stop)
            .child(agentGlyph(c, a.program, 14, c.pink))
            .child(a.program?.name ?? "Agent")
            .child(ic("chevrons-up-down", 12, c.fg3)))
          .child(div().id("lens-msg").flex_1().min_w(0).h(32).flex().items_center().cursor_text().on_mouse_down("left", stop)
            .child(Input.new(this.input).w_full().h_full().font_family(F.mono).text_size(13).text_color(c.fg)))
.child(iconButton(c, "lens-attach", "paperclip", (_e, cx) => this.pickAttachments(cx), { label: "Attach files (or drop them here, or paste an image with ⌘V)", size: 32, iconSize: 15 }))
          .child(h_flex().id("lens-actions").h(32).px(10).gap(6).items_center().rounded(8).text_size(12.5).font_weight(600).text_color(c.fg3).cursor_pointer()
            .hover((s) => s.bg(c.w(0.05)).text_color(c.fg2)).on_mouse_down("left", stop).on_click(() => this.actions())
            .tooltip("Quick actions: fill the composer with a ready prompt")
            .child(ic("sparkles", 14)).child("Actions"))
          .child(div().id("lens-send").size(32).flex_none().rounded(8).flex().items_center().justify_center()
            .bg(has ? c.pink : c.w(0.04)).text_color(has ? (c.t.accent_foreground ?? "#2a0f1c") : c.fg3)
            .when(has, (x) => x.cursor_pointer().hover((s) => s.bg(A(c.pink, 0.88))))
            .tooltip(`Send to ${a.program?.name ?? "the agent"} (types it into its terminal)`)
            .on_mouse_down("left", stop).on_click((_e, cx) => this.send(cx))
            .child(ic("arrow-up", 15))))
        .child(h_flex().h(36).px(12).gap(12).items_center().border_t(1).border_color(c.lineSoft).text_size(12).text_color(c.fg3)
          .child(div().min_w(0).on_mouse_down("left", stop).child(this.settings(c, v, d, scr) ?? div()))
          .child(h_flex().ml_auto().gap(14).items_center().flex_none()
            .when(keyMode, (x) => x.child(div().text_color(c.cyan).tooltip(`↑ ↓ ← → Enter Esc Tab and a menu's numbers go to ${name}; typing starts a message`).child("Keys → agent")))
            .child(hint("⏎", "send", "lens-h-send", (_e, cx) => (this.input.value().trim() ? this.send(cx) : this.keys(cx, "enter")), `Send the message (empty: press Enter in ${name})`))
            .child(hint("/", "commands", "lens-h-cmd", (_e, cx) => this.fillCommand("", cx), `${name}'s slash commands`))
            .child(hint("esc", "interrupt", "lens-h-esc", (_e, cx) => this.keys(cx, "esc"), `Press Esc in ${name}`)))));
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
    const locked = ad.idleOnly && (v.agent.status === "working" || v.agent.status === "blocked")
      ? `${ad.name} changes these between turns` : null;
    const pick = (what) => (it, cx) => this.apply(cx, v, what, it);
    return h_flex().gap(4).items_center().min_w(0)
      .child(this.dropdown(c, v, "model", "Model", ad.models(on), model, pick("model"), locked ?? (ad.models(on).length ? null : `${ad.name}'s model list isn't available`)))
      .child(this.dropdown(c, v, "effort", "Effort", ad.efforts(on, model?.id), effort, pick("effort"), locked))
      .child(this.dropdown(c, v, "mode", "Mode", ad.modes(on), mode, pick("mode"), locked));
  }

  dropdown(c, v, key, title, items, value, onPick, disabled) {
    const open = this.menuOpen === key && !disabled;
    const busy = this.switching?.address === v.address && this.switching.what === key;
    const trigger = h_flex().id(`lens-dd-${key}`).h(26).px(8).gap(6).items_center().rounded(7).flex_none()
      .text_size(12).bg(open ? c.w(0.06) : A(c.surface, 0))
      .when(!disabled, (x) => x.cursor_pointer().hover((s) => s.bg(c.w(0.05))))
      .when(Boolean(disabled), (x) => x.opacity(0.55).tooltip(disabled))
      .when(!disabled, (x) => x.tooltip(`${title}: change it in ${v.agent?.program?.name ?? "the agent"}`))
      .child(div().text_color(A(c.fg3, 0.85)).font_weight(500).child(title))
      .child(busy ? spinner(c, c.pink) : div().max_w(150).truncate().font_weight(600).text_color(open ? c.fg : c.fg2).child(value?.label ?? "—"))
      .child(ic("chevron-down", 11, c.fg3));
    if (disabled || !items.length) return trigger;
    const rows = [];
    let group = null;
    for (const it of items) {
      if (it.group && it.group !== group) {
        group = it.group;
        rows.push(div().px(8).pt(rows.length ? 8 : 2).pb(2).text_size(10.5).font_weight(700).text_color(A(c.fg3, 0.8)).child(group.toUpperCase()));
      }
      const on = value?.id === it.id || (!value?.id && value?.label === it.label);
      rows.push(h_flex().id(`lens-dd-${key}-${it.id}`).gap(10).px(8).py(6).rounded(7).items_center().cursor_pointer()
        .hover((s) => s.bg(c.w(0.05)))
        .on_click((_e, cx) => { this.menuOpen = null; if (!on) onPick(it, cx); cx.notify(); })
        .child(v_flex().flex_1().min_w(0)
          .child(div().text_size(12.5).font_weight(600).text_color(on ? c.fg : c.fg2).child(it.label))
          .when(Boolean(it.hint), (x) => x.child(div().text_size(11).text_color(c.fg3).truncate().child(it.hint))))
        .child(on ? ic("check", 13, c.pink) : div().w(13).flex_none()));
    }
    const list = v_flex().id(`lens-dd-list-${key}`).w(280).max_h(360).overflow_y_scrollbar().p(6).rounded(10).border(1).border_color(c.line).bg(c.float)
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
        body: `${ad.name} didn't show "${item.label}" where expected. Nothing was sent; check its terminal.` });
      refreshSession(cx, 0);
      this.poll(cx);
      cx.notify();
    });
  }
}
