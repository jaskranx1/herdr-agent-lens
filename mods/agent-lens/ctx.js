// Where the person is working now: the shown space and tab, its agent and folder.

import { spaces, panes, agents, layout, run, shared, setShared, hc, exec, home, settings, checking, window, openOverlay, closeOverlay } from "herdr";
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

/** The agent running in the tab's focused terminal (else its first one), if one does: what
 *  Terminal shows the rich view of, and what Understand and Activity are about. A shell or a dev
 *  server has none, even in a tab where an agent runs in another pane. */
export function paneAgent(ctx = activeContext()) {
  const p = focusedTerminal(ctx);
  return p ? ctx.agents.find((x) => x.pane === p.pane) ?? null : null;
}
/** Understand and Activity are about an agent: with none in the shown terminal, Terminal. */
const agentOnly = (m) => m === "understand" || m === "activity";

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
  // The agent window follows too (after this frame: it may open again, not while drawing).
  if (POP && officeShown()) cx.timer.after(0, () => { try { syncPopup(); } catch {} });
  const ctx = activeContext();
  // Understand or Activity with no agent in the shown terminal (a shell): back to Terminal.
  const solo = agentOnly(now) && !checking() && !paneAgent(ctx);
  if (!isBuild(now) && !solo) return;
  const want = buildChild(ctx);
  if (now === want) { switching = null; return; }
  if (switching?.want === want && Date.now() - switching.at < 1500) return;
  switching = { want, at: Date.now() };
  const pane = focusedTerminal(ctx)?.pane ?? null;
  cx.spawn(async () => {
    run("layout.select", { stack: "workbench", child: want });
    if (solo) setShared("lens.mode", "build");
    // The real terminal takes the keyboard (the rich view's composer had it). In the office the
    // agent window shows it instead (syncPopup, above).
    if (!officeShown() && want === "build" && pane) run("pane.focus", { pane });
  });
}

/** Shows a view in the workbench. In the office that's the agent window: it opens too. */
export function setMode(id) {
  if (!MODES.some((m) => m.id === id)) return;
  const was = mode();
  const opening = officeShown() && !sheetOpen();
  // Changes remembers where it came from: its ✕ and Esc go back there (and close the agent
  // window again if it opened just for Changes).
  if (id === "review" && was !== "review") setShared("lens.back", { mode: isBuild(was) ? "build" : was, close: opening });
  // So does the Editor, once its last file closes.
  if (id === "editor" && was !== "editor") setShared("lens.editorBack", { mode: isBuild(was) ? "build" : was === "review" ? (shared("lens.back")?.mode ?? "build") : was, close: opening });
  selectMode(id);
}

function selectMode(id) {
  const child = id === "build" ? buildChild() : id;
  run("layout.select", { stack: "workbench", child });
  setShared("lens.mode", id);
  // In the office the agent window shows the view (and opens for it). Its terminal takes the
  // keyboard only when asked (Enter in the office): the office keeps it, as it did.
  if (officeShown()) { openPopup(id); return; }
  if (child === "build") { const p = focusedTerminal(activeContext()); if (p) run("pane.focus", { pane: p.pane }); }
}

/** The Editor's last file closed: back to the view it was opened from. */
export function closeEditor() {
  if (mode() !== "editor") return;
  const back = shared("lens.editorBack") ?? {};
  if (back.close && officeShown()) { closePopup(); run("layout.select", { stack: "workbench", child: buildChild() }); return; }
  selectMode(back.mode && back.mode !== "editor" && back.mode !== "review" ? back.mode : "build");
}

/** Leaves Changes for the view it was opened from. */
export function closeChanges() {
  if (mode() !== "review") return;
  const back = shared("lens.back") ?? {};
  if (back.close && officeShown()) { closePopup(); run("layout.select", { stack: "workbench", child: buildChild() }); return; }
  selectMode(back.mode && back.mode !== "review" ? back.mode : "build");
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
// Office: the pixel office across the whole window in place of the sidebar and the workbench;
// an agent opens in the agent window over it. Classic: the sidebar and the workbench, as before
// the office. Each is a set of layout nodes shown or hidden, remembered by Herdr.

export const officeShown = () => {
  const o = find(layout(), "office");
  return Boolean(o && !o.hidden);
};

export function setView(view) {
  if (view === "classic") {
    closePopup();
    run("layout.show", { id: "sidebar" });
    run("layout.show", { id: "workbench-col" });
    run("layout.hide", { id: "office" });
  } else {
    run("layout.show", { id: "office" });
    run("layout.hide", { id: "workbench-col" });
    run("layout.hide", { id: "sidebar" });
  }
  setShared("lens.view", view);
}

// ── The agent window (the office view) ───────────────────────────────────────────────────────
// An agent opens in a window over the office: a Herdr window overlay holding its own small
// layout: the agent's head (sheet.js: portrait, name, state, actions, ✕; the window is dragged
// by it), the mode bar, and the view the mode picks: the rich view or the agent's real terminal,
// Understand, Activity, Changes or the Editor. Layout commands can't reach a window's nodes, so
// another view opens the window again under the same key: it stays where it was dropped. One
// window at a time; `lens.popup` ({gen}) says it's open, so every view redraws when it changes.

const POP_KEY = "agent-lens.agent";
const POP_SIZE = { width: 0.8, height: 0.9 }; // shares of Herdr's window
let POP = null; // { gen, key, id }: the open window, what its body shows, its overlay id
let CLOSED_AT = 0; // when closePopup last closed a window by its id

export const popupOpen = () => Boolean(shared("lens.popup"));

// The dim behind the window. Herdr dims only behind dialogs, so it's a window of its own: as big
// as Herdr's, no frame, 60% black (sheet.js Scrim), opened just before the agent window so it
// sits under it. A press on it closes the agent window; it closes itself once none is open.
const SCRIMS = new Set(); // ids of the open dims (each says so from its init, and when it goes)
export function noteScrim(id, open) {
  if (open) SCRIMS.add(id);
  else SCRIMS.delete(id);
}
// It starts below the tab bar (the layout's padding and the `tabs` block, at the app's zoom), so
// a tab there can still be clicked: it opens in the agent window (header.js, office.js openTab).
function scrimTop() {
  const root = layout(), bar = find(root, "tabs");
  if (!bar || bar.hidden) return 0;
  return ((root?.padding ?? 8) + (bar.size?.px ?? 44)) * (settings()?.zoom || 1);
}
function openScrim() {
  if (SCRIMS.size) return;
  const id = openOverlay({ kind: "window", width: 1, height: 1, at: { x: 0, y: scrimTop() }, frame: "none", mod: "agent-lens", props: { role: "scrim" } });
  if (id) SCRIMS.add(id);
}

/** The window's body for mode `m`: for Terminal, the rich view of an agent (its real terminal
 *  while a picker shows there, or for a shell); otherwise that view. `a`: the agent, if known
 *  before the focus has moved to it. `rich`: an agent is starting, show its rich view. */
function popBody(m, a = null, rich = false, terminal = null) {
  if (terminal) return { id: "pop-build", type: "block", background: "background", content: { terminal } };
  // No agent in the shown terminal: only Terminal (its real terminal; no rich view).
  if (agentOnly(m) && !a && !paneAgent()) m = "build";
  if (m === "build" || m === "live") {
    const ctx = activeContext();
    const agent = a ?? paneAgent(ctx);
    const address = agent?.address ?? focusedTerminal(ctx)?.terminal ?? null;
    const raw = !rich && (agent ? RAW.has(agent.address) : buildChild(ctx) === "build");
    if (raw && address) return { id: "pop-build", type: "block", background: "background", content: { terminal: address } };
    return { id: "pop-live", type: "block", background: "background", content: { mod: "agent-lens", props: { role: "live", popup: true } } };
  }
  return { id: `pop-${m}`, type: "block", background: "canvas", content: { mod: "agent-lens", props: { role: m, popup: true } } };
}

/** Whether the window shows the mode bar: not for a terminal with no agent in it (a shell): its
 *  only tab would be Terminal, so the terminal takes the room (the head names it and its branch).
 *  The Editor and Changes keep it (their tabs are the way back). `terminal`: openTerminal's. */
function popBar(m, a = null, terminal = null) {
  if (m === "review" || m === "editor" || shared("lens.editor")?.count) return true;
  if (terminal) return false;
  return Boolean(a ?? paneAgent());
}

/** The window's frame, drawn here (`frame: "none"`): Herdr's frame has a fixed radius. Herdr
 *  doesn't clip blocks to a rounded node, so the head and the mode bar draw no fill of their own
 *  (the root's shows, rounded) and the body sits 8px in on every side: its square corners stay
 *  inside the 20px curve and clear of the 1px border (a 6px margin put the corner on the
 *  border's curve). The whole window takes the body's own color (the terminal and the rich
 *  view: `background`; Understand, Activity, Changes, the Editor: `canvas`), so that margin
 *  doesn't show: no box, the body reads edge to edge. Theme names, so it follows the theme. */
const POP_FRAME = { radius: 20, border: { width: 1, color: "border" }, shadow: "lg" };

function popLayout(body, gen, bar = true) {
  const fill = body.content?.terminal || body.content?.props?.role === "live" ? "background" : "canvas";
  return { type: "column", ...POP_FRAME, background: fill, children: [
    { id: "pop-head", type: "block", size: { px: 64 }, content: { mod: "agent-lens", props: { role: "sheethead", popup: gen } } },
    ...(bar ? [{ id: "pop-modebar", type: "block", size: { px: 48 }, content: { mod: "agent-lens", props: { role: "modebar", popup: gen } } }] : []),
    { id: "pop-frame", type: "column", size: { weight: 1 }, padding: 8, children: [{ ...body, size: { weight: 1 } }] },
  ] };
}

/** Opens the agent window on view `m` (or shows `m` in it). */
export function openPopup(m = mode(), a = null, { rich = false, terminal = null } = {}) {
  const body = popBody(m, a, rich, terminal);
  const bar = popBar(m, a, terminal);
  const key = JSON.stringify([body.content, bar]);
  if (POP && POP.key === key && popupOpen()) return;
  const gen = Math.max(POP?.gen ?? 0, shared("lens.popup")?.gen ?? 0) + 1;
  if (!(POP && popupOpen())) openScrim(); // a new window (not another view in the open one)
  const id = openOverlay({ kind: "window", key: POP_KEY, ...POP_SIZE, frame: "none", layout: popLayout(body, gen, bar) });
  POP = { gen, key, id };
  setShared("lens.popup", { gen });
}

/** Opens a terminal (a tab with no agent: a shell, a dev server) in the agent window. `t`:
 *  { pane, terminal }. */
export function openTerminal(t) {
  run("pane.focus", { pane: t.pane });
  // A terminal has only Terminal (no agent to understand): the window opens on it.
  if (!isBuild(mode())) { run("layout.select", { stack: "workbench", child: "build" }); setShared("lens.mode", "build"); }
  openPopup("build", null, { terminal: t.terminal });
}

/** New project: a new space whose terminals start in the home folder (of the shown project's
 *  machine), as a fresh terminal does. space.new without a folder would start them in the
 *  focused terminal's folder: the project you were in, again. */
export function newProject(cx, machine = activeContext().on ?? null) {
  if (!machine) { run("space.new", { machine: "", folder: home() }); return; }
  cx.spawn(async () => {
    let folder = null;
    try { const r = await exec("pwd", [], { on: machine, timeout: 8000 }); if (r.code === 0) folder = r.stdout.trim() || null; } catch {}
    run("space.new", { machine, ...(folder ? { folder } : {}) });
  });
}

/** The window's head says which overlay it's in (sure even after the window was replaced). After
 *  a reload the module has forgotten the window, not Herdr: its head says it's still open. */
export function notePopup(gen, id) {
  if (!gen || !id) return;
  if (POP && POP.gen === gen) { POP.id = id; return; }
  if (POP && POP.gen > gen) return;
  POP = { gen, key: null, id };
  if ((shared("lens.popup")?.gen ?? null) !== gen) setShared("lens.popup", { gen });
}

/** The window went (its ✕, its terminal ended, a layout switch): forget it, unless a newer one
 *  replaced it. The office takes the keyboard back. */
export function popupGone(gen) {
  if (POP?.gen === gen) POP = null;
  if ((shared("lens.popup")?.gen ?? null) !== gen) return;
  setShared("lens.popup", null);
  setShared("lens.officeFocus", Date.now());
}

/** Closes the agent window (`own`: its id, from inside it); the office takes the keyboard back. */
export function closePopup(own = null) {
  const id = own ?? POP?.id;
  if (!id && !popupOpen()) return;
  POP = null;
  setShared("lens.popup", null);
  if (id) { CLOSED_AT = Date.now(); closeOverlay(id); }
  setShared("lens.officeFocus", Date.now());
}

/** closePopup has just closed the window itself (its head needn't). */
export const popupJustClosed = () => Date.now() - CLOSED_AT < 1500;

/** A window state no window answers for (Herdr closed it while the mod was reloading) is
 *  forgotten: the office opens it again on the next click, in the same spot. */
export function forgetStalePopup() {
  if (!POP && popupOpen()) setShared("lens.popup", null);
}

/** Keeps the window's view right as Terminal switches between the rich view and the real
 *  terminal, and as the agent in focus changes under a terminal. Called with syncBuild. */
export function syncPopup() {
  if (!POP || !popupOpen() || !officeShown()) return;
  const key = JSON.stringify([popBody(mode()).content, popBar(mode())]);
  if (POP.key === null) { POP.key = key; return; } // known again after a reload: keep it as it is
  if (key !== POP.key) openPopup(mode());
}

/** Closes the agent window (the office's Esc, the window's ✕). Changes, if it was showing,
 *  gives way to the view it came from (it opens again from the Git panel). */
export function closeSheet(own = null) {
  if (!officeShown() && !own) return;
  if (mode() === "review") {
    const back = shared("lens.back")?.mode ?? "build";
    run("layout.select", { stack: "workbench", child: back === "build" ? buildChild() : back });
  }
  closePopup(own);
}

/** In the agent window, Esc in its Understand, Activity and Changes views closes the window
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
