// "This session" beside the conversation: the Agent tab's session tray (Working for, Last reply,
// Started, Branch) in a column right of Build, for the rich view and the real terminal alike. It
// shares the conversation's background, so it reads as a card beside it, not another panel.
// Shown by `syncRail` in ctx.js: Build, an agent in the tab, not folded away, and only while the
// context panel is closed (its Agent tab shows the same tray; Files and Git mean the person moved on).

import { div } from "gpui-kit";
import { v_flex } from "gpui-base";
import { checking } from "herdr";
import { C, iconButton } from "./kit.js";
import { Intel } from "./intel.js";
import { activeContext, railShown, foldRail } from "./ctx.js";
import { refreshSession, pollSession, sessionStamp } from "./session.js";

export class Rail {
  init(_props, cx) {
    refreshSession(cx, 0);
    pollSession(cx, () => railShown(), () => this.drawnStamp);
    // "Working for" moves on by the minute.
    cx.timer.every(30000, (cx) => { if (railShown()) cx.notify(); });
  }

  render(cx) {
    const c = C();
    // The bottom-right of the rounded workbench: its corner follows the panel's (16 less the border).
    const frame = v_flex().id("lens-rail").size_full().bg(c.term).rounded_br(15);
    if (!railShown() && !checking()) return frame;
    this.drawnStamp = sessionStamp();
    if (!activeContext().agent && !checking()) return frame;
    const fold = iconButton(c, "lens-rail-fold", "panel-right-close", () => foldRail(true), { label: "Hide (show it again from the mode bar)", size: 24, iconSize: 14 });
    // Top padding lines the title up with the conversation's first line (20px down).
    return frame.child(v_flex().id("lens-rail-scroll").flex_1().min_h(0).overflow_y_scrollbar()
      .child(div().pl(8).pr(16).pt(16).pb(16).child(Intel.prototype.sessionPanel.call(this, c, cx, { rail: true, fold }))));
  }
}
