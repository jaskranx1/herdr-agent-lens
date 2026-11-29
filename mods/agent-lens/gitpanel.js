// The context panel's Git tab: is my work pushed, commit and push, history (pushed or not),
// branches, and GitHub. Data and actions: gitsync.js.

import { div } from "gpui-kit";
import { h_flex, v_flex, InputState, Input } from "gpui-base";
import { checking } from "herdr";
import { C, A, F, ic, badge, button, iconButton, segmented, emptyState, plusMinus, ago, splitPath, stop, skeleton } from "./kit.js";
import { panelOpen, panelChild, setMode } from "./ctx.js";
import { selectFile } from "./store.js";
import { age } from "./perf.js";
import { sync, refreshSync, pollSync, syncState, unsafeRoot, riskyFiles, loadLog, moreLog, setLogScope, detailOf, loadBranches, loadPr, ghUrl, openUrl, act, checkGhAuth, repoNameFor } from "./gitsync.js";
import { layoutGraph, graphWidth, graphCell, graphContinue, laneColors, ROW_H } from "./graph.js";

const TABS = [{ id: "sync", label: "Sync" }, { id: "history", label: "History" }, { id: "branches", label: "Branches" }];
const XY = (xy) => (xy === "??" ? { l: "U", t: "success", label: "New" } : xy.includes("D") ? { l: "D", t: "error", label: "Deleted" } : xy.includes("A") ? { l: "A", t: "success", label: "Added" } : xy.includes("R") ? { l: "R", t: "purple", label: "Renamed" } : xy === "UU" ? { l: "!", t: "warning", label: "Conflict" } : { l: "M", t: "warning", label: "Modified" });
const tone = (c, t) => ({ success: c.success, error: c.error, warning: c.warning, purple: c.purple, cyan: c.cyan, pink: c.pink })[t] ?? c.fg3;
const visible = () => panelOpen() && panelChild() === "changes";

export class GitPanel {
  init(_props, cx) {
    this.tab = "sync";
    try { const t = localStorage.getItem("git.tab"); if (TABS.some((x) => x.id === t)) this.tab = t; } catch {}
    this.open = new Set(); // opened commits
    this.confirmDelete = null;
    this.msg = InputState.new({ placeholder: "Describe what you changed…" });
    this.msg.on("submit", (_e, cx) => this.commit(cx, "commit"));
    this.branch = InputState.new({ placeholder: "new-branch-name" });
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

  setTab(id) {
    this.tab = id;
    try { localStorage.setItem("git.tab", id); } catch {}
  }

  commit(cx, what) {
    const message = this.msg.value().trim();
    if (!message || sync().busy) return;
    act(cx, what, { message });
    this.msg.set_value("");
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
    else if (this.tab === "history") { loadLog(cx); body = this.history(c, cx); }
    else if (this.tab === "branches") { loadBranches(cx); body = this.branches(c, cx); }
    else { loadPr(cx); body = this.syncTab(c, cx); }
    return v_flex().id("lens-git").size_full().bg(c.side)
      .child(h_flex().flex_none().px(16).pt(12).pb(10).child(segmented(c, "lens-git-tabs", TABS, this.tab, (id, cx) => { this.setTab(id); cx.notify(); })))
      .child(v_flex().id("lens-git-body").flex_1().min_h(0).overflow_y_scrollbar().px(16).pb(16).gap(12).child(body));
  }

  empty(c, title, text) {
    return div().pt(40).child(emptyState(c, ic("folder-git-2", 20), title, text));
  }

  // ── Sync ───────────────────────────────────────────────────────────────────

  syncTab(c, cx) {
    const S = sync(), st = S.st, state = syncState();
    const look = {
      synced: { icon: "cloud-check", color: c.success }, ahead: { icon: "cloud-upload", color: c.pink },
      behind: { icon: "arrow-down", color: c.warning }, diverged: { icon: "git-compare-arrows", color: c.warning },
      unpublished: { icon: "cloud-upload", color: c.pink }, "no-remote": { icon: "circle-alert", color: c.fg3 },
      detached: { icon: "triangle-alert", color: c.warning }, empty: { icon: "git-commit-horizontal", color: c.fg3 },
      unsafe: { icon: "triangle-alert", color: c.error },
    }[state.id];
    const busy = S.busy;
    const canPush = !st.detached && S.remotes.length && st.oid;
    const actions = h_flex().mt(12).gap(6).flex_wrap()
      .when(S.remotes.length > 0, (e) => e.child(button(c, "lens-git-fetch", "secondary", [ic("refresh-cw", 13), busy === "fetch" ? "Fetching…" : "Fetch"], (_e, cx) => act(cx, "fetch"), { disabled: Boolean(busy) })))
      .when(Boolean(st.upstream), (e) => e.child(button(c, "lens-git-pull", st.behind ? "warm" : "secondary", [ic("arrow-down", 13), busy === "pull" || busy === "rebase" ? "Pulling…" : st.behind ? `Pull ${st.behind}` : "Pull"], (_e, cx) => act(cx, st.ahead && st.behind ? "rebase" : "pull"), { disabled: Boolean(busy) })))
      .when(Boolean(canPush), (e) => e.child(button(c, "lens-git-push", st.ahead || !st.upstream ? "primary" : "secondary",
        [ic("arrow-up", 13), busy === "push" ? "Pushing…" : !st.upstream ? "Publish branch" : st.ahead ? `Push ${st.ahead}` : "Push"],
        (_e, cx) => act(cx, "push"), { disabled: Boolean(busy) || (st.upstream && !st.ahead) })));

    const head = v_flex().p(14).rounded(12).border(1).border_color(A(look.color, 0.25)).bg(A(look.color, 0.05))
      .child(h_flex().gap(8).items_center().min_w(0)
        .child(ic("git-branch", 14, c.fg3))
        .child(div().min_w(0).flex_1().truncate().font_family(F.mono).text_size(13).font_weight(600).text_color(c.fg).child(st.detached ? `detached at ${(st.oid ?? "").slice(0, 7)}` : st.head))
        .when(Boolean(st.upstream), (e) => e.child(div().flex_none().max_w(130).truncate().font_family(F.mono).text_size(11).text_color(c.fg3).child(`→ ${st.upstream}`))))
      .child(h_flex().mt(12).gap(10).items_start()
        .child(div().mt(1).child(ic(look.icon, 18, look.color)))
        .child(v_flex().min_w(0).flex_1()
          .child(div().text_size(14).font_weight(700).text_color(look.color).child(state.title))
          .child(div().mt(3).text_size(12).line_height(1.45).text_color(c.fg2).child(state.body))))
      .when(S.remotes.length > 0, (e) => e.child(div().mt(8).text_size(11).text_color(c.fg3)
        .child(S.fetchedAt ? `Last checked the remote ${ago(Date.now() - S.fetchedAt)} ago` : "Never fetched: Fetch to compare with GitHub")))
      .child(actions);

    return v_flex().gap(12)
      .child(head)
      .when(Boolean(S.msg), (e) => e.child(this.message(c, cx)))
      .when(state.id === "unsafe", (e) => e.child(this.unsafeBox(c)))
      .when(state.id === "no-remote", (e) => e.child(this.publishBox(c, cx)))
      .when(state.id !== "unsafe", (e) => e.child(this.commitBox(c, cx)))
      .when(st.ahead > 0 || (!st.upstream && st.oid), (e) => e.child(this.unpushed(c, cx)))
      .when(Boolean(S.gh), (e) => e.child(this.github(c, cx)));
  }

  /** The repository is a whole home folder: what's going on and how to undo it. Nothing to click. */
  unsafeBox(c) {
    const S = sync();
    return v_flex().p(14).gap(8).rounded(12).border(1).border_color(A(c.error, 0.3)).bg(A(c.error, 0.05))
      .child(div().text_size(12.5).font_weight(700).text_color(c.fg).child(`${S.st.files.length}${S.st.files.length >= 50 ? "+" : ""} items here would be committed, for example:`))
      .child(v_flex().gap(2).children(S.st.files.slice(0, 5).map((f) => div().truncate().font_family(F.mono).text_size(11.5).text_color(c.fg2).child(f.path))))
      .child(div().text_size(12).line_height(1.45).text_color(c.fg2).child("To undo a git init made here by mistake, run this in a terminal (it removes only git's data, not your files):"))
      .child(h_flex().h(30).px(10).items_center().rounded(7).bg(c.term).font_family(F.mono).text_size(12).text_color(c.champagne).child(`rm -rf "${S.root}/.git"`))
      .child(div().text_size(11.5).text_color(c.fg3).child("Then open your project's own folder in a tab: the Git panel follows the tab you're in."));
  }

  /** No remote yet: create the GitHub repository and push (GitHub CLI), or connect one made on the web. */
  publishBox(c, cx) {
    const S = sync(), st = S.st, busy = Boolean(S.busy);
    checkGhAuth(cx);
    const name = repoNameFor(S.root);
    if (this.nameFor !== S.root) { this.nameFor = S.root; cx.spawn(async () => this.repoName.set_value(name)); }
    const field = (id, state) => div().id(id).h(32).px(10).flex().items_center().rounded(8).border(1).border_color(c.line).bg(c.w(0.03)).cursor_text().on_mouse_down("left", stop)
      .child(Input.new(state).w_full().h_full().font_family(F.mono).text_size(12).text_color(c.fg));
    const local = !S.on, gh = local && S.ghAuth.ok === true;
    const visPick = segmented(c, "lens-git-vis", [{ id: "public", label: "Public" }, { id: "private", label: "Private" }], this.visibility, (id, cx) => { this.visibility = id; cx.notify(); }, { fill: false });
    const noCommit = !st.oid;
    let body = v_flex().gap(8)
      .child(div().text_size(13).font_weight(700).text_color(c.fg).child("Publish to GitHub"))
      .when(noCommit, (e) => e.child(div().text_size(12).text_color(c.warning).child("Make a first commit below, then publish.")));
    if (gh) {
      body = body
        .child(div().text_size(12).line_height(1.45).text_color(c.fg2).child("Creates the repository on your GitHub account and pushes this branch, in one step."))
        .child(field("lens-git-repo-name", this.repoName))
        .child(h_flex().gap(8).items_center().justify_between()
          .child(visPick)
          .child(button(c, "lens-git-publish", "primary", [ic("cloud-upload", 13), S.busy === "publish" ? "Publishing…" : "Publish"], (_e, cx) => this.publish(cx), { disabled: busy || noCommit })))
        .child(div().text_size(11).text_color(c.fg3).child(this.visibility === "public" ? "Anyone can see a public repository. Check it holds no passwords, keys or private files." : "Only you (and people you invite) can see it."));
    } else {
      body = body
        .child(div().text_size(12).line_height(1.45).text_color(c.fg2).child(local && S.ghAuth.ok === false && S.ghCli
          ? "Sign in to the GitHub CLI for one-click publishing (run “gh auth login” in a terminal), or do it in two steps:"
          : "Two steps (or install the GitHub CLI, “brew install gh”, for one click):"))
        .child(h_flex().gap(8).items_center()
          .child(div().size(18).flex_none().rounded_full().bg(c.w(0.06)).flex().items_center().justify_center().text_size(10.5).font_weight(700).text_color(c.fg2).child("1"))
          .child(div().flex_1().text_size(12).text_color(c.fg2).child("Create an empty repository (no README) on GitHub."))
          .child(button(c, "lens-git-gh-new", "secondary", [ic("external-link", 12), "Open"], () => openUrl(`https://github.com/new?name=${encodeURIComponent(name)}&visibility=${this.visibility}`))))
        .child(h_flex().gap(8).items_center()
          .child(div().size(18).flex_none().rounded_full().bg(c.w(0.06)).flex().items_center().justify_center().text_size(10.5).font_weight(700).text_color(c.fg2).child("2"))
          .child(div().flex_1().text_size(12).text_color(c.fg2).child("Paste its URL and connect.")))
        .child(field("lens-git-repo-url", this.repoUrl))
        .child(h_flex().gap(8).items_center().justify_end()
          .when(local && S.ghCli, (e) => e.child(button(c, "lens-git-gh-recheck", "ghost", "I signed in", (_e, cx) => checkGhAuth(cx, true))))
          .child(button(c, "lens-git-connect", "primary", [ic("cloud-upload", 13), S.busy === "connect" ? "Connecting…" : "Connect & push"], (_e, cx) => this.connect(cx), { disabled: busy || noCommit })));
    }
    return v_flex().p(14).rounded(12).border(1).border_color(A(c.pink, 0.25)).bg(A(c.pink, 0.04)).child(body);
  }

  message(c, cx) {
    const m = sync().msg, err = m.kind === "error";
    const col = err ? c.error : c.success;
    return h_flex().p(10).gap(8).items_start().rounded(10).border(1).border_color(A(col, 0.25)).bg(A(col, 0.06))
      .child(div().mt(1).child(ic(err ? "circle-alert" : "circle-check", 14, col)))
      .child(div().flex_1().min_w(0).text_size(12).line_height(1.45).text_color(c.fg2).child(m.text))
      .when(m.retry === "rebase", (e) => e.child(button(c, "lens-git-rebase", "warm", "Pull with rebase", (_e, cx) => act(cx, "rebase"))))
      .child(iconButton(c, "lens-git-msg-x", "x", (_e, cx) => { sync().msg = null; cx.notify(); }, { size: 22, iconSize: 12, label: "Dismiss" }));
  }

  commitBox(c, cx) {
    const S = sync(), files = S.st.files;
    const risky = riskyFiles(files);
    const busy = Boolean(S.busy) || risky.length > 0;
    const shown = files.slice(0, 6);
    return v_flex().p(14).rounded(12).border(1).border_color(c.lineSoft).bg(A(c.surface, 0.6))
      .child(h_flex().items_center().justify_between()
        .child(div().text_size(12).font_weight(700).text_color(c.fg2).child(files.length ? `${files.length} uncommitted ${files.length === 1 ? "change" : "changes"}` : "Nothing to commit"))
        .when(files.length > 0, (e) => e.child(button(c, "lens-git-review", "ghost", "Review", () => setMode("review")))))
      .when(!files.length, (e) => e.child(div().mt(4).text_size(12).text_color(c.fg3).child("Your working folder matches the last commit.")))
      .when(files.length > 0, (e) => e
        .child(v_flex().mt(8).gap(2).children(shown.map((f, i) => {
          const folder = f.path.endsWith("/");
          const s = XY(f.xy), { dir, name } = splitPath(folder ? f.path.slice(0, -1) : f.path);
          return h_flex().id(`lens-git-f-${i}`).h(24).px(6).gap(8).items_center().rounded(6).cursor_pointer().hover((x) => x.bg(c.w(0.04)))
            .tooltip(`${s.label}: ${f.path}`)
            .on_click(() => { if (S.root) selectFile(S.root, f.path); setMode("review"); })
            .child(div().w(12).flex_none().font_family(F.mono).text_size(11).font_weight(700).text_color(tone(c, s.t)).child(s.l))
            .child(div().flex_none().max_w(160).truncate().text_size(12).text_color(c.fg).child(folder ? `${name}/` : name))
            .child(div().min_w(0).flex_1().truncate().text_size(11).text_color(c.fg3).child(dir));
        })))
        .when(files.length > shown.length, (x) => x.child(div().mt(2).px(6).text_size(11.5).text_color(c.fg3).child(`and ${files.length - shown.length} more`)))
        .when(risky.length > 0, (x) => x.child(v_flex().mt(10).p(10).gap(4).rounded(8).border(1).border_color(A(c.error, 0.3)).bg(A(c.error, 0.06))
          .child(h_flex().gap(6).items_center().child(ic("triangle-alert", 13, c.error)).child(div().text_size(12).font_weight(700).text_color(c.error).child("Private files in this change")))
          .child(div().text_size(11.5).line_height(1.45).text_color(c.fg2).child(`${risky.slice(0, 4).join(", ")}${risky.length > 4 ? ` and ${risky.length - 4} more` : ""} look like keys, passwords or history. Add them to .gitignore before committing. Commit is off until then.`))))
        .child(div().id("lens-git-msg").mt(10).h(34).px(10).flex().items_center().rounded(8).border(1).border_color(c.line).bg(c.w(0.03)).cursor_text().on_mouse_down("left", stop)
          .child(Input.new(this.msg).w_full().h_full().text_size(12.5).text_color(c.fg)))
        .child(h_flex().mt(8).gap(6)
          .child(button(c, "lens-git-commit", "secondary", [ic("git-commit-horizontal", 13), S.busy === "commit" ? "Committing…" : "Commit"], (_e, cx) => this.commit(cx, "commit"), { disabled: busy }))
          .when(S.remotes.length > 0 && !S.st.detached, (x) => x.child(button(c, "lens-git-commit-push", "primary", [ic("cloud-upload", 13), S.busy === "commit-push" ? "Working…" : "Commit & Push"], (_e, cx) => this.commit(cx, "commit-push"), { disabled: busy }))))
        .child(div().mt(8).text_size(11).line_height(1.4).text_color(c.fg3).child("Commits every change shown (git add -A). Commit keeps it on this computer; Push sends it to GitHub.")));
  }

  unpushed(c, cx) {
    const S = sync();
    loadLog(cx);
    const list = S.log.items.filter((x) => S.log.mine.has(x.sha)).slice(0, 5);
    if (!list.length) return div();
    return v_flex().gap(6)
      .child(h_flex().items_center().justify_between()
        .child(div().text_size(12).font_weight(700).text_color(c.fg2).child("Not pushed yet"))
        .child(button(c, "lens-git-all-history", "ghost", "History", (_e, cx) => { this.setTab("history"); cx.notify(); })))
      .children(list.map((x) => h_flex().gap(8).items_center().px(10).h(30).rounded(8).bg(A(c.pink, 0.05)).border(1).border_color(A(c.pink, 0.15))
        .child(div().size(7).flex_none().rounded_full().border(2).border_color(c.pink))
        .child(div().min_w(0).flex_1().truncate().text_size(12).text_color(c.fg).child(x.subject))
        .child(div().flex_none().font_family(F.mono).text_size(10.5).text_color(c.fg3).child(x.short))));
  }

  github(c, cx) {
    const S = sync(), st = S.st, pr = S.pr;
    const link = (id, icon, label, url) => h_flex().id(id).h(26).px(8).gap(6).items_center().rounded(6).cursor_pointer().text_size(11.5).font_weight(600).text_color(c.fg2)
      .border(1).border_color(c.lineSoft).hover((s) => s.bg(c.w(0.05)).text_color(c.fg)).on_mouse_down("left", stop).on_click(() => openUrl(url))
      .child(ic(icon, 12)).child(label);
    let prRow = null;
    if (pr.data) {
      const d = pr.data, ch = d.checks;
      const stateCol = d.state === "MERGED" ? c.purple : d.state === "CLOSED" ? c.error : d.isDraft ? c.fg3 : c.success;
      prRow = v_flex().id("lens-git-pr").p(10).gap(6).rounded(10).border(1).border_color(c.lineSoft).bg(c.w(0.02)).cursor_pointer().hover((s) => s.bg(c.w(0.04)))
        .on_click(() => openUrl(d.url))
        .child(h_flex().gap(8).items_center()
          .child(ic(d.state === "MERGED" ? "git-merge" : "git-pull-request", 14, stateCol))
          .child(div().min_w(0).flex_1().truncate().text_size(12.5).font_weight(600).text_color(c.fg).child(`#${d.number} ${d.title}`)))
        .child(h_flex().gap(6).flex_wrap()
          .child(badge(c, stateCol, d.isDraft && d.state === "OPEN" ? "Draft" : d.state[0] + d.state.slice(1).toLowerCase()))
          .when(ch.total > 0, (e) => e.child(badge(c, ch.bad ? c.error : ch.pending ? c.warning : c.success, ch.bad ? `${ch.bad} checks failing` : ch.pending ? `${ch.pending} checks running` : `${ch.ok} checks passed`)))
          .when(d.reviewDecision === "APPROVED", (e) => e.child(badge(c, c.success, "Approved")))
          .when(d.reviewDecision === "CHANGES_REQUESTED", (e) => e.child(badge(c, c.warning, "Changes requested"))));
    }
    const canPr = st.upstream && !st.detached;
    return v_flex().p(14).gap(10).rounded(12).border(1).border_color(c.lineSoft).bg(A(c.surface, 0.6))
      .child(h_flex().gap(8).items_center()
        .child(div().text_size(12).font_weight(700).text_color(c.fg2).child("GitHub"))
        .child(div().min_w(0).flex_1().truncate().font_family(F.mono).text_size(11).text_color(c.fg3).child(`${S.gh.owner}/${S.gh.repo}`))
        .when(S.ghCli === true, (e) => e.child(iconButton(c, "lens-git-pr-refresh", "refresh-cw", (_e, cx) => loadPr(cx, true), { size: 22, iconSize: 12, label: "Refresh pull request" }))))
      .when(Boolean(prRow), (e) => e.child(prRow))
      .when(!pr.data && canPr && (pr.none || S.ghCli === false), (e) => e.child(button(c, "lens-git-new-pr", "primary", [ic("git-pull-request", 13), "Create pull request"], () => openUrl(ghUrl("compare", st.head)))))
      .when(Boolean(pr.error), (e) => e.child(div().text_size(11.5).text_color(c.warning).child(pr.error)))
      .child(h_flex().gap(6).flex_wrap()
        .child(link("lens-gh-repo", "external-link", "Repository", ghUrl("repo")))
        .when(Boolean(st.upstream), (e) => e.child(link("lens-gh-commits", "history", "Commits", ghUrl("commits", st.head))))
        .child(link("lens-gh-pulls", "git-pull-request", "Pull requests", ghUrl("pulls")))
        .child(link("lens-gh-actions", "activity", "Actions", ghUrl("actions")))
        .child(link("lens-gh-issues", "circle-alert", "Issues", ghUrl("issues"))))
      .when(S.ghCli === false, (e) => e.child(div().text_size(11).line_height(1.4).text_color(c.fg3)
        .child("Install the GitHub CLI (“brew install gh”, then “gh auth login”) to see this branch's pull request, reviews and checks here.")));
  }

  // ── History: the branch tree (graph.js) ────────────────────────────────────

  history(c, cx) {
    const S = sync(), L = S.log, st = S.st;
    if (!st.oid) return this.empty(c, "No commits yet", "Your first commit will show here.");
    if (!L.items.length && L.loading) return skeleton(c, 5);
    // The tree is laid out once per load, not on every redraw.
    if (this.graphFor !== L.items) { this.graphFor = L.items; this.rows = layoutGraph(L.items); this.gw = graphWidth(this.rows); }
    const ring = (col) => div().size(9).flex_none().rounded_full().border(2).border_color(col);
    const legend = h_flex().gap(12).flex_wrap().text_size(11).text_color(c.fg3)
      .child(h_flex().gap(5).items_center().child(div().size(9).rounded_full().bg(c.fg2)).child("Pushed"))
      .child(h_flex().gap(5).items_center().child(ring(c.fg2)).child("Not pushed"))
      .when(L.incoming.size > 0, (e) => e.child(h_flex().gap(5).items_center().child(ring(c.warning)).child("To pull")))
      .child(h_flex().gap(5).items_center().child(div().size(11).rounded_full().bg(c.fg3).border(2).border_color(c.fg)).child("You are here"));
    return v_flex().gap(10)
      .child(h_flex().items_center().justify_between().gap(8)
        .child(segmented(c, "lens-git-scope", [{ id: "all", label: "All branches" }, { id: "branch", label: "This branch" }], L.scope, (id, cx) => { setLogScope(cx, id); cx.notify(); }, { fill: false })))
      .child(legend)
      .child(div().text_size(11).line_height(1.45).text_color(c.fg3)
        .child("Each colored line is a line of work. A line splitting off is a new branch; two lines joining is a merge. Newest at the top."))
      .when(st.behind > 0 && Boolean(st.upstream), (e) => e.child(h_flex().p(10).gap(8).items_center().rounded(10).border(1).border_color(A(c.warning, 0.25)).bg(A(c.warning, 0.06))
        .child(ic("arrow-down", 14, c.warning))
        .child(div().flex_1().min_w(0).text_size(12).text_color(c.fg2).child(`${st.behind} ${st.behind === 1 ? "commit" : "commits"} on ${st.upstream} you don't have yet (amber rings).`))
        .child(button(c, "lens-git-h-pull", "warm", "Pull", (_e, cx) => act(cx, st.ahead ? "rebase" : "pull"), { disabled: Boolean(S.busy) }))))
      .child(v_flex().children(L.items.map((x, i) => this.commitRow(c, cx, x, this.rows[i]))))
      .when(L.more, (e) => e.child(button(c, "lens-git-more", "secondary", L.loading ? "Loading…" : "Show older commits", (_e, cx) => moreLog(cx), { disabled: L.loading })));
  }

  kindOf(x) {
    const L = sync().log;
    return L.incoming.has(x.sha) ? "incoming" : L.localOnly.has(x.sha) || L.mine.has(x.sha) ? "local" : "pushed";
  }

  commitRow(c, cx, x, row) {
    const S = sync();
    const open = this.open.has(x.sha);
    const kind = this.kindOf(x);
    const head = x.sha === S.st.oid;
    const refs = x.refs.map((r) => r.replace(/^HEAD -> /, "")).filter((r) => r !== "HEAD" && !r.endsWith("/HEAD")).slice(0, 2);
    const laneColor = laneColors(c)[row.color % laneColors(c).length];
    const tip = kind === "local" ? "Committed here, not pushed yet" : kind === "incoming" ? "On the remote, not pulled yet" : "Pushed";
    let el = v_flex()
      .child(h_flex().id(`lens-c-${x.sha}`).h(ROW_H).pr(6).gap(8).items_center().rounded(8).cursor_pointer()
        .when(open, (e) => e.bg(c.w(0.03))).hover((s) => s.bg(c.w(0.04)))
        .tooltip(head ? `${tip} · you are here` : tip)
        .on_click((_e, cx) => { open ? this.open.delete(x.sha) : this.open.add(x.sha); cx.notify(); })
        .child(graphCell(c, row, this.gw, { kind, head }))
        .child(v_flex().min_w(0).flex_1()
          .child(div().truncate().text_size(12.5).font_weight(head ? 700 : 500).text_color(kind === "incoming" ? c.fg2 : c.fg).child(x.subject))
          .child(h_flex().mt(2).gap(6).items_center().min_w(0).text_size(11).text_color(c.fg3)
            .child(div().flex_none().font_family(F.mono).child(x.short))
            .child(div().min_w(0).truncate().child(`${x.author} · ${ago(Date.now() - x.at)} ago`))))
        .when(refs.length > 0, (e) => e.child(v_flex().flex_none().items_end().gap(2).children(refs.map((r) => {
          const tag = r.startsWith("tag: ");
          const remote = !tag && S.remotes.some((m) => r.startsWith(`${m.name}/`));
          const col = tag ? c.champagne : laneColor;
          return h_flex().h(16).px(5).gap(3).items_center().rounded(4).max_w(104).font_family(F.mono).text_size(9.5)
            .bg(A(col, remote ? 0.06 : 0.14)).text_color(col).when(remote, (y) => y.border(1).border_color(A(col, 0.3)))
            .when(tag, (y) => y.child(ic("tag", 9)))
            .child(div().truncate().child(tag ? r.slice(5) : r));
        })))));
    if (open) el = el.child(this.commitDetail(c, cx, x, row));
    return el;
  }

  commitDetail(c, cx, x, row) {
    const d = detailOf(cx, x.sha);
    const S = sync();
    const pushed = this.kindOf(x) !== "local";
    return div().relative()
      .child(graphContinue(c, row, this.gw))
      .child(v_flex().pl(this.gw + 8).pr(6).pt(2).pb(12).gap(8)
        .when(d.loading, (e) => e.child(skeleton(c, 2)))
        .when(!d.loading && Boolean(d.body) && d.body !== x.subject, (e) => e.child(div().text_size(12).line_height(1.5).text_color(c.fg2).child(d.body)))
        .when(!d.loading && d.files.length > 0, (e) => e.child(v_flex().gap(1).children(d.files.slice(0, 30).map((f) => h_flex().h(20).gap(8).items_center()
          .child(div().min_w(0).flex_1().truncate().font_family(F.mono).text_size(11).text_color(c.fg2).child(f.path))
          .child(f.add == null ? div().text_size(10.5).text_color(c.fg3).child("binary") : plusMinus(c, f.add, f.del, 10.5))))))
        .when(d.files.length > 30, (e) => e.child(div().text_size(11).text_color(c.fg3).child(`and ${d.files.length - 30} more files`)))
        .when(x.parents.length > 1, (e) => e.child(div().text_size(11).text_color(c.fg3).child(`Merge commit: joins ${x.parents.length} lines of work.`)))
        .child(h_flex().gap(6).flex_wrap()
          .child(button(c, `lens-c-copy-${x.sha}`, "ghost", [ic(this.copied === x.sha ? "check" : "copy", 12), "Copy hash"], (_e, cx) => { cx.write_to_clipboard(x.sha); this.copied = x.sha; cx.notify(); }))
          .when(Boolean(S.gh) && pushed, (e) => e.child(button(c, `lens-c-gh-${x.sha}`, "ghost", [ic("external-link", 12), "Open on GitHub"], () => openUrl(ghUrl("commit", x.sha)))))));
  }

  // ── Branches ───────────────────────────────────────────────────────────────

  branches(c, cx) {
    const S = sync(), B = S.branches, busy = Boolean(S.busy);
    const create = h_flex().gap(6)
      .child(div().id("lens-git-branch-name").flex_1().min_w(0).h(30).px(10).flex().items_center().rounded(8).border(1).border_color(c.line).bg(c.w(0.03)).cursor_text().on_mouse_down("left", stop)
        .child(Input.new(this.branch).w_full().h_full().font_family(F.mono).text_size(12).text_color(c.fg)))
      .child(button(c, "lens-git-create", "secondary", [ic("plus", 13), "Create"], (_e, cx) => this.create(cx), { disabled: busy }));
    const section = (title) => div().mt(6).text_size(11).font_weight(700).text_color(c.fg3).child(title);
    return v_flex().gap(6)
      .when(Boolean(S.msg), (e) => e.child(this.message(c, cx)))
      .child(create)
      .child(div().text_size(11).text_color(c.fg3).child("Creates a branch from where you are and switches to it. Your uncommitted changes come along."))
      .child(section(`On this computer (${B.local.length})`))
      .children(B.local.map((b) => this.branchRow(c, cx, b, false)))
      .when(B.remote.length > 0, (e) => e.child(section(`Only on the remote (${B.remote.length})`)).children(B.remote.map((b) => this.branchRow(c, cx, b, true))))
      .when(B.loading && !B.local.length, (e) => e.child(skeleton(c, 3)));
  }

  branchRow(c, cx, b, remote) {
    const S = sync(), busy = Boolean(S.busy);
    const confirming = this.confirmDelete === b.name;
    const chips = h_flex().gap(4).flex_none()
      .when(!remote && b.ahead > 0, (e) => e.child(badge(c, c.pink, `↑${b.ahead}`, 0.1)))
      .when(!remote && b.behind > 0, (e) => e.child(badge(c, c.warning, `↓${b.behind}`, 0.1)))
      .when(!remote && b.gone, (e) => e.child(badge(c, c.fg3, "deleted on remote", 0.1)))
      .when(!remote && !b.upstream, (e) => e.child(badge(c, c.fg3, "local only", 0.08)));
    return h_flex().id(`lens-b-${remote ? "r" : "l"}-${b.name}`).min_h(40).px(8).py(5).gap(10).items_center().rounded(8)
      .when(b.current, (e) => e.bg(A(c.pink, 0.06)).border(1).border_color(A(c.pink, 0.2)))
      .when(!b.current, (e) => e.cursor_pointer().hover((s) => s.bg(c.w(0.04))))
      .tooltip(b.current ? "You're on this branch" : remote ? `Check out ${b.name} here` : `Switch to ${b.name}`)
      .when(!b.current && !busy, (e) => e.on_click((_e, cx) => act(cx, remote ? "track" : "switch", { branch: b.name })))
      .child(ic(b.current ? "check" : remote ? "cloud-upload" : "git-branch", 13, b.current ? c.pink : c.fg3))
      .child(v_flex().min_w(0).flex_1()
        .child(div().truncate().font_family(F.mono).text_size(12).font_weight(b.current ? 700 : 500).text_color(b.current ? c.fg : c.fg2).child(b.name))
        .child(div().mt(1).truncate().text_size(11).text_color(c.fg3).child(`${ago(Date.now() - b.at)} ago · ${b.subject}`)))
      .child(chips)
      .when(!remote && !b.current, (e) => e.child(confirming
        ? button(c, `lens-b-del-${b.name}`, "secondary", "Delete?", (_e, cx) => { this.confirmDelete = null; act(cx, "delete", { branch: b.name }); }, { disabled: busy })
        : iconButton(c, `lens-b-x-${b.name}`, "x", (_e, cx) => { this.confirmDelete = b.name; cx.notify(); }, { size: 22, iconSize: 12, label: "Delete this branch (only if it's merged)" })));
  }
}
