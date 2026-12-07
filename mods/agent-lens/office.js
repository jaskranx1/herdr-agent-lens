// Agent Lens office: one pixel office at night, across the window, in place of the sidebar and the
// workbench. A plank floor runs under everything below a back wall with windows on the city; each
// project is a team of desks on it (a sign with its name and status, its desks, props in the
// gaps); each agent is a developer at a desk: a name of their own (store.js), the agent's logo on
// the back of the monitor, a face that says how it's doing (mood.js expressionOf), and a name card
// under the desk. Free desks (their lamp off) start agents. Clicking a developer opens the agent
// window over the office (ctx.js openPopup: Terminal, Understand, Activity).
//
// The art is original, drawn in code by extras/office-art (office/*.png, shown at 2 px per art
// pixel). Motion: none in Lite mode; otherwise one short move when a face changes, never
// a loop. Nothing blinks.
//
// Roles: "office" (the view); overlays opened from it: { officeMenu }, { officeNew },
// { officeRename } (props).

import { div, image } from "gpui-kit";
import { h_flex, v_flex, ScrollHandle, InputState, Input } from "gpui-base";
import { agents, spaces, panes, run, hc, shared, setShared, openOverlay, closeOverlay, props, window, layout, checking, machines, knownAgents, settings, notify, setAgentOrder } from "herdr";
import { C, A, F, ROOT, ic, dot, glass, statusOf, agentGlyph, find, stop, iconButton, button, art, kbd } from "./kit.js";
import { lite, skipTick } from "./perf.js";
import { isClaude, findTranscript, readMood } from "./agentlog.js";
import { limits, refreshLimits } from "./limits.js";
import { expressionOf } from "./mood.js";
import { seatPeople, personOf, renamePerson, reserveSeat } from "./store.js";
import { MARK, assignSpaceColors } from "./projects.js";
import { boundKey, liteSwitch } from "./chrome.js";
import { setView, closeSheet, setMode, mode, isBuild, openPopup, openTerminal, forgetStalePopup, rawFor, activeContext, syncBuild } from "./ctx.js";
import { canStop, canRestart, canStartAgent, sheetOpen, officeKeys } from "./visibility.js";

const PX = 2;                // logical pixels per art pixel (sizes below are multiples: pixels line up)
const SPRITE_W = 64 * PX;    // a workstation: chair, developer and desk share this box
const SPRITE_H = 56 * PX;
const CELL_W = 148;
const CELL_TOP = 4;          // where the workstation starts in its cell; its name card sits below it
const CARD_H = 40;
const CELL_H = CELL_TOP + SPRITE_H + 4 + CARD_H + 6;
const GAP = 10;              // between desks
const MARGIN = 28;           // the office's sides
const TEAM_GAP_X = 56;       // between teams side by side
const TEAM_GAP_Y = 34;       // between rows of teams
const SIGN_H = 40;           // a team's sign, above its desks
const WALL_H = 44 * PX;      // the back wall along the office's top (office/wall-0.png, wall-1.png)
const WALL_W = 240 * PX;
const FLOOR_W = 240 * PX;    // one floor tile (office/floor.png), repeated under everything
const FLOOR_H = 192 * PX;
const FLOOR_BG = "#3e271f";  // the planks' color, under the tiles while they load
const BAR_ROOM = 76;         // below the last team: the floating bar's room
// On the monitor's back (extras/office-art/workstation.js PLATE): where the agent's logo goes.
const PLATE = { left: 28 * PX, top: 32 * PX, w: 8 * PX, h: 6 * PX };
// Props for a team's free cells: [sprite, art width, art height]; the wide ones take two cells.
const PROPS = [["shelf", 38, 58], ["plant", 34, 52], ["rack", 26, 58], ["whiteboard", 46, 56], ["lamp", 22, 58]];
const WIDE = [["meeting", 120, 56], ["sofa", 120, 56]];
// The office's other areas, each once: a lounge, a kitchen, a library, a meeting corner. They
// stand in the floor a row of teams leaves free on its right, then in a row of their own under
// the teams (as far as the office shows: they never make it scroll).
const CORNERS = [
  [["plant", 34, 52], ["sofa", 120, 56]],
  [["coffee", 40, 52], ["cooler", 20, 50]],
  [["shelf", 38, 58], ["lamp", 22, 58], ["shelf", 38, 58]],
  [["whiteboard", 46, 56], ["meeting", 120, 56]],
];
// Name cards, signs and the office's own bar: dark, rounded, a hairline (the look of its labels).
const CARD = "#0c0b09";
const FRAME_MS = 70;
const sprite = (name) => `${ROOT}/office/${name}.png`;

// One short move per face change (offsets in logical px, `o`/`bo` opacity, `dots` the "…" bubble).
const MOVES = {
  happy: [{ dy: -4 }, { dy: -8 }, { dy: -4 }, { dy: 0 }, { dy: -3 }, { dy: 0 }],
  angry: [{ dx: -3 }, { dx: 3 }, { dx: -3 }, { dx: 3 }, { dx: -2 }, { dx: 0 }],
  thinking: [{ dots: 1 }, { dots: 1 }, { dots: 2 }, { dots: 2 }, { dots: 3 }],
  tired: [{ by: 6, bo: 0.3 }, { by: 3, bo: 0.6 }, { by: 0, bo: 1 }],
  sleeping: [{ by: 8, bo: 0.25 }, { by: 5, bo: 0.5 }, { by: 2, bo: 0.75 }, { by: 0, bo: 1 }],
  arrive: [{ dy: 18, o: 0.4 }, { dy: 12, o: 0.7 }, { dy: 6, o: 1 }, { dy: 0, o: 1 }],
};

export const TONES = (c) => ({ working: c.working, warning: c.warning, error: c.error, done: c.done, idle: c.fg3 });

// What the faces go by besides an agent's status, shared by the office and the agent window's
// head (sheet.js): module scope is shared by every Agent Lens view.
export const MOOD = {}; // address -> readMood() (Claude Code logs)
const FINISHED = {};  // address -> when it was seen to stop working
const LAST = {};      // address -> its status at the last look

/** Notes agents that just stopped working (they look happy for a while). */
export function noteStatuses(ag, now = Date.now()) {
  for (const a of ag) {
    if (LAST[a.address] === "working" && a.status !== "working") FINISHED[a.address] = now;
    if (a.status === "working") delete FINISHED[a.address];
    LAST[a.address] = a.status;
  }
}

/** The face of an agent's developer (mood.js expressionOf, with what the office knows). */
export function faceOf(a, now = Date.now()) {
  return expressionOf(a, { ...(MOOD[a.address] ?? {}), limits: isClaude(a) ? limits(zoneOf(a)?.machine ?? null) : null, finishedAt: FINISHED[a.address], now });
}

/** Agents by project, placed by their tab (the same ids as spaces()); and each project's
 *  terminals: tabs with no agent in them (a shell, a dev server), one desk each. */
function zonesNow() {
  const sp = spaces();
  const ag = agents();
  const ps = panes();
  const zoneOfTab = {};
  for (const s of sp) for (const t of s.tabs ?? []) zoneOfTab[t.id] = s.id;
  const lists = new Map(sp.map((s) => [s.id, []]));
  for (const a of ag) lists.get(zoneOfTab[a.tab] ?? a.space)?.push(a);
  const withAgent = new Set(ag.map((a) => a.tab));
  const terms = new Map(sp.map((s) => [s.id, []]));
  for (const s of sp) for (const t of s.tabs ?? []) {
    if (withAgent.has(t.id)) continue;
    const mine = ps.filter((p) => p.tab === t.id && p.terminal);
    const lead = mine.find((p) => p.focused) ?? mine[0];
    if (lead) terms.get(s.id).push({ tab: t.id, pane: lead.pane, terminal: lead.terminal, name: t.named ? t.name : lead.program?.name ?? "Terminal" });
  }
  return { sp, ag, lists, terms };
}

export const zoneOf = (a) => {
  const sp = spaces();
  return sp.find((s) => (s.tabs ?? []).some((t) => t.id === a.tab)) ?? sp.find((s) => s.id === a.space) ?? null;
};
const tabOf = (a) => spaces().flatMap((s) => s.tabs ?? []).find((t) => t.id === a.tab) ?? null;
export const zoneName = (s) => (s?.name === "~" ? "Home" : s?.name ?? "");

// ── Actions (the desk menu, the keyboard and the agent window share them) ────────────────────

/** Shows the agent: its tab comes forward and the agent window opens on it (ctx.js), on the view
 *  it showed last; on Terminal when it opens on Changes or the Editor, which were for a file. */
export function openAgent(a) {
  run("pane.focus", { pane: a.pane });
  let m = mode();
  if (!sheetOpen() && (m === "review" || m === "editor")) {
    m = "build";
    run("layout.select", { stack: "workbench", child: rawFor(a.address) ? "build" : "live" });
  }
  openPopup(m, a);
}

/** Stops what the agent is doing: Esc in it, its own interrupt (a question it asked is declined). */
export function stopAgent(a, cx) {
  cx.spawn(async () => { try { await hc(["keys", a.address, "esc"]); } catch {} });
}

/** Closes the agent's tab, or its pane when the tab has others (Herdr asks first if needed). */
export function closeAgent(a) {
  const tab = tabOf(a);
  if (tab && tab.panes <= 1) run("tab.close", { id: a.tab });
  else run("pane.close", { pane: a.pane });
}

/** Starts the agent again at the same desk, with the same name. Claude Code picks its
 *  conversation up again (claude --resume <session>); other agents start fresh. */
export async function restartAgent(a) {
  const zone = zoneOf(a);
  const on = zone?.machine ?? null;
  let list = [];
  try { list = await knownAgents({ on }); } catch {}
  const known = list.find((k) => k.key === a.program?.key);
  if (!known?.run?.length) {
    notify({ title: "Can't restart", body: `Herdr doesn't know how to start ${a.program?.name ?? "this agent"} again.`, level: "warning", timeout: 5000 });
    return;
  }
  const cwd = panes().find((p) => p.pane === a.pane)?.cwd || zone?.folder || undefined;
  let argv = [...known.run];
  if (isClaude(a)) {
    let found = null;
    try { found = await findTranscript(a, cwd, on); } catch {}
    const id = found?.file ? found.file.split("/").pop().replace(/\.jsonl$/, "") : null;
    if (id && /^[0-9a-f-]{36}$/i.test(id)) argv = [...argv, "--resume", id];
  }
  const p = personOf(a.address);
  reserveSeat({ zone: zone?.id ?? a.space, program: a.program?.key ?? "", seat: p?.seat ?? null, name: p?.name, look: p?.look });
  const tab = tabOf(a);
  if (tab && tab.panes <= 1) run("tab.close", { id: a.tab, confirmed: true });
  else run("pane.close", { pane: a.pane });
  run("tab.new", { space: zone?.id ?? a.space, ...(cwd ? { folder: cwd } : {}), argv, ...(tab?.named ? { name: tab.name } : {}) });
}

export function renameAgent(a) {
  openOverlay({ mod: "agent-lens", kind: "popup", width: 300, height: 156, frame: "none", props: { role: "office", officeRename: { address: a.address } } });
}

export function agentMenu(a) {
  openOverlay({ mod: "agent-lens", kind: "popup", width: 248, height: 300, frame: "none", props: { role: "office", officeMenu: { address: a.address } } });
}

/** Herdr's own tab menu (rename, close, …) for a terminal's desk. */
function tabMenu(t, space) {
  openOverlay({ mod: "menu", kind: "popup", width: 200, props: { tab: "tab", target: { id: t.tab, space: space.id } } });
}

export function newAgentIn(space, seat = null) {
  openOverlay({ mod: "agent-lens", kind: "popup", width: 280, height: 380, frame: "none", props: { role: "office", officeNew: { space: space.id, seat } } });
}

/** What a desk's menu offers, in order, each with whether it shows and why it's off. */
export function deskItems(a) {
  const zone = zoneOf(a);
  const st = canStop(a);
  const rs = canRestart(a, { on: zone?.machine ?? null });
  return [
    { id: "open", icon: "square-terminal", label: "Open", hint: "⏎", show: true, run: () => openAgent(a) },
    { id: "stop", icon: "stop", label: "Stop", hint: "esc", show: st.show, why: "Interrupts it, like Esc in its terminal", run: (cx) => stopAgent(a, cx) },
    { id: "restart", icon: "rotate-ccw", label: "Restart", show: rs.show, disabled: rs.disabled, why: rs.why ?? (isClaude(a) ? "Starts Claude Code again here and picks its conversation up where it was" : "Starts it again here, fresh: its conversation ends"), run: (cx) => cx.spawn(async () => restartAgent(a)) },
    { id: "rename", icon: "pencil", label: "Rename…", hint: "F2", show: true, run: () => renameAgent(a) },
    { id: "close", icon: "x", label: "Close", show: true, why: "Closes its tab (Herdr asks first if it's busy)", run: () => closeAgent(a), sep: true },
  ];
}

export class Office {
  init(p, cx) {
    this.kind = p?.officeMenu ? "menu" : p?.officeNew ? "new" : p?.officeRename ? "rename" : "office";
    if (this.kind === "new") return this.initNew(p.officeNew, cx);
    if (this.kind === "rename") return this.initRename(p.officeRename, cx);
    if (this.kind === "menu") return;
    try { this.focus = cx.focus_handle(); } catch { this.focus = null; }
    this.scroll = ScrollHandle.new();
    this.width = 0;
    this.height = 0;
    this.sel = null;        // the keyboard's desk: "a:<address>" or "f:<zone>:<seat>"
    this.order = [];        // desks in reading order, from the last draw
    this.prev = null;       // address -> face at the last draw (null before the first)
    this.anim = {};         // address -> { kind, i }
    this.ticking = false;
    this.focusAsk = shared("lens.officeFocus") ?? 0;
    this.loading = false;
    if (checking()) return;
    // The agent opens in a window now: a window state from before a restart goes, and so does a
    // sheet left open beside the office by an older version.
    forgetStalePopup();
    if (this.shown()) { const wc = find(layout(), "workbench-col"); if (wc && !wc.hidden) run("layout.hide", { id: "workbench-col" }); }
    this.loadMoods(cx);
    let tick = 0;
    cx.timer.every(20000, (cx) => { if (window()?.visible !== false && this.shown() && !skipTick(++tick)) this.loadMoods(cx); });
    // Durations on the labels and faces that change with time (away, tired): once a minute.
    cx.timer.every(60000, (cx) => { if (window()?.visible !== false && this.shown()) cx.notify(); });
  }

  shown() {
    const o = find(layout(), "office");
    return Boolean(o && !o.hidden);
  }

  // Claude Code agents: the newest step (did a command fail?) and the context in use.
  loadMoods(cx) {
    if (this.loading) return;
    this.loading = true;
    cx.spawn(async (cx) => {
      let changed = false;
      try {
        const ps = panes();
        const machinesUsed = new Set();
        for (const a of agents().filter(isClaude)) {
          const on = zoneOf(a)?.machine ?? null;
          machinesUsed.add(on ?? "");
          try {
            const found = await findTranscript(a, ps.find((p) => p.pane === a.pane)?.cwd, on);
            const m = found ? await readMood(found.file, on) : null;
            if (JSON.stringify(m ?? null) !== JSON.stringify(MOOD[a.address] ?? null)) { MOOD[a.address] = m; changed = true; }
          } catch {}
        }
        for (const on of machinesUsed) refreshLimits(cx, on || null, 60000);
      } finally {
        this.loading = false;
      }
      if (changed) { cx.notify(); setShared("lens.moods", Date.now()); } // the agent window's head too
    });
  }

  // ── One short move when a face changes (never in Lite mode, never a loop) ──────────────────
  moves(faces, cx) {
    const first = this.prev == null;
    const prev = this.prev ?? {};
    this.prev = Object.fromEntries(Object.entries(faces).map(([k, f]) => [k, f.face]));
    if (first || lite() || window()?.visible === false) return;
    let any = false;
    for (const [k, f] of Object.entries(faces)) {
      const kind = prev[k] == null ? "arrive" : prev[k] !== f.face ? f.face : null;
      if (!kind || !MOVES[kind]) continue;
      this.anim[k] = { kind, i: 0 };
      any = true;
    }
    if (any && !this.ticking) {
      this.ticking = true;
      cx.timer.after(FRAME_MS, (cx) => this.step(cx));
    }
  }

  step(cx) {
    let more = false;
    for (const [k, m] of Object.entries(this.anim)) {
      if (++m.i >= MOVES[m.kind].length) delete this.anim[k];
      else more = true;
    }
    if (more && !lite()) cx.timer.after(FRAME_MS, (cx) => this.step(cx));
    else { this.ticking = false; this.anim = {}; }
    cx.notify();
  }

  frame(address) {
    const m = this.anim[address];
    return m ? MOVES[m.kind][m.i] ?? {} : {};
  }

  // ── Layout ─────────────────────────────────────────────────────────────────────────────────
  /** Desks a team's row fits in the office's width (at most 4). */
  maxCols() {
    const inner = (this.width || 900) - 2 * MARGIN;
    return Math.max(1, Math.min(4, Math.floor((inner + GAP) / (CELL_W + GAP))));
  }

  colsFor(n) {
    return Math.min(n, this.maxCols());
  }

  /** A name card under a desk: the look of every label in the office. `ring`: its border. */
  card(c, ring, kids) {
    return h_flex().mt(4).max_w(CELL_W - 2).min_w(0).h(CARD_H).pl(9).pr(10).gap(8).flex_none().items_center().rounded(10)
      .bg(A(CARD, 0.86)).border(1).border_color(ring).children(kids);
  }

  person(c, a, p, f, zone, o) {
    const m = this.frame(a.address);
    const tone = TONES(c)[f.tone] ?? c.fg3;
    const key = `a:${a.address}`;
    const selected = this.sel === key;
    const isOpen = o.open && o.shown === a.address;
    const bubble = f.bubble === "think" ? `bubble-think-${m.dots ?? 3}` : f.bubble === "zzz" ? "zzz" : f.bubble ? `bubble-${f.bubble}` : null;
    const box = div().relative().w(SPRITE_W).h(SPRITE_H).flex_none()
      .child(image(sprite(`chair-${o.chair}`)).absolute().left(0).top(0).w(SPRITE_W).h(SPRITE_H))
      .child(image(sprite(`dev-${p.look}-${f.face}`)).absolute().left(m.dx ?? 0).top(m.dy ?? 0).w(SPRITE_W).h(SPRITE_H).when(m.o != null, (e) => e.opacity(m.o)))
      .child(image(sprite(`desk-${o.desk}`)).absolute().left(0).top(0).w(SPRITE_W).h(SPRITE_H))
      // The agent's logo on the back of the monitor.
      .child(div().absolute().left(PLATE.left).top(PLATE.top).w(PLATE.w).h(PLATE.h).flex().items_center().justify_center().child(agentGlyph(c, a.program, 12)))
      .when(Boolean(bubble), (e) => e.child(image(sprite(bubble)).absolute().left(80).top(-4 + (m.by ?? 0))
        .w(bubble === "zzz" ? 32 : 36).h(30).when(m.bo != null, (x) => x.opacity(m.bo))));
    const tip = `${p.name} · ${a.program?.name ?? "Agent"} in ${zoneName(zone)}\n${f.label}: ${f.detail}\nClick to open · right-click for more`;
    // The card: the agent's logo, "Riya · project", and how they're doing. Its border marks the
    // agent the window shows (teal) and the keyboard's desk.
    const ring = isOpen ? A(c.secondary, 0.9) : selected ? A(c.secondary, 0.55) : c.w(0.1);
    const label = this.card(c, ring, [
      agentGlyph(c, a.program, 15),
      v_flex().min_w(0).gap(1)
        .child(h_flex().min_w(0).gap(4).items_baseline()
          .child(div().flex_none().max_w(74).truncate().text_size(12.5).font_weight(600).text_color(c.fg).child(p.name))
          .child(div().flex_none().text_size(11).text_color(A(c.fg3, 0.6)).child("·"))
          .child(div().min_w(0).truncate().text_size(11.5).text_color(c.fg3).child(zoneName(zone))))
        .child(h_flex().min_w(0).gap(5).items_center()
          .child(dot(tone))
          .child(div().min_w(0).truncate().text_size(11.5).text_color(tone).child(f.label))),
    ]);
    return v_flex().id(`desk-${a.address}`).w(CELL_W).h(CELL_H).flex_none().items_center().pt(CELL_TOP).rounded(12)
      .hover((s) => s.bg(c.w(0.04))).active((s) => s.bg(c.w(0.07)))
      .cursor_pointer()
      .tooltip(tip)
      .on_click((_e, cx) => { this.sel = key; this.open(a, cx); })
      .on_mouse_down("right", (_e, cx) => { cx.stop_propagation(); this.sel = key; agentMenu(a); cx.notify(); })
      .child(box)
      .child(label);
  }

  /** A tab with no agent in it (a shell, a dev server): a lit desk with no one at it, a terminal
   *  sign on the monitor. Click opens it in the agent window; right-click is Herdr's tab menu. */
  terminalDesk(c, zone, t, o) {
    const key = `t:${t.pane}`;
    const selected = this.sel === key;
    const isOpen = o.open && o.shownTerm === t.terminal;
    const ring = isOpen ? A(c.secondary, 0.9) : selected ? A(c.secondary, 0.55) : c.w(0.1);
    return v_flex().id(`term-${t.pane}`).w(CELL_W).h(CELL_H).flex_none().items_center().pt(CELL_TOP).rounded(12)
      .hover((s) => s.bg(c.w(0.04))).active((s) => s.bg(c.w(0.07)))
      .cursor_pointer()
      .tooltip(`${t.name} · a terminal in ${zoneName(zone)}\nClick to open · right-click for more`)
      .on_click((_e, cx) => { this.sel = key; openTerminal(t); cx.notify(); })
      .on_mouse_down("right", (_e, cx) => { cx.stop_propagation(); this.sel = key; tabMenu(t, zone); cx.notify(); })
      .child(div().relative().w(SPRITE_W).h(SPRITE_H).flex_none()
        .child(image(sprite(`chair-${o.chair}`)).absolute().left(0).top(0).w(SPRITE_W).h(SPRITE_H))
        .child(image(sprite(`desk-${o.desk}`)).absolute().left(0).top(0).w(SPRITE_W).h(SPRITE_H))
        .child(div().absolute().left(PLATE.left).top(PLATE.top).w(PLATE.w).h(PLATE.h).flex().items_center().justify_center().child(ic("square-terminal", 12, c.fg2))))
      .child(this.card(c, ring, [
        div().size(15).flex_none().flex().items_center().justify_center().child(ic("square-terminal", 15, c.fg2)),
        v_flex().min_w(0).gap(1)
          .child(div().max_w(96).truncate().text_size(12.5).font_weight(600).text_color(c.fg).child(t.name))
          .child(h_flex().min_w(0).gap(5).items_center()
            .child(dot(A(c.fg3, 0.6)))
            .child(div().truncate().text_size(11.5).text_color(c.fg3).child("Terminal"))),
      ]));
  }

  freeDesk(c, zone, seat, o) {
    const key = `f:${zone.id}:${seat}`;
    const selected = this.sel === key;
    const can = canStartAgent(zone);
    // An empty chair, the lamp off and the screen dark; a + over the monitor starts an agent here.
    return v_flex().id(`free-${zone.id}-${seat}`).w(CELL_W).h(CELL_H).flex_none().items_center().pt(CELL_TOP).rounded(12)
      .tooltip(can.disabled ? can.why : `Start an agent at this desk in ${zoneName(zone)}`)
      .when(!can.disabled, (e) => e.cursor_pointer().hover((s) => s.bg(c.w(0.04))).active((s) => s.bg(c.w(0.07)))
        .on_click((_e, cx) => { this.sel = key; newAgentIn(zone, seat); cx.notify(); }))
      .child(div().relative().w(SPRITE_W).h(SPRITE_H).flex_none()
        .child(image(sprite(`chair-${o.chair}`)).absolute().left(0).top(0).w(SPRITE_W).h(SPRITE_H))
        .child(image(sprite(`desk-${o.desk}-off`)).absolute().left(0).top(0).w(SPRITE_W).h(SPRITE_H))
        .when(!can.disabled, (e) => e.child(div().absolute().left(50).top(56).size(28).rounded_full().flex().items_center().justify_center()
          .bg(selected ? c.solid : A(CARD, 0.85)).border(1).border_color(selected ? c.solid : c.w(0.2))
          .text_color(selected ? c.solidFg : c.fg2)
          .child(ic("plus", 15)))))
      .child(this.card(c, selected ? A(c.secondary, 0.55) : c.w(0.07), [
        div().size(15).flex_none().rounded_full().border(1).border_color(c.w(0.18)),
        v_flex().min_w(0).gap(1)
          .child(div().truncate().text_size(12.5).font_weight(500).text_color(c.fg2).child("Free desk"))
          .child(div().truncate().text_size(11.5).text_color(A(c.fg3, 0.8)).child(can.disabled ? "Machine away" : "Start an agent")),
      ]));
  }

  /** A prop standing on the floor (its base in line with the desks'). `span`: cells it takes. */
  prop([name, w, h], span = 1) {
    const base = CELL_TOP + SPRITE_H;
    return v_flex().w(span * CELL_W + (span - 1) * GAP).h(CELL_H).flex_none().items_center().justify_end().pb(CELL_H - base)
      .child(image(sprite(name)).w(w * PX).h(h * PX).flex_none());
  }

  /** One project's team: its sign, then its desks (a free one always) and props in the gaps.
   *  Returns { el, w, h } for the office to place. */
  zone(c, s, zi, list, terms, seated, faces, colors, o) {
    const people = list.map((a) => ({ a, p: seated[a.address] })).filter((x) => x.p);
    const top = people.reduce((m, x) => Math.max(m, x.p.seat), -1);
    const seats = top + 1; // the agents' seats (a gap is a free desk)
    const total = seats + terms.length + 1; // then the terminals, then always one free desk
    const bySeat = new Map(people.map((x) => [x.p.seat, x]));
    const cols = this.colsFor(total + 1); // room for a prop beside a small team
    const color = colors[s.id];
    const chair = MARK[color] ? color : "plain";
    const cells = [];
    const add = (cell, entry) => { this.order.push({ zone: zi, i: cells.length, cols, a: null, t: null, s, ...entry }); cells.push(cell); };
    for (let seat = 0; seat <= seats; seat++) {
      if (seat === seats) { // the terminals' desks come before the last free desk
        for (const t of terms) add(this.terminalDesk(c, s, t, { ...o, chair, desk: (cells.length + zi) % 4 }), { key: `t:${t.pane}`, t });
      }
      const x = bySeat.get(seat);
      const desk = (cells.length + zi) % 4;
      if (x) add(this.person(c, x.a, x.p, faces[x.a.address], s, { ...o, chair, desk }), { key: `a:${x.a.address}`, a: x.a, seat });
      else add(this.freeDesk(c, s, seat, { chair, desk }), { key: `f:${s.id}:${seat}`, seat });
    }
    // The last row's free cells hold props: a meeting table or a sofa corner when two are free.
    let free = total % cols === 0 ? 0 : cols - (total % cols);
    if (free >= 2) { cells.push(this.prop(WIDE[zi % WIDE.length], 2)); free -= 2; }
    for (let k = 0; k < free; k++) cells.push(this.prop(PROPS[(zi * 3 + k) % PROPS.length]));
    const rows = Math.ceil(total / cols);
    const w = cols * CELL_W + (cols - 1) * GAP;
    const h = SIGN_H + rows * CELL_H + (rows - 1) * GAP;
    const st = s.status ? statusOf(c, s.status) : null;
    const can = canStartAgent(s);
    const fill = color ? (color.startsWith("#") ? color : MARK[color] ?? c.fg3) : c.fg3;
    const nAgents = people.length === 0 && !terms.length ? "No agents yet" : `${people.length} agent${people.length === 1 ? "" : "s"}`;
    const counts = terms.length ? `${nAgents} · ${terms.length} terminal${terms.length === 1 ? "" : "s"}` : nAgents;
    const narrow = cols <= 2; // a narrow team's sign shows the count as a number (the name needs the room)
    // The team's sign: the project (its color, name, machine, branch) and, right, how many agents,
    // the most urgent state, and + for a new agent. Dark cards on the floor; the project shown now
    // has a teal edge.
    const pill = (el, ring = c.w(0.09)) => el.h(32).px(11).gap(8).items_center().rounded(10).bg(A(CARD, 0.86)).border(1).border_color(ring);
    const plate = pill(h_flex().min_w(0).flex_shrink_1().overflow_hidden(), s.active ? A(c.secondary, 0.6) : c.w(0.09))
      .child(div().size(10).flex_none().rounded(3).bg(fill))
      .child(div().id(`zone-name-${s.id}`).min_w(0).flex_shrink(1).truncate().text_size(13.5).font_weight(500).text_color(s.active ? c.fg : c.fg2)
        .cursor_pointer().hover((x) => x.text_color(c.fg))
        .tooltip(s.active ? `${zoneName(s)} is the project shown now (right-click for its menu)` : `Show ${zoneName(s)}'s tabs (right-click for its menu)`)
        .on_click(() => run("space.select", { id: s.id }))
        .child(zoneName(s)))
      // Machine and branch give way first (shrink 8 to the name's 1): the name is the team's.
      .when(Boolean(s.machine), (e) => e.child(h_flex().min_w(0).flex_shrink(8).gap(4).items_center().text_size(11.5).text_color(c.fg3)
        .child(ic("server", 12, c.fg3)).child(div().min_w(0).truncate().child(s.machine))))
      .when(Boolean(s.branch), (e) => e.child(h_flex().min_w(0).flex_shrink(8).gap(4).items_center().font_family(F.mono).text_size(11).text_color(c.fg3)
        .child(ic("git-branch", 12, c.fg3)).child(div().min_w(0).truncate().child(s.branch))));
    const status = pill(h_flex().flex_none().pr(4))
      .child(h_flex().id(`zone-status-${s.id}`).flex_none().gap(6).items_center().text_size(11.5).text_color(c.fg2)
        .tooltip(`${narrow ? `${counts}. ` : ""}${st ? `Most urgent here: ${st.label}` : "No agent has reported a state here"}`)
        .child(dot(st?.color ?? A(c.fg3, 0.5), false, 7)).child(narrow ? String(people.length) : counts))
      .child(iconButton(c, `zone-add-${s.id}`, "plus", can.disabled ? () => {} : () => newAgentIn(s), { label: can.disabled ? can.why : `New agent or terminal in ${zoneName(s)}`, size: 24, iconSize: 14 })
        .when(can.disabled, (e) => e.opacity(0.4)));
    const sign = h_flex().id(`zone-sign-${s.id}`).w_full().h(SIGN_H).flex_none().pb(8).gap(8).items_center()
      .on_mouse_down("right", (_e, cx) => { cx.stop_propagation(); openOverlay({ mod: "menu", kind: "popup", width: 200, height: 260, props: { tab: "space", target: { id: s.id } } }); })
      .child(plate).child(div().flex_1()).child(status);
    const el = v_flex().id(`zone-${s.id}`).w(w).h(h).flex_none()
      .child(sign)
      .child(h_flex().w(w).flex_wrap().gap(GAP).children(cells));
    return { el, w, h };
  }

  /** Places the teams on the floor: left to right, a new row when the next doesn't fit. Returns
   *  their spots and the floor's height. */
  place(teams) {
    const W = this.width || 900;
    let x = MARGIN, y = WALL_H + 22, rowH = 0;
    const spots = [], rows = [];
    for (const t of teams) {
      if (x > MARGIN && x + t.w > W - MARGIN) { rows.push({ y, end: x - TEAM_GAP_X }); x = MARGIN; y += rowH + TEAM_GAP_Y; rowH = 0; }
      spots.push({ x, y });
      x += t.w + TEAM_GAP_X;
      rowH = Math.max(rowH, t.h);
    }
    if (teams.length) rows.push({ y, end: x - TEAM_GAP_X });
    return { spots, rows, height: y + rowH + BAR_ROOM };
  }

  /** The office's other areas (CORNERS), each once: beside rows of teams with room on their
   *  right, then rows of their own under the last team. Art only: nothing to click. */
  corners(rows, W, fromY, H) {
    const out = [];
    const width = (set) => set.reduce((n, [, w]) => n + w * PX, 0) + 16 * (set.length - 1);
    const put = (set, x, base) => {
      for (const [name, w, h] of set) {
        out.push(image(sprite(name)).absolute().left(x).top(base - h * PX).w(w * PX).h(h * PX));
        x += w * PX + 16;
      }
    };
    const baseOf = (y) => y + SIGN_H + CELL_TOP + SPRITE_H; // where a row's first desks stand
    let next = 0;
    for (const r of rows) {
      if (next >= CORNERS.length) break;
      const left = r.end + TEAM_GAP_X, room = W - MARGIN - left, w = width(CORNERS[next]);
      if (w > room) continue;
      put(CORNERS[next++], left + Math.floor((room - w) / 2), baseOf(r.y));
    }
    const inner = W - 2 * MARGIN, rowH = SIGN_H + CELL_H;
    for (let y = fromY + TEAM_GAP_Y; next < CORNERS.length && y + rowH <= H - BAR_ROOM + 24; y += rowH + TEAM_GAP_Y) {
      const picked = [];
      let used = 0;
      while (next + picked.length < CORNERS.length) {
        const w = width(CORNERS[next + picked.length]);
        if (used + w + picked.length * 96 > inner) break;
        used += w;
        picked.push(CORNERS[next + picked.length]);
      }
      if (!picked.length) break;
      next += picked.length;
      const gap = Math.min(220, Math.floor((inner - used) / (picked.length + 1)));
      let x = MARGIN + Math.floor((inner - used - gap * (picked.length - 1)) / 2);
      for (const set of picked) { put(set, x, baseOf(y)); x += width(set) + gap; }
    }
    return out;
  }

  // The agent window opens on the agent; the keyboard stays in the office (Esc closes the window, Enter
  // hands the keyboard to the agent). A beat later: the pane's own focus comes first.
  open(a, cx) {
    openAgent(a);
    try { this.focus?.focus(); } catch {}
    cx.timer.after(60, () => { try { this.focus?.focus(); } catch {} });
    cx.notify();
  }

  key(e, cx) {
    const k = e.keystroke;
    if (k === "escape") {
      if (sheetOpen()) { closeSheet(); cx.stop_propagation(); return; }
      if (this.sel) { this.sel = null; cx.notify(); cx.stop_propagation(); }
      return;
    }
    // The agent window is open: Enter gives the keyboard to its agent (the Terminal tab, its text
    // box or its keys; its real terminal when that shows), so you can answer it without the mouse.
    if (k === "enter" && sheetOpen()) {
      cx.stop_propagation();
      if (!isBuild(mode())) setMode("build");
      setShared("lens.focusAgent", Date.now());
      const a = activeContext().agent;
      if (a && rawFor(a.address)) cx.timer.after(60, () => run("pane.focus", { terminal: a.address }));
      return;
    }
    if (!officeKeys().show) return;
    const order = this.order;
    if (!order.length) return;
    const i = order.findIndex((x) => x.key === this.sel);
    const cur = order[i] ?? null;
    const go = (j) => {
      cx.stop_propagation();
      if (j < 0 || j >= order.length) return;
      this.sel = order[j].key;
      this.scroll.scroll_to_item(order[j].zone);
      cx.notify();
    };
    if (k === "right" || k === "left" || k === "down" || k === "up") {
      if (!cur) return go(0);
      if (k === "right") return go(i + 1);
      if (k === "left") return go(i - 1);
      const d = k === "down" ? 1 : -1;
      const same = order.findIndex((x) => x.zone === cur.zone && x.i === cur.i + d * cur.cols);
      if (same >= 0) return go(same);
      if (d > 0) {
        const next = order.findIndex((x) => x.zone > cur.zone);
        return go(next >= 0 ? next : i);
      }
      const before = order.filter((x) => x.zone === cur.zone - 1);
      return go(before.length ? order.indexOf(before.at(-1)) : i);
    }
    if (!cur) return;
    if (k === "enter" || k === "space") {
      cx.stop_propagation();
      if (cur.a) this.open(cur.a, cx);
      else if (cur.t) openTerminal(cur.t);
      else if (!canStartAgent(cur.s).disabled) newAgentIn(cur.s, cur.seat);
      return;
    }
    if (k === "f2" && cur.a) { cx.stop_propagation(); renameAgent(cur.a); return; }
    if (k === "f2" && cur.t) { cx.stop_propagation(); run("tab.rename", { id: cur.t.tab }); return; }
    if ((k === "shift-f10" || k === "menu") && cur.a) { cx.stop_propagation(); agentMenu(cur.a); return; }
    if ((k === "shift-f10" || k === "menu") && cur.t) { cx.stop_propagation(); tabMenu(cur.t, cur.s); }
  }

  /** A dark pill floating over the art: the office's own controls. */
  pill(c, el) {
    return el.h(40).px(8).gap(4).items_center().rounded(12).bg(A(CARD, 0.82)).border(1).border_color(c.w(0.08));
  }

  head(c, all, faces) {
    const needs = all.filter((a) => faces[a.address]?.tone === "warning" && a.status === "blocked").length;
    const working = all.filter((a) => a.status === "working").length;
    const parts = [div().child(`${all.length} agent${all.length === 1 ? "" : "s"}`)];
    if (needs) parts.push(div().text_color(c.warning).child(`${needs} need${needs === 1 ? "s" : ""} you`));
    if (working) parts.push(div().child(`${working} working`));
    const narrow = this.width && this.width < 640;
    const title = this.pill(c, h_flex().id("office-title").absolute().top(14).left(16).pl(10).pr(14).gap(10))
      .child(art("brandmark").size(22).flex_none())
      .child(div().flex_none().text_size(15).font_weight(600).text_color(c.fg).child("Office"))
      .child(h_flex().min_w(0).overflow_hidden().gap(6).text_size(12.5).text_color(c.fg3)
        .children(parts.flatMap((x, i) => (i ? [div().text_color(A(c.fg3, 0.5)).child("·"), x] : [x]))));
    const add = this.pill(c, h_flex().absolute().top(14).right(16))
      .child(narrow
        ? iconButton(c, "office-new-project", "folder-plus", () => run("space.new"), { label: "New project: open a folder, it gets its own team", size: 30, iconSize: 15 })
        : button(c, "office-new-project", "ghost", [ic("folder-plus", 14), "New project"], () => run("space.new")).tooltip("Open a folder as a new project: it gets its own team of desks"));
    return [title, add];
  }

  bar(c) {
    const settingsKey = boundKey("app.settings");
    // Narrow, the "Machines" word and Lite mode's words go (both stay in tooltips); narrower
    // still, machine chips show only their icon and dot.
    const w = this.width || 900;
    const ms = machines();
    const compact = w < 760;
    const named = ms.reduce((n, m) => n + 52 + 7 * (m.name ?? "This computer").length, 0);
    const iconsOnly = compact && named > w - 300;
    const chip = (m) => {
      const ready = m.layout === "ready", loading = m.layout === "loading";
      const tone = ready ? c.success : loading ? c.warning : c.error;
      const name = m.name ?? "This computer";
      return h_flex().id(`office-m-${m.name ?? "local"}`).h(30).px(8).gap(6).flex_none().items_center().rounded(8).cursor_pointer()
        .text_size(12.5).text_color(ready ? c.fg2 : c.fg3).hover((s) => s.bg(c.w(0.05)).text_color(c.fg)).active((s) => s.bg(c.w(0.08)))
        .tooltip(`Machine ${name}: ${ready ? (m.name ? "connected" : "this computer") : loading ? "connecting…" : "not connected"}. Click to manage machines`)
        .on_click(() => run("app.settings", { section: "machines" }))
        .child(ic(m.name ? "server" : "laptop", 14, ready ? c.fg3 : A(c.fg3, 0.5)))
        .when(!iconsOnly, (e) => e.child(div().max_w(140).truncate().child(name)))
        .child(dot(tone));
    };
    const machinesPill = this.pill(c, h_flex().id("office-bar").absolute().bottom(14).left(16).max_w(Math.max(200, w - 330)))
      .when(!compact, (e) => e.child(div().flex_none().pl(8).pr(4).text_size(12).text_color(c.fg3).child("Machines")))
      .child(h_flex().min_w(0).gap(2).items_center().overflow_hidden().children(ms.map(chip)))
      .child(iconButton(c, "office-add-machine", "plus", () => run("mod.open", { name: "machine-add" }), { label: "Add machine", size: 28, iconSize: 14 }));
    const tools = this.pill(c, h_flex().absolute().bottom(14).right(16))
      .child(liteSwitch(c, "office-lite", { compact }))
      .child(iconButton(c, "office-settings", "settings", () => run("app.settings"), { label: `Settings${settingsKey ? ` (${settingsKey})` : ""}`, size: 30, iconSize: 15 }))
      .child(iconButton(c, "office-classic", "panel-left", () => setView("classic"), { label: "Classic view: the sidebar with projects and agents, no office", size: 30, iconSize: 15 }));
    return [machinesPill, tools];
  }

  /** The floor and the back wall, under everything: tiles across `w` x `h`. */
  room(w, h) {
    const tiles = [];
    for (let x = 0, i = 0; x < w; x += WALL_W, i++) tiles.push(image(sprite(`wall-${i % 2}`)).absolute().left(x).top(0).w(WALL_W).h(WALL_H));
    for (let y = WALL_H; y < h; y += FLOOR_H) {
      for (let x = 0; x < w; x += FLOOR_W) tiles.push(image(sprite("floor")).absolute().left(x).top(y).w(FLOOR_W).h(FLOOR_H));
    }
    return tiles;
  }

  render(cx) {
    if (this.kind === "menu") return this.renderMenu(cx);
    if (this.kind === "new") return this.renderNew(cx);
    if (this.kind === "rename") return this.renderRename(cx);
    const c = C();
    if (!checking() && !this.shown()) return div().size_full();
    // Closing the agent window hands the keyboard back to the office.
    const ask = shared("lens.officeFocus") ?? 0;
    if (ask !== this.focusAsk) {
      this.focusAsk = ask;
      cx.timer.after(0, () => { try { this.focus?.focus(); } catch {} });
    }
    const { sp, ag, lists, terms } = zonesNow();
    const seated = seatPeople(sp.map((s) => ({ zone: s.id, list: lists.get(s.id) ?? [] })));
    const colors = assignSpaceColors(sp);
    const now = Date.now();
    noteStatuses(ag, now);
    const faces = {};
    for (const a of ag) faces[a.address] = faceOf(a, now);
    this.moves(faces, cx);
    const open = sheetOpen();
    // In the office the workbench is hidden: Terminal's rich view or real terminal, and the agent
    // window's view with it, follow from here (ctx.js syncBuild, syncPopup).
    if (!checking() && open) syncBuild(cx);
    const focusedAgent = ag.find((a) => a.focused)?.address ?? null;
    const shownTerm = panes().find((p) => p.focused)?.terminal ?? null;
    this.order = [];
    const teams = sp.map((s, zi) => this.zone(c, s, zi, lists.get(s.id) ?? [], terms.get(s.id) ?? [], seated, faces, colors, { open, shown: focusedAgent, shownTerm }));
    // agent.next / agent.prev / agent.select (keys.json) go in the office's order.
    const order = this.order.filter((x) => x.a).map((x) => x.a.address);
    if (!checking() && order.join() !== this.agentOrder) { this.agentOrder = order.join(); setAgentOrder(order); }
    if (this.sel && !this.order.some((x) => x.key === this.sel)) this.sel = null;
    const W = Math.max(this.width || 900, 1);
    const { spots, rows, height } = this.place(teams);
    const H = Math.max(height, this.height || 0);
    // One floor: the room's art, then the teams on it, all scrolling together; the office's own
    // controls float over it.
    const floorEl = div().relative().w(W).h(H).flex_none()
      .children(this.room(W, H))
      .children(this.corners(rows, W, sp.length ? height - BAR_ROOM : WALL_H + 22 + SIGN_H + CELL_H, H))
      .children(teams.map((t, i) => t.el.absolute().left(spots[i].x).top(spots[i].y)))
      .when(sp.length === 0, (e) => e.child(div().absolute().left(MARGIN).top(WALL_H + 24)
        .child(this.pill(c, h_flex().px(14).text_size(13).text_color(c.fg2).child("No projects yet. Open a folder with New project.")))));
    return div().id("office").relative().size_full().min_h(0).overflow_hidden().bg(FLOOR_BG).rounded(15)
      .when(Boolean(this.focus), (e) => e.track_focus(this.focus))
      .on_key_down((e, cx) => this.key(e, cx))
      .on_mouse_down("left", () => { try { this.focus?.focus(); } catch {} })
      .child(div().id("office-floor").size_full().overflow_y_scrollbar().track_scroll(this.scroll)
        .on_size_change((size, cx) => {
          const z = settings()?.zoom || 1;
          const w = size.width / z, h = size.height / z;
          if (Math.abs(w - this.width) >= 1 || Math.abs(h - (this.height || 0)) >= 1) { this.width = w; this.height = h; cx.notify(); }
        })
        .child(floorEl))
      .children(this.head(c, ag, faces))
      .children(this.bar(c));
  }

  // ── The desk menu (right-click or the menu key) ────────────────────────────────────────────
  renderMenu(_cx) {
    const c = C();
    const address = props()?.officeMenu?.address;
    const a = agents().find((x) => x.address === address);
    const close = () => closeOverlay(props().overlay);
    const shell = (children) => glass(c, v_flex().size_full().p(6).text_size(13), { radius: 14, shadow: false }).children(children);
    if (!a) return shell([div().p(10).text_color(c.fg3).child("This agent has closed.")]);
    const p = personOf(a.address);
    const rows = [div().px(10).pt(6).pb(6).text_size(12).text_color(c.fg3).truncate().child(`${p?.name ?? "Agent"} · ${a.program?.name ?? "Agent"}`)];
    for (const it of deskItems(a)) {
      if (!it.show) continue;
      if (it.sep) rows.push(div().mx(8).my(4).h(1).bg(c.lineSoft));
      rows.push(h_flex().id(`office-menu-${it.id}`).h(32).px(10).gap(10).flex_none().items_center().rounded(8)
        .text_color(it.disabled ? A(c.fg3, 0.6) : c.fg)
        .when(!it.disabled, (e) => e.cursor_pointer().hover((s) => s.bg(c.w(0.05))).active((s) => s.bg(c.w(0.08)))
          .on_click((_e, cx) => { it.run(cx); close(); }))
        .when(Boolean(it.why), (e) => e.tooltip(it.why))
        .child(ic(it.icon, 15, it.disabled ? A(c.fg3, 0.5) : c.fg3))
        .child(div().flex_1().child(it.label))
        .when(Boolean(it.hint), (e) => e.child(kbd(c, it.hint).opacity(0.7))));
    }
    return shell(rows);
  }

  // ── New at a desk: a terminal, or one of the agents Herdr knows on that project's machine ──
  initNew(want, cx) {
    this.want = want;
    this.list = null;
    this.error = null;
    const s = spaces().find((x) => x.id === want?.space);
    cx.spawn(async (cx) => {
      try { this.list = await knownAgents({ on: s?.machine ?? null }); } catch (e) { this.error = String(e?.message ?? e); this.list = []; }
      cx.notify();
    });
  }

  renderNew(_cx) {
    const c = C();
    const s = spaces().find((x) => x.id === this.want?.space);
    const close = () => closeOverlay(props().overlay);
    const body = v_flex().size_full().p(6).text_size(13);
    const rows = [div().px(10).pt(6).pb(6).text_size(12).text_color(c.fg3).truncate().child(s ? `New in ${zoneName(s)}` : "This project has closed")];
    const can = canStartAgent(s);
    // A terminal first, as in Herdr's own + menu; a line; then the agents.
    if (s) {
      const key = boundKey("tab.new");
      const off = can.disabled;
      rows.push(h_flex().id("office-new-terminal").h(36).px(10).gap(10).flex_none().items_center().rounded(8)
        .text_color(off ? A(c.fg3, 0.7) : c.fg)
        .tooltip(off ? can.why : `Open a terminal in a new tab of ${zoneName(s)}: it gets a desk of its own`)
        .when(!off, (e) => e.cursor_pointer().hover((x) => x.bg(c.w(0.05))).active((x) => x.bg(c.w(0.08)))
          .on_click((_e, cx) => this.startTerminal(s, cx)))
        .child(div().size(18).flex().items_center().justify_center().child(ic("square-terminal", 16, off ? A(c.fg3, 0.7) : c.fg2)))
        .child(div().flex_1().truncate().child("Terminal"))
        .when(Boolean(key), (e) => e.child(kbd(c, key).opacity(0.7))));
      rows.push(div().id("office-new-line").h(1).mx(10).my(6).flex_none().bg(c.line));
      rows.push(div().px(10).pt(2).pb(4).text_size(11.5).text_color(c.fg3).child("Start an agent"));
    }
    if (s && this.list == null) rows.push(div().px(10).py(8).text_color(c.fg3).child("Looking for agents…"));
    if (s && this.list && !this.list.length) rows.push(div().px(10).py(8).text_color(c.fg3).child(this.error ? `Couldn't list agents: ${this.error}` : "No agents found. Install Claude Code, Codex or Gemini CLI first."));
    // Installed agents to pick from; the rest only as a count (their names in the tooltip).
    const missing = (this.list ?? []).filter((k) => !k.installed);
    for (const k of s ? (this.list ?? []).filter((x) => x.installed) : []) {
      const off = can.disabled;
      rows.push(h_flex().id(`office-new-${k.key}`).h(36).px(10).gap(10).flex_none().items_center().rounded(8)
        .text_color(off ? A(c.fg3, 0.7) : c.fg)
        .tooltip(can.disabled ? can.why : `Start ${k.name} at this desk`)
        .when(!off, (e) => e.cursor_pointer().hover((x) => x.bg(c.w(0.05))).active((x) => x.bg(c.w(0.08)))
          .on_click(() => {
            reserveSeat({ zone: s.id, program: k.key, seat: this.want?.seat ?? null });
            run("tab.new", { space: s.id, argv: k.run });
            // The agent window opens on its rich view: the agent shows there once it's up.
            run("layout.select", { stack: "workbench", child: "live" });
            openPopup("build", null, { rich: true });
            close();
          }))
        .child(div().size(18).flex().items_center().justify_center().when(off, (e) => e.opacity(0.5)).child(agentGlyph(c, k, 16)))
        .child(div().flex_1().truncate().child(k.name)));
    }
    if (s && this.list?.length && !this.list.some((k) => k.installed)) rows.push(div().px(10).py(8).text_color(c.fg3).child(`No agent is installed on ${s.machine ?? "this computer"} yet.`));
    if (s && missing.length) {
      rows.push(div().id("office-new-missing").mx(10).mt(6).pt(8).border_t(1).border_color(c.lineSoft).text_size(11.5).text_color(c.fg3)
        .tooltip(`Not installed on ${s.machine ?? "this computer"}: ${missing.map((k) => k.name).join(", ")}`)
        .child(`${missing.length} more ${missing.length === 1 ? "agent isn't" : "agents aren't"} installed`));
    }
    return glass(c, body, { radius: 14, shadow: false }).child(v_flex().id("office-new-list").size_full().overflow_y_scroll().children(rows));
  }

  /** A terminal in a new tab of `s`: the agent window opens on it once Herdr has made it (it
   *  also gets a desk of its own in the office). */
  startTerminal(s, cx) {
    const before = new Set(panes().map((p) => p.pane));
    run("tab.new", { space: s.id });
    const close = () => closeOverlay(props().overlay);
    const found = () => {
      const p = panes().find((x) => !before.has(x.pane) && x.terminal);
      if (!p) return false;
      openTerminal({ pane: p.pane, terminal: p.terminal });
      close();
      return true;
    };
    if (found()) return;
    let n = 0;
    const task = cx.timer.every(80, () => {
      if (found()) return task.cancel();
      if (++n > 30) { task.cancel(); close(); } // not there after 2.4 s: its desk shows it when it is
    });
  }

  // ── Rename the person at a desk ─────────────────────────────────────────────────────────────
  initRename(want, cx) {
    this.address = want?.address ?? null;
    this.input = InputState.new({ placeholder: "Name" });
    this.input.set_value(personOf(this.address)?.name ?? "");
    this.input.on("submit", (_e, cx) => this.saveName(cx));
    cx.timer.after(0, () => { try { this.input.focus(); } catch {} });
  }

  saveName(_cx) {
    renamePerson(this.address, this.input.value());
    closeOverlay(props().overlay);
  }

  renderRename(_cx) {
    const c = C();
    const p = personOf(this.address);
    return glass(c, v_flex().size_full().p(14).gap(10), { radius: 14, shadow: false })
      .child(div().text_size(13).font_weight(500).text_color(c.fg).child(`Rename ${p?.name ?? "this developer"}`))
      .child(div().h(34).px(10).flex().items_center().rounded(8).bg(c.raised).border(1).border_color(c.line)
        .child(Input.new(this.input).w_full().text_size(13.5).text_color(c.fg)))
      .child(h_flex().gap(8).justify_end()
        .child(button(c, "office-rename-cancel", "ghost", "Cancel", () => closeOverlay(props().overlay)))
        .child(button(c, "office-rename-save", "primary", "Save", (_e, cx) => this.saveName(cx))));
  }
}
