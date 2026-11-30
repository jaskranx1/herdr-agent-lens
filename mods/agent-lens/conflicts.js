// Resolving merge conflicts in the Changes mode (logic in merge.js). Shown only while git has a
// merge, rebase, cherry-pick or revert in progress or unmerged files: a merge bar above the
// changes (what's going on, Continue, Abort), conflicted files first in the list, and for a
// conflicted file this resolver in place of its diff:
//   header: "2 conflicts left" with ↑ ↓, Undo, Resolve simple, Accept all ▾, Mark as resolved
//   each conflict: a card with Current (teal) and Incoming (blue) side by side, one click to
//   accept current, incoming, both (either order) or the base, and a hint when one is obvious.
// Unchanged text between conflicts folds to three lines each side.

import { div } from "gpui-kit";
import { h_flex, v_flex, ScrollHandle, Popover } from "gpui-base";
import { exec, settings } from "herdr";
import { C, A, F, ic, badge, button, iconButton, highlight, splitPath, skeleton, stop, glass, spinner } from "./kit.js";
import { humanizeGit } from "./humanize.js";
import { refresh, selectFile } from "./store.js";
import {
  conflictFile, forgetFile, simpleChoice, applyPicks, undoLast, undoCount, clearUndo,
  markResolved, keepSide, keepFile, deleteFile, finishOp, conflictKind,
} from "./merge.js";

const OPS = {
  merge: { name: "Merge", doing: "Merge in progress", finish: "Commit merge", abort: "Abort merge" },
  rebase: { name: "Rebase", doing: "Rebase in progress", finish: "Continue rebase", abort: "Abort rebase" },
  "cherry-pick": { name: "Cherry-pick", doing: "Cherry-pick in progress", finish: "Continue cherry-pick", abort: "Abort cherry-pick" },
  revert: { name: "Revert", doing: "Revert in progress", finish: "Continue revert", abort: "Abort revert" },
};
const CONTEXT = 3; // unchanged lines kept on each side of a conflict
const LANE_MAX = 400; // lines drawn per side before "Show all"
const CARDS = 30; // conflict cards drawn at first (each is many elements; ↑ ↓ and "Show more" widen it)
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

export class Conflicts {
  constructor() {
    this.scroll = ScrollHandle.new();
    this.focus = new Map(); // file -> index of the conflict in view
    this.limit = new Map(); // file -> how many conflict cards are drawn
    this.expanded = new Set(); // folded unchanged runs opened, and long sides shown in full
    this.base = new Set(); // conflicts showing their base
    this.width = 900;
    this.busy = null; // what's running: one git or file step at a time (see working())
    this.busyAt = 0;
    this.busyMax = 0;
    this.step = null; // the running step's token: a step that answers after its time is ignored
    this.msg = null; // { ok, title, body, detail }: the last result
    this.menu = false;
    this.abortAsk = 0; // when Abort was pressed once (a second press within 4 s aborts)
  }

  colors(c) {
    return { cur: c.secondary, inc: c.done };
  }

  // ── The merge bar (above the changes) ──────────────────────────────────────

  bar(c, d) {
    const m = d.merge;
    if (!m) return null;
    const op = m.op ? OPS[m.op] : null;
    const left = d.totals.conflict ?? 0;
    const asking = Date.now() - this.abortAsk < 4000;
    const what = op ? op.doing : "Unresolved conflicts";
    const about = [m.about, left ? `${plural(left, "file")} with conflicts` : "All conflicts resolved"].filter(Boolean).join(" · ");
    const done = !left;
    return v_flex().flex_none().px(20).py(12).gap(10).border_b(1).border_color(c.lineSoft).bg(c.bg)
      .child(h_flex().gap(12).items_center()
        .child(div().size(32).flex_none().rounded_full().bg(A(done ? c.success : c.warning, 0.14)).flex().items_center().justify_center()
          .child(ic(done ? "circle-check" : "git-merge", 15, done ? c.success : c.warning)))
        .child(v_flex().flex_1().min_w(0)
          .child(div().text_size(14).font_weight(500).text_color(c.fg).child(what))
          .child(div().mt(2).truncate().text_size(12.5).text_color(c.fg3).child(about)))
        .when(Boolean(op), (e) => e
          // While a step runs, say so: the buttons are off for a reason you can see.
          .when(Boolean(this.working()), (x) => x.child(h_flex().gap(8).items_center().text_size(12.5).text_color(c.fg3).child(spinner(c)).child("Working…")))
          .child(button(c, "lens-merge-abort", "secondary", asking ? `${op.abort}? Press again` : op.abort, (_e, cx) => this.abort(cx, d, m.op), { disabled: Boolean(this.working()) }))
          .child(div().id("lens-merge-finish-wrap").tooltip(done ? `Finishes the ${op.name.toLowerCase()} with git's own message` : `Resolve the ${plural(left, "file")} with conflicts first`)
            .child(button(c, "lens-merge-finish", "primary", this.working() === "finish" ? "Finishing…" : [ic("check", 13), op.finish], (_e, cx) => this.finish(cx, d, m.op), { disabled: !done || Boolean(this.working()) })))))
      .when(Boolean(this.msg), (e) => e.child(this.note(c)));
  }

  abort(cx, d, op) {
    if (this.working()) return;
    if (Date.now() - this.abortAsk >= 4000) {
      this.abortAsk = Date.now();
      cx.notify();
      cx.timer.after(4100, (cx) => cx.notify()); // the label goes back by itself
      return;
    }
    this.abortAsk = 0;
    this.run(cx, "abort", async () => {
      const r = await finishOp(d.root, d.on, op, "abort");
      return r.code === 0 ? { ok: true, title: `Aborted the ${OPS[op].name.toLowerCase()}`, body: "Everything is back as it was before it started." }
        : { ...humanizeGit(r, `abort the ${OPS[op].name.toLowerCase()}`) };
    }, d);
  }

  finish(cx, d, op) {
    this.run(cx, "finish", async () => {
      const r = await finishOp(d.root, d.on, op, "continue");
      return r.code === 0 ? { ok: true, title: op === "merge" ? "Merge committed" : `${OPS[op].name} finished`, body: op === "rebase" && /CONFLICT/.test(r.stdout + r.stderr) ? "The next commit has conflicts too: they're listed again." : null }
        : { ...humanizeGit(r, `finish the ${OPS[op].name.toLowerCase()}`) };
    }, d);
  }

  /** The step running now, or null. A step that hasn't answered within its time (45 s for a file
   *  step, 5½ min for commit / continue / abort) no longer locks the buttons: it's let go with a note. */
  working() {
    if (!this.busy) return null;
    if (Date.now() - this.busyAt < this.busyMax) return this.busy;
    this.busy = null; this.step = null;
    this.msg = { title: "The last step didn't report back", body: "Nothing is running now. Check the file list (it's read again every few seconds), then try again.", at: Date.now() };
    return null;
  }

  /** Runs one step (a click), shows its result, and reads the changes again. */
  run(cx, what, fn, d, after = null) {
    if (this.working()) return;
    const token = {};
    const max = what === "finish" || what === "abort" ? 330000 : 45000;
    // Redraw once its time is up, so a step that never answers lets go of the buttons by itself.
    // Asked first: if this cx were unusable it throws here, before anything is marked busy.
    cx.timer.after(max + 200, (cx) => { if (this.step === token) cx.notify(); });
    this.step = token;
    this.busy = what;
    this.busyAt = Date.now();
    this.busyMax = max;
    this.msg = null;
    cx.notify();
    cx.spawn(async (cx) => {
      let msg = null;
      try { msg = await fn(); } catch (e) { msg = { title: "That didn't work", body: String(e?.message ?? e) }; }
      if (this.step !== token) { refresh(cx, 0); cx.notify(); return; } // let go already: just show what's true now
      this.step = null;
      this.busy = null;
      this.msg = msg ? { ...msg, at: Date.now() } : null;
      after?.(msg, cx);
      refresh(cx, 0);
      cx.notify();
    });
  }

  /** The last result: a quiet card, green for done, coral for a problem, with a dismiss. */
  note(c) {
    const m = this.msg, col = m.ok ? c.success : c.error;
    return h_flex().id("lens-merge-note").p(12).gap(10).items_start().rounded(12).bg(c.raised).border(1).border_color(c.w(0.08))
      .child(div().size(28).flex_none().rounded_full().bg(A(col, 0.14)).flex().items_center().justify_center().child(ic(m.ok ? "circle-check" : "circle-alert", 14, col)))
      .child(v_flex().flex_1().min_w(0).pt(4).gap(4)
        .child(div().text_size(13).font_weight(500).line_height(1.4).text_color(c.fg).child(m.title))
        .when(Boolean(m.body), (e) => e.child(div().text_size(12).line_height(1.5).text_color(c.fg2).child(m.body)))
        .when(Boolean(m.detail), (e) => e.child(div().text_size(11).line_height(1.45).font_family(F.mono).text_color(c.fg3).child(String(m.detail).slice(0, 600)))))
      .child(iconButton(c, "lens-merge-note-x", "x", (_e, cx) => { this.msg = null; cx.notify(); }, { size: 24, iconSize: 12, label: "Dismiss" }));
  }

  // ── A conflicted file ──────────────────────────────────────────────────────

  pane(c, d, f, cx, conflictsInOrder) {
    const kind = conflictKind(f.stages);
    const { dir, name } = splitPath(f.path);
    const title = h_flex().min_w(0).gap(10).items_center()
      .child(badge(c, c.error, "Conflict"))
      .child(h_flex().min_w(0).font_family(F.mono).text_size(13)
        .when(Boolean(dir), (e) => e.child(div().min_w(0).truncate().text_color(c.fg3).child(`${dir}/`)))
        .child(div().flex_none().font_weight(500).text_color(c.fg).child(name)));
    const frame = (header, body) => v_flex().id(`lens-conflict-${f.path}`).flex_1().min_w(0).h_full()
      .on_size_change((size, cx) => {
        const w = size.width / (settings()?.zoom || 1);
        if ((w >= 720) !== (this.width >= 720)) { this.width = w; cx.notify(); } else this.width = w;
      })
      .child(header).child(body);
    const headRow = (...right) => h_flex().h(52).flex_none().px(20).gap(12).items_center().border_b(1).border_color(c.lineSoft).bg(c.bg)
      .child(title).child(div().flex_1()).children(right.filter(Boolean));
    const next = () => conflictsInOrder.find((p) => p !== f.path) ?? null;
    const goNext = (cx) => { const n = next(); if (n) selectFile(d.root, n); cx.notify(); };

    // Not two texts to merge: one side deleted (or added) the file. Say what happened, two choices.
    if (kind !== "both-modified" && kind !== "both-added") {
      const t = {
        "deleted-incoming": ["Incoming deleted this file, current changed it", "Keep it with the current changes, or delete it as incoming did.", "Keep file", "keep"],
        "deleted-current": ["Current deleted this file, incoming changed it", "Keep incoming's version of it, or leave it deleted.", "Keep incoming's version", "incoming"],
        "deleted-both": ["Both sides deleted this file", "Nothing to merge: confirm the delete.", null, null],
        "added-current": ["Only current has this file", "Keep it, or delete it.", "Keep file", "keep"],
        "added-incoming": ["Only incoming has this file", "Keep it, or delete it.", "Keep file", "keep"],
      }[kind];
      return frame(headRow(), this.sideCard(c, d, f, cx, t, goNext));
    }

    const entry = conflictFile(cx, d.root, d.on, f);
    if (!entry || entry.loading) return frame(headRow(), v_flex().p(20).child(skeleton(c, 4)));
    // Can't be merged line by line here: a binary or very large file. Whole-file choices.
    if (entry.error || entry.tooBig) {
      const why = entry.tooBig ? "This file is too large to resolve line by line here." : entry.error;
      return frame(headRow(), this.sideCard(c, d, f, cx, [why, "Keep one side's whole file, or resolve it in your editor.", "Keep current", "current", "Keep incoming", "incoming"], goNext));
    }
    const p = entry.parsed;
    const conflicts = p.segs.filter((s) => s.type === "conflict");
    const left = conflicts.length;
    const undo = undoCount(d.root, f.path);
    const simple = conflicts.map((k) => [k, simpleChoice(k)]).filter(([, s]) => s);
    const busy = Boolean(this.working());
    // `cx` here is the click's: a cx kept from this render is dead by the time a button is pressed
    // ("cx is no longer valid"), which left the buttons greyed out with nothing running.
    const write = (cx, what, picks) => this.run(cx, what, async () => {
      const err = await applyPicks(d.root, d.on, f.path, entry, picks);
      forgetFile(d.root, d.on, f.path);
      return err ? { title: "Not changed", body: err } : null;
    }, d);
    const pickAll = (pick) => new Map(conflicts.map((k) => [k.id, pick]));

    // Every conflict resolved, file not marked yet: the last step, said plainly.
    if (!left) {
      return frame(headRow(
        undo ? iconButton(c, "lens-cf-undo", "undo-2", (_e, cx) => this.undo(cx, d, f), { label: "Undo the last resolution" }) : null,
        button(c, "lens-cf-resolved", "primary", [ic("check", 13), "Mark as resolved"], (_e, cx) => this.markDone(cx, d, f, goNext), { disabled: busy }),
      ), v_flex().p(20).gap(12)
        .when(Boolean(this.msg), (e) => e.child(this.note(c)))
        .child(this.plainCard(c, "circle-check", c.success, "No conflicts left in this file",
          "Check the result in your editor if you like, then mark it as resolved: git stages it and it leaves the list.")));
    }

    const at = Math.min(this.focus.get(f.path) ?? 0, left - 1);
    const limit = this.limit.get(f.path) ?? CARDS;
    const go = (i, cx) => {
      this.focus.set(f.path, i);
      // A conflict past the drawn ones: draw up to it first; the scroll lands after that layout.
      if (i >= limit) { this.limit.set(f.path, i + 10); cx.notify(); cx.timer.after(16, (cx) => { this.scroll.scroll_to_item(this.cardIndex[i] ?? 0); cx.notify(); }); return; }
      this.scroll.scroll_to_item(this.cardIndex[i] ?? 0);
      cx.notify();
    };
    const menu = Popover.new("lens-cf-all-pop").anchor("top_right").open(this.menu)
      .on_open_change((open, cx) => { this.menu = open; cx.notify(); })
      .trigger(h_flex().id("lens-cf-all").h(30).px(12).gap(6).items_center().rounded(10).border(1).border_color(c.line).text_size(12.5).font_weight(500).text_color(c.fg2)
        .cursor_pointer().hover((s) => s.bg(c.w(0.05)).text_color(c.fg)).child("Accept all").child(ic("chevron-down", 12, c.fg3)))
      .content(this.menu ? this.allMenu(c, d, f, (pick, cx) => { this.menu = false; write(cx, "all", pickAll(pick)); }, goNext) : div());
    const header = headRow(
      h_flex().flex_none().gap(4).items_center()
        .child(div().mr(4).text_size(12.5).text_color(c.fg2).child(`${plural(left, "conflict")} left`))
        .child(iconButton(c, "lens-cf-prev", "arrow-up", (_e, cx) => go((at - 1 + left) % left, cx), { label: "Previous conflict", size: 28, iconSize: 14 }))
        .child(iconButton(c, "lens-cf-next", "arrow-down", (_e, cx) => go((at + 1) % left, cx), { label: "Next conflict", size: 28, iconSize: 14 })),
      div().w(1).h(20).bg(c.lineSoft),
      undo ? iconButton(c, "lens-cf-undo", "undo-2", (_e, cx) => this.undo(cx, d, f), { label: "Undo the last resolution" }) : null,
      simple.length ? div().id("lens-cf-simple-wrap").tooltip("Takes the side that changed when only one did, or either when both made the same change. The rest stay for you.")
        .child(button(c, "lens-cf-simple", "secondary", [ic("check", 13), `Resolve simple (${simple.length})`], (_e, cx) => write(cx, "simple", new Map(simple.map(([k, s]) => [k.id, s.pick === "lines" ? { lines: s.lines } : s.pick]))), { disabled: busy })) : null,
      menu,
      div().id("lens-cf-resolved-wrap").tooltip(`Resolve the ${plural(left, "conflict")} first`)
        .child(button(c, "lens-cf-resolved", "primary", [ic("check", 13), "Mark as resolved"], () => {}, { disabled: true })),
    );

    // The file: unchanged runs folded around each conflict, each conflict a card.
    const items = [];
    this.cardIndex = [];
    if (this.msg) items.push(this.note(c));
    let drawn = 0;
    for (let si = 0; si < p.segs.length; si++) {
      const s = p.segs[si];
      if (s.type === "text") { items.push(...this.textRun(c, f, s, si === 0, si === p.segs.length - 1)); continue; }
      const i = conflicts.indexOf(s);
      if (++drawn > limit) {
        items.push(h_flex().id("lens-cf-more-cards").h(36).px(12).gap(8).items_center().justify_center().rounded(10).border(1).border_color(c.lineSoft)
          .text_size(12.5).font_weight(500).text_color(c.fg2).cursor_pointer().hover((x) => x.bg(c.w(0.04)).text_color(c.fg))
          .on_click((_e, cx) => { this.limit.set(f.path, limit + CARDS); cx.notify(); })
          .child(ic("chevron-down", 13)).child(`Show ${Math.min(CARDS, left - limit)} more of ${plural(left - limit, "conflict")} below`));
        break;
      }
      this.cardIndex[i] = items.length;
      items.push(this.card(c, d, f, s, i, left, i === at, busy, (pick, cx) => { this.focus.set(f.path, Math.min(i, left - 2)); write(cx, "pick", new Map([[s.id, pick]])); }));
    }
    const body = v_flex().id(`lens-cf-scroll-${f.path}`).flex_1().min_h(0).overflow_y_scrollbar().track_scroll(this.scroll)
      .children(items.map((el, k) => div().px(20).when(k === 0, (e) => e.pt(16)).when(k === items.length - 1, (e) => e.pb(24)).child(el)));
    return frame(header, body);
  }

  /** Unchanged lines between conflicts: three each side of a conflict, the rest folded. */
  textRun(c, f, s, first, last) {
    const key = `${f.path}:${s.start}`;
    const n = s.lines.length;
    const row = (l, k) => h_flex().min_w_full().flex_none().pr(16)
      .child(div().w(44).flex_none().pr(12).text_right().text_color(A(c.fg3, 0.6)).child(String(s.start + k)))
      .child(highlight(c, l.endsWith("\r") ? l.slice(0, -1) : l, false));
    const block = (from, to) => v_flex().py(2).font_family(F.mono).text_size(12).line_height(1.7).overflow_x_scrollbar()
      .children(s.lines.slice(from, to).map((l, k) => row(l, from + k)));
    const lead = first ? 0 : CONTEXT, tail = last ? 0 : CONTEXT;
    if (this.expanded.has(key) || n <= lead + tail + 2) return [block(0, n)];
    const hidden = n - lead - tail;
    const fold = h_flex().id(`lens-cf-fold-${key}`).h(28).my(4).px(12).gap(8).items_center().rounded(8).cursor_pointer()
      .text_size(12).text_color(c.fg3).bg(c.w(0.02)).hover((x) => x.bg(c.w(0.05)).text_color(c.fg2))
      .on_click((_e, cx) => { this.expanded.add(key); cx.notify(); })
      .child(ic("chevrons-up-down", 13)).child(`${plural(hidden, "unchanged line")}`);
    return [lead ? block(0, lead) : null, fold, tail ? block(n - tail, n) : null].filter(Boolean);
  }

  /** One conflict: the two sides, the choices, and a hint when one is obvious. */
  card(c, d, f, k, i, total, focused, busy, pick) {
    const { cur, inc } = this.colors(c);
    const key = `${f.path}:${k.start}`;
    const hint = simpleChoice(k);
    const withBase = this.base.has(key) && k.base;
    // Under ~1100px the choices drop "Accept" (the full words stay in their tooltips), so the
    // header keeps to one line next to a hint.
    const compact = this.width < 1100;
    const choice = (id, dotColor, label, value, tip) => h_flex().id(`lens-cf-${id}-${i}`).h(28).px(10).gap(6).items_center().rounded(8).flex_none()
      .text_size(12.5).font_weight(500).text_color(busy ? c.fg3 : c.fg2).tooltip(tip)
      .when(!busy, (e) => e.cursor_pointer().hover((s) => s.bg(c.w(0.06)).text_color(c.fg)).active((s) => s.bg(c.w(0.1))).on_click((_e, cx) => pick(value, cx)))
      .on_mouse_down("left", stop)
      .when(Boolean(dotColor), (e) => e.child(div().size(7).rounded_full().bg(dotColor)))
      .child(compact ? label.replace(/^Accept /, "").replace(/^./, (x) => x.toUpperCase()) : label);
    const lane = (label, sub, color, lines, side) => {
      const full = this.expanded.has(`${key}:${side}`) || lines.length <= LANE_MAX;
      const shown = full ? lines : lines.slice(0, LANE_MAX);
      return v_flex().flex_1().min_w(0)
        .child(h_flex().h(30).px(12).gap(8).items_center()
          .child(div().size(8).flex_none().rounded_full().bg(color))
          .child(div().flex_none().text_size(12).font_weight(500).text_color(c.fg2).child(label))
          .when(Boolean(sub), (e) => e.child(div().min_w(0).truncate().font_family(F.mono).text_size(11.5).text_color(c.fg3).child(sub)))
          .child(div().flex_1())
          .child(div().flex_none().font_family(F.mono).text_size(11.5).text_color(c.fg3).child(plural(lines.length, "line"))))
        .child(lines.length
          ? v_flex().id(`lens-cf-lane-${side}-${i}`).pb(6).font_family(F.mono).text_size(12).line_height(1.7).overflow_x_scrollbar()
            .children(shown.map((l) => h_flex().min_w_full().flex_none().pl(10).pr(16).bg(A(color, 0.06)).border_l(2).border_color(A(color, 0.55))
              .child(highlight(c, l.endsWith("\r") ? l.slice(0, -1) : l, false))))
            .when(!full, (e) => e.child(h_flex().id(`lens-cf-more-${side}-${i}`).h(28).px(12).items_center().cursor_pointer().font_family(F.sans).text_size(12).text_color(c.fg3)
              .hover((s) => s.text_color(c.fg2)).on_click((_e, cx) => { this.expanded.add(`${key}:${side}`); cx.notify(); })
              .child(`Show all ${lines.length} lines`)))
          : div().px(12).pb(10).text_size(12.5).text_color(c.fg3).child("Nothing here: this side removed these lines"));
    };
    const wide = this.width >= 720;
    const sides = (wide ? h_flex().items_start() : v_flex())
      .child(lane("Current", k.oursLabel, cur, k.ours, "cur"))
      .child(div().when(wide, (e) => e.w(1).self_stretch().bg(c.lineSoft)).when(!wide, (e) => e.h(1).bg(c.lineSoft)))
      .child(lane("Incoming", k.theirsLabel, inc, k.theirs, "inc"));
    return v_flex().id(`lens-cf-card-${i}`).rounded(12).border(1).border_color(focused ? A(c.secondary, 0.45) : c.lineSoft).bg(c.term).overflow_hidden()
      .child(h_flex().min_h(44).px(12).py(8).gap(4).items_center().border_b(1).border_color(c.lineSoft).bg(c.w(0.015))
        .child(div().pl(2).pr(6).flex_none().text_size(12.5).font_weight(500).text_color(c.fg).child(`Conflict ${i + 1} of ${total}`))
        .child(div().pr(8).flex_none().font_family(F.mono).text_size(11.5).text_color(c.fg3).child(`line ${k.start}`))
        // The hint gives way first (it's also the Merged choice's tooltip).
        .child(h_flex().id(`lens-cf-hint-${i}`).flex_1().min_w(0).pr(8).gap(6).items_center().text_size(12).text_color(c.fg3)
          .when(Boolean(hint), (e) => e.tooltip(hint.why)
            .child(div().size(6).flex_none().rounded_full().bg(hint.pick === "incoming" ? inc : hint.pick === "lines" ? c.success : cur))
            .child(div().min_w(0).truncate().child(hint.why))))
        .when(hint?.pick === "lines", (e) => e.child(choice("merged", c.success, "Accept merged", { lines: hint.lines }, "Both sides' edits, line by line: each changed different lines")))
        .child(choice("cur", cur, "Accept current", "current", "Keep the current side here"))
        .child(choice("inc", inc, "Accept incoming", "incoming", "Keep the incoming side here"))
        .child(choice("both", null, "Accept both", "both", "Current first, then incoming"))
        .child(iconButton(c, `lens-cf-both2-${i}`, "arrow-down-up", (_e, cx) => !busy && pick("both-incoming", cx), { label: "Accept both, incoming first", size: 28, iconSize: 14 }))
        .when(Boolean(k.base), (e) => e.child(iconButton(c, `lens-cf-base-${i}`, "history", (_e, cx) => { this.base.has(key) ? this.base.delete(key) : this.base.add(key); cx.notify(); },
          { active: this.base.has(key), label: this.base.has(key) ? "Hide the base" : "Show the base: the text before either side changed it", size: 28, iconSize: 14 }))))
      .child(sides)
      .when(Boolean(withBase), (e) => e.child(div().h(1).bg(c.lineSoft))
        .child(v_flex()
          .child(lane("Base", "before either side changed it", c.fg3, k.base, "base"))
          .child(h_flex().px(12).pb(10).child(choice("base", c.fg3, "Accept base", "base", "Put the text back as it was before both changes")))));
  }

  /** "Accept all ▾": the whole file's conflicts at once, or one side's whole file. */
  allMenu(c, d, f, pickAll, goNext) {
    const { cur, inc } = this.colors(c);
    const row = (id, dotColor, label, sub, fn) => v_flex().id(id).px(10).py(6).gap(2).rounded(8).cursor_pointer()
      .hover((s) => s.bg(c.w(0.06))).active((s) => s.bg(c.w(0.09))).on_mouse_down("left", stop).on_click((_e, cx) => fn(cx))
      .child(h_flex().gap(8).items_center().text_size(13).text_color(c.fg)
        .child(dotColor ? div().size(7).rounded_full().bg(dotColor) : div().size(7)).child(label))
      .child(div().pl(15).text_size(11.5).line_height(1.4).text_color(c.fg3).child(sub));
    return glass(c, v_flex().id("lens-cf-all-menu").w(280).mt(6).p(6))
      .child(row("lens-cf-all-cur", cur, "Accept current in every conflict", "Keeps what merged cleanly from both sides", (cx) => pickAll("current", cx)))
      .child(row("lens-cf-all-inc", inc, "Accept incoming in every conflict", "Keeps what merged cleanly from both sides", (cx) => pickAll("incoming", cx)))
      .child(div().h(1).mx(4).my(4).bg(c.w(0.07)))
      .child(row("lens-cf-file-cur", cur, "Use current's whole file", "Drops every incoming change to it, and marks it resolved", (cx) => { this.menu = false; this.side(cx, d, f, "current", goNext); }))
      .child(row("lens-cf-file-inc", inc, "Use incoming's whole file", "Drops every current change to it, and marks it resolved", (cx) => { this.menu = false; this.side(cx, d, f, "incoming", goNext); }));
  }

  /** A file that isn't merged line by line here (deleted on a side, binary, too large). */
  sideCard(c, d, f, cx, [title, body, aLabel, aWhat, bLabel = null, bWhat = null], goNext) {
    const busy = Boolean(this.working());
    const doIt = (what) => (_e, cx) => {
      if (what === "current" || what === "incoming") return this.side(cx, d, f, what, goNext);
      this.run(cx, what, async () => {
        const r = what === "keep" ? await keepFile(d.root, d.on, f.path) : await deleteFile(d.root, d.on, f.path);
        return r.code === 0 ? { ok: true, title: what === "keep" ? `Kept ${splitPath(f.path).name}` : `Deleted ${splitPath(f.path).name}`, body: "Marked as resolved." } : humanizeGit(r, what === "keep" ? "keep the file" : "delete the file");
      }, d, (m, cx) => { if (m?.ok) goNext(cx); });
    };
    const actions = [];
    if (aLabel) actions.push(button(c, "lens-cf-side-a", "primary", aLabel, doIt(aWhat), { disabled: busy }));
    if (bLabel) actions.push(button(c, "lens-cf-side-b", "secondary", bLabel, doIt(bWhat), { disabled: busy }));
    if (!bLabel) actions.push(button(c, "lens-cf-side-del", aLabel ? "secondary" : "primary", "Delete file", doIt("delete"), { disabled: busy }));
    if (!d.on && f.stages?.includes("2")) actions.push(button(c, "lens-cf-open", "ghost", [ic("external-link", 12), "Open"], () => exec("open", [`${d.root}/${f.path}`])));
    return v_flex().p(20).gap(12)
      .when(Boolean(this.msg), (e) => e.child(this.note(c)))
      .child(this.plainCard(c, "git-merge", c.warning, title, body, actions));
  }

  plainCard(c, icon, col, title, body, actions = []) {
    return v_flex().p(16).gap(12).rounded(12).bg(c.raised).border(1).border_color(c.w(0.08))
      .child(h_flex().gap(12).items_start()
        .child(div().size(32).flex_none().rounded_full().bg(A(col, 0.14)).flex().items_center().justify_center().child(ic(icon, 15, col)))
        .child(v_flex().flex_1().min_w(0).pt(4).gap(4)
          .child(div().text_size(14).font_weight(500).text_color(c.fg).child(title))
          .child(div().text_size(12.5).line_height(1.5).text_color(c.fg2).child(body))))
      .when(actions.length > 0, (e) => e.child(h_flex().pl(44).gap(8).flex_wrap().children(actions)));
  }

  side(cx, d, f, which, goNext) {
    this.run(cx, "side", async () => {
      const r = await keepSide(d.root, d.on, f.path, which);
      forgetFile(d.root, d.on, f.path); clearUndo(d.root, f.path);
      return r.code === 0 ? { ok: true, title: `Used ${which}'s ${splitPath(f.path).name}`, body: "Marked as resolved." } : humanizeGit(r, `keep the ${which} version`);
    }, d, (m, cx) => { if (m?.ok) goNext(cx); });
  }

  undo(cx, d, f) {
    this.run(cx, "undo", async () => {
      const err = await undoLast(d.root, f.path);
      forgetFile(d.root, d.on, f.path);
      return err ? { title: "Not undone", body: err } : null;
    }, d);
  }

  markDone(cx, d, f, goNext) {
    this.run(cx, "resolved", async () => {
      const r = await markResolved(d.root, d.on, [f.path]);
      forgetFile(d.root, d.on, f.path);
      if (r.markers) return { title: "Not marked as resolved", body: `${splitPath(f.path).name} still has conflict markers. Resolve them first (they're listed again).` };
      clearUndo(d.root, f.path);
      return r.code === 0 ? { ok: true, title: `${splitPath(f.path).name} is resolved`, body: null } : humanizeGit(r, "mark the file as resolved");
    }, d, (m, cx) => { if (m?.ok) goNext(cx); });
  }
}
