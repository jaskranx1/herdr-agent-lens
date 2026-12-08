// Workspace mode switcher and the shown agent's status. Figma: shell/Workbench.tsx.

import { div, svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { C, A, F, ic, dot, statusOf, statusChip, segmented, agentGlyph, ago, stop, iconButton } from "./kit.js";
import { TABS, mode, setMode, closeChanges, activeContext, paneAgent, isBuild, rawFor, backToRich, showPanel, railFolded, foldRail, panelOpen, officeShown } from "./ctx.js";
import { syncSummary } from "./gitsync.js";
import { shared } from "herdr";

export function modebar(view) {
  const c = C();
  const now = mode();
  const ctx = activeContext();
  // The agent in the shown terminal: none for a shell (even beside an agent in its tab).
  const a = paneAgent(ctx);
  const tab = ctx.tab;
  const st = statusOf(c, a?.status);
  const since = tab?.working_since ?? null;
  const hasChanges = Boolean(view.changeCount);

  // A segmented switcher (a track, the chosen mode lifted off it): Terminal, and with an agent
  // in it Understand and Activity (a shell has only Terminal); Changes only while it's open
  // (from a changed file in the Git panel), with its own ✕ back to where it came from.
  const tabs = TABS.filter((m) => a || m.id === "build").map((m) => ({
    id: m.id,
    label: m.label,
    tooltip: m.id === "build" ? (a ? "Terminal: the agent's live session" : "Terminal: this tab's shell") : m.id === "understand" ? "Understand: this agent's changes, file by file" : "Activity: what the agent did",
    // Changes nobody has explained yet: a small accent dot on Understand.
    extra: m.id === "understand" && hasChanges && !(m.id === now) ? div().size(6).rounded_full().bg(c.pink) : null,
  }));
  // The Editor, while files are open in it: a dot while any has unsaved changes.
  const ed = shared("lens.editor");
  if (ed?.count) {
    const dirty = ed.dirty ?? [];
    tabs.push({
      id: "editor",
      label: "Editor",
      tooltip: dirty.length ? `Editor: unsaved changes in ${dirty.join(", ")}` : `Editor: ${ed.count} file${ed.count === 1 ? "" : "s"} open`,
      extra: dirty.length ? div().size(7).flex_none().rounded_full().bg(now === "editor" ? c.primaryFg : c.primary) : null, // on the chosen (primary) segment: its foreground
    });
  }
  if (now === "review") {
    tabs.push({
      id: "review",
      label: "Changes",
      tooltip: "Changes: the file you clicked in the Git panel (click another file there to switch)",
      extra: div().id("lens-changes-close").size(18).flex_none().rounded(5).flex().items_center().justify_center().cursor_pointer()
        .hover((x) => x.bg(c.w(0.08))).tooltip(`Close Changes${officeShown() ? " (Esc)" : ""}`)
        .on_mouse_down("left", stop)
        .on_click((_e, cx) => { cx.stop_propagation(); closeChanges(); })
        .child(ic("x", 12, c.primaryFg)), // Changes is the chosen mode whenever it shows: on the primary fill
    });
  }
  const chosen = isBuild(now) ? "build" : now;
  const switcher = segmented(c, "lens-modes", tabs, chosen, (id) => { if (id !== "review") setMode(id); }, { fill: false, track: true });

  // The agent's real terminal is shown (a picker, or you asked for it): the way back.
  const raw = a && now === "build" && rawFor(a.address);
  const back = h_flex().id("lens-rich-back").h(30).px(12).gap(6).items_center().rounded(10).flex_none().text_size(12.5).font_weight(500)
    .border(1).border_color(c.line).bg(c.raised).text_color(c.fg).cursor_pointer().hover((s) => s.border_color(c.w(0.14))).active((s) => s.bg(c.w(0.03)))
    .tooltip("Back to the rich view of this agent").on_mouse_down("left", stop).on_click(() => backToRich(a.address))
    .child(ic("message-square-text", 14, c.fg3)).child("Rich view");
  // In the agent window: the page's title (the chosen mode) and the branch on the left, the
  // switcher on the right (the way back to the rich view just before it). The window's head
  // (sheet.js) above names the agent and its state.
  if (view.popup) {
    return h_flex().size_full().pl(16).pr(16).gap(16).items_center()
      .child(h_flex().flex_1().min_w(0).gap(10).items_center()
        .child(div().id("lens-mode-title").flex_none().whitespace_nowrap().text_size(14).font_weight(500).text_color(c.fg)
          .child(tabs.find((t) => t.id === chosen)?.label ?? "Terminal"))
        .when(Boolean(ctx.branch), (e) => e.child(branchChip(c, ctx.branch))))
      .when(Boolean(raw), (e) => e.child(back))
      .child(div().flex_none().child(switcher));
  }

  // In the office the agent window's head (sheet.js) names the agent and its state: here only the
  // branch and the rail's toggle.
  const office = officeShown();
  const status = a
    ? h_flex().ml_auto().min_w(0).gap(12).items_center().text_size(12)
      .when(Boolean(raw), (e) => e.child(back))
      .when(!office, (e) => e
        .child(h_flex().gap(8).items_center().font_weight(500).text_color(c.fg2)
          .child(agentGlyph(c, a.program, 14, c.fg3))
          .child(div().whitespace_nowrap().child(a.program?.name ?? "Agent")))
        .child(h_flex().gap(8).items_center()
          .child(statusChip(c, st))
          .when(a.status === "working" && Boolean(since), (x) => x.child(div().font_family(F.mono).text_size(11.5).text_color(c.fg3).child(ago(Date.now() - since))))))
      .when(Boolean(ctx.branch), (e) => e
        .when(!office, (x) => x.child(div().h(14).w(1).bg(c.line)))
        .child(branchChip(c, ctx.branch)))
      // The agent rail folded away (rail.js): the way back, unless the panel shows the same card.
      .when(isBuild(now) && railFolded() && !panelOpen() && !view.popup, (e) => e
        .child(iconButton(c, "lens-rail-show", "panel-right", () => foldRail(false), { label: "Show the agent beside the conversation", size: 28, iconSize: 15 })))
    : h_flex().ml_auto().gap(8).items_center().text_size(12).text_color(c.fg3)
      .child(ic("square-terminal", 13, c.fg3))
      .child(ctx.pane?.program?.name ? `${ctx.pane.program.name} · no agent in this tab` : "No agent in this tab")
      .when(Boolean(ctx.branch), (e) => e.child(div().h(14).w(1).bg(c.line)).child(branchChip(c, ctx.branch)));

  // The top of the rounded workbench panel: its own corners follow the panel's (16 less the border).
  // In the office the agent window's head sits above it (the window's title bar, with the ✕). In
  // the window it has no fill and no line under it: the window is one color, the body's (ctx.js
  // popLayout), and the switcher's track marks the row.
  return h_flex().size_full().relative().pl(view.popup ? 16 : 20).pr(view.popup ? 16 : 20).gap(16).items_center()
    .when(!view.popup, (e) => e.bg(c.side).border_b(1).border_color(c.lineSoft)).when(!office, (e) => e.rounded_t(15))
    .child(switcher)
    .child(status);
}

/** The branch and whether it's pushed (↑ to push, ↓ to pull, ✓ pushed). Opens the Git panel.
 *  Also in the agent window's head when it shows a plain terminal (no mode bar then). */
export function branchChip(c, branch) {
  const s = syncSummary();
  const mine = s && s.branch === branch ? s : null;
  const tip = !mine ? "Open the Git panel" : !mine.remotes ? "No remote: not connected to GitHub"
    : !mine.upstream ? "This branch isn't on GitHub yet" : mine.ahead || mine.behind
      ? `${mine.ahead ? `${mine.ahead} not pushed` : ""}${mine.ahead && mine.behind ? " · " : ""}${mine.behind ? `${mine.behind} to pull` : ""}` : `Everything is pushed to ${mine.upstream}`;
  return h_flex().id("lens-branch-chip").min_w(0).h(24).px(6).gap(6).items_center().rounded(6).cursor_pointer()
    .font_family(F.mono).text_size(11.5).text_color(c.fg3).hover((x) => x.bg(c.w(0.05)).text_color(c.fg2))
    .tooltip(tip).on_mouse_down("left", stop).on_click(() => showPanel("changes"))
    .child(ic("git-branch", 12, c.fg3))
    .child(div().min_w(0).truncate().child(branch))
    .when(Boolean(mine?.ahead), (e) => e.child(div().flex_none().text_color(c.secondary).child(`↑${mine.ahead}`)))
    .when(Boolean(mine?.behind), (e) => e.child(div().flex_none().text_color(c.warning).child(`↓${mine.behind}`)))
    .when(Boolean(mine && mine.upstream && !mine.ahead && !mine.behind), (e) => e.child(ic("cloud-check", 12, c.success)))
    .when(Boolean(mine && mine.remotes && !mine.upstream), (e) => e.child(ic("cloud-upload", 12, c.fg3)));
}
