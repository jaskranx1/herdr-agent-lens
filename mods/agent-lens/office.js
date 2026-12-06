// Agent Lens office: a top-down pixel office in place of the sidebar and the main view. Each
// project is a team zone (its desks, and a sign with its name and status dot); each agent is a
// developer at a desk: a name of their own (store.js), the agent's logo on the back of the
// monitor and a face that says how it's doing (mood.js expressionOf). Free desks start agents.
// Clicking a developer opens the agent sheet beside the office (Build, Understand, Activity).
//
// The art is original, drawn pixel by pixel by extras/office-art.py (office/*.png, shown at 3 px
// per art pixel). Motion: none in Lite mode; otherwise one short move when a face changes, never
// a loop.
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
import { setView, closeSheet, setMode, mode, isBuild } from "./ctx.js";
import { canStop, canRestart, canStartAgent, sheetOpen, officeKeys } from "./visibility.js";

const PX = 3; // logical pixels per art pixel
const SPRITE_W = 32 * PX;
const SPRITE_H = 30 * PX;
const CELL_W = 116;
const CELL_H = 156;
const GAP = 8;
const PAD = 14;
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

// What the faces go by besides an agent's status, shared by the office and the agent sheet's
// header (sheet.js): module scope is shared by every Agent Lens view.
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

/** Agents by project, placed by their tab (the same ids as spaces()). */
function zonesNow() {
  const sp = spaces();
  const ag = agents();
  const zoneOfTab = {};
  for (const s of sp) for (const t of s.tabs ?? []) zoneOfTab[t.id] = s.id;
  const lists = new Map(sp.map((s) => [s.id, []]));
  for (const a of ag) lists.get(zoneOfTab[a.tab] ?? a.space)?.push(a);
  return { sp, ag, lists };
}

export const zoneOf = (a) => {
  const sp = spaces();
  return sp.find((s) => (s.tabs ?? []).some((t) => t.id === a.tab)) ?? sp.find((s) => s.id === a.space) ?? null;
};
const tabOf = (a) => spaces().flatMap((s) => s.tabs ?? []).find((t) => t.id === a.tab) ?? null;
export const zoneName = (s) => (s?.name === "~" ? "Home" : s?.name ?? "");

// ── Actions (the desk menu, the keyboard and the agent sheet share them) ─────────────────────

/** Shows the agent: its tab comes forward and the sheet beside the office opens on it. */
export function openAgent(a) {
  run("pane.focus", { pane: a.pane });
  if (!sheetOpen()) run("layout.show", { id: "workbench-col" });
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
    this.sel = null;        // the keyboard's desk: "a:<address>" or "f:<zone>:<seat>"
    this.order = [];        // desks in reading order, from the last draw
    this.prev = null;       // address -> face at the last draw (null before the first)
    this.anim = {};         // address -> { kind, i }
    this.ticking = false;
    this.focusAsk = shared("lens.officeFocus") ?? 0;
    this.loading = false;
    if (checking()) return;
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
      if (changed) { cx.notify(); setShared("lens.moods", Date.now()); } // the sheet's header too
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
  colsFor(n) {
    const inner = (this.width || 900) - 32;
    const most = Math.max(1, Math.floor((inner - 2 * PAD + GAP) / (CELL_W + GAP)));
    return Math.max(1, Math.min(n, most, 4));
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
      // The agent's logo on the back of the monitor (art x 12..19, y 14..18).
      .child(div().absolute().left(40).top(42).size(15).flex().items_center().justify_center().child(agentGlyph(c, a.program, 14)))
      .when(Boolean(bubble), (e) => e.child(image(sprite(bubble)).absolute().left(60).top(-14 + (m.by ?? 0))
        .w(bubble === "zzz" ? 36 : 39).h(33).when(m.bo != null, (x) => x.opacity(m.bo))));
    const tip = `${p.name} · ${a.program?.name ?? "Agent"} in ${zoneName(zone)}\n${f.label}: ${f.detail}\nClick to open · right-click for more`;
    return v_flex().id(`desk-${a.address}`).w(CELL_W).h(CELL_H).flex_none().items_center().pt(14).rounded(12)
      .border(1).border_color(selected ? A(c.secondary, 0.75) : A(c.bg, 0))
      .when(isOpen, (e) => e.bg(c.selected))
      .when(!isOpen, (e) => e.hover((s) => s.bg(c.w(0.035))).active((s) => s.bg(c.w(0.06))))
      .cursor_pointer()
      .tooltip(tip)
      .on_click((_e, cx) => { this.sel = key; this.open(a, cx); })
      .on_mouse_down("right", (_e, cx) => { cx.stop_propagation(); this.sel = key; agentMenu(a); cx.notify(); })
      .child(box)
      .child(h_flex().mt(7).max_w(CELL_W - 8).gap(4).items_baseline().justify_center()
        .child(div().flex_none().max_w(64).truncate().text_size(12.5).font_weight(500).text_color(c.fg).child(p.name))
        .child(div().flex_none().text_size(11.5).text_color(A(c.fg3, 0.6)).child("·"))
        .child(div().min_w(0).truncate().text_size(11.5).text_color(c.fg3).child(zoneName(zone))))
      .child(h_flex().mt(3).max_w(CELL_W - 8).gap(5).items_center()
        .child(dot(tone))
        .child(div().truncate().text_size(11.5).text_color(tone).child(f.label)));
  }

  freeDesk(c, zone, seat, o) {
    const key = `f:${zone.id}:${seat}`;
    const selected = this.sel === key;
    const can = canStartAgent(zone);
    return v_flex().id(`free-${zone.id}-${seat}`).w(CELL_W).h(CELL_H).flex_none().items_center().pt(14).rounded(12)
      .border(1).border_color(selected ? A(c.secondary, 0.75) : A(c.bg, 0))
      .tooltip(can.disabled ? can.why : `Start an agent at this desk in ${zoneName(zone)}`)
      .when(!can.disabled, (e) => e.cursor_pointer().hover((s) => s.bg(c.w(0.035))).active((s) => s.bg(c.w(0.06)))
        .on_click((_e, cx) => { this.sel = key; newAgentIn(zone, seat); cx.notify(); }))
      .child(div().relative().w(SPRITE_W).h(SPRITE_H).flex_none()
        .child(image(sprite(`chair-${o.chair}`)).absolute().left(0).top(0).w(SPRITE_W).h(SPRITE_H))
        .child(image(sprite(`desk-${o.desk}`)).absolute().left(0).top(0).w(SPRITE_W).h(SPRITE_H))
        .when(!can.disabled, (e) => e.child(div().absolute().left(34).top(9).size(28).rounded_full().flex().items_center().justify_center()
          .bg(selected ? c.solid : A(c.bg, 0.8)).border(1).border_color(selected ? c.solid : c.w(0.16))
          .text_color(selected ? c.solidFg : c.fg2)
          .child(ic("plus", 15)))))
      .child(div().mt(7).text_size(12).text_color(c.fg3).child("Free desk"))
      .child(div().mt(3).text_size(11.5).text_color(A(c.fg3, 0.7)).child(can.disabled ? "Machine away" : "Start an agent"));
  }

  decor(i) {
    const [name, w, h] = [["plant", 16, 24], ["cooler", 12, 26], ["shelf", 22, 26]][i % 3];
    return v_flex().w(CELL_W).h(CELL_H).flex_none().items_center().pt(14)
      .child(div().h(SPRITE_H).flex().items_end().child(image(sprite(name)).w(w * PX).h(h * PX)));
  }

  zone(c, s, zi, list, seated, faces, colors, o) {
    const people = list.map((a) => ({ a, p: seated[a.address] })).filter((x) => x.p);
    const top = people.reduce((m, x) => Math.max(m, x.p.seat), -1);
    const total = people.length ? top + 2 : 1; // always one free desk
    const bySeat = new Map(people.map((x) => [x.p.seat, x]));
    const cols = this.colsFor(total + 1);
    const color = colors[s.id];
    const chair = MARK[color] ? color : "plain";
    const cells = [];
    for (let seat = 0; seat < total; seat++) {
      const x = bySeat.get(seat);
      const desk = (seat + zi) % 4;
      cells.push(x ? this.person(c, x.a, x.p, faces[x.a.address], s, { ...o, chair, desk }) : this.freeDesk(c, s, seat, { chair, desk }));
      this.order.push({ key: x ? `a:${x.a.address}` : `f:${s.id}:${seat}`, zone: zi, i: seat, cols, a: x?.a ?? null, s, seat });
    }
    if (total % cols !== 0) cells.push(this.decor(zi));
    const width = cols * CELL_W + (cols - 1) * GAP + 2 * PAD + 2; // + the 1px border each side
    const st = s.status ? statusOf(c, s.status) : null;
    const can = canStartAgent(s);
    const fill = color ? (color.startsWith("#") ? color : MARK[color] ?? c.fg3) : c.fg3;
    const counts = people.length === 0 ? "No agents yet" : `${people.length} agent${people.length === 1 ? "" : "s"}`;
    const sign = h_flex().id(`zone-sign-${s.id}`).h(48).flex_none().pl(PAD + 2).pr(8).gap(8).items_center()
      .on_mouse_down("right", (_e, cx) => { cx.stop_propagation(); openOverlay({ mod: "menu", kind: "popup", width: 200, height: 260, props: { tab: "space", target: { id: s.id } } }); })
      .child(div().size(10).flex_none().rounded(3).bg(fill))
      .child(div().id(`zone-name-${s.id}`).min_w(0).truncate().text_size(13.5).font_weight(500).text_color(s.active ? c.fg : c.fg2)
        .cursor_pointer().hover((x) => x.text_color(c.fg))
        .tooltip(s.active ? `${zoneName(s)} is the project shown now (right-click for its menu)` : `Show ${zoneName(s)}'s tabs (right-click for its menu)`)
        .on_click(() => run("space.select", { id: s.id }))
        .child(zoneName(s)))
      .when(Boolean(s.machine), (e) => e.child(h_flex().flex_none().gap(4).items_center().text_size(11.5).text_color(c.fg3).child(ic("server", 12, c.fg3)).child(s.machine)))
      .when(Boolean(s.branch), (e) => e.child(h_flex().min_w(0).gap(4).items_center().font_family(F.mono).text_size(11).text_color(c.fg3)
        .child(ic("git-branch", 12, c.fg3)).child(div().min_w(0).truncate().child(s.branch))))
      .child(div().flex_1())
      .child(h_flex().id(`zone-status-${s.id}`).flex_none().gap(6).items_center().text_size(11.5).text_color(c.fg3)
        .tooltip(st ? `Most urgent here: ${st.label}` : "No agent has reported a state here")
        .child(dot(st?.color ?? A(c.fg3, 0.5), false, 7)).child(counts))
      .child(iconButton(c, `zone-add-${s.id}`, "plus", can.disabled ? () => {} : () => newAgentIn(s), { label: can.disabled ? can.why : `New agent in ${zoneName(s)}`, size: 28, iconSize: 15 })
        .when(can.disabled, (e) => e.opacity(0.4)));
    // Each team's room sits a step above the office floor (raised, not sunk in).
    return v_flex().id(`zone-${s.id}`).w(width).flex_none().rounded(16).bg(A(c.raised, 0.55))
      .border(1).border_color(s.active ? A(c.secondary, 0.3) : c.lineSoft)
      .child(sign)
      .child(h_flex().flex_wrap().gap(GAP).px(PAD).pb(PAD).children(cells));
  }

  // The sheet opens on the agent; the keyboard stays in the office (Esc closes the sheet, Enter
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
    // The sheet is open: Enter gives the keyboard to its agent (the Terminal tab, its text box or
    // its keys), so you can answer it without reaching for the mouse.
    if (k === "enter" && sheetOpen()) {
      cx.stop_propagation();
      if (!isBuild(mode())) setMode("build");
      setShared("lens.focusAgent", Date.now());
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
      else if (!canStartAgent(cur.s).disabled) newAgentIn(cur.s, cur.seat);
      return;
    }
    if (k === "f2" && cur.a) { cx.stop_propagation(); renameAgent(cur.a); return; }
    if ((k === "shift-f10" || k === "menu") && cur.a) { cx.stop_propagation(); agentMenu(cur.a); }
  }

  head(c, all, faces) {
    const needs = all.filter((a) => faces[a.address]?.tone === "warning" && a.status === "blocked").length;
    const working = all.filter((a) => a.status === "working").length;
    const parts = [div().child(`${all.length} agent${all.length === 1 ? "" : "s"}`)];
    if (needs) parts.push(div().text_color(c.warning).child(`${needs} need${needs === 1 ? "s" : ""} you`));
    if (working) parts.push(div().child(`${working} working`));
    return h_flex().h(52).flex_none().pl(18).pr(10).gap(10).items_center().border_b(1).border_color(c.lineSoft)
      .child(art("brandmark").size(22).flex_none())
      .child(div().flex_none().text_size(15).font_weight(600).text_color(c.fg).child("Office"))
      .child(h_flex().min_w(0).overflow_hidden().gap(6).text_size(12.5).text_color(c.fg3)
        .children(parts.flatMap((x, i) => (i ? [div().text_color(A(c.fg3, 0.5)).child("·"), x] : [x]))))
      .child(div().flex_1())
      .child((this.width && this.width < 520
        ? iconButton(c, "office-new-project", "folder-plus", () => run("space.new"), { label: "New project: open a folder, it gets its own zone", size: 30, iconSize: 15 })
        : button(c, "office-new-project", "ghost", [ic("folder-plus", 14), "New project"], () => run("space.new")).tooltip("Open a folder as a new project: it gets its own zone")));
  }

  bar(c) {
    const settingsKey = boundKey("app.settings");
    // A narrow office (the sheet open beside it) drops the "Machines" word and Lite mode's words
    // (both stay in tooltips); narrower still, machine chips show only their icon and dot.
    const w = this.width || 900;
    const ms = machines();
    const compact = w < 640;
    const named = ms.reduce((n, m) => n + 52 + 7 * (m.name ?? "This computer").length, 0);
    const iconsOnly = compact && named > w - 240;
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
    return h_flex().id("office-bar").h(48).flex_none().px(10).gap(4).items_center().border_t(1).border_color(c.lineSoft)
      .when(!compact, (e) => e.child(div().flex_none().pl(6).pr(4).text_size(12).text_color(c.fg3).child("Machines")))
      .child(h_flex().min_w(0).gap(2).items_center().overflow_hidden().children(ms.map(chip)))
      .child(iconButton(c, "office-add-machine", "plus", () => run("mod.open", { name: "machine-add" }), { label: "Add machine", size: 28, iconSize: 14 }))
      .child(div().flex_1())
      .child(liteSwitch(c, "office-lite", { compact }))
      .child(iconButton(c, "office-settings", "settings", () => run("app.settings"), { label: `Settings${settingsKey ? ` (${settingsKey})` : ""}`, size: 30, iconSize: 15 }))
      .child(iconButton(c, "office-classic", "panel-left", () => setView("classic"), { label: "Classic view: the sidebar with projects and agents, no office", size: 30, iconSize: 15 }));
  }

  render(cx) {
    if (this.kind === "menu") return this.renderMenu(cx);
    if (this.kind === "new") return this.renderNew(cx);
    if (this.kind === "rename") return this.renderRename(cx);
    const c = C();
    if (!checking() && !this.shown()) return div().size_full();
    // Closing the sheet from its ✕ hands the keyboard back to the office.
    const ask = shared("lens.officeFocus") ?? 0;
    if (ask !== this.focusAsk) {
      this.focusAsk = ask;
      cx.timer.after(0, () => { try { this.focus?.focus(); } catch {} });
    }
    const { sp, ag, lists } = zonesNow();
    const seated = seatPeople(sp.map((s) => ({ zone: s.id, list: lists.get(s.id) ?? [] })));
    const colors = assignSpaceColors(sp);
    const now = Date.now();
    noteStatuses(ag, now);
    const faces = {};
    for (const a of ag) faces[a.address] = faceOf(a, now);
    this.moves(faces, cx);
    const open = sheetOpen();
    const focusedAgent = ag.find((a) => a.focused)?.address ?? null;
    this.order = [];
    const zones = sp.map((s, zi) => this.zone(c, s, zi, lists.get(s.id) ?? [], seated, faces, colors, { open, shown: focusedAgent }));
    // agent.next / agent.prev / agent.select (keys.json) go in the office's order.
    const order = this.order.filter((x) => x.a).map((x) => x.a.address);
    if (!checking() && order.join() !== this.agentOrder) { this.agentOrder = order.join(); setAgentOrder(order); }
    if (this.sel && !this.order.some((x) => x.key === this.sel)) this.sel = null;
    return v_flex().id("office").size_full().min_h(0).bg(c.side).rounded(15)
      .when(Boolean(this.focus), (e) => e.track_focus(this.focus))
      .on_key_down((e, cx) => this.key(e, cx))
      .on_mouse_down("left", () => { try { this.focus?.focus(); } catch {} })
      .child(this.head(c, ag, faces))
      .child(h_flex().id("office-floor").flex_1().min_h(0).flex_wrap().content_start().items_start().gap(12).p(16)
        .overflow_y_scrollbar().track_scroll(this.scroll)
        .on_size_change((size, cx) => {
          const w = size.width / (settings()?.zoom || 1);
          if (Math.abs(w - this.width) >= 1) { this.width = w; cx.notify(); }
        })
        .children(zones)
        .when(sp.length === 0, (e) => e.child(div().p(24).text_size(13).text_color(c.fg3).child("No projects yet. Open a folder with New project."))))
      .child(this.bar(c));
  }

  // ── The desk menu (right-click, the menu key, or the sheet's "…") ────────────────────────────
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

  // ── A new agent at a desk: the agents Herdr knows on that project's machine ────────────────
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
    const rows = [div().px(10).pt(6).pb(6).text_size(12).text_color(c.fg3).truncate().child(s ? `New agent in ${zoneName(s)}` : "This project has closed")];
    if (s && this.list == null) rows.push(div().px(10).py(8).text_color(c.fg3).child("Looking for agents…"));
    if (s && this.list && !this.list.length) rows.push(div().px(10).py(8).text_color(c.fg3).child(this.error ? `Couldn't list agents: ${this.error}` : "No agents found. Install Claude Code, Codex or Gemini CLI first."));
    const can = canStartAgent(s);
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
            run("layout.show", { id: "workbench-col" });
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
