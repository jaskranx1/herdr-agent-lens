// The context panel's Git tab, laid out like VS Code's Source Control view: a message box and
// one main button (Commit, or Sync Changes / Publish Branch when there's nothing to commit), then
// collapsible sections: Staged Changes, Changes (stage, unstage, discard per file), Graph (the
// branch tree, graph.js), Branches and GitHub. Data and actions: gitsync.js.

import { div } from "gpui-kit";
import { h_flex, v_flex, InputState, Input } from "gpui-base";
import { checking } from "herdr";
import { C, A, F, ic, badge, button, iconButton, segmented, emptyState, plusMinus, ago, splitPath, stop, skeleton, breathe } from "./kit.js";
import { panelOpen, panelChild, setMode } from "./ctx.js";
import { selectFile } from "./store.js";
import { age } from "./perf.js";
import { sync, refreshSync, pollSync, syncState, unsafeRoot, riskyFiles, isStaged, isUnstaged, loadLog, moreLog, setLogScope, detailOf, loadBranches, loadPr, ghUrl, openUrl, act, checkGhAuth, repoNameFor } from "./gitsync.js";
import { layoutGraph, graphWidth, graphCell, graphContinue, laneColors, ROW_H } from "./graph.js";

const visible = () => panelOpen() && panelChild() === "changes";
const SECTIONS = { staged: true, changes: true, graph: true, branches: false, github: false };
const MAX_ROWS = 300; // per file section; the rest is summed up

/** A change's letter, color and word, VS Code's way: the index side for staged, the work tree's otherwise. */
function look(c, f, where) {
  if (f.xy === "??") return { l: "U", col: c.success, label: "Untracked" };
  if (f.xy === "UU") return { l: "!", col: c.error, label: "Conflict" };
  const ch = where === "staged" ? f.xy[0] : f.xy[1];
  if (ch === "A") return { l: "A", col: c.success, label: "Added" };
  if (ch === "D") return { l: "D", col: c.error, label: "Deleted", gone: true };
  if (ch === "R") return { l: "R", col: c.cyan, label: "Renamed" };
  if (ch === "C") return { l: "C", col: c.cyan, label: "Copied" };
  if (ch === "T") return { l: "T", col: c.champagne, label: "Type changed" };
  return { l: "M", col: c.champagne, label: "Modified" };
}

// File icons by extension (Lucide shapes, file-type colors).
const EXT = {
  js: ["file-code-2", "#e8d44d"], mjs: ["file-code-2", "#e8d44d"], cjs: ["file-code-2", "#e8d44d"], jsx: ["file-code-2", "#61dafb"],
  ts: ["file-code-2", "#3d8fd6"], tsx: ["file-code-2", "#61dafb"], py: ["file-code-2", "#4b8bbe"], rs: ["file-code-2", "#dea584"],
  go: ["file-code-2", "#00add8"], rb: ["file-code-2", "#cc342d"], java: ["file-code-2", "#e76f00"], kt: ["file-code-2", "#a97bff"],
  swift: ["file-code-2", "#f05138"], c: ["file-code-2", "#659ad2"], h: ["file-code-2", "#a074c4"], cpp: ["file-code-2", "#659ad2"],
  cs: ["file-code-2", "#9b4f96"], php: ["file-code-2", "#8892bf"], html: ["file-code-2", "#e34c26"], css: ["file-code-2", "#42a5f5"],
  scss: ["file-code-2", "#cd6799"], vue: ["file-code-2", "#41b883"], svelte: ["file-code-2", "#ff3e00"],
  json: ["braces", "#e8d44d"], md: ["file-text", "#519aba"], mdx: ["file-text", "#519aba"], txt: ["file-text", null],
  yml: ["settings", "#cb4b16"], yaml: ["settings", "#cb4b16"], toml: ["settings", "#9c4221"], lock: ["file", null],
  sh: ["square-terminal", "#89e051"], zsh: ["square-terminal", "#89e051"], bash: ["square-terminal", "#89e051"],
  svg: ["image", "#ffb13b"], png: ["image", "#a074c4"], jpg: ["image", "#a074c4"], jpeg: ["image", "#a074c4"], gif: ["image", "#a074c4"], webp: ["image", "#a074c4"],
};
function fileIcon(c, path) {
  if (path.endsWith("/")) return ic("folder", 13, c.fg3);
  const name = path.split("/").pop().toLowerCase();
  const e = EXT[name.includes(".") ? name.split(".").pop() : ""];
  return ic(e?.[0] ?? "file", 13, e?.[1] ?? c.fg3);
}

export class GitPanel {
  init(_props, cx) {
    this.open = new Set(); // opened commits
    this.sec = { ...SECTIONS };
    try { Object.assign(this.sec, JSON.parse(localStorage.getItem("git.sections") ?? "{}")); } catch {}
    this.hover = null; // the row under the pointer (its actions show)
    this.confirm = null; // a discard or delete waiting for its second click
    this.menu = false; // the commit button's ▾ menu
    this.msg = InputState.new({ placeholder: "Message (Enter to commit)" });
    this.msg.on("submit", (_e, cx) => this.main(cx));
    this.branch = InputState.new({ placeholder: "Create new branch…" });
    this.branch.on("submit", (_e, cx) => this.create(cx));
    // Publishing a repository that has no remote yet.
    this.visibility = "public";
    this.repoName = InputState.new({ placeholder: "repository-name" });
    this.repoName.on("submit", (_e, cx) => this.publish(cx));
    this.repoUrl = InputState.new({ placeholder: "https://github.com/you/name.git" });
    this.repoUrl.on("submit", (_e, cx) => this.connect(cx));
    if (checking()) return;
    refreshSync(cx, 0);
    pollSync(cx, visible, age);
  }

  toggle(id, cx) {
    this.sec[id] = !this.sec[id];
    try { localStorage.setItem("git.sections", JSON.stringify(this.sec)); } catch {}
    cx.notify();
  }

  setHover(on, key, cx) {
    if (on) this.hover = key;
    else if (this.hover === key) this.hover = null;
    else return;
    cx.notify();
  }

  commit(cx, what) {
    const message = this.msg.value().trim();
    if (sync().busy) return;
    act(cx, what, { message });
    if (message) this.msg.set_value("");
  }

  publish(cx) {
    const name = this.repoName.value().trim() || repoNameFor(sync().root);
    if (sync().busy) return;
    act(cx, "publish", { name, visibility: this.visibility });
  }

  connect(cx) {
    const url = this.repoUrl.value().trim();
    if (!url || sync().busy) return;
    act(cx, "connect", { url });
  }

  create(cx) {
    const name = this.branch.value().trim();
    if (!name || sync().busy) return;
    act(cx, "create", { branch: name });
    this.branch.set_value("");
  }

  /** What the main button does now (VS Code's action button). */
  primary() {
    const S = sync(), st = S.st;
    if (st.files.length || !st.oid) return { icon: "check", label: "Commit", run: (cx) => this.commit(cx, "commit"), menu: st.files.length > 0, off: !st.files.length || riskyFiles(this.going()).length > 0 };
    if (!S.remotes.length || st.detached) return { icon: "check", label: "Commit", off: true };
    if (!st.upstream) return { icon: "cloud-upload", label: "Publish Branch", run: (cx) => act(cx, "push") };
    if (st.ahead || st.behind) return { icon: "refresh-cw", label: `Sync Changes${st.behind ? ` ${st.behind}↓` : ""}${st.ahead ? ` ${st.ahead}↑` : ""}`, run: (cx) => act(cx, "sync") };
    return { icon: "check", label: "Commit", off: true };
  }
  main(cx) { const p = this.primary(); if (!p.off && p.run && !sync().busy) p.run(cx); }

  /** The files a commit would take: the staged ones, or all of them when none are staged. */
  going() {
    const files = sync().st.files, staged = files.filter(isStaged);
    return staged.length ? staged : files;
  }

  render(cx) {
    const c = C();
    // Hidden (another panel tab, or the panel closed): nothing to build.
    if (!visible() && !checking()) return div().size_full().bg(c.side);
    refreshSync(cx, age(3000));
    const S = sync();
    let body;
    if (S.error === "no-folder") body = this.empty(c, "No folder", "Open a tab in a project folder to see its git state.");
    else if (S.error === "not-a-repo") body = this.empty(c, "Not a git repository", "This folder isn't tracked by git yet. Run “git init” (or ask your agent) to start tracking it.");
    else if (!S.st) body = S.error ? this.empty(c, "Couldn't read git", S.error) : v_flex().p(16).child(skeleton(c, 4));
    else body = this.view(c, cx);
    return v_flex().id("lens-git").size_full().bg(c.side)
      .child(this.titleBar(c, cx))
      .child(v_flex().id("lens-git-body").flex_1().min_h(0).overflow_y_scrollbar().pb(16).child(body));
  }

  empty(c, title, text) {
    return div().pt(40).px(16).child(emptyState(c, ic("folder-git-2", 20), title, text));
  }

  // ── Title bar: SOURCE CONTROL, the branch and its sync state, quick actions ──

  titleBar(c, cx) {
    const S = sync(), st = S.st, busy = Boolean(S.busy);
    const tool = (id, icon, label, on, enabled = true) => iconButton(c, id, icon, (_e, cx) => { if (enabled && !busy) on(cx); }, { size: 24, iconSize: 14, label });
    const ready = st && !S.error && !unsafeRoot();
    const bar = h_flex().flex_none().h(32).pl(14).pr(8).gap(2).items_center()
      .child(div().flex_1().text_size(11).font_weight(700).text_color(c.fg2).child("SOURCE CONTROL"))
      .when(ready && S.remotes.length > 0, (e) => e
        .child(tool("lens-git-t-fetch", "refresh-cw", "Fetch (check GitHub for new commits)", (cx) => act(cx, "fetch")))
        .when(Boolean(st.upstream), (x) => x.child(tool("lens-git-t-pull", "arrow-down", st.behind ? `Pull ${st.behind}` : "Pull", (cx) => act(cx, st.ahead && st.behind ? "rebase" : "pull"))))
        .when(!st.detached && Boolean(st.oid), (x) => x.child(tool("lens-git-t-push", "arrow-up", st.upstream ? (st.ahead ? `Push ${st.ahead}` : "Push") : "Publish Branch", (cx) => act(cx, "push")))));
    // The branch, like VS Code's status bar item: click for the branch list.
    const repo = ready && h_flex().id("lens-git-repo").flex_none().h(24).mx(8).px(6).gap(6).items_center().rounded(5).cursor_pointer()
      .hover((s) => s.bg(c.w(0.04)))
      .tooltip(S.remotes.length ? (S.fetchedAt ? `Last fetched ${ago(Date.now() - S.fetchedAt)} ago` : "Never fetched") : "Not connected to a remote")
      .on_click((_e, cx) => { if (!this.sec.branches) this.toggle("branches", cx); })
      .child(ic("git-branch", 13, c.fg3))
      .child(div().min_w(0).truncate().font_family(F.mono).text_size(12).font_weight(600).text_color(c.fg)
        .child(st.detached ? `detached at ${(st.oid ?? "").slice(0, 7)}` : st.head))
      .when(Boolean(st.upstream) && (st.ahead > 0 || st.behind > 0), (e) => e.child(div().flex_none().font_family(F.mono).text_size(11).text_color(c.fg2)
        .child(`${st.behind}↓ ${st.ahead}↑`)))
      .when(Boolean(st.upstream) && !st.ahead && !st.behind, (e) => e.child(ic("cloud-check", 13, c.success)))
      .when(!st.upstream && Boolean(st.oid) && !st.detached, (e) => e.child(ic("cloud-upload", 13, c.fg3)))
      .child(div().flex_1())
      .child(ic("chevron-down", 12, c.fg3));
    return v_flex().flex_none()
      .child(bar)
      .when(Boolean(repo), (e) => e.child(repo))
      // VS Code's progress line while something runs.
      .child(busy ? breathe(div().h(2).mx(14).mt(4).rounded(1).bg(c.pink), 0.3, 900) : div().h(2).mt(4));
  }

  // ── The view ───────────────────────────────────────────────────────────────

  view(c, cx) {
    const S = sync(), st = S.st, state = syncState();
    if (state.id === "unsafe") return v_flex().px(12).pt(8).gap(10)
      .child(this.notice(c, c.error, "triangle-alert", state.title, state.body))
      .child(this.unsafeBox(c));
    const staged = st.files.filter(isStaged), changes = st.files.filter(isUnstaged);
    return v_flex()
      .child(this.commitArea(c, cx, state))
      .when(state.id === "no-remote", (e) => e.child(div().px(12).pb(10).child(this.publishBox(c, cx))))
      .when(staged.length > 0, (e) => e.child(this.fileSection(c, cx, "staged", "Staged Changes", staged)))
      .child(this.fileSection(c, cx, "changes", "Changes", changes))
      .when(Boolean(st.oid), (e) => e.child(this.graphSection(c, cx)))
      .child(this.branchSection(c, cx))
      .when(Boolean(S.gh), (e) => e.child(this.githubSection(c, cx)));
  }

  notice(c, col, icon, title, body) {
    return h_flex().p(10).gap(8).items_start().rounded(6).border(1).border_color(A(col, 0.3)).bg(A(col, 0.06))
      .child(div().mt(1).child(ic(icon, 14, col)))
      .child(v_flex().min_w(0).flex_1()
        .child(div().text_size(12).font_weight(700).text_color(col).child(title))
        .when(Boolean(body), (e) => e.child(div().mt(2).text_size(11.5).line_height(1.45).text_color(c.fg2).child(body))));
  }

  commitArea(c, cx, state) {
    const S = sync(), st = S.st, busy = S.busy;
    const p = this.primary();
    const off = p.off || Boolean(busy);
    const busyLabel = { commit: "Committing…", "commit-push": "Committing & Pushing…", "commit-sync": "Committing & Syncing…", sync: "Syncing…", push: "Pushing…", pull: "Pulling…", rebase: "Pulling…", fetch: "Fetching…", stage: "Staging…", unstage: "Unstaging…", discard: "Discarding…" }[busy];
    const fg = c.t.accent_foreground ?? "#2a0f1c";
    const half = (id) => h_flex().id(id).h_full().items_center().justify_center().on_mouse_down("left", stop)
      .when(!off, (e) => e.cursor_pointer().hover((s) => s.bg(A("#ffffff", 0.12))));
    const btn = h_flex().h(28).rounded(5).overflow_hidden()
      .bg(off ? c.w(0.06) : c.pink).text_color(off ? c.fg3 : fg).text_size(12.5).font_weight(600)
      .child(half("lens-git-main").flex_1().gap(6)
        .when(!off, (e) => e.on_click((_e, cx) => { this.menu = false; p.run(cx); }))
        .child(ic(p.icon, 14)).child(busyLabel ?? p.label))
      .when(Boolean(p.menu), (e) => e
        .child(div().w(1).h(16).bg(off ? c.w(0.08) : A(fg, 0.25)))
        .child(half("lens-git-menu").w(28)
          .when(!off, (x) => x.on_click((_e, cx) => { this.menu = !this.menu; cx.notify(); }))
          .child(ic("chevron-down", 13))));
    const hasRemote = S.remotes.length > 0 && !st.detached;
    const item = (id, icon, label, what, enabled = true) => h_flex().id(id).h(26).px(10).gap(8).items_center().rounded(4).text_size(12)
      .text_color(enabled ? c.fg : c.fg3).when(enabled, (e) => e.cursor_pointer().hover((s) => s.bg(A(c.pink, 0.14))))
      .on_mouse_down("left", stop)
      .when(enabled, (e) => e.on_click((_e, cx) => { this.menu = false; this.commit(cx, what); }))
      .child(ic(icon, 13, enabled ? c.fg2 : c.fg3)).child(label);
    const menu = this.menu && p.menu && !off && v_flex().mt(4).p(4).rounded(6).border(1).border_color(c.line).bg(c.float)
      .child(item("lens-git-m-commit", "check", "Commit", "commit"))
      .child(item("lens-git-m-push", "arrow-up", "Commit & Push", "commit-push", hasRemote))
      .child(item("lens-git-m-sync", "refresh-cw", "Commit & Sync", "commit-sync", hasRemote && Boolean(st.upstream)));
    const risky = st.files.length ? riskyFiles(this.going()) : [];
    const staged = st.files.some(isStaged);
    return v_flex().px(12).pt(2).pb(10).gap(8)
      .child(div().id("lens-git-msg").h(30).px(8).flex().items_center().rounded(5).border(1).border_color(c.line).bg(c.w(0.03)).cursor_text().on_mouse_down("left", stop)
        .child(Input.new(this.msg).w_full().h_full().text_size(12.5).text_color(c.fg)))
      .child(btn)
      .when(Boolean(menu), (e) => e.child(menu))
      .when(st.files.length > 0 && !risky.length, (e) => e.child(div().text_size(11).text_color(c.fg3)
        .child(staged ? "Commits only the staged changes." : "Nothing staged: Commit takes every change (like VS Code's smart commit).")))
      .when(risky.length > 0, (e) => e.child(this.notice(c, c.error, "triangle-alert", "Private files in this change",
        `${risky.slice(0, 4).join(", ")}${risky.length > 4 ? ` and ${risky.length - 4} more` : ""} look like keys, passwords or history. Add them to .gitignore (or unstage them) before committing.`)))
      .when(state.id === "detached", (e) => e.child(this.notice(c, c.warning, "triangle-alert", state.title, state.body)))
      .when(Boolean(S.msg), (e) => e.child(this.message(c, cx)));
  }

  message(c, cx) {
    const m = sync().msg, err = m.kind === "error";
    const col = err ? c.error : c.success;
    return h_flex().p(8).gap(8).items_start().rounded(6).border(1).border_color(A(col, 0.25)).bg(A(col, 0.06))
      .child(div().mt(1).child(ic(err ? "circle-alert" : "circle-check", 13, col)))
      .child(div().flex_1().min_w(0).text_size(11.5).line_height(1.45).text_color(c.fg2).child(m.text))
      .when(m.retry === "rebase", (e) => e.child(button(c, "lens-git-rebase", "warm", "Pull with rebase", (_e, cx) => act(cx, "rebase"))))
      .child(iconButton(c, "lens-git-msg-x", "x", (_e, cx) => { sync().msg = null; cx.notify(); }, { size: 20, iconSize: 11, label: "Dismiss" }));
  }

  // ── Sections ───────────────────────────────────────────────────────────────

  /** A VS Code section header: chevron, CAPS title, actions (on hover, or always), count. */
  header(c, cx, id, title, { count, actions = [], always = false, extra } = {}) {
    const open = this.sec[id], key = `sec:${id}`;
    const show = always || this.hover === key;
    return h_flex().id(`lens-git-sec-${id}`).h(24).pl(6).pr(8).gap(4).items_center().cursor_pointer()
      .hover((s) => s.bg(c.w(0.03)))
      .on_hover((h, cx) => this.setHover(h, key, cx))
      .on_click((_e, cx) => this.toggle(id, cx))
      .child(ic(open ? "chevron-down" : "chevron-right", 13, c.fg3))
      .child(div().flex_none().text_size(11).font_weight(700).text_color(c.fg2).child(title.toUpperCase()))
      .when(Boolean(extra), (e) => e.child(extra))
      .child(div().flex_1())
      .when(show, (e) => e.children(actions))
      .when(count != null, (e) => e.child(h_flex().h(17).min_w(17).px(5).flex_none().items_center().justify_center().rounded_full()
        .bg(c.w(0.1)).font_family(F.mono).text_size(10.5).font_weight(600).text_color(c.fg2).child(String(count))));
  }

  rowAction(c, id, icon, label, on) {
    return div().id(id).size(20).flex_none().flex().items_center().justify_center().rounded(4).cursor_pointer()
      .text_color(c.fg2).hover((s) => s.bg(c.w(0.08)).text_color(c.fg))
      .tooltip(label).on_mouse_down("left", stop)
      .on_click((e, cx) => { cx.stop_propagation(); on(cx); })
      .child(ic(icon, 13));
  }

  /** A "Discard?" asking for the second click. */
  confirmChip(c, id, label, on) {
    return h_flex().id(id).h(18).px(6).flex_none().items_center().rounded(4).cursor_pointer()
      .bg(A(c.error, 0.15)).text_size(11).font_weight(700).text_color(c.error).hover((s) => s.bg(A(c.error, 0.25)))
      .on_mouse_down("left", stop).on_click((e, cx) => { cx.stop_propagation(); this.confirm = null; on(cx); })
      .child(label);
  }

  fileSection(c, cx, where, title, files) {
    const S = sync(), busy = Boolean(S.busy), staged = where === "staged";
    const ck = `all:${where}`;
    const actions = staged
      ? [this.rowAction(c, "lens-git-unstage-all", "minus", "Unstage All Changes", (cx) => !busy && act(cx, "unstage", { all: true }))]
      : files.length ? [
        this.rowAction(c, "lens-git-review-all", "git-compare-arrows", "Review All Changes", () => setMode("review")),
        this.confirm === ck
          ? this.confirmChip(c, "lens-git-discard-all-ok", "Discard all?", (cx) => !busy && act(cx, "discard", { all: true }))
          : this.rowAction(c, "lens-git-discard-all", "undo-2", "Discard All Changes", (cx) => { this.confirm = ck; cx.notify(); }),
        this.rowAction(c, "lens-git-stage-all", "plus", "Stage All Changes", (cx) => !busy && act(cx, "stage", { all: true })),
      ] : [];
    const shown = files.slice(0, MAX_ROWS);
    return v_flex()
      .child(this.header(c, cx, where, title, { count: files.length, actions, always: this.confirm === ck }))
      .when(this.sec[where], (e) => e
        .when(!files.length, (x) => x.child(div().pl(26).pr(12).py(4).text_size(11.5).text_color(c.fg3)
          .child(S.st.files.length ? "Everything is staged." : "No changes. Your folder matches the last commit.")))
        .children(shown.map((f, i) => this.fileRow(c, cx, f, where, i)))
        .when(files.length > shown.length, (x) => x.child(div().pl(26).py(2).text_size(11).text_color(c.fg3).child(`and ${files.length - shown.length} more`))));
  }

  fileRow(c, cx, f, where, i) {
    const S = sync(), busy = Boolean(S.busy);
    const key = `${where}:${f.path}`, hov = this.hover === key, asking = this.confirm === key;
    const s = look(c, f, where);
    const folder = f.path.endsWith("/");
    const { dir, name } = splitPath(folder ? f.path.slice(0, -1) : f.path);
    const actions = where === "staged"
      ? [this.rowAction(c, `lens-gf-u-${i}`, "minus", "Unstage Changes", (cx) => !busy && act(cx, "unstage", { files: [f] }))]
      : [
        asking
          ? this.confirmChip(c, `lens-gf-dok-${i}`, f.xy === "??" ? "Delete?" : "Discard?", (cx) => !busy && act(cx, "discard", { files: [f] }))
          : this.rowAction(c, `lens-gf-d-${i}`, "undo-2", f.xy === "??" ? "Delete this new file" : "Discard Changes", (cx) => { this.confirm = key; cx.notify(); }),
        this.rowAction(c, `lens-gf-s-${i}`, "plus", "Stage Changes", (cx) => !busy && act(cx, "stage", { files: [f] })),
      ];
    let nameEl = div().flex_none().max_w(180).truncate().text_size(12.5).text_color(s.col).child(folder ? `${name}/` : name);
    if (s.gone) nameEl = nameEl.line_through();
    return h_flex().id(`lens-gf-${where}-${i}`).h(22).pl(24).pr(8).gap(6).items_center().cursor_pointer()
      .hover((x) => x.bg(c.w(0.04)))
      .on_hover((h, cx) => this.setHover(h, key, cx))
      .tooltip(`${f.path} • ${s.label}`)
      .on_click(() => { if (S.root) selectFile(S.root, f.path.replace(/\/$/, "")); setMode("review"); })
      .child(fileIcon(c, f.path))
      .child(nameEl)
      .child(div().min_w(0).flex_1().truncate().text_size(11).text_color(c.fg3).child(dir))
      .when(hov || asking, (e) => e.children(actions))
      .child(div().w(12).flex_none().text_right().font_family(F.mono).text_size(11).font_weight(700).text_color(s.col).child(s.l));
  }

  // ── Graph: the branch tree (graph.js) ──────────────────────────────────────

  graphSection(c, cx) {
    const S = sync(), L = S.log;
    const all = L.scope === "all";
    const scope = h_flex().id("lens-git-scope").h(18).px(6).ml(6).gap(4).items_center().rounded(4).cursor_pointer()
      .border(1).border_color(c.lineSoft).text_size(10.5).font_weight(600).text_color(c.fg3)
      .hover((s) => s.text_color(c.fg).bg(c.w(0.05)))
      .tooltip(all ? "Showing every branch. Click for the current branch only." : "Showing the current branch. Click for every branch.")
      .on_mouse_down("left", stop)
      .on_click((e, cx) => { cx.stop_propagation(); setLogScope(cx, all ? "branch" : "all"); cx.notify(); })
      .child(ic("git-branch", 10)).child(all ? "All" : "Current");
    const actions = [this.rowAction(c, "lens-git-g-fetch", "refresh-cw", "Fetch", (cx) => !S.busy && act(cx, "fetch"))];
    const head = this.header(c, cx, "graph", "Graph", { actions, extra: this.sec.graph ? scope : null });
    if (!this.sec.graph) return head;
    loadLog(cx);
    if (!L.items.length) return v_flex().child(head).child(div().px(16).child(L.loading ? skeleton(c, 4) : div()));
    // The tree is laid out once per load, not on every redraw.
    if (this.graphFor !== L.items) { this.graphFor = L.items; this.rows = layoutGraph(L.items); this.gw = graphWidth(this.rows); }
    const ring = (col) => div().size(8).flex_none().rounded_full().border(1.5).border_color(col);
    const legend = h_flex().pl(26).pr(8).pb(4).gap(10).flex_wrap().text_size(10.5).text_color(c.fg3)
      .child(h_flex().gap(4).items_center().child(div().size(8).rounded_full().bg(c.fg3)).child("pushed"))
      .child(h_flex().gap(4).items_center().child(ring(c.fg3)).child("not pushed"))
      .when(L.incoming.size > 0, (e) => e.child(h_flex().gap(4).items_center().child(ring(c.warning)).child("to pull")));
    return v_flex().child(head).child(legend)
      .child(v_flex().pl(10).children(L.items.map((x, i) => this.commitRow(c, cx, x, this.rows[i]))))
      .when(L.more, (e) => e.child(h_flex().id("lens-git-more").h(24).pl(26).items_center().cursor_pointer().text_size(11.5).text_color(c.fg3)
        .hover((s) => s.text_color(c.fg).bg(c.w(0.03)))
        .on_click((_e, cx) => moreLog(cx))
        .child(L.loading ? "Loading…" : "Load more commits…")));
  }

  kindOf(x) {
    const L = sync().log;
    return L.incoming.has(x.sha) ? "incoming" : L.localOnly.has(x.sha) || L.mine.has(x.sha) ? "local" : "pushed";
  }

  /** Ref badges, VS Code's way: a local branch and its remote copy at one commit share a badge. */
  refBadges(c, x, laneColor) {
    const S = sync();
    const names = x.refs.map((r) => r.replace(/^HEAD -> /, "")).filter((r) => r !== "HEAD" && !r.endsWith("/HEAD"));
    const remoteOf = (r) => S.remotes.find((m) => r.startsWith(`${m.name}/`));
    const out = [], used = new Set();
    for (const r of names) {
      if (used.has(r)) continue;
      if (r.startsWith("tag: ")) { out.push({ name: r.slice(5), tag: true }); continue; }
      const m = remoteOf(r);
      if (m) {
        const local = r.slice(m.name.length + 1);
        if (names.includes(local)) continue; // shown with the local one
        out.push({ name: r, remote: true });
      } else {
        const synced = S.remotes.some((m2) => names.includes(`${m2.name}/${r}`));
        out.push({ name: r, local: true, synced, head: x.refs.includes(`HEAD -> ${r}`) });
        if (synced) S.remotes.forEach((m2) => used.add(`${m2.name}/${r}`));
      }
    }
    return out.slice(0, 2).map((b) => {
      const col = b.tag ? c.champagne : laneColor;
      return h_flex().h(16).px(5).gap(3).flex_none().items_center().rounded(8).max_w(120)
        .bg(b.remote ? A(col, 0.18) : col).text_color(b.remote ? col : c.side).font_family(F.mono).text_size(10).font_weight(600)
        .child(ic(b.tag ? "tag" : b.remote ? "cloud" : b.head ? "circle-check" : "git-branch", 10))
        .child(div().truncate().child(b.name))
        .when(Boolean(b.synced), (e) => e.child(ic("cloud", 10)));
    });
  }

  commitRow(c, cx, x, row) {
    const S = sync();
    const open = this.open.has(x.sha);
    const kind = this.kindOf(x);
    const head = x.sha === S.st.oid;
    const laneColor = laneColors(c)[row.color % laneColors(c).length];
    const tip = kind === "local" ? "Committed here, not pushed yet" : kind === "incoming" ? "On the remote, not pulled yet" : "Pushed";
    let el = v_flex()
      .child(h_flex().id(`lens-c-${x.sha}`).h(ROW_H).pr(8).gap(6).items_center().cursor_pointer()
        .when(open, (e) => e.bg(c.w(0.04))).hover((s) => s.bg(c.w(0.04)))
        .tooltip(`${x.subject}\n${x.short} · ${x.author} · ${ago(Date.now() - x.at)} ago\n${tip}${head ? " · you are here" : ""}`)
        .on_click((_e, cx) => { open ? this.open.delete(x.sha) : this.open.add(x.sha); cx.notify(); })
        .child(graphCell(c, row, this.gw, { kind, head }))
        .child(h_flex().min_w(0).flex_1().gap(6).items_center().overflow_hidden()
          .child(div().min_w(0).truncate().text_size(12.5).font_weight(head ? 700 : 400).text_color(kind === "incoming" ? c.fg2 : c.fg).child(x.subject))
          .child(div().flex_none().max_w(90).truncate().text_size(11).text_color(c.fg3).child(x.author)))
        .children(this.refBadges(c, x, laneColor)));
    if (open) el = el.child(this.commitDetail(c, cx, x, row));
    return el;
  }

  commitDetail(c, cx, x, row) {
    const d = detailOf(cx, x.sha);
    const S = sync();
    const pushed = this.kindOf(x) !== "local";
    return div().relative()
      .child(graphContinue(c, row, this.gw))
      .child(v_flex().pl(this.gw + 6).pr(8).pt(2).pb(8).gap(4)
        .child(h_flex().gap(6).items_center().text_size(11).text_color(c.fg3)
          .child(div().font_family(F.mono).child(x.short))
          .child(div().min_w(0).truncate().child(`${x.author} · ${ago(Date.now() - x.at)} ago`)))
        .when(d.loading, (e) => e.child(skeleton(c, 2)))
        .when(!d.loading && Boolean(d.body) && d.body !== x.subject, (e) => e.child(div().text_size(11.5).line_height(1.5).text_color(c.fg2).child(d.body)))
        .when(!d.loading && d.files.length > 0, (e) => e.child(v_flex().children(d.files.slice(0, 30).map((f) => {
          const { dir, name } = splitPath(f.path);
          return h_flex().h(20).gap(6).items_center()
            .child(fileIcon(c, f.path))
            .child(div().flex_none().max_w(160).truncate().text_size(12).text_color(c.fg).child(name))
            .child(div().min_w(0).flex_1().truncate().text_size(10.5).text_color(c.fg3).child(dir))
            .child(f.add == null ? div().text_size(10.5).text_color(c.fg3).child("binary") : plusMinus(c, f.add, f.del, 10.5));
        }))))
        .when(d.files.length > 30, (e) => e.child(div().text_size(11).text_color(c.fg3).child(`and ${d.files.length - 30} more files`)))
        .when(x.parents.length > 1, (e) => e.child(div().text_size(11).text_color(c.fg3).child(`Merge commit: joins ${x.parents.length} lines of work.`)))
        .child(h_flex().gap(4).flex_wrap()
          .child(button(c, `lens-c-copy-${x.sha}`, "ghost", [ic(this.copied === x.sha ? "check" : "copy", 12), "Copy hash"], (_e, cx) => { cx.write_to_clipboard(x.sha); this.copied = x.sha; cx.notify(); }))
          .when(Boolean(S.gh) && pushed, (e) => e.child(button(c, `lens-c-gh-${x.sha}`, "ghost", [ic("external-link", 12), "Open on GitHub"], () => openUrl(ghUrl("commit", x.sha)))))));
  }

  // ── Branches ───────────────────────────────────────────────────────────────

  branchSection(c, cx) {
    const S = sync(), B = S.branches, busy = Boolean(S.busy);
    const head = this.header(c, cx, "branches", "Branches", { count: B.local.length || null });
    if (!this.sec.branches) return head;
    loadBranches(cx);
    const create = h_flex().pl(24).pr(8).py(4).gap(6)
      .child(div().id("lens-git-branch-name").flex_1().min_w(0).h(26).px(8).flex().items_center().rounded(5).border(1).border_color(c.line).bg(c.w(0.03)).cursor_text().on_mouse_down("left", stop)
        .child(Input.new(this.branch).w_full().h_full().font_family(F.mono).text_size(12).text_color(c.fg)))
      .child(button(c, "lens-git-create", "secondary", [ic("plus", 12), "Create"], (_e, cx) => this.create(cx), { disabled: busy }));
    const label = (t) => div().pl(26).pt(6).pb(2).text_size(10.5).font_weight(700).text_color(c.fg3).child(t);
    return v_flex().child(head).child(create)
      .children(B.local.map((b) => this.branchRow(c, cx, b, false)))
      .when(B.remote.length > 0, (e) => e.child(label("REMOTE ONLY")).children(B.remote.map((b) => this.branchRow(c, cx, b, true))))
      .when(B.loading && !B.local.length, (e) => e.child(div().px(16).child(skeleton(c, 3))));
  }

  branchRow(c, cx, b, remote) {
    const S = sync(), busy = Boolean(S.busy);
    const key = `br:${b.name}`, hov = this.hover === key, asking = this.confirm === key;
    return h_flex().id(`lens-b-${remote ? "r" : "l"}-${b.name}`).h(24).pl(24).pr(8).gap(6).items_center()
      .when(b.current, (e) => e.bg(A(c.pink, 0.07)))
      .when(!b.current, (e) => e.cursor_pointer().hover((s) => s.bg(c.w(0.04))))
      .on_hover((h, cx) => this.setHover(h, key, cx))
      .tooltip(`${b.current ? "You're on this branch" : remote ? `Check out ${b.name}` : `Switch to ${b.name}`} · ${b.subject} (${ago(Date.now() - b.at)} ago)`)
      .when(!b.current && !busy, (e) => e.on_click((_e, cx) => act(cx, remote ? "track" : "switch", { branch: b.name })))
      .child(ic(b.current ? "circle-check" : remote ? "cloud" : "git-branch", 13, b.current ? c.pink : c.fg3))
      .child(div().min_w(0).flex_1().truncate().font_family(F.mono).text_size(12).font_weight(b.current ? 700 : 400).text_color(b.current ? c.fg : c.fg2).child(b.name))
      .when(!remote && (b.ahead > 0 || b.behind > 0), (e) => e.child(div().flex_none().font_family(F.mono).text_size(10.5).text_color(c.fg2).child(`${b.behind}↓ ${b.ahead}↑`)))
      .when(!remote && b.gone, (e) => e.child(div().flex_none().text_size(10.5).text_color(c.warning).child("gone")))
      .when(!remote && !b.upstream && !b.gone, (e) => e.child(div().flex_none().text_size(10.5).text_color(c.fg3).child("local")))
      .when(!hov && !asking, (e) => e.child(div().flex_none().w(28).text_right().text_size(10.5).text_color(c.fg3).child(ago(Date.now() - b.at))))
      .when(!remote && !b.current && (hov || asking), (e) => e.child(asking
        ? this.confirmChip(c, `lens-b-del-${b.name}`, "Delete?", (cx) => !busy && act(cx, "delete", { branch: b.name }))
        : this.rowAction(c, `lens-b-x-${b.name}`, "x", "Delete Branch (only if merged)", (cx) => { this.confirm = key; cx.notify(); })));
  }

  // ── GitHub ─────────────────────────────────────────────────────────────────

  githubSection(c, cx) {
    const S = sync(), st = S.st;
    const extra = div().ml(6).min_w(0).truncate().font_family(F.mono).text_size(10.5).text_color(c.fg3).child(`${S.gh.owner}/${S.gh.repo}`);
    const actions = S.ghCli === true ? [this.rowAction(c, "lens-git-pr-refresh", "refresh-cw", "Refresh pull request", (cx) => loadPr(cx, true))] : [];
    const head = this.header(c, cx, "github", "GitHub", { extra, actions });
    if (!this.sec.github) return head;
    loadPr(cx);
    const pr = S.pr;
    const link = (id, icon, label, url) => h_flex().id(id).h(22).pl(24).pr(8).gap(6).items_center().cursor_pointer().text_size(12).text_color(c.fg2)
      .hover((s) => s.bg(c.w(0.04)).text_color(c.fg)).on_click(() => openUrl(url))
      .child(ic(icon, 13, c.fg3)).child(label).child(div().flex_1()).child(ic("external-link", 11, c.fg3));
    let prRow = null;
    if (pr.data) {
      const d = pr.data, ch = d.checks;
      const stateCol = d.state === "MERGED" ? c.purple : d.state === "CLOSED" ? c.error : d.isDraft ? c.fg3 : c.success;
      prRow = v_flex().id("lens-git-pr").mx(12).mb(6).p(8).gap(6).rounded(6).border(1).border_color(c.lineSoft).bg(c.w(0.02)).cursor_pointer().hover((s) => s.bg(c.w(0.04)))
        .on_click(() => openUrl(d.url))
        .child(h_flex().gap(8).items_center()
          .child(ic(d.state === "MERGED" ? "git-merge" : "git-pull-request", 14, stateCol))
          .child(div().min_w(0).flex_1().truncate().text_size(12).font_weight(600).text_color(c.fg).child(`#${d.number} ${d.title}`)))
        .child(h_flex().gap(6).flex_wrap()
          .child(badge(c, stateCol, d.isDraft && d.state === "OPEN" ? "Draft" : d.state[0] + d.state.slice(1).toLowerCase()))
          .when(ch.total > 0, (e) => e.child(badge(c, ch.bad ? c.error : ch.pending ? c.warning : c.success, ch.bad ? `${ch.bad} checks failing` : ch.pending ? `${ch.pending} checks running` : `${ch.ok} checks passed`)))
          .when(d.reviewDecision === "APPROVED", (e) => e.child(badge(c, c.success, "Approved")))
          .when(d.reviewDecision === "CHANGES_REQUESTED", (e) => e.child(badge(c, c.warning, "Changes requested"))));
    }
    const canPr = st.upstream && !st.detached;
    return v_flex().child(head)
      .when(Boolean(prRow), (e) => e.child(prRow))
      .when(!pr.data && canPr && (pr.none || S.ghCli === false), (e) => e.child(link("lens-git-new-pr", "git-pull-request", `Create Pull Request for ${st.head}`, ghUrl("compare", st.head))))
      .when(Boolean(pr.error), (e) => e.child(div().pl(26).pr(8).text_size(11).text_color(c.warning).child(pr.error)))
      .child(link("lens-gh-repo", "folder-git-2", "Repository", ghUrl("repo")))
      .when(Boolean(st.upstream), (e) => e.child(link("lens-gh-commits", "history", "Commits on GitHub", ghUrl("commits", st.head))))
      .child(link("lens-gh-pulls", "git-pull-request", "Pull Requests", ghUrl("pulls")))
      .child(link("lens-gh-actions", "activity", "Actions", ghUrl("actions")))
      .child(link("lens-gh-issues", "circle-alert", "Issues", ghUrl("issues")))
      .when(S.ghCli === false, (e) => e.child(div().pl(26).pr(8).pt(4).text_size(11).line_height(1.4).text_color(c.fg3)
        .child("Install the GitHub CLI (“brew install gh”, then “gh auth login”) to see this branch's pull request, reviews and checks here.")));
  }

  // ── Special states ─────────────────────────────────────────────────────────

  /** The repository is a whole home folder: what's going on and how to undo it. Nothing to click. */
  unsafeBox(c) {
    const S = sync();
    return v_flex().p(12).gap(8).rounded(6).border(1).border_color(A(c.error, 0.3)).bg(A(c.error, 0.05))
      .child(div().text_size(12).font_weight(700).text_color(c.fg).child(`${S.st.files.length}${S.st.files.length >= 50 ? "+" : ""} items here would be committed, for example:`))
      .child(v_flex().gap(2).children(S.st.files.slice(0, 5).map((f) => div().truncate().font_family(F.mono).text_size(11.5).text_color(c.fg2).child(f.path))))
      .child(div().text_size(11.5).line_height(1.45).text_color(c.fg2).child("To undo a git init made here by mistake, run this in a terminal (it removes only git's data, not your files):"))
      .child(h_flex().h(28).px(8).items_center().rounded(5).bg(c.term).font_family(F.mono).text_size(12).text_color(c.champagne).child(`rm -rf "${S.root}/.git"`))
      .child(div().text_size(11).text_color(c.fg3).child("Then open your project's own folder in a tab: the Git panel follows the tab you're in."));
  }

  /** No remote yet: create the GitHub repository and push (GitHub CLI), or connect one made on the web. */
  publishBox(c, cx) {
    const S = sync(), st = S.st, busy = Boolean(S.busy);
    checkGhAuth(cx);
    const name = repoNameFor(S.root);
    if (this.nameFor !== S.root) { this.nameFor = S.root; cx.spawn(async () => this.repoName.set_value(name)); }
    const field = (id, state) => div().id(id).h(28).px(8).flex().items_center().rounded(5).border(1).border_color(c.line).bg(c.w(0.03)).cursor_text().on_mouse_down("left", stop)
      .child(Input.new(state).w_full().h_full().font_family(F.mono).text_size(12).text_color(c.fg));
    const local = !S.on, gh = local && S.ghAuth.ok === true;
    const visPick = segmented(c, "lens-git-vis", [{ id: "public", label: "Public" }, { id: "private", label: "Private" }], this.visibility, (id, cx) => { this.visibility = id; cx.notify(); }, { fill: false });
    const noCommit = !st.oid;
    let body = v_flex().gap(8)
      .child(h_flex().gap(6).items_center().child(ic("cloud-upload", 14, c.pink)).child(div().text_size(12.5).font_weight(700).text_color(c.fg).child("Publish to GitHub")))
      .when(noCommit, (e) => e.child(div().text_size(11.5).text_color(c.warning).child("Make a first commit above, then publish.")));
    if (gh) {
      body = body
        .child(div().text_size(11.5).line_height(1.45).text_color(c.fg2).child("Creates the repository on your GitHub account and pushes this branch, in one step."))
        .child(field("lens-git-repo-name", this.repoName))
        .child(h_flex().gap(8).items_center().justify_between()
          .child(visPick)
          .child(button(c, "lens-git-publish", "primary", [ic("cloud-upload", 13), S.busy === "publish" ? "Publishing…" : "Publish"], (_e, cx) => this.publish(cx), { disabled: busy || noCommit })))
        .child(div().text_size(11).text_color(c.fg3).child(this.visibility === "public" ? "Anyone can see a public repository. Check it holds no passwords, keys or private files." : "Only you (and people you invite) can see it."));
    } else {
      const step = (n, text, extra) => h_flex().gap(8).items_center()
        .child(div().size(18).flex_none().rounded_full().bg(c.w(0.06)).flex().items_center().justify_center().text_size(10.5).font_weight(700).text_color(c.fg2).child(n))
        .child(div().flex_1().text_size(11.5).text_color(c.fg2).child(text))
        .when(Boolean(extra), (e) => e.child(extra));
      body = body
        .child(div().text_size(11.5).line_height(1.45).text_color(c.fg2).child(local && S.ghAuth.ok === false && S.ghCli
          ? "Sign in to the GitHub CLI for one-click publishing (run “gh auth login” in a terminal), or do it in two steps:"
          : "Two steps (or install the GitHub CLI, “brew install gh”, for one click):"))
        .child(step("1", "Create an empty repository (no README) on GitHub.", button(c, "lens-git-gh-new", "secondary", [ic("external-link", 12), "Open"], () => openUrl(`https://github.com/new?name=${encodeURIComponent(name)}&visibility=${this.visibility}`))))
        .child(step("2", "Paste its URL and connect."))
        .child(field("lens-git-repo-url", this.repoUrl))
        .child(h_flex().gap(8).items_center().justify_end()
          .when(local && S.ghCli, (e) => e.child(button(c, "lens-git-gh-recheck", "ghost", "I signed in", (_e, cx) => checkGhAuth(cx, true))))
          .child(button(c, "lens-git-connect", "primary", [ic("cloud-upload", 13), S.busy === "connect" ? "Connecting…" : "Connect & push"], (_e, cx) => this.connect(cx), { disabled: busy || noCommit })));
    }
    return v_flex().p(12).rounded(6).border(1).border_color(A(c.pink, 0.25)).bg(A(c.pink, 0.04)).child(body);
  }
}
