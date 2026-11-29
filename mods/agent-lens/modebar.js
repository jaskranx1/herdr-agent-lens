// Workspace mode switcher and the shown agent's status. Figma: shell/Workbench.tsx.

import { div, svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { C, A, F, ic, dot, statusOf, agentGlyph, ago, stop } from "./kit.js";
import { MODES, mode, setMode, activeContext, isBuild, rawFor, backToRich, showPanel } from "./ctx.js";
import { syncSummary } from "./gitsync.js";

export function modebar(view) {
  const c = C();
  const now = mode();
  const ctx = activeContext();
  const a = ctx.agent;
  const tab = ctx.tab;
  const st = statusOf(c, a?.status);
  const since = tab?.working_since ?? null;
  const hasChanges = Boolean(view.changeCount);

  const switcher = h_flex().id("lens-modes").h(36).p(3).gap(2).items_center().rounded(10).border(1).border_color(c.lineSoft).bg(c.w(0.02))
    .children(MODES.map((m) => {
      const on = m.id === now || (m.id === "build" && isBuild(now));
      const warm = m.id === "understand";
      const iconColor = warm ? c.champagne : on ? c.pink : c.fg3;
      return h_flex().id(`lens-mode-${m.id}`).relative().h(28).px(12).gap(8).items_center().rounded(7)
        .text_size(12.5).font_weight(600).cursor_pointer()
        .when(on, (e) => e.bg(c.float).border(1).border_color(warm ? A(c.champagne, 0.22) : c.w(0.06)).text_color(c.fg))
        .when(!on, (e) => e.text_color(c.fg3).hover((s) => s.text_color(c.fg2)))
        .on_mouse_down("left", stop)
        .on_click(() => setMode(m.id))
        .tooltip(m.id === "build" ? "Build: the agent's live terminal" : m.id === "understand" ? "Understand: explain the current changes" : m.id === "review" ? "Changes: review the uncommitted diff" : "Activity: what the agent did")
        .child(ic(m.icon, 14, iconColor).when(warm && !on, (e) => e.opacity(0.7)))
        .child(m.label)
        .when(warm && !on && hasChanges, (e) => e.child(div().absolute().right(6).top(6).size(6).rounded_full().bg(c.coral)));
    }));

  // The agent's real terminal is shown (a picker, or you asked for it): the way back.
  const raw = a && now === "build" && rawFor(a.address);
  const back = h_flex().id("lens-rich-back").h(28).px(10).gap(6).items_center().rounded(7).flex_none().text_size(12).font_weight(600)
    .border(1).border_color(A(c.pink, 0.3)).bg(A(c.pink, 0.08)).text_color(c.pink).cursor_pointer().hover((s) => s.bg(A(c.pink, 0.14)))
    .tooltip("Back to the rich view of this agent").on_mouse_down("left", stop).on_click(() => backToRich(a.address))
    .child(ic("sparkles", 13)).child("Rich view");
  const status = a
    ? h_flex().ml_auto().min_w(0).gap(12).items_center().text_size(12)
      .when(Boolean(raw), (e) => e.child(back))
      .child(h_flex().gap(8).items_center().font_weight(600).text_color(c.fg2)
        .child(agentGlyph(c, a.program, 13, c.fg3))
        .child(div().whitespace_nowrap().child(a.program?.name ?? "Agent")))
      .child(h_flex().gap(6).items_center()
        .child(dot(st.color, st.pulse))
        .child(div().text_color(st.color).whitespace_nowrap().child(st.label))
        .when(a.status === "working" && Boolean(since), (e) => e.child(div().font_family(F.mono).text_size(11).text_color(c.fg3).child(ago(Date.now() - since)))))
      .when(Boolean(ctx.branch), (e) => e
        .child(div().h(14).w(1).bg(c.line))
        .child(branchChip(c, ctx.branch)))
    : h_flex().ml_auto().gap(8).items_center().text_size(12).text_color(c.fg3)
      .child(ic("square-terminal", 13, c.fg3))
      .child(ctx.pane?.program?.name ? `${ctx.pane.program.name} · no agent in this tab` : "No agent in this tab")
      .when(Boolean(ctx.branch), (e) => e.child(div().h(14).w(1).bg(c.line)).child(branchChip(c, ctx.branch)));

  return h_flex().size_full().relative().px(16).gap(16).items_center()
    .bg(isBuild(now) ? c.term : c.bg).border_b(1).border_color(c.lineSoft)
    .child(switcher)
    .child(status);
}

/** The branch and whether it's pushed (↑ to push, ↓ to pull, ✓ pushed). Opens the Git panel. */
function branchChip(c, branch) {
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
    .when(Boolean(mine?.ahead), (e) => e.child(div().flex_none().text_color(c.pink).child(`↑${mine.ahead}`)))
    .when(Boolean(mine?.behind), (e) => e.child(div().flex_none().text_color(c.warning).child(`↓${mine.behind}`)))
    .when(Boolean(mine && mine.upstream && !mine.ahead && !mine.behind), (e) => e.child(ic("cloud-check", 12, c.success)))
    .when(Boolean(mine && mine.remotes && !mine.upstream), (e) => e.child(ic("cloud-upload", 12, c.fg3)));
}
