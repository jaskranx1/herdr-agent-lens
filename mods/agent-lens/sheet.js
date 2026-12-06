// The agent sheet's header, beside the office (layout node `sheet-head`, shown only in the office
// view). Who the agent is: the developer's portrait and name. How it's doing: the same face and
// words as at their desk (office.js faceOf). Where: the project, its machine and the agent. Then
// the desk menu's actions as buttons, and ✕ (Esc) back to the whole office.

import { div, image } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { checking, shared } from "herdr";
import { C, A, ROOT, ic, dot, agentGlyph, stop, iconButton } from "./kit.js";
import { activeContext, officeShown, closeSheet } from "./ctx.js";
import { personOf } from "./store.js";
import { MARK } from "./projects.js";
import { TONES, faceOf, noteStatuses, zoneOf, zoneName, stopAgent, restartAgent, renameAgent, closeAgent } from "./office.js";
import { canStop, canRestart } from "./visibility.js";
import { isClaude } from "./agentlog.js";

/** An action button that can be off: dimmed, its tooltip saying why. */
function action(c, id, icon, label, why, off, onClick) {
  return iconButton(c, id, icon, off ? (_e, cx) => cx.stop_propagation() : onClick, { label: off ? why : label, size: 30, iconSize: 15 })
    .when(off, (e) => e.opacity(0.4).cursor_default());
}

export class SheetHead {
  init(_p, _cx) {}

  render(_cx) {
    const c = C();
    if (!checking() && !officeShown()) return div().size_full();
    const ctx = activeContext();
    const a = ctx.agent;
    const close = iconButton(c, "sheet-close", "x", () => closeSheet(), { label: "Close (Esc): back to the whole office", size: 30, iconSize: 16 });
    const shell = (kids) => h_flex().id("sheet-head").size_full().pl(14).pr(10).gap(12).items_center()
      .bg(c.side).rounded_t(15).border_b(1).border_color(c.lineSoft).children(kids);
    if (!a) {
      return shell([
        div().size(40).flex_none().rounded(10).bg(c.w(0.04)).flex().items_center().justify_center().child(ic("square-terminal", 18, c.fg3)),
        div().flex_1().min_w(0).truncate().text_size(13).text_color(c.fg3)
          .child(ctx.pane?.program?.name ? `${ctx.pane.program.name} · no agent in this tab` : "No agent in this tab"),
        close,
      ]);
    }
    shared("lens.moods"); // redraw when the office reads new faces
    noteStatuses([a]);
    const f = faceOf(a);
    const p = personOf(a.address);
    const zone = zoneOf(a);
    const color = (shared("space.colors") ?? {})[zone?.id];
    const fill = color ? (color.startsWith("#") ? color : MARK[color] ?? c.fg3) : c.fg3;
    const tone = TONES(c)[f.tone] ?? c.fg3;
    const name = p?.name ?? a.program?.name ?? "Agent";

    // The person, head and shoulders (office/portrait-*.png: 18×16 art pixels at 2 px each).
    const face = div().id("sheet-portrait").size(40).flex_none().rounded(10).overflow_hidden().bg(c.w(0.05))
      .flex().items_end().justify_center()
      .tooltip(`${name}: ${f.label}. ${f.detail}`)
      .child(p ? image(`${ROOT}/office/portrait-${p.look}-${f.face}.png`).w(36).h(32).flex_none() : agentGlyph(c, a.program, 20));

    const who = v_flex().flex_1().min_w(0).gap(3)
      .child(h_flex().min_w(0).gap(10).items_center()
        .child(div().flex_none().max_w(160).truncate().text_size(14).font_weight(600).text_color(c.fg).child(name))
        .child(h_flex().id("sheet-status").min_w(0).gap(6).items_center().text_size(12.5).text_color(tone)
          .tooltip(f.detail)
          .child(dot(tone))
          .child(div().truncate().child(f.label))))
      .child(h_flex().min_w(0).gap(6).items_center().text_size(12).text_color(c.fg3)
        .child(div().size(8).flex_none().rounded(2).bg(fill))
        .child(div().flex_none().max_w(140).truncate().child(zoneName(zone) || "No project"))
        .when(Boolean(zone?.machine), (e) => e.child(div().flex_none().text_color(A(c.fg3, 0.6)).child("·")).child(h_flex().flex_none().gap(4).items_center().child(ic("server", 11, c.fg3)).child(zone.machine)))
        .child(div().flex_none().text_color(A(c.fg3, 0.6)).child("·"))
        .child(h_flex().min_w(0).gap(5).items_center().child(agentGlyph(c, a.program, 12, c.fg3)).child(div().truncate().child(a.program?.name ?? "Agent"))));

    // The desk menu's actions (office.js), each with its rule and reason (visibility.js).
    const st = canStop(a);
    const rs = canRestart(a, { on: zone?.machine ?? null });
    const actions = h_flex().flex_none().gap(2).items_center()
      .child(action(c, "sheet-stop", "stop", "Stop: interrupts it, like Esc in its terminal", st.why, !st.show, (_e, cx) => stopAgent(a, cx)))
      .child(action(c, "sheet-restart", "rotate-ccw",
        isClaude(a) ? "Restart: Claude Code starts again here and picks its conversation up" : "Restart: starts it again here, fresh",
        rs.why, !rs.show || rs.disabled, (_e, cx) => cx.spawn(async () => restartAgent(a))))
      .child(action(c, "sheet-rename", "pencil", `Rename ${name} (F2 in the office)`, null, false, () => renameAgent(a)))
      .child(action(c, "sheet-close-agent", "power", `Close ${name}: closes the agent's tab (Herdr asks first if it's busy)`, null, false, () => closeAgent(a)))
      .child(div().w(1).h(18).mx(6).bg(c.line));

    return shell([face, who, actions, close]);
  }
}
