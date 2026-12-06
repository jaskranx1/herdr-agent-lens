// The Editor tab (role "editor", a view in the workbench: beside the office, in the agent sheet)
// and the file finder (role "finder", an overlay): ⌘P opens files by fuzzy name, ⌘⇧F searches
// inside them and opens the editor at the line.
//
// Editing: Herdr's code editor (EditorState: syntax colors, line numbers, folding). ⌘S saves
// (keys.json → agent-lens.save). A dot marks unsaved work; closing a file with unsaved work asks
// first. Files are read again every few seconds: a file you haven't touched follows the disk (an
// agent's edit shows up), one you have gets a warning; saving never overwrites a change on disk
// without asking (writeTextFile refuses a stale snapshot). Files on another machine open
// read-only: Herdr can read them there but not write them.

import { div } from "gpui-kit";
import { h_flex, v_flex, InputState, Input, Editor, EditorState, ScrollHandle } from "gpui-base";
import { readTextFile, writeTextFile, exec, shared, setShared, props, openOverlay, closeOverlay, theme, settings, checking, window, notify, agents, panes } from "herdr";
import { C, A, F, ic, glass, iconButton, button, kbd, splitPath, stop } from "./kit.js";
import { activeContext, mode, setMode, closeEditor } from "./ctx.js";
import { lite } from "./perf.js";
import { canSave, finderRule, searchRule } from "./visibility.js";
import { personOf } from "./store.js";

// Languages Herdr's editor colors, by file extension (the rest go by their own extension).
const LANG = { ts: "js", tsx: "js", mts: "js", cts: "js", jsx: "js", mjs: "js", cjs: "js", toml: "yaml", yml: "yaml", jsonc: "json", svelte: "html", vue: "html", htm: "html", markdown: "md", sh: "bash", zsh: "bash" };
const BIG = 1000000;          // readTextFile reads up to 1 MiB: past this, read-only
const POLL_MS = 3000;         // how often open files are read again (twice that in Lite mode)

const extOf = (path) => (/\.([A-Za-z0-9]+)$/.exec(path)?.[1] ?? "txt").toLowerCase();
const relOf = (root, path) => (root && path.startsWith(root.replace(/\/+$/, "") + "/") ? path.slice(root.replace(/\/+$/, "").length + 1) : path);
const join = (root, rel) => (rel.startsWith("/") ? rel : `${(root ?? "").replace(/\/+$/, "")}/${rel}`);

/** Spaces or tabs, and how wide, from the file's own indentation. */
function indentOf(text) {
  let tabs = 0, two = 0, four = 0;
  for (const line of text.split("\n", 400)) {
    if (line.startsWith("\t")) tabs++;
    const m = /^( +)\S/.exec(line);
    if (m) { if (m[1].length % 4 === 0) four++; else if (m[1].length % 2 === 0) two++; }
  }
  if (tabs > two + four) return { size: 4, hard: true };
  return { size: four > two * 2 ? 4 : 2, hard: false };
}

/** The UTF-16 offset where a line (1-based) starts. */
function lineStart(text, line) {
  let at = 0;
  for (let n = 1; n < line; n++) {
    const i = text.indexOf("\n", at);
    if (i < 0) return at;
    at = i + 1;
  }
  return at;
}

/** Opens a file in the Editor tab (at a line, if given): beside the office the sheet opens too. */
export function openInEditor(root, rel, { on = null, line = null } = {}) {
  if (!rel) return;
  const path = join(root, rel);
  setShared("lens.openFile", { path, root: root ?? null, on, line, at: Date.now() });
  setMode("editor");
}

/** ⌘P ("files") or ⌘⇧F ("search") in the shown project, or a note saying why not. */
export function openFinder(kind) {
  const ctx = activeContext();
  const root = ctx.cwd ?? null;
  const r = finderRule(root, ctx.on);
  if (!r.show || r.disabled) {
    notify({ title: kind === "search" ? "Search in files" : "Open file", body: r.why, level: "info", timeout: 4000 });
    return;
  }
  openOverlay({ mod: "agent-lens", kind: "dialog", width: 660, height: 0.7, frame: "none", props: { role: "finder", finder: { kind, root, on: ctx.on ?? null } } });
}

/** Who probably changed a file: an agent working in its project right now. */
function whoChanged(f) {
  const ps = panes();
  const busy = agents().filter((a) => a.status === "working" && (ps.find((p) => p.pane === a.pane)?.cwd ?? "").startsWith(f.root ?? "\0"));
  if (busy.length === 1) {
    const a = busy[0], who = personOf(a.address)?.name, what = a.program?.name ?? "an agent";
    return who ? `${who} (${what})` : what;
  }
  return busy.length ? `${busy.length} agents working here` : null;
}

export class EditorView {
  init(_p, cx) {
    this.files = [];       // { path, root, on, rel, name, base, state, dirty, readonly, why, disk, error, ... }
    this.active = null;    // path
    this.ask = null;       // { kind: "close" | "conflict", path }
    this.note = null;      // a passing word ("Saved")
    this.reqSeen = shared("lens.openFile")?.at ?? 0;
    this.cmdSeen = shared("lens.editorCmd")?.at ?? 0;
    // A request made just before this view first showed (the first file opened) still counts.
    const r = shared("lens.openFile");
    if (r && Date.now() - r.at < 15000) this.reqSeen = 0;
    this.polling = false;
    if (checking()) return;
    let tick = 0;
    cx.timer.every(POLL_MS, (cx) => {
      if (!this.files.length || window()?.visible === false) return;
      if (lite() && ++tick % 2) return;
      this.checkDisk(cx);
    });
  }

  cur() { return this.files.find((f) => f.path === this.active) ?? null; }

  /** The Editor tab's summary for the mode bar: how many files, which have unsaved work. */
  publish() {
    const next = { count: this.files.length, dirty: this.files.filter((f) => f.dirty).map((f) => f.name) };
    const was = shared("lens.editor");
    if (JSON.stringify({ count: was?.count ?? 0, dirty: was?.dirty ?? [] }) !== JSON.stringify(next)) setShared("lens.editor", next);
  }

  takeRequests(cx) {
    const r = shared("lens.openFile");
    if (r && r.at !== this.reqSeen) {
      this.reqSeen = r.at;
      if (Date.now() - r.at < 15000) cx.timer.after(0, (cx) => this.load(r, cx));
    }
    const k = shared("lens.editorCmd");
    if (k && k.at !== this.cmdSeen) {
      this.cmdSeen = k.at;
      const f = this.cur();
      if (k.what === "save" && f && mode() === "editor" && Date.now() - k.at < 5000) cx.timer.after(0, (cx) => this.save(f, cx));
    }
  }

  load(req, cx) {
    const had = this.files.find((f) => f.path === req.path);
    if (had) {
      this.active = had.path;
      if (req.line && had.state) this.goto(had, req.line, cx);
      cx.notify();
      return;
    }
    const { dir, name } = splitPath(relOf(req.root, req.path));
    const f = { path: req.path, root: req.root, on: req.on ?? null, rel: relOf(req.root, req.path), dir, name, loading: true, dirty: false, disk: null };
    this.files.push(f);
    this.active = f.path;
    this.ask = null;
    this.publish();
    cx.notify();
    cx.spawn(async (cx) => {
      let text = null, err = null;
      try { text = await readTextFile(f.path, { on: f.on }); } catch (e) { err = String(e?.message ?? e); }
      if (!this.files.includes(f)) return;
      f.loading = false;
      if (err && /exceeds 1 MiB/i.test(err)) f.error = "Too big for the editor: it opens files up to 1 MB. Open it in a terminal editor instead.";
      else if (err || text === null) f.error = err ? `Couldn't open it: ${err.replace(/^`herdr\.readTextFile`:\s*/, "")}` : "This file doesn't exist (any more).";
      else if (text.includes("\0")) f.error = "A binary file: there's no text to edit.";
      else {
        f.base = text;
        f.readonly = Boolean(f.on) || text.length >= BIG;
        f.why = f.on ? `Read-only: Herdr can't save files on ${f.on} yet (edit it in the agent's terminal)` : f.readonly ? "Read-only: this file is over 1 MB" : null;
        const t = theme(), ind = indentOf(text);
        try {
          f.state = EditorState.new({
            language: LANG[extOf(f.path)] ?? extOf(f.path), value: text, readonly: f.readonly, tab_size: ind.size, hard_tabs: ind.hard,
            syntax: { keyword: t.ansi5, string: t.ansi2, comment: t.dim, function: t.ansi4, type: t.ansi3, number: t.ansi1, constant: t.ansi6 },
          });
          f.state.on("change", (_e, cx) => this.changed(f, cx));
          if (req.line) this.goto(f, req.line, cx);
          else cx.timer.after(30, () => { try { if (this.active === f.path && !f.readonly) f.state.focus(); } catch {} });
        } catch (e) { f.error = `Couldn't open it: ${e?.message ?? e}`; }
      }
      cx.notify();
    });
  }

  goto(f, line, cx) {
    const off = lineStart(f.state.value(), Math.max(1, line));
    cx.timer.after(40, () => { try { f.state.set_selected_range({ start: off, end: off }); f.state.focus(); } catch {} });
  }

  changed(f, cx) {
    const d = f.state.value() !== f.base;
    if (d !== f.dirty) { f.dirty = d; this.publish(); cx.notify(); }
  }

  save(f, cx, { force = false } = {}) {
    const r = canSave(f);
    if (!r.show || r.disabled) { this.note = { text: r.why, at: Date.now() }; cx.notify(); return; }
    if (f.saving) return;
    const text = f.state.value();
    // Normally only over what was loaded; "keep mine" over what's on disk now (null: recreate it).
    const expected = force ? (f.disk?.deleted ? null : f.disk?.text ?? f.base) : f.base;
    f.saving = true;
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        await writeTextFile(f.path, text, expected);
        f.base = text;
        f.dirty = f.state.value() !== text;
        f.disk = null;
        f.error = null;
        this.ask = null;
        this.note = { text: `Saved ${f.name}`, at: Date.now() };
      } catch (e) {
        // Refused: the file changed on disk since it was loaded (an agent wrote it). Ask.
        let now;
        try { now = await readTextFile(f.path, { on: f.on }); } catch { now = undefined; }
        if (now !== undefined && now !== expected) {
          f.disk = { text: now, deleted: now === null, at: Date.now(), by: whoChanged(f) };
          this.ask = { kind: "conflict", path: f.path };
          this.active = f.path;
        } else f.error = `Couldn't save: ${e?.message ?? e}`;
      } finally {
        f.saving = false;
        this.publish();
        cx.notify();
      }
    });
  }

  /** Load what's on disk now, dropping unsaved work in this file. */
  takeDisk(f, cx) {
    const text = f.disk?.text;
    if (text == null) return;
    f.base = text;
    try { f.state.set_value(text); } catch {}
    f.dirty = false;
    f.disk = null;
    this.ask = null;
    this.publish();
    cx.notify();
  }

  closeFile(f, cx, { force = false } = {}) {
    if (f.dirty && !force) { this.ask = { kind: "close", path: f.path }; this.active = f.path; cx.notify(); return; }
    this.files = this.files.filter((x) => x !== f);
    try { f.state?.release(); } catch {}
    if (this.active === f.path) this.active = this.files.at(-1)?.path ?? null;
    this.ask = null;
    this.publish();
    if (!this.files.length) closeEditor();
    cx.notify();
  }

  // Open files read again: untouched ones follow the disk, edited ones get a warning.
  checkDisk(cx) {
    if (this.polling) return;
    this.polling = true;
    cx.spawn(async (cx) => {
      let changed = false;
      try {
        for (const f of [...this.files]) {
          if (!f.state || f.saving || (f.base ?? "").length >= BIG) continue;
          let now;
          try { now = await readTextFile(f.path, { on: f.on }); } catch { continue; }
          if (!this.files.includes(f) || f.saving) continue;
          if (now === f.base) { if (f.disk) { f.disk = null; changed = true; } continue; }
          if (!f.dirty && now !== null) {
            const sel = f.state.selected_range();
            f.base = now;
            try { f.state.set_value(now); const n = Math.min(sel?.start ?? 0, now.length); f.state.set_selected_range({ start: n, end: n }); } catch {}
            f.reloaded = { at: Date.now(), by: whoChanged(f) };
            changed = true;
          } else if (!f.disk || f.disk.text !== now) {
            f.disk = { text: now, deleted: now === null, at: Date.now(), by: whoChanged(f) };
            changed = true;
          }
        }
      } finally { this.polling = false; }
      if (changed) cx.notify();
    });
  }

  // ── Drawing ─────────────────────────────────────────────────────────────────────────────────
  strip(c) {
    const f = this.cur();
    const r = canSave(f);
    const chips = this.files.map((x, i) => {
      const on = x.path === this.active;
      return h_flex().id(`lens-ed-file-${i}`).h(30).pl(10).pr(4).gap(6).flex_none().items_center().rounded(8).cursor_pointer()
        .bg(on ? c.w(0.07) : A(c.bg, 0)).when(!on, (e) => e.hover((s) => s.bg(c.w(0.04))))
        .tooltip(`${x.rel}${x.dirty ? " · unsaved" : ""}${x.on ? ` · on ${x.on}` : ""}`)
        .on_mouse_down("left", stop)
        .on_click((_e, cx) => { this.active = x.path; this.ask = this.ask?.path === x.path ? this.ask : null; cx.notify(); })
        .child(ic("file-text", 13, on ? c.fg2 : c.fg3))
        .child(div().max_w(160).truncate().text_size(12.5).text_color(on ? c.fg : c.fg2).child(x.name))
        .when(x.dirty, (e) => e.child(div().id(`lens-ed-dot-${i}`).size(7).flex_none().rounded_full().bg(c.primary).tooltip("Unsaved changes")))
        .child(iconButton(c, `lens-ed-close-${i}`, "x", (_e, cx) => { cx.stop_propagation(); this.closeFile(x, cx); }, { label: x.dirty ? "Close (asks to save first)" : "Close", size: 20, iconSize: 11 }));
    });
    return h_flex().id("lens-ed-strip").h(44).flex_none().px(10).gap(4).items_center().border_b(1).border_color(c.lineSoft).bg(c.side)
      .child(h_flex().id("lens-ed-files").flex_1().min_w(0).gap(2).items_center().overflow_x_scroll().children(chips))
      .when(Boolean(f), (e) => e.child(h_flex().flex_none().gap(8).items_center()
        .when(Boolean(f.saving), (x) => x.child(div().text_size(12).text_color(c.fg3).child("Saving…")))
        .child(button(c, "lens-ed-save", "secondary", [ic("check", 13), "Save", kbd(c, "⌘S")], (_e, cx) => this.save(f, cx), { disabled: !r.show || r.disabled })
          .tooltip(!r.show || r.disabled ? r.why : `Save ${f.name} (⌘S)`))));
  }

  /** What needs saying about the shown file: a question, a warning, or a passing note. */
  notes(c, f) {
    const bar = (id, tone, icon, text, actions = []) => h_flex().id(id).min_h(40).flex_none().px(14).py(6).gap(10).items_center()
      .bg(A(tone, 0.1)).border_b(1).border_color(A(tone, 0.25))
      .child(ic(icon, 14, tone))
      .child(div().flex_1().min_w(0).text_size(12.5).line_height(1.45).text_color(c.fg).child(text))
      .children(actions);
    const a = this.ask?.path === f.path ? this.ask : null;
    if (a?.kind === "close") {
      return bar("lens-ed-ask", c.warning, "triangle-alert", `${f.name} has unsaved changes. Save them before closing?`, [
        button(c, "lens-ed-ask-save", "primary", "Save", (_e, cx) => { this.save(f, cx); this.pendingClose = f.path; }),
        button(c, "lens-ed-ask-drop", "ghost", "Don't save", (_e, cx) => this.closeFile(f, cx, { force: true })),
        button(c, "lens-ed-ask-cancel", "ghost", "Cancel", (_e, cx) => { this.ask = null; cx.notify(); }),
      ]);
    }
    if (a?.kind === "conflict" && f.disk) {
      const who = f.disk.by ? `${f.disk.by} probably` : "Something else (an agent?)";
      return f.disk.deleted
        ? bar("lens-ed-ask", c.error, "triangle-alert", `${f.name} was deleted on disk while you were editing it. ${who} did it.`, [
          button(c, "lens-ed-ask-keep", "primary", "Save it again", (_e, cx) => this.save(f, cx, { force: true })),
          button(c, "lens-ed-ask-drop", "ghost", "Close it", (_e, cx) => this.closeFile(f, cx, { force: true })),
          button(c, "lens-ed-ask-cancel", "ghost", "Cancel", (_e, cx) => { this.ask = null; cx.notify(); }),
        ])
        : bar("lens-ed-ask", c.error, "triangle-alert", `${f.name} changed on disk while you were editing it: ${who} changed it. Saving now would overwrite that change.`, [
          button(c, "lens-ed-ask-keep", "primary", "Overwrite with mine", (_e, cx) => this.save(f, cx, { force: true })),
          button(c, "lens-ed-ask-take", "ghost", "Load theirs", (_e, cx) => this.takeDisk(f, cx)).tooltip("Drops your unsaved changes in this file"),
          button(c, "lens-ed-ask-cancel", "ghost", "Cancel", (_e, cx) => { this.ask = null; cx.notify(); }),
        ]);
    }
    if (f.disk && f.dirty) {
      return bar("lens-ed-warn", c.warning, "triangle-alert",
        `${f.disk.deleted ? "Deleted" : "Changed"} on disk while you have unsaved changes${f.disk.by ? `: ${f.disk.by} is working here` : ""}. Saving will ask before overwriting.`, [
          button(c, "lens-ed-warn-take", "ghost", "Load theirs", (_e, cx) => this.takeDisk(f, cx)).tooltip("Drops your unsaved changes in this file"),
        ]);
    }
    if (f.error && f.state) return bar("lens-ed-err", c.error, "circle-alert", f.error);
    if (f.readonly && f.why) return bar("lens-ed-ro", c.fg3, "info", f.why);
    if (f.reloaded && Date.now() - f.reloaded.at < 8000) return bar("lens-ed-reloaded", c.secondary, "refresh-cw", `Reloaded: changed on disk${f.reloaded.by ? ` by ${f.reloaded.by}` : ""}.`);
    if (this.note && Date.now() - this.note.at < 4000) return bar("lens-ed-note", c.success, "check", this.note.text);
    return null;
  }

  body(c, f) {
    if (f.loading) return v_flex().flex_1().items_center().justify_center().text_size(13).text_color(c.fg3).child("Opening…");
    if (!f.state) {
      return v_flex().flex_1().items_center().justify_center().gap(8).px(24)
        .child(ic("circle-alert", 18, c.fg3))
        .child(div().text_size(13).text_color(c.fg2).child(f.error ?? "Couldn't open it."))
        .child(div().text_size(12).text_color(c.fg3).child(f.rel));
    }
    const s = settings() ?? {};
    return v_flex().flex_1().min_h(0)
      .child(h_flex().h(26).flex_none().px(14).gap(6).items_center().font_family(F.mono).text_size(11).text_color(c.fg3)
        .child(div().min_w(0).truncate().child(f.dir ? `${f.dir}/` : ""))
        .child(div().flex_none().text_color(c.fg2).child(f.name))
        .when(f.readonly, (e) => e.child(div().flex_none().ml(6).px(5).rounded(4).bg(c.w(0.05)).child("read-only"))))
      .child(Editor.new(f.state).font_family(s.font_family ?? F.mono).text_size(s.font_size ?? 13).flex_1().min_h(0));
  }

  empty(c) {
    return v_flex().flex_1().items_center().justify_center().gap(10).px(24)
      .child(ic("file-text", 20, c.fg3))
      .child(div().text_size(14).font_weight(500).text_color(c.fg).child("No file open"))
      .child(div().text_size(12.5).text_color(c.fg3).child("Open a file by name, or search inside files: results open here, at the line."))
      .child(h_flex().gap(8).mt(4)
        .child(button(c, "lens-ed-quick", "secondary", [ic("search", 13), "Open file", kbd(c, "⌘P")], () => openFinder("files")))
        .child(button(c, "lens-ed-search", "ghost", ["Search in files", kbd(c, "⌘⇧F")], () => openFinder("search"))));
  }

  render(cx) {
    const c = C();
    if (!checking()) this.takeRequests(cx);
    // "Save" from the close question: close once it's saved.
    if (this.pendingClose) {
      const f = this.files.find((x) => x.path === this.pendingClose);
      if (!f) this.pendingClose = null;
      else if (!f.saving && !f.dirty) { this.pendingClose = null; cx.timer.after(0, (cx) => this.closeFile(f, cx)); }
      else if (!f.saving && this.ask?.kind === "conflict") this.pendingClose = null;
    }
    if (mode() !== "editor" && !checking()) return div().size_full().bg(c.bg);
    const f = this.cur();
    return v_flex().id("lens-editor").size_full().min_h(0).bg(c.bg)
      .when(this.files.length > 0, (e) => e.child(this.strip(c)))
      .when(Boolean(f), (e) => { const n = this.notes(c, f); return n ? e.child(n) : e; })
      .child(f ? this.body(c, f) : this.empty(c));
  }

  async close() {
    for (const f of this.files) { try { f.state?.release(); } catch {} }
  }
}

// ── The finder: ⌘P (files by name) and ⌘⇧F (text inside files) ─────────────────────────────────

const LIST = [
  'cd "$1" 2>/dev/null || exit 3',
  'top=$(git rev-parse --show-toplevel 2>/dev/null) && cd "$top"',
  'printf "@@ROOT %s\\n" "$(pwd)"',
  'if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then git ls-files -co --exclude-standard 2>/dev/null | head -n 60000',
  "else find . \\( -name .git -o -name node_modules -o -name .venv -o -name venv -o -name __pycache__ -o -name dist -o -name build -o -name target -o -name .next \\) -prune -o -type f -print 2>/dev/null | sed 's|^\\./||' | head -n 30000; fi",
].join("\n");

const SEARCH = [
  'cd "$1" 2>/dev/null || exit 3',
  'top=$(git rev-parse --show-toplevel 2>/dev/null) && cd "$top"',
  'printf "@@ROOT %s\\n" "$(pwd)"',
  'q="$2"; ci=""; case "$q" in *[A-Z]*) ;; *) ci=-i ;; esac',
  'if command -v rg >/dev/null 2>&1; then rg --line-number --no-heading --color never --max-columns 300 --max-columns-preview --max-count 30 --fixed-strings --smart-case -- "$q" . 2>/dev/null | sed "s|^\\./||" | head -n 800',
  'elif git rev-parse --is-inside-work-tree >/dev/null 2>&1; then git grep -n -I -F --untracked $ci -e "$q" -- . 2>/dev/null | head -n 800',
  'else grep -rnIF $ci --exclude-dir=.git --exclude-dir=node_modules -e "$q" . 2>/dev/null | sed "s|^\\./||" | head -n 800; fi',
].join("\n");

/** How well a typed query fits a path (higher is better), or null. Letters in order; the file
 *  name first, then the whole path; runs of letters and word starts count most. */
export function fuzzyScore(q, path) {
  if (!q) return 0;
  const p = path.toLowerCase();
  const slash = p.lastIndexOf("/");
  const inName = subseq(q, p, slash + 1);
  if (inName != null) return 1000 + inName - p.length * 0.05;
  const inPath = subseq(q, p, 0);
  return inPath == null ? null : inPath - p.length * 0.05;
}

function subseq(q, p, from) {
  let i = from, score = 0, prev = -2;
  for (const ch of q) {
    const j = p.indexOf(ch, i);
    if (j < 0) return null;
    if (j === prev + 1) score += 8;
    const b = j > 0 ? p[j - 1] : "/";
    if (j === from || b === "/" || b === "-" || b === "_" || b === "." || b === " ") score += 6;
    score -= Math.min(j - i, 12) * 0.2;
    prev = j;
    i = j + 1;
  }
  return score;
}

export class Finder {
  init(p, cx) {
    const q = p?.finder ?? {};
    this.kind = q.kind === "search" ? "search" : "files";
    this.root = q.root ?? null;
    this.on = q.on ?? null;
    this.sel = 0;
    this.files = null;
    this.results = null;
    this.error = null;
    this.busy = false;
    this.gen = 0;
    this.scroll = ScrollHandle.new();
    this.input = InputState.new({ placeholder: this.kind === "files" ? "Type part of a file name" : "Type text to find in the project's files" });
    this.input.on("change", (_e, cx) => { this.sel = 0; if (this.kind === "search") this.queue(cx); cx.notify(); });
    this.input.on("submit", (_e, cx) => this.accept(this.rows()[this.sel], cx));
    cx.timer.after(0, () => { try { this.input.focus(); } catch {} });
    cx.timer.after(80, () => { try { this.input.focus(); } catch {} });
    if (this.kind === "files" && !checking()) this.list(cx);
  }

  list(cx) {
    this.busy = true;
    cx.spawn(async (cx) => {
      try {
        const r = await exec("sh", ["-c", LIST, "sh", this.root], { on: this.on, timeout: 20000 });
        if (r.code !== 0 && !r.stdout) throw new Error((r.stderr || "the folder can't be read").trim().split("\n")[0]);
        const lines = r.stdout.split("\n").filter(Boolean);
        if (lines[0]?.startsWith("@@ROOT ")) this.root = lines.shift().slice(7);
        this.files = lines;
      } catch (e) { this.error = `Couldn't list files: ${e?.message ?? e}`; this.files = []; }
      this.busy = false;
      cx.notify();
    });
  }

  queue(cx) {
    const g = ++this.gen;
    cx.timer.after(260, (cx) => { if (g === this.gen) this.search(cx); });
  }

  search(cx) {
    const q = this.input.value().trim();
    const r = searchRule(q);
    if (r.disabled) { this.results = null; this.busy = false; cx.notify(); return; }
    const g = this.gen;
    this.busy = true;
    cx.notify();
    cx.spawn(async (cx) => {
      let res = null, err = null;
      try {
        const r = await exec("sh", ["-c", SEARCH, "sh", this.root, q], { on: this.on, timeout: 20000 });
        const lines = r.stdout.split("\n").filter(Boolean);
        if (lines[0]?.startsWith("@@ROOT ")) this.root = lines.shift().slice(7);
        res = [];
        for (const l of lines) {
          const m = /^(.+?):(\d+):(.*)$/.exec(l);
          if (m) res.push({ path: m[1], line: Number(m[2]), text: m[3] });
        }
      } catch (e) { err = String(e?.message ?? e); }
      if (g !== this.gen) return;
      this.results = res;
      this.error = err ? `Search failed: ${err}` : null;
      this.busy = false;
      cx.notify();
    });
  }

  /** The rows to pick from: files (best first) or matches (by file, in order). */
  rows() {
    const q = this.input.value().replace(/\s+/g, "").toLowerCase();
    if (this.kind === "files") {
      if (!this.files) return [];
      if (!q) return this.files.slice(0, 80).map((path) => ({ path }));
      const scored = [];
      for (const path of this.files) {
        const s = fuzzyScore(q, path);
        if (s != null) scored.push({ path, s });
      }
      scored.sort((a, b) => b.s - a.s || a.path.length - b.path.length);
      return scored.slice(0, 80);
    }
    return (this.results ?? []).slice(0, 400);
  }

  accept(row, cx) {
    if (!row) return;
    closeOverlay(props().overlay);
    openInEditor(this.root, row.path, { on: this.on, line: row.line ?? null });
    cx?.notify();
  }

  render(_cx) {
    const c = C();
    const rows = this.rows();
    const sel = Math.min(this.sel, Math.max(0, rows.length - 1));
    const q = this.input.value().trim();
    const sr = searchRule(q);
    const title = this.kind === "files" ? "Open file" : "Search in files";
    const where = this.root ? splitPath(this.root.replace(/\/+$/, "")).name : "";
    let hint = null;
    if (this.error) hint = this.error;
    else if (this.kind === "search" && sr.disabled && q.length > 0) hint = sr.why;
    else if (this.kind === "search" && !q) hint = "Matches show as you type; Enter opens the selected line.";
    else if (this.busy) hint = this.kind === "files" ? "Listing files…" : "Searching…";
    else if (rows.length === 0) hint = this.kind === "files" ? (this.files?.length ? "No file name fits." : "No files here.") : "Nothing found.";
    // Search results: a header per file, then its lines.
    const items = [];
    let lastPath = null;
    rows.forEach((r, i) => {
      const { dir, name } = splitPath(r.path);
      if (this.kind === "search" && r.path !== lastPath) {
        lastPath = r.path;
        items.push(h_flex().h(24).flex_none().px(8).mt(items.length ? 4 : 0).gap(6).items_center()
          .child(ic("file-text", 12, c.fg3))
          .child(div().flex_none().max_w(260).truncate().text_size(12).font_weight(500).text_color(c.fg2).child(name))
          .child(div().min_w(0).truncate().text_size(11).text_color(c.fg3).child(dir)));
      }
      const on = i === sel;
      const row = h_flex().id(`lens-find-${i}`).h(this.kind === "files" ? 30 : 26).flex_none().px(8).gap(8).items_center().rounded(8).cursor_pointer()
        .when(on, (e) => e.bg(A(c.secondary, 0.16)))
        .when(!on, (e) => e.hover((s) => s.bg(c.w(0.05))))
        .on_mouse_down("left", stop)
        .on_click((_e, cx) => this.accept(r, cx));
      items.push(this.kind === "files"
        ? row.child(ic("file-text", 13, c.fg3))
          .child(div().flex_none().max_w(280).truncate().text_size(13).text_color(c.fg).child(name))
          .child(div().min_w(0).flex_1().truncate().text_size(11.5).text_color(c.fg3).child(dir))
        : row.pl(26)
          .child(div().w(36).flex_none().text_right().font_family(F.mono).text_size(11).text_color(c.fg3).child(String(r.line)))
          .child(div().min_w(0).flex_1().truncate().font_family(F.mono).text_size(12).text_color(c.fg2).child(r.text.trim() || " ")));
    });
    return glass(c, v_flex().id("lens-finder").size_full().p(8).gap(6), { radius: 14 })
      .on_key_down((e, cx) => {
        const k = e.key ?? e.keystroke;
        if (k === "down" && rows.length) { this.sel = Math.min(rows.length - 1, sel + 1); this.reveal(); cx.notify(); }
        else if (k === "up" && rows.length) { this.sel = Math.max(0, sel - 1); this.reveal(); cx.notify(); }
        else if (k === "escape") closeOverlay(props().overlay);
      })
      .child(h_flex().h(22).px(6).gap(8).items_center()
        .child(ic(this.kind === "files" ? "file-text" : "search", 13, c.fg3))
        .child(div().flex_none().text_size(12).font_weight(600).text_color(c.fg2).child(title))
        .child(div().min_w(0).truncate().text_size(12).text_color(c.fg3).child(where ? `in ${where}${this.on ? ` on ${this.on}` : ""}` : ""))
        .child(div().flex_1())
        .child(kbd(c, "↑↓")).child(kbd(c, "⏎")).child(kbd(c, "esc")))
      .child(div().id("lens-find-in").h(38).px(12).flex().items_center().rounded(10).border(1).border_color(A(c.secondary, 0.6)).bg(c.w(0.03)).cursor_text()
        .on_mouse_down("left", stop)
        .child(Input.new(this.input).w_full().h_full().text_size(13.5).text_color(c.fg)))
      .when(Boolean(hint), (e) => e.child(div().px(8).py(2).text_size(12).text_color(this.error ? c.warning : c.fg3).child(hint)))
      .child(v_flex().id("lens-find-list").flex_1().min_h(0).overflow_y_scrollbar().track_scroll(this.scroll).children(items));
  }

  reveal() {
    // Rows are the list's children; search adds a header before each file's first line.
    if (this.kind === "files") { try { this.scroll.scroll_to_item(this.sel); } catch {} return; }
    const rows = this.rows();
    let n = 0, last = null;
    for (let i = 0; i <= this.sel && i < rows.length; i++) { if (rows[i].path !== last) { n++; last = rows[i].path; } }
    try { this.scroll.scroll_to_item(this.sel + n); } catch {}
  }
}
