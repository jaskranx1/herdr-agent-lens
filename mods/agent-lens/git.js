// Real git facts for the Changes and Understand modes. Reads only: nothing here writes to the
// repository (no index refresh, no locks), the same way the shipped Changes panel reads.
// A repository's own config can name programs git runs (fsmonitor, external diff, textconv);
// every call here turns those off, so opening a project never runs its code.

import { exec } from "herdr";
import { cutBytes } from "./ai.js";

export const READ = ["--no-optional-locks", "-c", "core.fsmonitor=false", "-c", "core.quotepath=false"];
const EMPTY_TREE = "4b825dc642cb6eb9a060e54bf8d69288fbee4904";
export const MAX_DIFF_LINES = 3000;
/** Untracked files listed one by one; beyond this (an unignored venv, a build folder) only counted. */
export const MAX_UNTRACKED = 500;

const git = (args, cwd, on, timeout = 30000) => exec("git", [...READ, ...args], { cwd, on, timeout });

export async function repoOf(cwd, on) {
  if (!cwd) return null;
  try {
    const r = await git(["rev-parse", "--show-toplevel"], cwd, on);
    return r.code === 0 ? r.stdout.replace(/\n$/, "") : null;
  } catch {
    return null;
  }
}

const STATUS = { A: "added", M: "modified", D: "deleted", R: "renamed", C: "added", T: "modified" };

// Line 1: the branch; line 2: merge | rebase | cherry-pick | revert | none; then what it's about
// (the merge message's first line, or the branch a rebase is moving). Reads files only.
const BRANCH_AND_OP = 'git symbolic-ref -q --short HEAD; [ $? -eq 0 ] || echo; g=$(git rev-parse --git-dir 2>/dev/null) || { echo none; exit 0; }; '
  + 'if [ -d "$g/rebase-merge" ] || [ -d "$g/rebase-apply" ]; then echo rebase; h=$(cat "$g/rebase-merge/head-name" "$g/rebase-apply/head-name" 2>/dev/null | head -n 1); echo "${h#refs/heads/}"; '
  + 'elif [ -f "$g/MERGE_HEAD" ]; then echo merge; head -n 1 "$g/MERGE_MSG" 2>/dev/null; '
  + 'elif [ -f "$g/CHERRY_PICK_HEAD" ]; then echo cherry-pick; head -n 1 "$g/MERGE_MSG" 2>/dev/null; '
  + 'elif [ -f "$g/REVERT_HEAD" ]; then echo revert; head -n 1 "$g/MERGE_MSG" 2>/dev/null; else echo none; fi; exit 0';

/** Every uncommitted change against HEAD (staged, unstaged and untracked), with line counts. */
export async function changes(root, on) {
  const head = await git(["rev-parse", "--verify", "-q", "HEAD"], root, on);
  const hasHead = head.code === 0;
  const base = hasHead ? "HEAD" : EMPTY_TREE;
  const [names, nums, others, info, unmerged] = await Promise.all([
    git(["diff", base, "--name-status", "-M", "-z", "--no-ext-diff", "--no-textconv"], root, on),
    git(["diff", base, "--numstat", "-M", "-z", "--no-ext-diff", "--no-textconv"], root, on),
    git(["ls-files", "--others", "--exclude-standard", "-z"], root, on),
    // The branch and any merge / rebase / cherry-pick / revert in progress, in one process.
    exec("sh", ["-c", BRANCH_AND_OP], { cwd: root, on, timeout: 10000 }),
    // Conflicts: `git diff HEAD` shows a conflicted file as plain "M" (or not at all when the
    // worktree still matches HEAD), so they come from the index's unmerged entries. Cheap: no files read.
    git(["ls-files", "-u", "-z"], root, on),
  ]);
  const [branchLine = "", opLine = "none", ...about] = info.code === 0 ? info.stdout.split("\n") : [];
  if (names.code !== 0) throw new Error(names.stderr.trim() || "git diff failed");

  const files = [];
  const byPath = new Map();
  const t = names.stdout.split("\0");
  for (let i = 0; i < t.length - 1; ) {
    const code = t[i++];
    if (!code) continue;
    const letter = code[0];
    let path = t[i++], oldPath = null;
    if (letter === "R" || letter === "C") { oldPath = path; path = t[i++]; }
    const f = { path, oldPath: letter === "R" ? oldPath : null, status: STATUS[letter] ?? "modified", add: 0, del: 0, binary: false, untracked: false };
    files.push(f);
    byPath.set(path, f);
  }
  // numstat -z: "add\tdel\tpath\0", or for a rename "add\tdel\t\0old\0new\0".
  const n = nums.stdout.split("\0");
  for (let i = 0; i < n.length - 1; ) {
    const rec = n[i++];
    if (!rec) continue;
    const [a, d, p] = rec.split("\t");
    let path = p;
    if (p === "") { i++; path = n[i++]; }
    const f = byPath.get(path);
    if (!f) continue;
    if (a === "-") f.binary = true;
    else { f.add = Number(a) || 0; f.del = Number(d) || 0; }
  }
  const allUntracked = others.code === 0 ? others.stdout.split("\0").filter(Boolean) : [];
  // Bounded: 13,000 files from an unignored virtualenv made the list and its tree slow to draw.
  const untracked = allUntracked.slice(0, MAX_UNTRACKED);
  const moreUntracked = allUntracked.length - untracked.length;
  for (const path of untracked) {
    if (byPath.has(path)) continue;
    // "name/": a nested repository (git lists it as a folder, not file by file). No diff.
    const folder = path.endsWith("/");
    const f = { path: folder ? path.slice(0, -1) : path, oldPath: null, status: "added", add: 0, del: 0, binary: false, untracked: true, folder };
    files.push(f);
    byPath.set(f.path, f);
  }
  // Line counts for new, untracked files, as git counts them (a last line without a newline
  // counts). Two greps for all of them instead of a git process per file: `grep -c` counts lines,
  // `grep -I -l` lists the text files that have any. A file with lines that `-I` leaves out is
  // binary (GNU grep prints "file:0" for a binary file with -c -I, so -c -I alone can't tell).
  // Bounded: a huge generated folder stays fast.
  const count = untracked.slice(0, 200).filter((p) => !p.endsWith("/"));
  if (count.length) {
    try {
      const r = await exec("sh", ["-c", 'grep -c -H -- "" "$@" 2>/dev/null; echo "--lens-text--"; grep -I -l -- "" "$@" 2>/dev/null; exit 0', "sh", ...count], { cwd: root, on, timeout: 15000 });
      const [counts, texts = ""] = r.stdout.split("--lens-text--\n");
      const text = new Set(texts.split("\n").filter(Boolean));
      for (const line of counts.split("\n")) {
        const k = line.lastIndexOf(":");
        if (k <= 0) continue;
        const f = byPath.get(line.slice(0, k));
        if (!f?.untracked) continue;
        const n = Number(line.slice(k + 1)) || 0;
        if (n > 0 && !text.has(f.path)) f.binary = true; // has lines, yet not a text file
        else f.add = n;
      }
    } catch {}
  }
  // Unmerged entries: "mode sha stage\tpath" with stage 1 (base), 2 (current), 3 (incoming).
  const stages = new Map();
  for (const rec of unmerged.code === 0 ? unmerged.stdout.split("\0") : []) {
    const tab = rec.indexOf("\t");
    if (tab < 0) continue;
    const path = rec.slice(tab + 1), stage = rec.slice(tab - 1, tab);
    stages.set(path, (stages.get(path) ?? "") + stage);
  }
  for (const [path, st] of stages) {
    let f = byPath.get(path);
    if (!f) { f = { path, oldPath: null, status: "conflict", add: 0, del: 0, binary: false, untracked: false }; files.push(f); byPath.set(path, f); }
    f.status = "conflict"; f.stages = [...st].sort().join(""); f.untracked = false; f.folder = false;
  }
  // What each changed file holds now, so a diff is re-read when its content changes even if its
  // line counts don't (foo = 2 -> foo = 3). One git process for all; --no-filters: a repository's
  // clean filters (programs from its config) never run. Deleted files and folders have none.
  // (A conflict deleted on both sides has no file to hash; one missing path fails the whole call.)
  const hashable = files.filter((f) => f.status !== "deleted" && !f.folder && f.stages !== "1").slice(0, 300);
  if (hashable.length) {
    try {
      const r = await git(["hash-object", "--no-filters", "--", ...hashable.map((f) => f.path)], root, on, 15000);
      const ids = r.code === 0 ? r.stdout.split("\n") : [];
      if (ids.length >= hashable.length) hashable.forEach((f, i) => { f.oid = ids[i].slice(0, 12); });
    } catch {}
  }
  files.sort((x, y) => x.path.localeCompare(y.path));
  const sum = (k) => files.reduce((s, f) => s + f[k], 0);
  const by = (s) => files.filter((f) => f.status === s).length;
  const op = ["merge", "rebase", "cherry-pick", "revert"].includes(opLine.trim()) ? opLine.trim() : null;
  return {
    root, on, hasHead, branch: branchLine.trim() || null,
    files, moreUntracked,
    // A merge (etc.) in progress: what it is ("Merge branch 'feature'", the branch being rebased).
    merge: op || stages.size ? { op, about: about.join(" ").trim() || null, conflicts: stages.size } : null,
    totals: { files: files.length, add: sum("add"), del: sum("del"), added: by("added"), modified: by("modified"), deleted: by("deleted"), renamed: by("renamed"), conflict: by("conflict") },
  };
}

/** A file's diff, parsed into hunks with old/new line numbers. */
export async function fileDiff(root, on, f, hasHead) {
  if (f.folder) return { hunks: [], truncated: false, binary: false, total: 0 };
  let r;
  // --literal-pathspecs: "pages/[id].vue" is that file, not a pattern that also matches pages/i.vue.
  if (f.untracked) r = await git(["--literal-pathspecs", "diff", "--no-index", "--no-color", "--no-ext-diff", "--no-textconv", "--", "/dev/null", f.path], root, on);
  else r = await git(["--literal-pathspecs", "diff", hasHead ? "HEAD" : EMPTY_TREE, "-M", "--no-color", "--no-ext-diff", "--no-textconv", "--", ...(f.oldPath ? [f.oldPath] : []), f.path], root, on);
  if (r.code > 1) throw new Error(r.stderr.trim() || "git diff failed");
  return parseDiff(r.stdout);
}

export function parseDiff(text) {
  const hunks = [];
  let h = null, oldN = 0, newN = 0, total = 0, truncated = false, binary = false;
  for (const line of text.split("\n")) {
    // A second file's header ("---"/"+++" lines) must not be read as removed/added code.
    if (line.startsWith("diff --git ")) { h = null; continue; }
    const m = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@ ?(.*)$/.exec(line);
    if (m) {
      h = { oldStart: Number(m[1]), newStart: Number(m[2]), context: m[3] ?? "", lines: [] };
      oldN = h.oldStart; newN = h.newStart;
      hunks.push(h);
      continue;
    }
    if (/^Binary files .* differ$/.test(line)) binary = true;
    if (!h) continue;
    const sign = line[0];
    if (sign !== " " && sign !== "+" && sign !== "-") continue;
    if (total >= MAX_DIFF_LINES) { truncated = true; continue; }
    total++;
    const code = line.slice(1).replace(/\t/g, "  ");
    if (sign === "+") h.lines.push({ sign, code, old: null, new: newN++ });
    else if (sign === "-") h.lines.push({ sign, code, old: oldN++, new: null });
    else h.lines.push({ sign, code, old: oldN++, new: newN++ });
  }
  return { hunks, truncated, binary, total };
}

/** Side-by-side rows: removed lines paired with the added lines that replace them. */
export function splitRows(lines) {
  const rows = [];
  for (let i = 0; i < lines.length; ) {
    if (lines[i].sign === " ") { rows.push({ left: lines[i], right: lines[i] }); i++; continue; }
    const dels = [], adds = [];
    while (i < lines.length && lines[i].sign === "-") dels.push(lines[i++]);
    while (i < lines.length && lines[i].sign === "+") adds.push(lines[i++]);
    for (let k = 0; k < Math.max(dels.length, adds.length); k++) rows.push({ left: dels[k], right: adds[k] });
  }
  return rows;
}

/** Unified diff text for a prompt, bounded in UTF-8 bytes (it travels as one argument). */
export async function diffText(root, on, hasHead, maxBytes = 100000) {
  const r = await git(["diff", hasHead ? "HEAD" : EMPTY_TREE, "-M", "--no-color", "--no-ext-diff", "--no-textconv", "--stat", "--patch"], root, on);
  let text = r.stdout;
  const others = await git(["ls-files", "--others", "--exclude-standard", "-z"], root, on);
  for (const p of (others.stdout ?? "").split("\0").filter((x) => x && !x.endsWith("/")).slice(0, 20)) {
    if (text.length > maxBytes) break;
    const d = await git(["--literal-pathspecs", "diff", "--no-index", "--no-color", "--no-ext-diff", "--no-textconv", "--", "/dev/null", p], root, on);
    text += "\n" + d.stdout;
  }
  const cut = cutBytes(text, maxBytes);
  return cut.length < text.length ? cut + "\n… (diff truncated)" : text;
}

/** Files that mention a changed file's module name (a plain text search, from git grep). */
export async function usedBy(root, on, path) {
  const name = path.split("/").pop().replace(/\.[^.]+$/, "");
  if (!name || name.length < 3 || /^(index|main|mod|lib|init|__init__)$/.test(name)) return [];
  try {
    const r = await git(["grep", "-l", "-I", "--fixed-strings", "-e", name, "--", "."], root, on, 15000);
    return r.stdout.split("\n").filter((p) => p && p !== path).slice(0, 12);
  } catch {
    return [];
  }
}

export const isTest = (p) => /(^|\/)(__tests__|tests?|spec)\/|\.(test|spec)\.[a-z]+$|_test\.(go|py)$|^test_.*\.py$/.test(p);

/** djb2 over a string: a short cache key for a diff. */
export function hash(s) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}
