// The agent window's head, over the office (ctx.js openPopup: its title bar, the window is dragged
// by it). Who the agent is: the developer's portrait (on a backdrop in the project's color) and
// name. How it's doing: the same face and words as at their desk (office.js faceOf), as a dot on
// the portrait's corner and a pill. Where: "project • program" (and its machine) in quiet text. Then the desk menu's
// actions as buttons, and ✕ (Esc in the office) back to the whole office.

import { div, image } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { checking, shared, closeOverlay } from "herdr";
import { C, A, ROOT, ic, dot, agentGlyph, stop, iconButton } from "./kit.js";
import { activeContext, paneAgent, officeShown, closeSheet, notePopup, popupGone, popupJustClosed, popupOpen, noteScrim } from "./ctx.js";
import { personOf } from "./store.js";
import { MARK } from "./projects.js";
import { TONES, faceOf, noteStatuses, zoneOf, zoneName, stopAgent, restartAgent, renameAgent, closeAgent } from "./office.js";
import { canStop, canRestart } from "./visibility.js";
import { isClaude } from "./agentlog.js";
import { branchChip } from "./modebar.js";

/** The portrait's backdrop for a project with no color of its own (Home): the office's lavender. */
const PORTRAIT_BACK = "#b49cff";

/** An action button that can be off: dimmed, its tooltip saying why. */
function action(c, id, icon, label, why, off, onClick) {
  return iconButton(c, id, icon, off ? (_e, cx) => cx.stop_propagation() : onClick, { label: off ? why : label, size: 30, iconSize: 15 })
    .when(off, (e) => e.opacity(0.4).cursor_default());
}

export class SheetHead {
  init(p, _cx) {
    this.popup = p?.popup ?? null;     // the window's generation (ctx.js openPopup)
    this.overlay = p?.overlay ?? null; // its overlay id
    if (this.popup) notePopup(this.popup, this.overlay);
  }

  // The window went (its ✕, its agent's terminal ended, a layout switch, a newer one in its place).
  async close() {
    this.gone = true;
    if (this.popup) popupGone(this.popup);
  }

  /** The app says no agent window is open (it was this one: it was seen as open): close it. */
  closeIfDropped(cx) {
    if (!this.popup || !this.overlay || checking()) return false;
    const now = shared("lens.popup")?.gen ?? null;
    if (now === this.popup) this.seen = true;
    if (now !== null || !this.seen || this.closing || popupJustClosed()) return false;
    this.closing = true;
    cx.timer.after(0, () => { if (!this.gone) closeOverlay(this.overlay); });
    return true;
  }

  /** ✕: closes this window (by its own id: sure even after a reload), back to the whole office. */
  closeWindow() {
    closeSheet(this.overlay);
  }

  render(cx) {
    const c = C();
    if (this.closeIfDropped(cx)) return div().size_full();
    if (!checking() && !officeShown()) return div().size_full();
    const ctx = activeContext();
    const a = paneAgent(ctx); // the shown terminal's agent: none for a shell
    const close = iconButton(c, "sheet-close", "x", () => this.closeWindow(), { label: "Close: back to the whole office (Esc in the office)", size: 30, iconSize: 16 });
    // Presses on the head's empty parts drag the window (its buttons stop theirs). In the window
    // it has no fill: the window's own rounded one shows, one color with the body (ctx.js popLayout);
    // a faint light line along its top edge (clear of the 20px corners) lifts it off the dim.
    const shell = (kids) => h_flex().id("sheet-head").relative().size_full().pl(16).pr(12).gap(12).items_center()
      .when(!this.popup, (e) => e.bg(c.side)).border_b(1).border_color(c.lineSoft)
      .when(Boolean(this.popup), (e) => e.child(div().absolute().top(0).left(20).right(20).h(1).bg(c.w(0.09))))
      .children(kids);
    if (!a) {
      return shell([
        div().size(40).flex_none().rounded(10).bg(c.w(0.04)).flex().items_center().justify_center().child(ic("square-terminal", 18, c.fg3)),
        div().flex_1().min_w(0).truncate().text_size(13).text_color(c.fg3)
          .child(ctx.pane?.program?.name ? `${ctx.pane.program.name} · no agent in this tab` : "No agent in this tab"),
        // No mode bar over a plain terminal (ctx.js popBar): its branch shows here instead.
        ...(ctx.branch ? [branchChip(c, ctx.branch)] : []),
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

    // The person, head and shoulders (office/portrait-*.png: 24×24 art pixels at 2 px each), in a
    // round avatar on a backdrop in the project's color (lavender for Home, which has none) so they
    // stand off the dark head; the picture itself is cut to the circle (a div's overflow_hidden
    // clips square). How they're doing: a status dot on the circle's bottom-right edge, ringed in
    // the head's own color so it reads as cut out of it.
    const back = color ? fill : PORTRAIT_BACK;
    const tile = div().size(48).rounded_full().bg(A(back, 0.45))
      .border(1).border_color(A(back, 0.6))
      .flex().justify_center().when(Boolean(p), (e) => e.items_end()).when(!p, (e) => e.items_center()) // a portrait stands on the edge; a logo sits centered
      .child(p ? image(`${ROOT}/office/portrait-${p.look}-${f.face}.png`).w(48).h(48).flex_none().rounded_full() : agentGlyph(c, a.program, 20));
    const badge = div().id("sheet-portrait-status").absolute().right(-2).bottom(-2).size(16).rounded_full()
      .bg(tone).border(3).border_color(this.popup ? c.term : c.side);
    const face = div().id("sheet-portrait").relative().size(48).flex_none()
      .tooltip(`${name}: ${f.label}. ${f.detail}`)
      .child(tile).child(badge);

    // Who and how: the name, then how they're doing as a pill in its tone.
    const status = h_flex().id("sheet-status").flex_shrink(1).min_w(0).h(22).px(8).gap(6).items_center().rounded(11)
      .bg(A(tone, 0.12)).text_size(12).text_color(tone)
      .tooltip(f.detail)
      .child(dot(tone))
      .child(div().truncate().child(f.label));
    // Where: one quiet line, "project • program", then the machine for a remote project.
    const project = zoneName(zone) || "No project";
    const sep = () => div().flex_none().text_color(A(c.fg3, 0.6)).child("•");
    const who = v_flex().flex_1().min_w(0).gap(6)
      .child(h_flex().min_w(0).gap(8).items_center()
        .child(div().flex_none().max_w(200).truncate().text_size(15).font_weight(500).text_color(c.fg).child(name))
        .child(status))
      .child(h_flex().min_w(0).gap(6).items_center().text_size(12.5).text_color(c.fg3)
        .child(div().id("sheet-project").min_w(0).max_w(200).truncate().text_color(c.fg2)
          .tooltip(zone?.machine ? `Project: ${project}, on ${zone.machine}` : `Project: ${project}`)
          .child(project))
        .child(sep())
        .child(agentGlyph(c, a.program, 12, c.fg3))
        .child(div().flex_none().whitespace_nowrap().child(a.program?.name ?? "Agent"))
        .when(Boolean(zone?.machine), (e) => e.child(sep()).child(h_flex().flex_none().gap(4).items_center().child(ic("server", 11, c.fg3)).child(zone.machine))));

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

/** The dim behind the agent window (ctx.js openScrim): a frameless window as big as Herdr's,
 *  60% black, under the agent window (no blur: Herdr can't blur what's under an overlay). A press on it closes the agent window (stopped, so Herdr
 *  doesn't drag the dim); it closes itself once no agent window is open. */
export class Scrim {
  init(p, cx) {
    this.overlay = p?.overlay ?? null;
    if (this.overlay) noteScrim(this.overlay, true);
    // A dim that never sees an agent window (one that closed while the mod reloaded) goes.
    if (!checking()) cx.timer.after(2500, () => { if (!this.seen) this.go(); });
  }

  async close() {
    this.gone = true;
    if (this.overlay) noteScrim(this.overlay, false);
  }

  go() {
    if (this.closing || this.gone || !this.overlay) return;
    this.closing = true;
    closeOverlay(this.overlay);
  }

  render(cx) {
    if (!checking()) {
      if (shared("lens.popup")) this.seen = true;
      else if (this.seen) cx.timer.after(0, () => this.go());
    }
    const press = (_e, cx) => { cx.stop_propagation(); if (popupOpen()) closeSheet(); else this.go(); };
    return div().id("lens-scrim").size_full().bg(A("#000000", 0.6))
      .on_mouse_down("left", press)
      .on_mouse_down("right", (_e, cx) => cx.stop_propagation());
  }
}
