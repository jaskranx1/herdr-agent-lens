// Understand mode: learn what the uncommitted change does. Figma: modes/UnderstandView.tsx.
// Facts (files, lines, code) come from git. Explanations run only when asked, through
// headless Claude Code on the real diff, and are always labelled AI-generated.

import { div, svg } from "gpui-kit";
import { h_flex, v_flex, InputState, Input, TextView, ScrollHandle } from "gpui-base";
import { shared, setShared, checking } from "herdr";
import { C, A, F, ic, art, badge, aiBadge, verifiedBadge, button, iconButton, segmented, emptyState, stat, skeleton, spinner, highlight, splitPath, stop, plusMinus, changeKinds, problem } from "./kit.js";
import { humanizeGit } from "./humanize.js";
import { store, refresh, diffOf, poll, selectFile, FILE_STATUS, revealInGit, fileSig, personOf } from "./store.js";
import { age } from "./perf.js";
import { diffText, hash, fileDiff } from "./git.js";
import { session, refreshSession } from "./session.js";
import { editsOf, changeTimes, commandFor, recFor, touched, wholeFile, mineHunks, countSigns, patchText } from "./authored.js";
import { mode, setMode, showPanel, level, setLevel, activeContext } from "./ctx.js";
import * as ai from "./ai.js";
import { canExplain, checkClaude } from "./visibility.js";

export const LEVELS = [
  { id: "beginner", label: "Beginner" },
  { id: "intermediate", label: "Intermediate" },
  { id: "advanced", label: "Advanced" },
];
const SUGGEST = ["What could break?", "Is this change tested?", "Which part should I read first?"];
// Saved answers (localStorage) are kept under this size, newest first. Before, once they grew
// past it nothing new was ever saved again.
const SAVE_LIMIT = 400000;

// ── Whose changes ───────────────────────────────────────────────────────────

/** A file's parsed diff: read on first ask with `cx`, else only if it's read already (the Learn
 *  panel asks without one). */
function knownDiff(cx, f) {
  if (cx) return diffOf(cx, f)?.diff ?? null;
  const e = store().diffs.get(f.path);
  return e && e.sig === fileSig(f) ? e.diff : null;
}

/** What Understand is about: the shown agent's own changes ("agent": what its session log says
 *  it changed, authored.js) or every uncommitted change ("all"), as the person picks (shared
 *  "lens.understandScope", the agent's by default). `ready` false while its log is read. Every
 *  change when its changes can't be told apart: `can` false, `why` says why. With `cx`, reads
 *  what's new (its log, the files' times and diffs). The agent's part (`agentFiles`, `mine`:
 *  path -> { rec, whole, hunks }) is there in either scope. */
export function scopeOf(d, cx = null) {
  const ctx = activeContext();
  const a = ctx.agent;
  const name = (a && personOf(a.address)?.name) || a?.program?.name || "The agent";
  const want = shared("lens.understandScope") === "all" ? "all" : "agent";
  const all = { scope: "all", want, can: false, why: null, ready: true, name, agent: a, files: d.files, totals: d.totals, agentFiles: [], mine: new Map(), agentTotals: null, sig: null, who: null };
  if (!a) return all;
  // Still finding or reading its log: the agent's scope waits ("Finding…"), the other doesn't.
  const pending = { ...all, scope: want, can: true, ready: false, files: want === "all" ? d.files : [], totals: want === "all" ? d.totals : null };
  const ses = session();
  if (ses.address !== a.address) return pending; // refreshSession catches up on this draw
  if (ses.kind !== "claude" && ses.kind !== "codex") return { ...all, why: "not-reported" };
  const edits = editsOf(ses.who, d.on ?? ctx.on, cx);
  if (!edits) return ses.reason === "no-transcript" || ses.reason === "unreadable" ? { ...all, why: "no-log" } : pending;
  if (!edits.ready) return edits.error ? { ...all, why: "unreadable" } : pending;
  // When the files last changed: a file a command of the agent changed is its too.
  const times = edits.wins.length ? changeTimes(cx, d.root, d.on ?? ctx.on, d.files, store().sig) : null;
  if (edits.wins.length && !times) return pending;
  const files = [], mine = new Map();
  const t = { files: 0, add: 0, del: 0, added: 0, modified: 0, deleted: 0, renamed: 0, conflict: 0 };
  let loads = 0;
  for (const f of d.files) {
    const rec = recFor(edits, d.root, f, times ? commandFor(edits, f, times) : null);
    if (!touched(rec, f)) continue;
    const whole = wholeFile(rec, f);
    let hunks = null, add = f.add, del = f.del;
    // Which of its hunks are the agent's, once the file's diff is read (the whole file's numbers
    // until then). At most 30 read for this; the rest when shown.
    const diff = whole ? null : knownDiff(cx && loads++ < 30 ? cx : null, f);
    if (diff) {
      hunks = mineHunks(rec, f, diff.hunks);
      if (hunks.some((x) => !x)) ({ add, del } = countSigns(diff.hunks.filter((_, i) => hunks[i])));
    }
    files.push(f);
    mine.set(f.path, { rec, whole, hunks });
    t.files++; t.add += add; t.del += del;
    if (t[f.status] !== undefined) t[f.status]++;
  }
  const agent = want === "agent";
  return { ...all, scope: want, can: true, ready: true, files: agent ? files : d.files, totals: agent ? t : d.totals, agentFiles: files, mine, agentTotals: t,
    sig: files.map((f) => `${f.path}:${fileSig(f)}`).join(","), who: hash(edits.log) };
}

const ctxProgram = (sc) => sc.agent?.program?.name ?? null;

/** The agent's hunks as a diff for a prompt, and with `others` the rest of the uncommitted
 *  changes after them: the files it didn't touch and the hunks of its files that aren't its. */
async function agentDiff(d, sc, others) {
  const read = async (f) => {
    const e = store().diffs.get(f.path);
    if (e?.diff && e.sig === fileSig(f)) return e.diff;
    return f.folder ? null : fileDiff(d.root, d.on, f, d.hasHead);
  };
  const empty = (f) => (f.binary ? "(a binary file)" : f.folder ? "(a nested repository)" : "(no text changes)");
  const mine = [], rest = [];
  for (const f of sc.agentFiles) {
    const m = sc.mine.get(f.path);
    const hunks = (await read(f))?.hunks ?? [];
    const v = mineHunks(m.rec, f, hunks);
    mine.push({ f, hunks: hunks.filter((_, i) => v[i]), note: hunks.length ? null : empty(f) });
    if (others && v.some((x) => !x)) rest.push({ f, hunks: hunks.filter((_, i) => !v[i]) });
  }
  const text = patchText(mine, others ? 80000 : 100000);
  if (!others) return { mine: text, others: null };
  let read_ = 0;
  for (const f of d.files) {
    if (sc.mine.has(f.path)) continue;
    // At most 30 files read for this: past that, their names only.
    if (read_ >= 30) { rest.push({ f, hunks: [], note: "(left out: too many changes to include)" }); continue; }
    read_++;
    const hunks = (await read(f))?.hunks ?? [];
    rest.push({ f, hunks, note: hunks.length ? null : empty(f) });
  }
  return { mine: text, others: rest.length ? patchText(rest, 24000) : "" };
}

/** The explanation key for the current change set (or the agent's part of it) and level. */
export function explainKey(lv = level(), sc = null) {
  const S = store();
  if (!S.root || !S.sig || !S.data) return null;
  sc ??= scopeOf(S.data);
  if (sc.scope === "agent") return sc.ready && sc.files.length ? `explain:${S.root}:${hash(sc.sig)}:${lv}:by:${sc.who}` : null;
  if (S.sigHashOf !== S.sig) { S.sigHashOf = S.sig; S.sigHash = hash(S.sig); } // once per change set
  return `explain:${S.root}:${S.sigHash}:${lv}`;
}

/** The explanation to show: this change set's, else (the agent kept editing after you asked, or
 *  since) the newest one for this repository, level and scope, marked `earlier`. Before, the
 *  answer you paid for vanished as soon as the diff moved on, and asking again paid again. */
export function explainFor(lv = level(), sc = null) {
  const S = store();
  sc ??= S.data ? scopeOf(S.data) : null;
  const key = explainKey(lv, sc);
  if (!key) return { key: null, ex: null, earlier: false };
  const now = ai.answer(key);
  if (now) return { key, ex: now, earlier: false };
  // The agent's explanations end in ":by:<its log>", so every-change ones (ending in the level)
  // never stand in for them, nor the other way round.
  const pre = `explain:${store().root}:`, suf = sc?.scope === "agent" ? `:${lv}:by:${sc.who}` : `:${lv}`;
  let best = null;
  for (const k of ai.keys()) {
    if (!k.startsWith(pre) || !k.endsWith(suf)) continue;
    const a = ai.answer(k);
    if (a && a.status !== "error" && (!best || a.at > best.at)) best = a;
  }
  return { key, ex: best, earlier: Boolean(best) };
}

export function saveNote(note) {
  const notes = shared("lens.notes") ?? [];
  setShared("lens.notes", [{ id: `n${Date.now()}`, at: Date.now(), ...note }, ...notes].slice(0, 100));
}

/** Markdown with the design's body styling. */
export const md = (c, id, text, size = 13.5) => div().text_size(size).line_height(1.6).text_color(c.fg2).child(TextView.markdown(id, text ?? ""));

export class Understand {
  init(_props, cx) {
    this.width = 1200;
    this.region = null; // { path, start, end, code }
    this.file = null;
    this.whyOpen = false;
    this.prep = { explain: 0, ask: 0 }; // diffs being collected, by what they're for
    this.live = new Set(); // question keys asked since this view started (an answer may still come)
    this.annotScroll = ScrollHandle.new(); // the annotated code, so a step's file:line can scroll to it
    this.jumpLine = null;
    this.jumpPending = false;
    this.questions = []; // keys of asked questions, in order
    try { this.questions = JSON.parse(localStorage.getItem("questions") ?? "[]"); } catch { this.questions = []; }
    // Answers from earlier runs, so a restart doesn't lose (or re-pay for) them.
    try {
      const saved = JSON.parse(localStorage.getItem("answers") ?? "{}");
      for (const [k, v] of Object.entries(saved)) if (!ai.answer(k)) ai.restore(k, v);
    } catch {}
    this.input = InputState.new({ placeholder: "Ask anything about these changes…" });
    this.input.on("submit", (_e, cx) => this.ask(this.input.value(), cx));
    // The send arrow looks off while the box is empty (it used to look ready and do nothing).
    // Read only here: never change the input inside its own change handler.
    this.askEmpty = true;
    this.input.on("change", (_e, cx) => { const empty = !this.input.value().trim(); if (empty !== this.askEmpty) { this.askEmpty = empty; cx.notify(); } });
    refresh(cx, 0);
    poll(cx, () => mode() === "understand");
    if (!checking()) cx.timer.every(2000, (cx) => this.persist(cx));
  }

  persist() {
    if (this.savedVersion === ai.version()) return; // nothing answered since the last save
    this.savedVersion = ai.version();
    const asked = new Set(this.questions.map((q) => q.key));
    const all = [];
    for (const k of ai.keys()) {
      const a = ai.answer(k);
      if (a?.status !== "done" || !/^(explain|code|q):/.test(k)) continue;
      if (k.startsWith("q:") && !asked.has(k)) continue; // its question was dropped from the list
      all.push([k, { text: a.text, at: a.at }]);
    }
    all.sort((x, y) => (y[1].at ?? 0) - (x[1].at ?? 0));
    const keep = {};
    let size = 2;
    for (const [k, v] of all) {
      const n = JSON.stringify(k).length + JSON.stringify(v).length + 2;
      if (size + n > SAVE_LIMIT) continue;
      keep[k] = v;
      size += n;
    }
    const s = JSON.stringify(keep);
    if (s !== this.saved) { this.saved = s; localStorage.setItem("answers", s); }
  }

  // Runs Claude on the real diff (read-only). Needs a moment to collect the diff first. `what`
  // says which part waits ("explain" or "ask"), so asking a question doesn't hide the explanation.
  // `fn` gets { mine, others }: the diff in scope (`sc`: the agent's hunks, or every change) and,
  // with `others` in the agent's scope, the rest of the uncommitted changes.
  withDiff(cx, what, key, fn, { sc = null, others = false } = {}) {
    const S = store();
    if (!S.data) return;
    const d = S.data, root = S.root, on = S.on, hasHead = S.data.hasHead;
    this.prep[what]++;
    cx.notify();
    cx.spawn(async (cx) => {
      let diff = null;
      try { diff = sc?.scope === "agent" ? await agentDiff(d, sc, others) : { mine: await diffText(root, on, hasHead), others: null }; }
      catch (e) { ai.fail(key, humanizeGit(e, "read the changes")); }
      this.prep[what]--;
      if (diff != null) fn(diff, { root, on }, cx);
      cx.notify();
    });
  }

  explain(cx) {
    const sc = this.sc;
    const key = explainKey(level(), sc);
    if (!key) return;
    const S = store(), ctx = activeContext();
    const where = `${S.root.split("/").pop()}${S.data?.branch ? ` on ${S.data.branch}` : ""}`;
    const program = ctx.agent?.program?.name;
    const context = sc?.scope === "agent"
      ? `${where}: only the changes ${sc.name}${program && program !== sc.name ? ` (${program})` : ""} made; the repository's other uncommitted changes are left out`
      : `${where}${program ? `, changed with ${program}` : ""}`;
    const lv = level();
    this.withDiff(cx, "explain", key, (diff, { root, on }, cx) => ai.ask(key, { prompt: ai.explainChangesPrompt(diff.mine, lv, context), cwd: root, on, json: true }, cx), { sc });
  }

  ask(question, cx) {
    const q = (question ?? "").trim();
    if (!q) return;
    const S = store();
    if (!S.data) return;
    // The same question already on its way (a double click on a chip): don't pay for it twice.
    if (this.prep.ask > 0 && this.lastAsked === `${S.root}\n${q}`) return;
    if (this.questions.some((x) => x.root === S.root && x.q === q && ai.answer(x.key)?.status === "loading")) return;
    this.lastAsked = `${S.root}\n${q}`;
    const key = `q:${S.root}:${hash(S.sig ?? "")}:${hash(q)}:${Date.now()}`;
    this.questions = [...this.questions, { key, q, root: S.root }].slice(-30);
    localStorage.setItem("questions", JSON.stringify(this.questions));
    this.input.set_value(""); // replace() only swaps the selection: this clears the box
    this.askEmpty = true;
    this.runQuestion(key, q, cx);
  }

  runQuestion(key, q, cx) {
    this.live.add(key);
    const lv = level(), file = this.file, sc = this.sc;
    // In the agent's scope Claude gets its changes first and the rest after: a question about
    // any other change can be answered too.
    const who = sc?.scope === "agent" ? sc.name : null;
    this.withDiff(cx, "ask", key, (diff, { root, on }, cx) => ai.ask(key, { prompt: ai.questionPrompt(q, diff.mine, lv, file, { who, others: diff.others }), cwd: root, on }, cx), { sc, others: true });
  }

  /** Ask a question again (it failed, or Herdr reloaded before its answer came). */
  retryQuestion(q, cx) {
    ai.forget(q.key);
    this.runQuestion(q.key, q.q, cx);
  }

  removeQuestion(q, cx) {
    this.questions = this.questions.filter((x) => x.key !== q.key);
    localStorage.setItem("questions", JSON.stringify(this.questions));
    ai.forget(q.key);
    this.live.delete(q.key);
    cx.notify();
  }

  render(cx) {
    const c = C();
    // Hidden behind another mode: nothing to build (showing it changes the layout, which redraws).
    if (mode() !== "understand" && !checking()) return div().size_full().bg(c.bg);
    // The agent's session too: its log says which changes are its (scopeOf).
    if (!checking()) { refresh(cx, age(3500)); refreshSession(cx, age(6000)); }
    const S = store();
    if (!S.data || !S.data.files.length) return this.empty(c, S);
    const d = S.data;
    const sc = scopeOf(d, checking() ? null : cx);
    this.sc = sc;
    const files = annotatable(sc.files);
    if (!this.file || !files.some((f) => f.path === this.file)) this.file = files[0]?.path ?? null;
    let body;
    // The agent's scope with nothing of its in it (or still reading its log).
    if (sc.scope === "agent" && (!sc.ready || !sc.files.length)) body = this.noneYet(c, d, sc);
    else {
      const { ex, earlier } = explainFor(level(), sc);
      const wide = this.width >= 1080;
      const left = this.explanation(c, d, ex, cx, earlier, sc);
      const right = v_flex().gap(12).when(wide, (e) => e.w(468).flex_none()).child(this.annotated(c, d, cx, sc)).child(this.codeAnswer(c, d));
      body = v_flex()
        .child(this.summary(c, d, ex, sc))
        .child(wide
          ? h_flex().mt(28).gap(28).items_start().child(v_flex().flex_1().min_w(0).child(left)).child(right)
          : v_flex().mt(28).gap(24).child(right).child(left));
    }
    return v_flex().id("root").size_full().relative().bg(c.bg)
      .on_size_change((size, cx) => { if (Math.abs(size.width - this.width) > 20) { this.width = size.width; cx.notify(); } })
      .child(v_flex().id("lens-understand-scroll").flex_1().min_h(0).overflow_y_scrollbar().px(32).pt(20).pb(40)
        .child(this.scopeBar(c, d, sc))
        .child(body))
      .child(this.composer(c, cx, sc));
  }

  /** Whose changes this is about: the agent's own or all of them, and where that comes from. */
  scopeBar(c, d, sc) {
    const repo = d.root.split("/").pop();
    const note = (text, tip) => h_flex().id("lens-scope-note").min_w(0).gap(6).items_center().text_size(12).text_color(c.fg3)
      .when(Boolean(tip), (e) => e.tooltip(tip))
      .child(ic("info", 13, c.fg3)).child(div().min_w(0).truncate().child(text));
    // No way to tell the agent's changes apart: every change, and why.
    if (!sc.can) {
      if (!sc.agent) return div();
      const program = sc.agent.program?.name ?? "This agent";
      const text = sc.why === "not-reported" ? `${program} doesn't log its edits, so this is every uncommitted change in ${repo}`
        : sc.why === "unreadable" ? `Couldn't read ${sc.name}'s session log, so this is every uncommitted change in ${repo}`
        : `${sc.name} has no session log yet, so this is every uncommitted change in ${repo}`;
      return h_flex().mb(16).child(note(text, null));
    }
    const n = sc.ready ? sc.agentFiles.length : "…";
    return h_flex().mb(16).gap(16).items_center()
      .child(segmented(c, "lens-scope", [
        { id: "agent", label: `${sc.name}'s changes`, count: n, tooltip: `Only what ${sc.name} changed` },
        { id: "all", label: "All changes", count: d.files.length, tooltip: `Every uncommitted change in ${repo}: yours, other agents' and what commands changed` },
      ], sc.scope, (id) => setShared("lens.understandScope", id), { fill: false }))
      .when(sc.scope === "agent", (e) => e.child(note(`Read from ${sc.name}'s session log`,
        `Agent Lens reads the edits ${sc.name} made from its session log, and the files its commands changed (a command that names the file, or an install and its lock file), and shows only those. Everything else is under All changes. You can still ask about any change below.`)));
  }

  /** The agent's scope with none of its changes in it: say so, and offer every change. */
  noneYet(c, d, sc) {
    if (!sc.ready) return this.loading(c, `Finding ${sc.name}'s changes…`);
    const n = d.files.length, repo = d.root.split("/").pop();
    const working = sc.agent?.status === "working";
    const body = `${n === 1 ? "The uncommitted change" : `The ${n} uncommitted changes`} in ${repo} ${n === 1 ? "isn't" : "aren't"} ${sc.name}'s: ${n === 1 ? "it" : "they"} came from you, another agent or a command.${working ? ` ${sc.name}'s edits show up here as it makes them.` : ""}`;
    return v_flex().rounded(16).border(1).border_color(c.lineSoft).bg(c.surface).py(40)
      .child(emptyState(c, ic("lightbulb", 18, c.fg3), working ? `${sc.name} hasn't changed a file yet` : `Nothing uncommitted from ${sc.name}`, body,
        button(c, "lens-scope-show-all", "secondary", [`Show all ${n} change${n === 1 ? "" : "s"}`, ic("arrow-right", 13)], () => setShared("lens.understandScope", "all"))));
  }

  empty(c, S) {
    const ctx = activeContext();
    const name = ctx.agent?.program?.name ?? "The agent";
    const toBuild = button(c, "lens-to-build", "secondary", ["Open the Terminal", ic("arrow-right", 13)], () => setMode("build"));
    // git couldn't list the changes: say why in words, its own text quietly, and offer to try again.
    if (!S.data && S.error && S.error !== "not-a-repo" && S.error !== "no-folder") {
      const h = humanizeGit(S.error, "read the changes");
      return v_flex().size_full().bg(c.bg).items_center().justify_center()
        .child(emptyState(c, ic("lightbulb", 18, c.fg3), h.title, h.body,
          h_flex().gap(8).child(button(c, "lens-understand-retry", "secondary", [ic("refresh-cw", 12), "Try again"], (_e, cx) => refresh(cx, 0))).child(toBuild), h.detail));
    }
    const body = S.error === "not-a-repo" ? `${S.cwd ?? "This folder"} isn't a git repository, so there are no changes to explain. Open the project's folder in this tab.`
      : S.error === "no-folder" ? "This tab has no folder open. Open a terminal in a project to explain its changes."
      : !S.data ? "Reading the repository's changes…"
      : ctx.agent?.status === "working" ? `${name} is still working. Explanations become available as soon as files change.`
      : ctx.agent?.status === "blocked" ? `${name} is waiting for your answer before it changes anything.`
      : "There are no uncommitted changes in this repository right now.";
    return v_flex().size_full().bg(c.bg).items_center().justify_center()
      .child(emptyState(c, ic("lightbulb", 18, c.fg3), "Nothing to explain yet", body, toBuild));
  }

  summary(c, d, ex, sc) {
    const ctx = activeContext();
    const j = ex?.status === "done" ? ex.json : null;
    const t = sc.totals ?? d.totals;
    const mine = sc.scope === "agent";
    return v_flex().relative().overflow_hidden().rounded(16).border(1).border_color(c.lineSoft).bg(c.surface).p(24)
      .child(h_flex().gap(8).items_center().text_size(12)
        .child(h_flex().gap(6).items_center().font_weight(500).text_color(c.fg2).child(ic("lightbulb", 14, c.fg3)).child("Change summary"))
        .child(div().min_w(0).truncate().text_color(c.fg3).child([ctx.agent?.program?.name, d.root.split("/").pop(), d.branch].filter(Boolean).join(" · ")))
        .child(h_flex().ml_auto().gap(8).items_center().child(verifiedBadge(c, "Files and lines from git"))))
      .child(div().mt(12).max_w(860).text_size(24).line_height(1.3).font_weight(500).text_color(c.fg)
        .child(j?.title ?? (mine ? `${t.files} file${t.files === 1 ? "" : "s"} changed by ${sc.name}` : `${t.files} file${t.files === 1 ? "" : "s"} changed in ${d.root.split("/").pop()}`)))
      .child(h_flex().mt(8).gap(8).text_size(14).line_height(1.55).text_color(c.fg2)
        .child(div().flex_none().text_color(c.fg3).child("Objective"))
        .child(div().min_w(0).child(j?.objective ?? "Not explained yet. Use “Explain these changes” below to have Claude read the diff.")))
      // The totals in one line (the same five tiles as Changes said less), and where to review them.
      .child(h_flex().mt(20).pt(16).gap(16).items_center().border_t(1).border_color(c.lineSoft)
        .child(div().flex_none().text_size(13).font_weight(500).text_color(c.fg).child(`${t.files} ${t.files === 1 ? "file" : "files"}`))
        .child(plusMinus(c, t.add, t.del, 13))
        .child(div().min_w(0).truncate().text_size(13).text_color(c.fg3).child(changeKinds(t)))
        .child(div().ml_auto().child(button(c, "lens-review", "secondary", ["Review in Git panel", ic("arrow-right", 13)], () => revealInGit(null, null))
          .tooltip("The changed files are in the Git panel: click one to see its change"))));
  }

  explanation(c, d, ex, cx, earlier = false, sc = this.sc) {
    const lv = level();
    const mine = sc?.scope === "agent";
    const n = (sc?.totals ?? d.totals).files;
    // The level switch goes under the title when the column is too narrow for both (it was cut off).
    const head = h_flex().flex_wrap().items_end().justify_between().gap_x(16).gap_y(12)
      .child(v_flex().flex_auto().min_w(0)
        .child(div().text_size(16).font_weight(500).text_color(c.fg).child("Explain the changes"))
        .child(div().mt(4).text_size(13).text_color(c.fg3).child("Pick a level. Explanations are written on demand from the real diff")))
      .child(div().w(288).flex_none().child(segmented(c, "lens-level", LEVELS, lv, (id) => setLevel(id))));
    // Off, with its reason, while Claude is at it or when Claude Code isn't installed (visibility.js).
    const on = store().on ?? null;
    checkClaude(on, cx);
    const can = canExplain({ on, loading: this.prep.explain > 0 || ex?.status === "loading" });
    const explainButton = () => {
      const b = button(c, "lens-explain", "primary", ["Explain these changes"], (_e, cx) => this.explain(cx), { size: "md", disabled: can.disabled });
      return can.disabled ? b.tooltip(can.why) : b;
    };
    let body;
    if (this.prep.explain > 0 && (!ex || ex.status !== "loading")) body = this.loading(c, "Collecting the diff…");
    else if (!ex) {
      body = v_flex().mt(20).gap(12).rounded(12).border(1).border_color(c.lineSoft).bg(c.surface).p(20)
        .child(h_flex().gap(8).items_center().child(ic("lightbulb", 16, c.fg3)).child(div().text_size(14).font_weight(500).text_color(c.fg).child(`Explain ${mine ? `${sc.name}'s ` : ""}${n} changed file${n === 1 ? "" : "s"} at ${LEVELS.find((l) => l.id === lv).label.toLowerCase()} level`)))
        .child(div().text_size(13).line_height(1.55).text_color(c.fg3).child(mine
          ? `Claude Code reads the changes ${sc.name === ctxProgram(sc) ? "this agent" : sc.name} made (read-only: it can open files but never edit or run anything) and writes what changed, why, how it works, the concepts involved and what it could affect. Other uncommitted changes are left out. This uses your Claude plan and takes up to a minute.`
          : "Claude Code reads the uncommitted diff (read-only: it can open files but never edit or run anything) and writes what changed, why, how it works, the concepts involved and what it could affect. This uses your Claude plan and takes up to a minute."))
        .child(h_flex().gap(8)
          .child(explainButton()));
    } else if (ex.status === "loading") body = this.loading(c, "Claude is reading the diff and the repository…");
    else if (ex.status === "error") {
      body = v_flex().mt(20).gap(10).rounded(12).border(1).border_color(A(c.error, 0.25)).bg(A(c.error, 0.05)).p(16)
        .child(problem(c, { title: ex.title ?? "Couldn't write the explanation", body: ex.body ?? ex.text, detail: ex.detail }))
        .child(h_flex().child(((b) => (can.disabled ? b.tooltip(can.why) : b))(button(c, "lens-retry", "secondary", "Try again", (_e, cx) => { ai.forget(explainKey(level(), this.sc)); this.explain(cx); }, { disabled: can.disabled }))));
    } else if (!ex.json) {
      body = v_flex().mt(20).gap(10).child(h_flex().child(aiBadge(c))).child(md(c, "lens-ex-raw", ex.text));
    } else body = this.sections(c, d, ex.json);
    // An explanation of an earlier state of the diff: say so, and offer to update it.
    if (earlier && ex?.status === "done") body = v_flex()
      .child(h_flex().mt(20).gap(10).items_center().rounded(10).border(1).border_color(c.lineSoft).bg(c.surface).px(12).py(8)
        .child(ic("history", 14, c.fg3))
        .child(div().flex_1().min_w(0).text_size(13).text_color(c.fg2).child("Written for an earlier version of these changes"))
        .child(((b) => (can.disabled ? b.tooltip(can.why) : b))(button(c, "lens-explain-update", "secondary", "Update", (_e, cx) => this.explain(cx), { disabled: can.disabled }))))
      .child(body);
    return v_flex().child(head).child(body)
      .when(ex?.status === "done" && Boolean(ex.json?.approach), (e) => e.child(this.why(c, ex.json.approach)))
      .child(this.thread(c));
  }

  loading(c, text) {
    return v_flex().mt(20).gap(12).rounded(12).border(1).border_color(c.lineSoft).bg(c.surface).p(16)
      .child(h_flex().gap(8).items_center().text_size(12).text_color(c.fg3).child(spinner(c, c.fg3)).child(text))
      .child(skeleton(c, 4));
  }

  sections(c, d, j) {
    const secs = Array.isArray(j.sections) ? j.sections : [];
    const lv = level();
    return v_flex().mt(20)
      .child(h_flex().mb(12).gap(8).child(aiBadge(c, "AI explanation")).child(div().text_size(11.5).text_color(c.fg3).child("Generated from this diff. Check anything important against the code.")))
      .children(secs.map((s, i) => v_flex().relative().pl(40).pb(24)
        .when(i < secs.length - 1, (e) => e.child(div().absolute().left(12).top(32).bottom(0).w(1).bg(c.w(0.05))))
        .child(div().absolute().left(0).top(0).size(25).rounded_full().border(1).border_color(c.line).bg(c.w(0.05))
          .flex().items_center().justify_center().font_family(F.mono).text_size(11.5).text_color(c.fg2).child(String(i + 1)))
        .child(h_flex().gap(8).items_center()
          .child(div().text_size(15).font_weight(500).line_height(1.65).text_color(c.fg).child(s.title ?? ""))
          .child(button(c, `save-sec-${i}`, "ghost", [ic("bookmark-plus", 12), "Save"], () => saveNote({ title: `${s.title} · ${j.title ?? ""}`, body: s.body ?? "", topic: "Explanation", repo: d.root }))))
        .child(div().mt(4).child(md(c, `lens-sec-${i}-${lv}`, s.body)))
        .when(Array.isArray(s.steps) && s.steps.length > 0, (e) => e.child(v_flex().mt(10).gap(2).children(s.steps.map((st, k) => this.step(c, d, st, k)))))
        .when(i === secs.length - 1 && Array.isArray(j.concepts) && j.concepts.length > 0, (e) => e.child(this.concepts(c, j.concepts)))));
  }

  step(c, d, st, k) {
    const pool = this.sc?.files ?? d.files;
    const known = st.file && pool.find((f) => f.path === st.file || st.file.endsWith("/" + f.path));
    return h_flex().id(`step-${k}`).gap(12).items_start().px(8).py(6).rounded(8).hover((s) => s.bg(c.w(0.05)))
      .child(div().mt(2).size(18).flex_none().rounded_full().bg(c.w(0.05)).flex().items_center().justify_center().font_family(F.mono).text_size(10.5).text_color(c.fg2).child(String(k + 1)))
      .child(div().flex_1().min_w(0).child(md(c, `lens-step-${k}`, st.text ?? "")))
      .when(Boolean(st.file), (e) => e.child(h_flex().id(`ref-${k}`).mt(2).flex_none().gap(2).px(6).rounded(6).border(1).border_color(c.lineSoft)
        .font_family(F.mono).text_size(11).line_height(1.6).text_color(c.fg3).cursor_pointer()
        .hover((s) => s.border_color(c.line).text_color(c.fg))
        .tooltip(known ? "Show these lines" : "Not part of the current diff")
        .on_click((_e, cx) => {
          if (!known) return;
          this.file = known.path;
          this.region = null;
          // Models sometimes write the line as a string ("12"); annotated() scrolls to it.
          this.jumpLine = Number(st.line) || null;
          this.jumpPending = this.jumpLine != null;
          cx.notify();
        })
        .child(`${splitPath(st.file).name}${st.line ? `:${st.line}` : ""}`)
        .when(Boolean(known), (x) => x.child(ic("arrow-up-right", 11)))));
  }

  concepts(c, list) {
    const done = shared("lens.understood") ?? {};
    const openOne = shared("lens.concept");
    return v_flex().mt(12)
      .child(h_flex().flex_wrap().gap(8).children(list.map((k, i) => {
        const on = openOne === k.name;
        return h_flex().id(`concept-${i}`).h(32).px(12).gap(8).items_center().rounded_full().border(1).text_size(13).font_weight(500).cursor_pointer()
          .border_color(on ? c.w(0.16) : c.line).bg(on ? c.raised : A(c.bg, 0)).text_color(on ? c.fg : c.fg2)
          .hover((s) => s.border_color(c.line).text_color(c.fg))
          .on_click(() => { setShared("lens.learnTab", "concepts"); setShared("lens.concept", k.name); showPanel("intel"); })
          .child(done[k.name] ? ic("check", 12, c.success) : div().size(6).rounded_full().bg(c.w(0.05)))
          .child(k.name);
      })))
      .child(div().mt(10).text_size(12).text_color(c.fg3).child(`${list.filter((k) => done[k.name]).length} of ${list.length} marked as understood. Details open in the Learn panel.`));
  }

  why(c, ap) {
    const name = activeContext().agent?.program?.name ?? "the agent";
    return v_flex().ml(40).rounded(12).border(1).border_color(c.lineSoft).bg(A(c.surface, 0.5))
      .child(h_flex().id("lens-why").gap(12).items_center().px(16).py(12).rounded(12).cursor_pointer().hover((s) => s.bg(c.w(0.015)))
        .on_click((_e, cx) => { this.whyOpen = !this.whyOpen; cx.notify(); })
        .child(div().size(32).flex_none().rounded(8).bg(c.raised).border(1).border_color(c.w(0.06)).flex().items_center().justify_center().child(ic("route", 16, c.fg3)))
        .child(v_flex().flex_1().min_w(0)
          .child(div().text_size(14).font_weight(500).text_color(c.fg).child(`Why did ${name} implement it this way?`))
          .child(div().text_size(12).text_color(c.fg3).child("Chosen approach, alternatives and trade-offs")))
        .child(aiBadge(c, "AI interpretation"))
        .child(ic(this.whyOpen ? "chevron-down" : "chevron-right", 15, c.fg3)))
      .when(this.whyOpen, (e) => e.child(v_flex().gap(16).px(16).pb(16).pt(14).border_t(1).border_color(c.lineSoft)
        .child(this.field(c, "Chosen approach", md(c, "lens-ap-chosen", ap.chosen, 13)))
        .when(Array.isArray(ap.alternatives) && ap.alternatives.length > 0, (x) => x.child(v_flex()
          .child(div().text_size(11).font_weight(600).text_color(c.fg3).child("Alternatives"))
          .child(v_flex().mt(6).rounded(10).border(1).border_color(c.lineSoft).children(ap.alternatives.map((a, i) => v_flex().px(14).py(10)
            .when(i > 0, (y) => y.border_t(1).border_color(c.lineSoft))
            .child(div().text_size(13).font_weight(500).text_color(c.fg).child(a.name ?? ""))
            .child(div().mt(2).text_size(13).line_height(1.5).text_color(c.fg2).child(a.summary ?? ""))
            .when(Boolean(a.better), (y) => y.child(div().mt(4).text_size(12).font_weight(500).text_color(c.fg2).child(a.better))))))))
        .when(Boolean(ap.tradeoff), (x) => x.child(this.field(c, "Trade-off", div().text_size(13).line_height(1.6).text_color(c.fg2).child(ap.tradeoff))))
        .child(h_flex().gap(8).items_start().text_size(11.5).line_height(1.45).text_color(c.fg3)
          .child(ic("info", 12).mt(2))
          .child("Derived from the diff and the repository. This is an interpretation, not the agent's internal reasoning."))));
  }

  field(c, label, value) {
    return v_flex().child(div().text_size(11).font_weight(600).text_color(c.fg3).child(label)).child(div().mt(4).child(value));
  }

  thread(c) {
    const S = store();
    const mine = this.questions.filter((q) => q.root === S.root);
    if (!mine.length) return div();
    return v_flex().ml(40).mt(28)
      .child(div().text_size(15).font_weight(500).text_color(c.fg).child("Your questions"))
      .child(v_flex().mt(12).gap(12).children(mine.map((q, i) => qaCard(c, q, i, {
        live: this.live.has(q.key),
        retry: (cx) => this.retryQuestion(q, cx),
        remove: (cx) => this.removeQuestion(q, cx),
      }))));
  }

  // ── Annotated code ──────────────────────────────────────────────────────────

  annotated(c, d, cx, sc) {
    const files = annotatable(sc.files);
    const f = files.find((x) => x.path === this.file) ?? files[0];
    if (!f) return div();
    // In the agent's scope only its hunks show; the rest of the file's are counted under them.
    const m = sc.scope === "agent" ? sc.mine.get(f.path) : null;
    const idx = files.indexOf(f);
    const entry = diffOf(cx, f);
    const { dir, name } = splitPath(f.path);
    const st = FILE_STATUS[f.status];
    const go = (by) => (_e, cx) => { this.file = files[(idx + by + files.length) % files.length].path; this.region = null; this.jumpLine = null; this.jumpPending = false; cx.notify(); };
    const header = h_flex().h(40).flex_none().pl(14).pr(6).gap(8).items_center().border_b(1).border_color(c.lineSoft)
      .child(ic("file-code-2", 13, c.fg3))
      .child(h_flex().min_w(0).flex_1().font_family(F.mono).text_size(12)
        .when(Boolean(dir), (e) => e.child(div().min_w(0).truncate().text_color(c.fg3).child(`${dir}/`)))
        .child(div().flex_none().text_color(c.fg).child(name)))
      .when(Boolean(m?.rec?.byCommand), (e) => e.child(h_flex().id("lens-annot-cmd").flex_none().gap(4).items_center().text_size(11).text_color(c.fg3)
        .tooltip(`Changed while ${sc.name} ran “${m.rec.byCommand}”, so the whole file counts as its change`)
        .child(ic("square-terminal", 12, c.fg3)).child("By a command")))
      .child(div().flex_none().text_size(11).text_color(c.fg3).child(`${st.label} · ${idx + 1}/${files.length}`))
      .when(files.length > 1, (e) => e.child(iconButton(c, "lens-prev-file", "chevron-down", go(1), { label: "Next changed file", size: 24, iconSize: 13 })))
      .child(iconButton(c, "lens-open-changes", "arrow-up-right", () => revealInGit(d.root, f.path), { label: "Show in the Git panel (click it there to see the change)", size: 24, iconSize: 14 }));
    // Drawn in pages: a new file is one hunk of its every line, and drawing a thousand rows at
    // once took longer than Herdr allows a view (it showed "could not be re-rendered").
    let limit = this.fileLimit?.[f.path] ?? 200;
    let lines = [], total = 0, hidden = 0;
    if (entry?.diff) {
      let hunks = entry.diff.hunks;
      if (m) {
        const v = mineHunks(m.rec, f, hunks);
        const kept = hunks.filter((_, i) => v[i]);
        hidden = hunks.length - kept.length;
        hunks = kept;
      }
      const del = f.status === "deleted";
      const shown = (l) => (del ? l.sign !== "+" : l.sign !== "-");
      // A step's file:line: the closest line the diff shows (it may cite a line just outside a
      // hunk), drawing enough pages to reach it.
      let best = null;
      for (const h of hunks) {
        for (const l of h.lines) {
          if (!shown(l)) continue;
          total++;
          const n = del ? l.old : l.new;
          if (this.jumpPending && (best == null || Math.abs(n - this.jumpLine) < Math.abs(best.n - this.jumpLine))) best = { n, at: total };
        }
      }
      if (best) {
        this.jumpLine = best.n;
        if (best.at > limit) { limit = best.at + 100; this.fileLimit = { ...(this.fileLimit ?? {}), [f.path]: limit }; }
      }
      outer: for (const h of hunks) {
        if (lines.length) lines.push({ sep: h.context || "⋯" });
        for (const l of h.lines) {
          if (!shown(l)) continue;
          if (lines.length >= limit) break outer;
          lines.push({ n: del ? l.old : l.new, code: l.code, changed: l.sign !== " ", hunk: h });
        }
      }
    }
    const shownCount = lines.filter((l) => !l.sep).length;
    const sel = this.region && this.region.path === f.path ? this.region : null;
    const regionAt = (i) => {
      // The contiguous changed run around a line, else its whole hunk.
      let a = i, b = i;
      if (lines[i].changed) { while (a > 0 && lines[a - 1].changed) a--; while (b < lines.length - 1 && lines[b + 1].changed) b++; }
      else { while (a > 0 && !lines[a - 1].sep) a--; while (b < lines.length - 1 && !lines[b + 1].sep) b++; }
      return { path: f.path, start: lines[a].n, end: lines[b].n, code: lines.slice(a, b + 1).map((x) => x.code).join("\n") };
    };
    const rows = [];
    let jumpRow = -1;
    lines.forEach((l, i) => {
      if (l.sep) { rows.push(div().my(4).py(2).pl(56).bg(c.w(0.02)).text_size(11.5).text_color(c.fg3).child(`⋯ ${l.sep}`)); return; }
      const inSel = sel && l.n >= sel.start && l.n <= sel.end;
      const jump = this.jumpLine && l.n === this.jumpLine;
      if (jump && jumpRow < 0) jumpRow = rows.length;
      // A long line wraps (its number and the change bar stay on its first row / full height).
      rows.push(h_flex().id(`al-${i}`).w_full().flex_none().items_stretch().pr(12).cursor_pointer()
        .when(Boolean(inSel), (e) => e.bg(A(c.secondary, 0.08)))
        .when(!inSel && Boolean(jump), (e) => e.bg(c.w(0.05)))
        .when(!inSel, (e) => e.hover((s) => s.bg(c.w(0.025))))
        .on_click((_e, cx) => {
          const r = regionAt(i);
          this.region = sel && sel.start === r.start && sel.end === r.end ? null : r;
          this.jumpLine = null;
          this.jumpPending = false;
          cx.notify();
        })
        .child(div().w(3).flex_none().bg(inSel ? A(c.secondary, 0.7) : l.changed ? A(c.success, 0.45) : A(c.term, 0)))
        .child(div().w(40).flex_none().pr(12).text_right().text_color(A(c.fg3, 0.55)).child(String(l.n ?? "")))
        .child(highlight(c, l.code, false, true)));
      if (sel && l.n === sel.end) rows.push(this.selectionActions(c, sel));
    });
    // Rows are the scroll area's first children once the diff is loaded (no skeleton before them).
    if (this.jumpPending && entry?.diff && !entry.loading) {
      this.jumpPending = false;
      if (jumpRow >= 0) this.annotScroll.scroll_to_item(jumpRow);
    }
    return v_flex().rounded(12).border(1).border_color(c.lineSoft).bg(c.term).overflow_hidden()
      .child(header)
      .child(v_flex().id(`lens-annot-${f.path}`).max_h(520).py(8).overflow_y_scrollbar().track_scroll(this.annotScroll).font_family(F.mono).text_size(12).line_height(1.75)
        .when(!entry || entry.loading, (e) => e.child(div().p(14).child(skeleton(c, 5))))
        .when(Boolean(entry?.error), (e) => e.child(div().p(14).font_family(F.sans).child(problem(c, humanizeGit(entry.error, "show this file's changes"), { size: 12 }))))
        .children(rows)
        .when(shownCount < total, (e) => e.child(h_flex().id("lens-annot-more").mx(12).mt(6).h(30).gap(6).justify_center().items_center().rounded(8)
          .border(1).border_color(c.lineSoft).font_family(F.sans).text_size(12).font_weight(500).text_color(c.fg3).cursor_pointer()
          .hover((s) => s.bg(c.w(0.03)).text_color(c.fg2))
          .on_click((_e, cx) => { this.fileLimit = { ...(this.fileLimit ?? {}), [f.path]: limit + 300 }; cx.notify(); })
          .child(ic("chevron-down", 13)).child(`Show ${Math.min(300, total - shownCount)} more lines (${total - shownCount} left)`))))
      .when(hidden > 0, (e) => e.child(h_flex().gap(8).items_center().px(14).py(8).border_t(1).border_color(c.lineSoft).text_size(12).text_color(c.fg3)
        .child(ic("info", 13))
        .child(div().flex_1().min_w(0).child(`${hidden} more change${hidden === 1 ? "" : "s"} in this file ${hidden === 1 ? "isn't" : "aren't"} ${sc.name}'s`))
        .child(div().id("lens-annot-all").flex_none().px(6).rounded(4).font_weight(500).text_color(c.fg2).cursor_pointer().hover((s) => s.text_color(c.fg))
          .on_click(() => setShared("lens.understandScope", "all")).child("Show all changes"))))
      .when(!sel, (e) => e.child(h_flex().gap(8).items_center().px(14).py(8).border_t(1).border_color(c.lineSoft).text_size(12).text_color(c.fg3)
        .child(ic("mouse-pointer-click", 13)).child("Click a changed line to ask about it")));
  }

  selectionActions(c, sel) {
    const range = sel.start === sel.end ? `line ${sel.start}` : `lines ${sel.start}–${sel.end}`;
    const current = this.codeKey && this.codeKey.includes(`:${sel.path}:${sel.start}-${sel.end}:`) ? this.codeKey : null;
    return v_flex().px(12).py(10).border_y(1).border_color(A(c.tertiary, 0.2)).bg(A(c.tertiary, 0.05)).font_family(F.sans)
      .child(h_flex().mb(8).gap(8).items_center().text_size(11.5).text_color(c.fg3)
        .child(ic("file-code-2", 14, c.fg3)).child(div().font_weight(500).text_color(c.fg2).child(splitPath(sel.path).name)).child(range)
        .child(div().id("lens-clear-sel").ml_auto().px(6).rounded(4).font_weight(500).cursor_pointer().hover((s) => s.text_color(c.fg2))
          .on_click((_e, cx) => { this.region = null; cx.notify(); }).child("Clear")))
      .child(h_flex().flex_wrap().gap(6).children(ai.CODE_ACTIONS.map((a) => {
        const on = current && current.includes(`:${a.id}:`);
        return div().id(`ca-${a.id}`).h(26).px(10).rounded(8).flex().items_center().text_size(12).font_weight(500).cursor_pointer()
          .bg(on ? A(c.tertiary, 0.16) : c.w(0.045)).text_color(on ? c.tertiary : c.fg2)
          .hover((s) => s.bg(c.w(0.08)).text_color(c.fg))
          .on_click((_e, cx) => this.codeAction(a.id, cx))
          .child(a.label);
      })));
  }

  codeAction(action, cx) {
    const S = store(), sel = this.region;
    if (!sel || !S.data) return;
    const key = `code:${S.root}:${hash(S.sig ?? "")}:${sel.path}:${sel.start}-${sel.end}:${action}:${level()}`;
    this.codeKey = key;
    ai.ask(key, { prompt: ai.codeActionPrompt(action, { path: sel.path, startLine: sel.start, endLine: sel.end, code: sel.code.slice(0, 12000), level: level() }), cwd: S.root, on: S.on }, cx);
    cx.notify();
  }

  codeAnswer(c, d) {
    const key = this.codeKey;
    const a = key ? ai.answer(key) : null;
    if (!a) return div();
    const parts = key.split(":");
    const action = ai.CODE_ACTIONS.find((x) => x.id === parts.at(-2));
    const where = `${splitPath(parts[3]).name} ${parts[4]}`;
    return v_flex().rounded(12).border(1).border_color(c.line).bg(A(c.surface, 0.8)).p(16)
      .child(h_flex().gap(8).items_center()
        .child(ic("lightbulb", 14, c.fg3))
        .child(div().text_size(13).font_weight(500).text_color(c.fg).child(action?.label ?? "Explanation"))
        .child(div().min_w(0).truncate().font_family(F.mono).text_size(11.5).text_color(c.fg3).child(where))
        .child(div().ml_auto().child(a.status === "done" ? aiBadge(c) : div()))
        .when(a.status === "done", (e) => e.child(iconButton(c, "lens-save-code", "bookmark-plus", () => saveNote({ title: `${where} · ${action?.label}`, body: a.text, topic: "Code walkthrough", repo: d.root }), { label: "Save to Learning Notes", size: 24, iconSize: 13 })))
        .child(iconButton(c, "lens-dismiss-code", "x", (_e, cx) => { this.codeKey = null; cx.notify(); }, { label: "Dismiss", size: 24, iconSize: 13 })))
      .child(div().mt(10)
        .when(a.status === "loading", (e) => e.child(skeleton(c, 3)))
        .when(a.status === "error", (e) => e.child(problem(c, a)))
        .when(a.status === "done", (e) => e.child(md(c, `lens-code-${key.length}-${hash(key)}`, a.text, 13))));
  }

  // ── Composer (explain target) ───────────────────────────────────────────────

  composer(c, cx, sc = this.sc) {
    const busy = this.prep.ask > 0;
    const mine = sc?.scope === "agent";
    return v_flex().flex_none().px(16).pb(14).pt(8).bg(c.bg)
      .child(v_flex().rounded(12).border(1).border_color(c.line).bg(c.surface)
        .child(h_flex().h(48).pl(8).pr(8).gap(10).items_center()
          .child(h_flex().h(32).flex_none().px(10).gap(8).items_center().rounded(8).bg(c.w(0.05)).text_size(13).font_weight(500).text_color(c.fg)
            .child(ic("lightbulb", 14)).child("Ask about changes"))
          .child(div().id("lens-ask").flex_1().min_w(0).h(32).flex().items_center().cursor_text().on_mouse_down("left", stop)
            .child(Input.new(this.input).w_full().h_full().text_size(14).text_color(c.fg)))
          .child(div().id("lens-send").size(32).flex_none().rounded(8).flex().items_center().justify_center().cursor_pointer()
            .bg(busy || this.askEmpty ? c.w(0.04) : c.solid).text_color(busy || this.askEmpty ? c.fg3 : c.solidFg)
            .tooltip(this.askEmpty ? "Type a question first" : busy ? "Claude is answering. Ask another" : "Ask (Enter)")
            .on_mouse_down("left", stop).on_click((_e, cx) => {
              // Nothing typed: put the cursor in the box instead of doing nothing.
              if (!this.input.value().trim()) { try { this.input.focus(); } catch {} return; }
              this.ask(this.input.value(), cx);
            })
            .child(ic("arrow-up", 15))))
        .child(h_flex().h(36).px(12).gap(12).items_center().border_t(1).border_color(c.lineSoft).text_size(12).text_color(c.fg3)
          .child(h_flex().min_w(0).gap(6).overflow_hidden().children(SUGGEST.map((q, i) => div().id(`sg-${i}`).h(24).px(10).flex_none().flex().items_center().rounded_full()
            .border(1).border_color(c.lineSoft).font_weight(500).text_color(c.fg2).cursor_pointer()
            .hover((s) => s.border_color(c.line).bg(c.w(0.05)).text_color(c.fg))
            .on_click((_e, cx) => this.ask(q, cx)).child(q))))
          .child(h_flex().id("lens-ask-scope").ml_auto().flex_none().gap(6).items_center().text_size(11.5)
            .tooltip(mine ? `Answers are AI-generated. Claude gets ${sc.name}'s changes first and the other uncommitted changes after them, so you can ask about any of them` : "Answers are AI-generated from the uncommitted diff")
            .child(ic("message-square-text", 12)).child(mine ? `Knows ${sc.name}'s changes and the rest` : "Uses this repo's diff"))));
  }
}

// Text files worth reading, code first and biggest change first.
const DOCS = /\.(md|mdx|txt|rst|lock|json|ya?ml|toml|csv|svg|snap)$|(^|\/)(LICENSE|NOTICE|THIRD_PARTY)/i;
const MEDIA = /\.(png|jpe?g|gif|webp|avif|ico|bmp|tiff?|mp[34]|mov|webm|wav|ogg|pdf|zip|gz|woff2?|ttf|otf)$/i;
export function annotatable(files) {
  return files.filter((f) => !f.binary && !MEDIA.test(f.path))
    .sort((a, b) => Number(DOCS.test(a.path)) - Number(DOCS.test(b.path)) || (b.add + b.del) - (a.add + a.del));
}

/** One asked question and its answer. `live`: asked since this view started, so a missing
 *  answer is still coming; otherwise it was lost (Herdr reloaded before Claude finished; only
 *  finished answers are saved) and the card offers to ask again instead of spinning forever. */
export function qaCard(c, q, i, { live = false, retry = null, remove = null } = {}) {
  const a = ai.answer(q.key);
  const waiting = a?.status === "loading" || (!a && live);
  const lost = !a && !live;
  const actions = (label) => h_flex().mt(10).gap(8)
    .when(Boolean(retry), (e) => e.child(button(c, `qa-retry-${i}`, "secondary", [ic("refresh-cw", 12), label], (_e, cx) => retry(cx))))
    .when(Boolean(remove), (e) => e.child(button(c, `qa-remove-${i}`, "ghost", "Remove", (_e, cx) => remove(cx))));
  return v_flex().rounded(12).border(1).border_color(c.lineSoft).bg(A(c.surface, 0.6))
    .child(h_flex().gap(10).items_start().px(16).py(10).border_b(1).border_color(c.lineSoft)
      .child(div().font_family(F.mono).text_size(13).font_weight(500).text_color(c.fg).child("?"))
      .child(div().flex_1().text_size(13).font_weight(500).line_height(1.5).text_color(c.fg).child(q.q)))
    .child(v_flex().px(16).py(12)
      .when(waiting, (e) => e.child(h_flex().mb(10).gap(8).items_center().text_size(12).text_color(c.fg3).child(spinner(c, c.fg3)).child("Claude is answering…")).child(skeleton(c, 3)))
      .when(lost, (e) => e.child(div().text_size(13).line_height(1.5).text_color(c.fg3).child("This answer was lost: Herdr reloaded Agent Lens before Claude finished. Ask again to get a new one.")).child(actions("Ask again")))
      .when(a?.status === "error", (e) => e.child(problem(c, a)).child(actions("Try again")))
      .when(a?.status === "done", (e) => e
        .child(md(c, `lens-qa-${i}-${hash(q.key)}`, a.text, 13))
        .child(h_flex().mt(10).gap(8).items_center().child(aiBadge(c))
          .child(div().id(`save-q-${i}`).ml_auto().flex().gap(4).items_center().text_size(11.5).font_weight(500).text_color(c.fg3).cursor_pointer()
            .hover((s) => s.text_color(c.fg2)).on_click(() => saveNote({ title: q.q, body: a.text, topic: "Q&A", repo: q.root }))
            .child(ic("bookmark-plus", 12)).child("Save")))));
}
