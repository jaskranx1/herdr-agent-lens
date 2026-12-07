// Agent Lens for Herdr: one mod, one role per layout block (props.role).
// Design source: Figma Make "Redesign Herdr Workspace". See RECIPE.md.

import { View, div } from "gpui-kit";
import { v_flex } from "gpui-base";
import { props, checking, shared, setShared, window, nextCommand, notify } from "herdr";
import { C, stop } from "./kit.js";
import { brand, footer, panelHead } from "./chrome.js";
import { modebar } from "./modebar.js";
import { syncBuild, syncRail, watchRaw, showPanel, setView, setMode, sheetKeys } from "./ctx.js";
import { Projects } from "./projects.js";
import { Crew } from "./crew.js";
import { Header } from "./header.js";
import { Review } from "./review.js";
import { Activity } from "./activity.js";
import { Understand } from "./understand.js";
import { Intel } from "./intel.js";
import { Live } from "./live.js";
import { GitPanel } from "./gitpanel.js";
import { Rail } from "./rail.js";
import { Office } from "./office.js";
import { SheetHead, Scrim } from "./sheet.js";
import { EditorView, Finder, openFinder } from "./editor.js";
import { copyClean, SelBar } from "./clip.js";
import { detectLowEnd, setLite, lite, skipTick } from "./perf.js";

const SIMPLE = {
  brand: (v) => brand(v),
  footer: (v) => footer(v),
  panelhead: () => panelHead(),
  modebar: (v, cx) => { if (!checking()) { syncBuild(cx); syncRail(); } return modebar(v); },
};

// Roles with their own state (init/render/close), one module each.
const STATEFUL = { projects: Projects, crew: Crew, header: Header, review: Review, activity: Activity, understand: Understand, intel: Intel, live: Live, git: GitPanel, rail: Rail, selbar: SelBar, office: Office, sheethead: SheetHead, scrim: Scrim, editor: EditorView, finder: Finder };

// The agent window's views where Esc closes the window (ctx.js sheetKeys).
const SHEET_VIEWS = new Set(["understand", "activity", "review", "editor"]);

// Palette entries and keys (<mod>.<command>) reach shown copies only, and the mode bar is hidden
// while the office shows (the agent window's copy doesn't listen): the office listens too. If Herdr hands a command to
// both, the second copy skips it.
let LAST_COMMAND = { c: null, at: 0 };
function handleCommand(c, cx) {
  if (LAST_COMMAND.c === c && Date.now() - LAST_COMMAND.at < 300) return;
  LAST_COMMAND = { c, at: Date.now() };
  // ⌘⇧C (keys.json, layout:agent-lens) and the palette: a clean copy (clip.js).
  if (c === "copy-clean") { copyClean(cx); return; }
  // "Agent Lens: Office view" / "Classic view" (office.js, ctx.js setView).
  if (c === "view-office" || c === "view-classic") { setView(c.slice(5)); return; }
  // "Agent Lens: Terminal / Understand / Activity": that view (in the office, the agent
  // window opens on it). "Changed files": the Git panel, where Changes opens from.
  const v = /^mode-(build|understand|activity)$/.exec(c)?.[1];
  if (v) { setMode(v); return; }
  if (c === "changed-files") { showPanel("changes"); return; }
  // ⌘S, ⌘P, ⌘⇧F (keys.json, layout:agent-lens) and the palette: the Editor (editor.js).
  if (c === "save") { setShared("lens.editorCmd", { what: "save", at: Date.now() }); return; }
  if (c === "quick-open") { openFinder("files"); return; }
  if (c === "search-files") { openFinder("search"); return; }
  // "Git: …" palette commands: show the Git panel and let it run the command.
  const g = /^git-([a-z-]+)$/.exec(c)?.[1];
  if (g) { showPanel("changes"); setShared("lens.gitCommand", { what: g, at: Date.now() }); return; }
  const m = /^lite-(auto|on|off)$/.exec(c)?.[1];
  if (!m) return;
  setLite(m);
  notify({ title: "Agent Lens", body: m === "auto" ? `Lite mode: automatic (${lite() ? "on" : "off"} on this machine)` : `Lite mode ${m}` });
}

export default class AgentLens extends View {
  init(_props, cx) {
    this.role = props()?.role ?? (checking() ? "all" : "brand");
    // A copy in the agent window (ctx.js openPopup): its generation. The office's copy runs the
    // commands; the window's mode bar still keeps Terminal in step (the workbench is hidden then).
    this.popup = props()?.popup ?? null;
    this.parts = {};
    const want = this.role === "all" ? Object.keys(STATEFUL) : [this.role];
    for (const r of want) if (STATEFUL[r]) {
      const part = new STATEFUL[r]();
      part.init?.(props(), cx);
      this.parts[r] = part;
    }
    if (SHEET_VIEWS.has(this.role) && !props()?.reviewMenu) { try { this.sheetFocus = cx.focus_handle(); } catch { this.sheetFocus = null; } }
    if ((this.role === "modebar" || this.role === "office") && !checking() && !this.popup) {
      cx.spawn(async (cx) => { for (;;) handleCommand(await nextCommand(), cx); });
    }
    // Build follows the focused pane (rich view for Claude Code, terminal otherwise). The mode
    // bar's render does this on every change; this slow check is only a safety net.
    if (this.role === "modebar" && !checking()) {
      // Lite mode (perf.js): look at the hardware once, and take the palette's lite commands.
      if (!this.popup) cx.spawn(async () => { await detectLowEnd(); });
      let tick = 0;
      cx.timer.every(2000, (cx) => { if (window()?.visible !== false && !skipTick(++tick)) { syncBuild(cx); syncRail(); } });
      // A terminal shown for a picker goes back to the rich view when the picker closes.
      cx.timer.every(1000, (cx) => watchRaw(cx));
    }
  }

  get changeCount() {
    return shared("lens.changeCount") ?? 0;
  }

  draw(role, cx) {
    if (SIMPLE[role]) return SIMPLE[role](this, cx);
    if (this.parts[role] && SHEET_VIEWS.has(role) && this.sheetFocus) return sheetKeys(this, v_flex().id(`sheet-${role}`).size_full().child(this.parts[role].render(cx)), role, cx);
    if (this.parts[role]) return this.parts[role].render(cx);
    return div().p(12).text_color(C().fg3).child(`Unknown Agent Lens role: ${role}`);
  }

  render(cx) {
    if (this.role === "all") {
      // `herdr-app check`: every role once, so a broken one fails the check.
      return v_flex().size_full().children([...Object.keys(SIMPLE), ...Object.keys(this.parts)].map((r) => div().h(300).w(900).child(this.draw(r, cx))));
    }
    const el = this.draw(this.role, cx);
    // In the agent window a press on a view (text, its box, its lists) doesn't drag the window:
    // only its head and mode bar do.
    return this.popup && this.role !== "sheethead" && this.role !== "modebar"
      ? div().size_full().on_mouse_down("left", stop).child(el) : el;
  }

  async close(cx) {
    for (const p of Object.values(this.parts)) await p.close?.(cx);
  }
}
