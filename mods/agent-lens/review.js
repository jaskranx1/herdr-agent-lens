// Changes mode: review the real uncommitted diff. Figma: modes/ChangesView.tsx.
// Facts come from git; the optional hunk notes come from Claude only when asked, labelled.

import { div, svg } from "gpui-kit";
import { h_flex, v_flex, ScrollHandle } from "gpui-base";
import { exec, openOverlay, closeOverlay, props, shared, setShared, checking } from "herdr";
import { C, A, F, ic, badge, aiBadge, verifiedBadge, button, iconButton, segmented, meter, emptyState, stat, plusMinus, lineRow, highlight, splitPath, skeleton, stop, glass, changeKinds, problem } from "./kit.js";
import { humanizeGit } from "./humanize.js";
import { store, refresh, diffOf, poll, REVIEW, reviewOf, setReview, selectedFile, selectFile, FILE_STATUS } from "./store.js";
import { age } from "./perf.js";
import { splitRows, hash, MAX_UNTRACKED } from "./git.js";
import { mode, setMode, showPanel, level } from "./ctx.js";
import * as ai from "./ai.js";
import { Conflicts, openLocal } from "./conflicts.js";
import { knownLeft } from "./merge.js";

const ROWS_SHOWN = 200; // a page of diff lines; more on request (a whole big diff is too slow to draw at once)

/** A hunk's lines that fit in `budget` rows. Side by side a removed line and the added one beside
 *  it are one row, so a rewritten block shows both sides (cut by lines, its first page showed
 *  only removals). `rows`: how many rows they take. */
function pageOf(lines, budget, split) {
  if (!split) { const out = lines.slice(0, budget); return { lines: out, rows: out.length }; }
  const out = [];
  let rows = 0, i = 0;
  while (i < lines.length && rows < budget) {
    if (lines[i].sign === " ") { out.push(lines[i++]); rows++; continue; }
    const dels = [], adds = [];
    while (i < lines.length && lines[i].sign === "-") dels.push(lines[i++]);
    while (i < lines.length && lines[i].sign === "+") adds.push(lines[i++]);
    const n = Math.min(Math.max(dels.length, adds.length), budget - rows);
    out.push(...dels.slice(0, n), ...adds.slice(0, n));
    rows += n;
  }
  return { lines: out, rows };
}

export function toneOf(c, name) {
  return { success: c.success, warning: c.warning, error: c.error, purple: c.purple, cyan: c.cyan, champagne: c.champagne }[name] ?? c.fg3;
}

function tree(files) {
  const root = { name: "", path: "", children: [] };
  for (const f of files) {
    const parts = f.path.split("/");
    let node = root;
    parts.forEach((part, i) => {
      const path = parts.slice(0, i + 1).join("/");
      let child = node.children.find((x) => x.name === part && !x.file === (i < parts.length - 1));
      if (!child) { child = { name: part, path, children: [] }; node.children.push(child); }
      if (i === parts.length - 1) child.file = f;
      node = child;
    });
  }
  // Fold single-child folder chains ("src/session" instead of "src" > "session").
  const squash = (n) => {
    n.children.forEach(squash);
    n.children = n.children.map((ch) => {
      let x = ch;
      while (!x.file && x.children.length === 1 && !x.children[0].file) x = { ...x.children[0], name: `${x.name}/${x.children[0].name}` };
      return x;
    });
    n.children.sort((a, b) => Number(!!a.file) - Number(!!b.file) || a.name.localeCompare(b.name));
  };
  squash(root);
  return root.children;
}

export class Review {
  init(_props, cx) {
    if (props()?.reviewMenu) return;
    this.closed = new Set();
    this.full = new Set();
    this.scroll = ScrollHandle.new();
    this.conflicts = new Conflicts(); // the merge bar and the conflict resolver (only during a merge)
    refresh(cx, 0);
    poll(cx, () => mode() === "review");
  }

  menu() {
    const c = C();
    const { root, path, overlay } = props();
    const now = reviewOf(root, path);
    return glass(c, v_flex().size_full().p(6), { radius: 14, shadow: false })
      .children(Object.entries(REVIEW).map(([k, r]) => {
        const tone = k === "reviewed" ? c.success : k === "question" ? c.cyan : k === "attention" ? c.warning : c.fg3;
        return h_flex().id(`rv-${k}`).h(32).px(8).gap(10).rounded(8).items_center().text_size(13).font_weight(500).text_color(c.fg2).cursor_pointer()
          .hover((s) => s.bg(c.w(0.05)).text_color(c.fg))
          .on_click(() => { setReview(root, path, k); closeOverlay(overlay); })
          .child(ic(r.icon, 14, tone)).child(div().flex_1().child(r.label))
          .when(k === now, (e) => e.child(ic("check", 13, c.secondary)));
      }))
      .child(div().mt(4).pt(8).px(8).pb(4).border_t(1).border_color(c.lineSoft).text_size(11.5).line_height(1.4).text_color(c.fg3)
        .child("Review marks are yours alone. Herdr never approves or commits changes for you."));
  }

  render(cx) {
    if (props()?.reviewMenu) return this.menu();
    const c = C();
    // Hidden behind another mode: skip building the diff (showing it changes the layout, which redraws).
    if (mode() !== "review" && !checking()) return div().size_full().bg(c.bg);
    // A project or folder switch redraws this: notice it now instead of at the next poll.
    if (!checking()) refresh(cx, age(3500));
    const S = store();
    if (!S.data) {
      // git's own failure, in words (humanize.js), with its text quietly under them.
      const h = S.error && S.error !== "not-a-repo" && S.error !== "no-folder" ? humanizeGit(S.error, "read the changes") : null;
      const why = S.error === "not-a-repo" ? ["Not a git repository", `${S.cwd ?? "This folder"} isn't inside a git repository, so there are no changes to review. Open the project's folder in this tab.`]
        : S.error === "no-folder" ? ["No folder open", "Open a terminal in a project to review its changes."]
        : h ? [h.title, h.body]
        : ["Reading changes…", "Asking git for the uncommitted changes."];
      const retry = h ? button(c, "lens-changes-retry", "secondary", [ic("refresh-cw", 12), "Try again"], (_e, cx) => refresh(cx, 0)) : null;
      return v_flex().size_full().bg(c.bg).items_center().justify_center().child(emptyState(c, ic("git-compare-arrows", 18, c.fg3), why[0], why[1], retry, h?.detail));
    }
    const d = S.data;
    if (!d.files.length) {
      return v_flex().size_full().bg(c.bg)
        .when(Boolean(d.merge), (e) => e.child(this.conflicts.bar(c, d)))
        .child(v_flex().flex_1().items_center().justify_center()
        .child(emptyState(c, ic("git-compare-arrows", 18, c.fg3), "No uncommitted changes",
          `Everything in ${d.root.split("/").pop()} matches its last commit${d.branch ? ` on ${d.branch}` : ""}. Changes the agent makes appear here as soon as files change.`,
          button(c, "lens-follow", "secondary", ["Follow activity", ic("arrow-right", 13)], () => setMode("activity")))));
    }
    // During a merge the conflicted files come first, and one is shown until you pick another file.
    const conflicted = d.totals.conflict ? d.files.filter((f) => f.status === "conflict") : [];
    const sel = d.files.find((f) => f.path === selectedFile(d.root)) ?? conflicted[0] ?? d.files[0];
    return v_flex().size_full().bg(c.bg)
      .when(Boolean(d.merge), (e) => e.child(this.conflicts.bar(c, d)))
      .child(this.overview(c, d))
      .child(h_flex().flex_1().min_h(0).items_start()
        .child(this.fileTree(c, d, sel))
        .child(this.diffPane(c, d, sel, cx)));
  }

  overview(c, d) {
    const split = (shared("lens.diffView") ?? "split") === "split";
    // One line of totals (five equal number tiles read as a template and said less).
    const t = d.totals;
    return h_flex().flex_none().h(56).gap(16).px(20).items_center().border_b(1).border_color(c.lineSoft)
      .child(div().flex_none().text_size(14).font_weight(500).text_color(c.fg).child(`${t.files} ${t.files === 1 ? "file" : "files"} changed`))
      .child(plusMinus(c, t.add, t.del, 13))
      .child(div().flex_none().text_size(13).text_color(c.fg3).child(changeKinds(t)))
      .child(div().min_w(0).overflow_hidden().child(verifiedBadge(c, d.branch ? `git · ${d.branch}` : "git")))
      .child(h_flex().ml_auto().gap(16).items_center()
        .child(segmented(c, "lens-diff-view", [{ id: "split", label: "Split" }, { id: "unified", label: "Unified" }], split ? "split" : "unified", (id) => setShared("lens.diffView", id), { fill: false })));
  }

  fileTree(c, d, sel) {
    const items = [];
    const walk = (nodes, depth) => {
      for (const n of nodes) {
        if (!n.file) {
          const open = !this.closed.has(n.path);
          items.push(h_flex().id(`dir-${n.path}`).h(28).flex_none().pl(8 + depth * 14).pr(8).gap(6).rounded(8).items_center()
            .text_size(13).text_color(c.fg3).cursor_pointer().hover((s) => s.bg(c.w(0.03)).text_color(c.fg2))
            .on_click((_e, cx) => { open ? this.closed.add(n.path) : this.closed.delete(n.path); cx.notify(); })
            .child(ic(open ? "chevron-down" : "chevron-right", 12)).child(ic(open ? "folder-open" : "folder", 13))
            .child(div().min_w(0).truncate().child(n.name)));
          if (open) walk(n.children, depth + 1);
          continue;
        }
        const f = n.file, st = FILE_STATUS[f.status], on = f.path === sel.path;
        items.push(h_flex().id(`file-${f.path}`).h(28).flex_none().pl(8 + depth * 14 + 18).pr(8).gap(8).rounded(8).items_center()
          .text_size(13).cursor_pointer()
          .when(on, (e) => e.bg(c.w(0.06)).text_color(c.fg))
          .when(!on, (e) => e.text_color(c.fg2).hover((s) => s.bg(c.w(0.03)).text_color(c.fg)))
          .tooltip(f.oldPath ? `Renamed from ${f.oldPath}` : f.path)
          .on_click(() => selectFile(d.root, f.path))
          .child(div().flex_1().min_w(0).truncate().font_weight(500).when(f.status === "deleted", (e) => e.line_through().text_color(c.fg3)).child(n.name))
          .child(div().w(12).text_center().font_family(F.mono).text_size(11).font_weight(600).text_color(toneOf(c, st.tone)).child(st.letter)));
      }
    };
    // The tree is rebuilt only when the change set changes (a draw happens far more often).
    // Conflicted files are listed apart, first, during a merge.
    if (this.treeFor !== d) { this.treeFor = d; this.treeNodes = tree(d.totals.conflict ? d.files.filter((f) => f.status !== "conflict") : d.files); }
    walk(this.treeNodes, 0);
    if (d.moreUntracked > 0) items.push(div().px(8).pt(8).text_size(12).line_height(1.5).text_color(c.fg3)
      .child(`${d.moreUntracked.toLocaleString("en-US")} more untracked files not listed. Add their folder to .gitignore, or commit them.`));
    const conflicted = d.totals.conflict ? d.files.filter((f) => f.status === "conflict") : [];
    const conflictRows = conflicted.map((f) => {
      const on = f.path === sel.path, { dir, name } = splitPath(f.path), n = knownLeft(d.root, d.on, f.path);
      // Two lines (name, then its folder): 44px, so the folder never runs into the next row.
      return h_flex().id(`cfile-${f.path}`).h(44).flex_none().px(8).gap(8).rounded(8).items_center().text_size(13).cursor_pointer()
        .when(on, (e) => e.bg(c.w(0.06)).text_color(c.fg)).when(!on, (e) => e.text_color(c.fg2).hover((s) => s.bg(c.w(0.03)).text_color(c.fg)))
        .tooltip(f.path).on_click(() => selectFile(d.root, f.path))
        .child(div().size(6).flex_none().rounded_full().bg(n === 0 ? c.success : c.error))
        .child(v_flex().flex_1().min_w(0).gap(2)
          .child(div().truncate().line_height(1.3).font_weight(500).child(name))
          .when(Boolean(dir), (e) => e.child(div().truncate().line_height(1.3).text_size(11.5).text_color(c.fg3).child(dir))))
        .when(n != null, (e) => e.child(div().flex_none().font_family(F.mono).text_size(11).text_color(n ? c.fg3 : c.success).child(n ? String(n) : "✓")));
    });
    return v_flex().id("lens-tree").w(220).flex_none().h_full().min_h(0).px(8).py(12).border_r(1).border_color(c.lineSoft).overflow_y_scrollbar()
      .when(conflicted.length > 0, (e) => e
        .child(h_flex().mb(6).px(8).gap(6).items_center().text_size(11.5).font_weight(600).text_color(c.fg3)
          .child("Conflicts").child(div().font_family(F.mono).font_weight(400).text_color(c.error).child(String(conflicted.length))))
        .children(conflictRows)
        .child(div().h(16).flex_none()))
      .when(items.length > 0, (e) => e.child(div().mb(6).px(8).text_size(11.5).font_weight(600).text_color(c.fg3).child("Changed files")))
      .children(items);
  }

  diffPane(c, d, f, cx) {
    if (f.status === "conflict") return this.conflicts.pane(c, d, f, cx, d.files.filter((x) => x.status === "conflict").map((x) => x.path));
    const { dir, name } = splitPath(f.path);
    const st = FILE_STATUS[f.status];
    const wantSplit = (shared("lens.diffView") ?? "split") === "split";
    const split = wantSplit && (f.status === "modified" || f.status === "renamed");
    const entry = diffOf(cx, f);
    const header = h_flex().h(48).flex_none().px(20).gap(10).items_center().border_b(1).border_color(c.lineSoft).bg(c.bg)
      .child(badge(c, toneOf(c, st.tone), st.label))
      .child(h_flex().min_w(0).font_family(F.mono).text_size(13)
        .when(Boolean(dir), (e) => e.child(div().min_w(0).truncate().text_color(c.fg3).child(`${dir}/`)))
        .child(div().flex_none().font_weight(500).text_color(c.fg).child(name)))
      .when(Boolean(f.oldPath), (e) => e.child(div().flex_none().text_size(11.5).text_color(c.fg3).child(`from ${splitPath(f.oldPath).name}`)))
      .child(plusMinus(c, f.add, f.del, 12))
      .child(h_flex().ml_auto().gap(8).items_center()
        .child(iconButton(c, "lens-explain-file", "lightbulb", () => { setMode("review"); showPanel("intel"); }, { label: "Explain this change (Review panel)" }))
        .when(f.status !== "deleted" && !d.on, (e) => e.child(iconButton(c, "lens-open-file", "external-link", () => openLocal(`${d.root}/${f.path}`), { label: "Open in its default app" }))));

    let body;
    if (f.folder) body = div().p(20).text_size(13).line_height(1.5).text_color(c.fg3).child("A new folder that is its own git repository, so its files aren't listed here. Open it as a project to review them.");
    else if (!entry || entry.loading) body = v_flex().p(20).child(skeleton(c, 4));
    else if (entry.error) body = div().p(20).child(problem(c, humanizeGit(entry.error, "show this file's changes")));
    else if (entry.diff.binary || (!entry.diff.hunks.length && f.binary)) body = div().p(20).text_size(13).text_color(c.fg3).child("Binary file: no text diff to show.");
    else if (!entry.diff.hunks.length) body = div().p(20).text_size(13).text_color(c.fg3).child(f.status === "renamed" ? "Renamed without content changes." : "No text changes (mode or whitespace only).");
    else {
      const pageSize = this.pages?.[f.path] ?? ROWS_SHOWN;
      let budget = pageSize, shown = 0;
      const blocks = [];
      if (wantSplit && !split) blocks.push(div().text_size(12).text_color(c.fg3).child(`${f.status === "added" ? "New file" : "Deleted file"}: shown as a single column.`));
      entry.diff.hunks.forEach((h, i) => {
        if (budget <= 0) return;
        const { lines, rows } = pageOf(h.lines, budget, split);
        budget -= rows;
        shown += lines.length;
        blocks.push(this.hunk(c, d, f, h, i, lines, split));
      });
      const left = entry.diff.total - shown;
      if (budget <= 0 && left > 0) blocks.push(button(c, "lens-show-all", "secondary", [ic("chevron-down", 13), `Show more (${left.toLocaleString("en-US")} line${left === 1 ? "" : "s"} left)`], (_e, cx) => { this.pages = { ...(this.pages ?? {}), [f.path]: pageSize + 300 }; cx.notify(); }));
      if (entry.diff.truncated) blocks.push(div().text_size(12).text_color(c.fg3).child("This diff is very large; only its first 3,000 lines are shown."));
      body = v_flex().gap(16).px(20).pt(16).pb(32).children(blocks);
    }
    return v_flex().flex_1().min_w(0).min_h(0).h_full()
      .child(header)
      .child(v_flex().id(`lens-diff-${f.path}`).flex_1().min_h(0).overflow_y_scrollbar().child(body));
  }

  hunk(c, d, f, h, i, lines, split) {
    const oldLen = h.lines.filter((l) => l.sign !== "+").length, newLen = h.lines.filter((l) => l.sign !== "-").length;
    // The note belongs to this hunk's text: an edit to it (same counts or not) asks afresh.
    const text = h.lines.map((l) => l.sign + l.code).join("\n").slice(0, 12000);
    const key = `hunk:${d.root}:${f.path}:${hash(text)}`;
    const note = ai.answer(key);
    const noteRow = note
      ? h_flex().gap(10).items_start().px(14).py(10).border_b(1).border_color(c.lineSoft).bg(c.w(0.05))
        .child(ic("lightbulb", 14, c.fg3).mt(3))
        .child(note.status === "error" && note.title
          ? div().flex_1().min_w(0).font_family(F.sans).child(problem(c, note))
          : div().flex_1().text_size(13).line_height(1.5).text_color(note.status === "error" ? c.error : c.fg2)
            .child(note.status === "loading" ? "Reading this hunk…" : note.text))
        .child(note.status === "done" ? aiBadge(c, "AI note") : note.status === "error" ? button(c, `retry-${i}`, "ghost", "Try again", (_e, cx) => { ai.forget(key); ai.ask(key, { prompt: ai.hunkPrompt(f.path, text), cwd: d.root, on: d.on }, cx); }) : div())
      : null;
    // Explain lives in the hunk's header: one quiet control, its cost said in the tooltip.
    const explain = note ? null : h_flex().id(`explain-hunk-${i}`).ml_auto().flex_none().h(24).px(8).gap(6).items_center().rounded(6)
      .font_family(F.sans).text_size(12).font_weight(500).text_color(c.fg3).cursor_pointer()
      .hover((s) => s.bg(c.w(0.05)).text_color(c.fg))
      .tooltip("A one- or two-sentence note on this hunk. Runs Claude on demand, read-only")
      .on_click((_e, cx) => ai.ask(key, { prompt: ai.hunkPrompt(f.path, text), cwd: d.root, on: d.on }, cx))
      .child(ic("lightbulb", 12)).child("Explain");
    const head = h_flex().h(36).gap(12).px(14).items_center().border_b(1).border_color(c.lineSoft).bg(c.w(0.015)).font_family(F.mono).text_size(11.5).text_color(c.fg3)
      .child(div().flex_none().child(`@@ −${h.oldStart},${oldLen} +${h.newStart},${newLen} @@`))
      .child(div().min_w(0).truncate().text_color(c.fg2).child(h.context))
      .when(Boolean(explain), (e) => e.child(explain));
    // Long lines wrap (`highlight` wrap mode): the whole change shows in both layouts, with
    // nothing to scroll sideways. A wrapped line keeps its number on its first row.
    let rows;
    if (split) {
      const cell = (row, side, border) => {
        // The same padding as a filled side: flex gives both sides equal shares of what's left
        // after padding and borders, so an empty side without it pulled the middle line over.
        if (!row) return div().flex_1().min_w(0).pr(12).bg(c.w(0.012)).when(border, (e) => e.border_l(1).border_color(c.lineSoft));
        const changed = row.sign !== " ", removed = row.sign === "-";
        return h_flex().flex_1().min_w(0).pr(12).items_start()
          .when(border, (e) => e.border_l(1).border_color(c.lineSoft))
          .when(changed, (e) => e.bg(A(removed ? c.error : c.success, 0.06)))
          .child(div().w(36).flex_none().pr(10).text_right().text_color(A(c.fg3, 0.6)).child(String(side === "old" ? row.old : row.new)))
          .child(div().w(16).flex_none().text_color(removed ? c.error : c.success).child(changed ? (removed ? "−" : "+") : ""))
          .child(highlight(c, row.code, removed, true));
      };
      // Both sides of a row grow to the taller one (stretch), so their tints and the line
      // between them run the whole height and the next row starts level on both sides.
      rows = v_flex().py(4).font_family(F.mono).text_size(11.5).line_height(1.75)
        .child(h_flex().pb(4).border_b(1).border_color(c.lineSoft).font_family(F.sans).text_size(11).font_weight(600).text_color(c.fg3)
          .child(div().flex_1().pl(12).child("Before")).child(div().flex_1().pl(12).border_l(1).border_color(c.lineSoft).child("After")))
        .children(splitRows(lines).map((r) => h_flex().w_full().items_stretch().child(cell(r.left, "old", false)).child(cell(r.right, "new", true))));
    } else {
      rows = v_flex().id(`hunk-u-${i}`).py(4).font_family(F.mono).text_size(11.5).line_height(1.75)
        .children(lines.map((l) => lineRow(c, { n: l.sign === "-" ? l.old : l.new, sign: l.sign, code: l.code, wrap: true })));
    }
    return v_flex().rounded(10).border(1).border_color(c.lineSoft).bg(c.term).overflow_hidden()
      .child(head).when(Boolean(noteRow), (e) => e.child(noteRow)).child(rows);
  }
}
