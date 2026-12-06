// Where the person is working now: the shown space and tab, its agent and folder.

import { spaces, panes, agents, layout, run, shared, setShared, hc, window } from "herdr";
import { agentKind, panelOpen as agentPanelOpen } from "./agents.js";
import { find } from "./kit.js";
import { sheetOpen } from "./visibility.js";

export function activeContext() {
  const sp = spaces().find((s) => s.active) ?? null;
  const tab = sp?.tabs.find((t) => t.active) ?? null;
  const ps = panes().filter((p) => p.tab === tab?.id);
  const ag = agents();
  const focusedPane = ps.find((p) => p.focused) ?? ps.find((p) => p.terminal) ?? null;
  const agent = ag.find((a) => a.pane === focusedPane?.pane) ?? ag.find((a) => a.tab === tab?.id) ?? null;
  const pane = (agent && ps.find((p) => p.pane === agent.pane)) || focusedPane;
  return {
    space: sp, tab, pane, agent,
    panes: ps, agents: ag, // this tab's panes and every agent, as read once here
    cwd: pane?.cwd || sp?.folder || null,
    on: sp?.machine ?? null,
    branch: pane?.branch ?? sp?.branch ?? null,
  };
}

export const MODES = [
  { id: "build", label: "Terminal", icon: "square-terminal" },
  { id: "understand", label: "Understand", icon: "lightbulb" },
  // Changes isn't a tab you pick: it opens when you click a changed file in the Git panel
  // (gitpanel.js), and shows as a tab with its own ✕ only while it's open.
  { id: "review", label: "Changes", icon: "git-compare-arrows", tab: false },
  { id: "activity", label: "Activity", icon: "activity" },
  // The Editor: a tab while files are open in it (editor.js), from ⌘P, ⌘⇧F or a file's "Edit".
  { id: "editor", label: "Editor", icon: "file-pen", tab: false },
];
/** The tabs the mode bar always shows. */
export const TABS = MODES.filter((m) => m.tab !== false);

export function mode() {
  return find(layout(), "workbench")?.active ?? "build";
}

export const isBuild = (m = mode()) => m === "build" || m === "live";

/** The tab's focused terminal pane (else its first one). */
const focusedTerminal = (ctx) => ctx.panes.find((p) => p.focused && p.terminal) ?? ctx.panes.find((p) => p.terminal) ?? null;

/** What Build shows: the rich view (live.js) when the focused pane runs an agent (Claude Code,
 *  Codex or any other), the real terminal for everything else (a shell, a dev server). */
export function buildChild(ctx = activeContext()) {
  const p = focusedTerminal(ctx);
  const a = p ? ctx.agents.find((x) => x.pane === p.pane) : null;
  return a && !RAW.has(a.address) ? "live" : "build";
}

// Agents whose real terminal is shown for now: a command opened a picker, dialog or panel there
// (/resume, /model, /config…) that the rich view can't draw. Back to the rich view once it closes.
const RAW = new Map(); // address -> { at, closed, checking, onClose }
export const rawFor = (address) => RAW.has(address);

/** `manual`: you asked for the terminal, so it stays until you choose the rich view again. */
export function showTerminalFor(address, onClose, manual = false) {
  if (!address) return;
  RAW.set(address, { at: Date.now(), closed: 0, checking: false, onClose, manual });
  setShared("lens.raw", `${address}+${Date.now()}`); // every view redraws; the mode bar switches Build
}
export function backToRich(address) {
  const st = RAW.get(address);
  if (!RAW.delete(address)) return;
  st.onClose?.();
  setShared("lens.raw", `${address}-${Date.now()}`);
}

/** While a terminal is shown for a panel: back to the rich view after its prompt returns. */
export function watchRaw(cx) {
  if (!RAW.size || window()?.visible === false) return;
  for (const [address, st] of RAW) {
    if (st.checking || st.manual) continue;
    st.checking = true;
    cx.spawn(async () => {
      try {
        const a = agents().find((x) => x.address === address);
        if (!a) return backToRich(address); // the agent quit: its terminal stays (Build shows it anyway)
        const r = await hc(["read", address, "--json"]);
        if (r.code !== 0) return backToRich(address);
        if (agentPanelOpen(agentKind(a), JSON.parse(r.stdout).text ?? "")) st.closed = 0;
        else if (++st.closed >= 2 && Date.now() - st.at > 1500) backToRich(address);
      } catch {} finally { st.checking = false; }
    });
  }
}

let switching = null; // { want, at }: a switch already asked for, so redraws don't repeat it

/** Keeps Build on the right child as agents start and stop and focus moves. Called from the
 *  mode bar's render (it redraws on every agent, focus and layout change) and a slow timer. */
export function syncBuild(cx) {
  const now = mode();
  if (!isBuild(now)) return;
  const ctx = activeContext();
  const want = buildChild(ctx);
  if (now === want) { switching = null; return; }
  if (switching?.want === want && Date.now() - switching.at < 1500) return;
  switching = { want, at: Date.now() };
  const pane = focusedTerminal(ctx)?.pane ?? null;
  cx.spawn(async () => {
    run("layout.select", { stack: "workbench", child: want });
    // The real terminal takes the keyboard (the rich view's composer had it).
    if (want === "build" && pane) run("pane.focus", { pane });
  });
}

/** Shows a view in the workbench. Beside the office that's the agent sheet: it opens too. */
export function setMode(id) {
  if (!MODES.some((m) => m.id === id)) return;
  const was = mode();
  const opening = officeShown() && !sheetOpen();
  // Changes remembers where it came from: its ✕ and Esc go back there (and close the sheet
  // again if it opened just for Changes).
  if (id === "review" && was !== "review") setShared("lens.back", { mode: isBuild(was) ? "build" : was, close: opening });
  // So does the Editor, once its last file closes.
  if (id === "editor" && was !== "editor") setShared("lens.editorBack", { mode: isBuild(was) ? "build" : was === "review" ? (shared("lens.back")?.mode ?? "build") : was, close: opening });
  selectMode(id);
  if (opening) run("layout.show", { id: "workbench-col" });
}

function selectMode(id) {
  const child = id === "build" ? buildChild() : id;
  run("layout.select", { stack: "workbench", child });
  if (child === "build") { const p = focusedTerminal(activeContext()); if (p) run("pane.focus", { pane: p.pane }); }
  setShared("lens.mode", id);
}

/** The Editor's last file closed: back to the view it was opened from. */
export function closeEditor() {
  if (mode() !== "editor") return;
  const back = shared("lens.editorBack") ?? {};
  selectMode(back.mode && back.mode !== "editor" && back.mode !== "review" ? back.mode : "build");
  if (back.close && officeShown()) hideSheet();
}

/** Leaves Changes for the view it was opened from. */
export function closeChanges() {
  if (mode() !== "review") return;
  const back = shared("lens.back") ?? {};
  selectMode(back.mode && back.mode !== "review" ? back.mode : "build");
  if (back.close && officeShown()) hideSheet();
}


export const panelOpen = () => {
  const p = find(layout(), "panel");
  return Boolean(p && !p.hidden);
};
export const panelChild = () => find(layout(), "panel-body")?.active ?? "intel";

// ── The agent rail (rail.js) ─────────────────────────────────────────────────

/** Folded away with its button; shown again from the mode bar. Remembered. ("lens.rail" was the
 *  first version, the whole Agent card; this one is only "This session", so it starts shown.) */
export const railFolded = () => shared("lens.sessionRail") === "off";
export const foldRail = (fold) => setShared("lens.sessionRail", fold ? "off" : "on");
export const railShown = () => { const r = find(layout(), "rail"); return Boolean(r && !r.hidden) && isBuild(); };

/** Build with an agent in the tab, not folded, and the panel closed: on its Agent tab it would be
 *  the same tray twice, and on Files or Git the person has moved on from the session. */
export function railWanted(ctx = activeContext()) {
  if (!isBuild() || railFolded() || !ctx.agent) return false;
  return !panelOpen();
}

let railAsk = null; // { want, at }: a show/hide already asked for, so redraws don't repeat it
/** Shows or hides the rail when what it should be changes. Called with syncBuild. */
export function syncRail() {
  const r = find(layout(), "rail");
  if (!r) return;
  const want = railWanted();
  if (want === !r.hidden) { railAsk = null; return; }
  if (railAsk?.want === want && Date.now() - railAsk.at < 1500) return;
  railAsk = { want, at: Date.now() };
  run(want ? "layout.show" : "layout.hide", { id: "rail" });
}

export function showPanel(child) {
  if (child) run("layout.select", { stack: "panel-body", child });
  run("layout.show", { id: "panel" });
}
export const hidePanel = () => run("layout.hide", { id: "panel" });

export const level = () => shared("lens.level") ?? "intermediate";
export const setLevel = (l) => setShared("lens.level", l);

// ── Office or classic view (office.js) ───────────────────────────────────────────────────────
// Office: the pixel office in place of the sidebar, with the agent sheet (`workbench-col`: Build,
// Understand, Activity) beside it while an agent is open. Classic: the sidebar and the workbench,
// as before the office. Each is a set of layout nodes shown or hidden, remembered by Herdr.

export const officeShown = () => {
  const o = find(layout(), "office");
  return Boolean(o && !o.hidden);
};

export function setView(view) {
  if (view === "classic") {
    run("layout.show", { id: "sidebar" });
    run("layout.show", { id: "workbench-col" });
    run("layout.hide", { id: "office" });
    run("layout.hide", { id: "sheet-head" });
  } else {
    run("layout.show", { id: "office" });
    run("layout.show", { id: "sheet-head" });
    run("layout.hide", { id: "sidebar" });
  }
  setShared("lens.view", view);
}

/** Closes the agent sheet beside the office; the office takes the keyboard back. Changes, if it
 *  was showing, gives way to the view it came from (it opens again from the Git panel). */
export function closeSheet() {
  if (!officeShown()) return;
  if (mode() === "review") selectMode(shared("lens.back")?.mode ?? "build");
  hideSheet();
}

function hideSheet() {
  run("layout.hide", { id: "workbench-col" });
  setShared("lens.officeFocus", Date.now());
}

/** Beside the office, Esc in the sheet's Understand, Activity and Changes views closes the sheet
 *  (Changes: back to where it came from). The view takes the keyboard when it comes up and when
 *  its empty parts are clicked; a text box keeps its own Esc. Not in the Terminal: there Esc is
 *  the agent's own key (it stops what the agent is doing). `owner.sheetFocus`: a focus handle. */
export function sheetKeys(owner, el, id, cx) {
  if (!owner.sheetFocus) return el;
  const up = officeShown() && sheetOpen() && mode() === id;
  if (up && !owner.sheetUp) cx.timer.after(16, () => { try { owner.sheetFocus.focus(); } catch {} });
  owner.sheetUp = up;
  return el.track_focus(owner.sheetFocus)
    .on_key_down((e, cx) => {
      if (e.keystroke !== "escape" || !officeShown() || !owner.sheetFocus.is_focused()) return;
      cx.stop_propagation();
      if (mode() === "review") closeChanges();
      else closeSheet();
    })
    .on_mouse_down("left", () => {
      if (!officeShown() || owner.sheetFocus.is_focused()) return;
      try { owner.sheetFocus.focus(); } catch {}
    });
}
