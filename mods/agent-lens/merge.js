// Merge conflicts for the Changes mode: reading a conflicted file into its conflicts, resolving
// them (current, incoming, both, base), and the git steps around it (mark resolved, keep a whole
// side, continue or abort the merge). The UI is conflicts.js. Built after VS Code's merge editor
// (Accept Current / Incoming / Both, conflicts remaining, Complete Merge), JetBrains' merge dialog
// (resolve simple conflicts, accept a whole side, undo) and GitHub's web resolver (Mark as resolved).
//
// Light on purpose: a file is read and parsed only when it's shown and only again when its
// content changes (its hash from `git hash-object`, already read for Changes); the base of each
// conflict comes from one `git merge-file --diff3` per file, on demand. Nothing polls here.

import { exec, readTextFile, writeTextFile } from "herdr";
import { READ } from "./git.js";

// ── Parsing ──────────────────────────────────────────────────────────────────

const OPEN = /^<{7}(?: (.*))?$/, BASE = /^\|{7}(?: (.*))?$/, SEP = /^={7}$/, CLOSE = /^>{7}(?: (.*))?$/;
const bare = (l) => (l.endsWith("\r") ? l.slice(0, -1) : l);

/** A file's text as segments: plain runs of lines and conflicts ({ ours, base, theirs, labels,
 *  start, end } with 1-based line numbers of the marker lines). Lines keep a trailing "\r" so a
 *  CRLF file is written back as it was. An unfinished conflict at the end is kept as text. */
export function parseConflicts(text) {
  const lines = text.split("\n");
  const segs = [];
  let plain = [], plainStart = 1, cur = null, part = null, n = 0;
  const flush = (at) => { if (plain.length) segs.push({ type: "text", lines: plain, start: plainStart }); plain = []; plainStart = at; };
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i], l = bare(raw);
    if (!cur) {
      const m = OPEN.exec(l);
      if (m) { flush(i + 1); cur = { type: "conflict", id: n, start: i + 1, ours: [], base: null, theirs: [], oursLabel: m[1] ?? "", baseLabel: null, theirsLabel: "", raw: [raw] }; part = "ours"; continue; }
      if (!plain.length) plainStart = i + 1;
      plain.push(raw);
      continue;
    }
    cur.raw.push(raw);
    let m;
    if (part === "ours" && (m = BASE.exec(l))) { cur.base = []; cur.baseLabel = m[1] ?? ""; part = "base"; }
    else if ((part === "ours" || part === "base") && SEP.test(l)) part = "theirs";
    else if (part === "theirs" && (m = CLOSE.exec(l))) {
      cur.theirsLabel = m[1] ?? ""; cur.end = i + 1; // cur.raw: its lines as written, markers too
      segs.push(cur); n++; cur = null; part = null; plainStart = i + 2;
    } else cur[part].push(raw);
  }
  // Markers that never closed: what's there stays text, untouched.
  if (cur) { if (!plain.length) plainStart = cur.start; plain.push(...cur.raw); }
  flush(lines.length + 1);
  return { segs, count: n };
}

const same = (a, b) => a.length === b.length && a.every((x, i) => bare(x) === bare(b[i]));

/** What a conflict can be resolved to without a judgement call, as JetBrains' "Resolve simple
 *  conflicts" does: both sides made the same change, or only one side changed the base. */
export function simpleChoice(k) {
  if (same(k.ours, k.theirs)) return { pick: "current", why: "Both sides made the same change" };
  if (!k.base) return null;
  if (same(k.ours, k.base)) return { pick: "incoming", why: "Only incoming changed this" };
  if (same(k.theirs, k.base)) return { pick: "current", why: "Only current changed this" };
  // The usual "simple" conflict git leaves: each side edited different lines next to each other.
  // Same line count on all three: line by line, take the side that changed each line.
  if (k.ours.length === k.base.length && k.theirs.length === k.base.length) {
    const lines = [];
    for (let j = 0; j < k.base.length; j++) {
      const o = bare(k.ours[j]), t = bare(k.theirs[j]), b = bare(k.base[j]);
      if (o === t || t === b) lines.push(k.ours[j]);
      else if (o === b) lines.push(k.theirs[j]);
      else return null; // both changed this line differently: a real choice
    }
    return { pick: "lines", lines, why: "Each side changed different lines" };
  }
  return null;
}

/** The lines a choice puts in place of a conflict (`{ lines }`: given lines, a line-by-line merge). */
export function linesFor(k, pick) {
  if (pick && typeof pick === "object") return pick.lines;
  return pick === "current" ? k.ours : pick === "incoming" ? k.theirs : pick === "both" ? [...k.ours, ...k.theirs]
    : pick === "both-incoming" ? [...k.theirs, ...k.ours] : pick === "base" ? k.base ?? [] : null;
}

/** The file's text with some conflicts replaced: `picks` maps a conflict id to a choice. */
export function rebuild(parsed, picks) {
  const out = [];
  for (const s of parsed.segs) {
    if (s.type === "text") { out.push(...s.lines); continue; }
    const pick = picks.get(s.id);
    // Left alone: exactly as it was written (its own line endings too).
    out.push(...(pick ? linesFor(s, pick) : s.raw));
  }
  return out.join("\n");
}

// ── A resolution in progress (the three-pane view) ───────────────────────────
// As in JetBrains' merge window: current on the left, the result in the middle, incoming on the
// right. Each side of a conflict is applied into the result (» / «) or ignored (×); applying both
// keeps them in the order applied; the result can also be typed. Nothing is written until Apply.
// A draft: { cur, inc: "none" | "applied" | "ignored", order: ["cur" | "inc"], edited: null | lines }.

export const NO_DRAFT = Object.freeze({ cur: "none", inc: "none", order: [], edited: null });
const sideLines = (k, side) => (side === "cur" ? k.ours : k.theirs);

/** The draft after applying (how "apply") or ignoring (how "ignore") one side of conflict k. */
export function draftStep(k, st, side, how) {
  const cur = st ?? NO_DRAFT;
  const next = { ...cur, order: [...cur.order] };
  if (how === "apply") {
    if (cur[side] === "applied") return cur;
    next[side] = "applied";
    // Typed already: the side goes after what was typed (JetBrains appends it the same way).
    if (cur.edited != null) next.edited = [...cur.edited, ...sideLines(k, side)];
    else next.order.push(side);
  } else next[side] = "ignored";
  return next;
}

/** The lines the result has in place of conflict k, or null while it's unresolved. */
export function draftLines(k, st) {
  if (!st) return null;
  if (st.edited != null) return st.edited;
  if (st.order.length) return st.order.flatMap((s) => sideLines(k, s));
  if (st.cur === "ignored" && st.inc === "ignored") return k.base ?? []; // neither change: back to the base
  return null;
}

/** A one-click choice (the cards' words, "Accept all", "Resolve simple") as a draft. */
export function draftFromPick(k, pick) {
  if (pick && typeof pick === "object") return { cur: "applied", inc: "applied", order: [], edited: pick.lines };
  return {
    current: { cur: "applied", inc: "ignored", order: ["cur"], edited: null },
    incoming: { cur: "ignored", inc: "applied", order: ["inc"], edited: null },
    both: { cur: "applied", inc: "applied", order: ["cur", "inc"], edited: null },
    "both-incoming": { cur: "applied", inc: "applied", order: ["inc", "cur"], edited: null },
    base: { cur: "ignored", inc: "ignored", order: [], edited: null },
  }[pick] ?? null;
}

/** Typed text as a conflict's lines: a CRLF file gets its "\r" back on every line. */
export function linesFromText(text, k) {
  const lines = text === "" ? [] : text.replace(/\r/g, "").split("\n");
  const crlf = k.raw?.some((l) => l.endsWith("\r"));
  return crlf ? lines.map((l) => `${l}\r`) : lines;
}

// ── Reading ──────────────────────────────────────────────────────────────────

// path -> { oid, text, parsed, base: undefined | null | true }: the last read of each shown file.
const FILES = new Map();
const MAX_BYTES = 4000000; // bigger than this: whole-file choices only (parsing would stall the UI)

/** The conflicted file as parsed (null while reading, { error } or { tooBig } when it can't be). */
export function conflictFile(cx, root, on, f) {
  const key = `${on ?? ""}:${root}/${f.path}`;
  const have = FILES.get(key);
  if (have && (have.oid === (f.oid ?? null) || have.loading)) return have;
  const entry = { oid: f.oid ?? null, loading: true };
  FILES.set(key, entry);
  if (FILES.size > 8) FILES.delete(FILES.keys().next().value);
  cx.spawn(async (cx) => {
    try {
      const text = on
        ? (await exec("sh", ["-c", 'head -c 4000001 -- "$1"', "sh", f.path], { cwd: root, on, timeout: 20000 })).stdout
        : await readTextFile(`${root}/${f.path}`);
      if (text == null) Object.assign(entry, { error: "This file couldn't be read as text (it may be binary)." });
      else if (text.length > MAX_BYTES) Object.assign(entry, { tooBig: true });
      else {
        entry.text = text;
        entry.parsed = parseConflicts(text);
        // The base of each conflict (what both sides started from), for "Resolve simple" and the
        // Base view: only when git kept one and some conflict lacks it (the default style).
        if (entry.parsed.count && f.stages?.includes("1") && entry.parsed.segs.some((s) => s.type === "conflict" && !s.base)) {
          attachBase(entry.parsed, await baseConflicts(root, on, f.path));
        }
      }
    } catch (e) { entry.error = String(e?.message ?? e); }
    entry.loading = false;
    cx.notify();
  });
  return entry;
}

/** Conflicts left in a file as last read, or null when it hasn't been opened. */
export const knownLeft = (root, on, path) => FILES.get(`${on ?? ""}:${root}/${path}`)?.parsed?.count ?? null;

/** Forget a file's read, so the next look reads it again (after a write or a git step). */
export const forgetFile = (root, on, path) => FILES.delete(`${on ?? ""}:${root}/${path}`);

// git's three versions of the file, merged again with the base kept (diff3), in one process.
// Read-only: `git show` of index stages, `git merge-file -p` prints to stdout.
const DIFF3 = 't=$(mktemp -d) || exit 1; trap \'rm -rf "$t"\' EXIT; '
  + 'git "$@" show ":2:$P" > "$t/o" 2>/dev/null && git "$@" show ":1:$P" > "$t/b" 2>/dev/null && git "$@" show ":3:$P" > "$t/t" 2>/dev/null || exit 0; '
  + 'git merge-file -p --diff3 -L current -L base -L incoming "$t/o" "$t/b" "$t/t"; exit 0';

async function baseConflicts(root, on, path) {
  try {
    const r = await exec("sh", ["-c", `P="$1"; shift; ${DIFF3}`, "sh", path, ...READ], { cwd: root, on, timeout: 20000 });
    if (!r.stdout || r.stdout.length > MAX_BYTES) return [];
    return parseConflicts(r.stdout).segs.filter((s) => s.type === "conflict" && s.base);
  } catch { return []; }
}

/** Gives each conflict in the file the base of the same conflict in git's diff3 version: matched
 *  by its two sides, so conflicts already resolved by hand don't shift the rest. */
function attachBase(parsed, withBase) {
  const used = new Set();
  for (const s of parsed.segs) {
    if (s.type !== "conflict" || s.base) continue;
    const i = withBase.findIndex((b, j) => !used.has(j) && same(b.ours, s.ours) && same(b.theirs, s.theirs));
    if (i >= 0) { used.add(i); s.base = withBase[i].base; s.baseFromGit = true; }
  }
}

// ── Writing ──────────────────────────────────────────────────────────────────

// path -> [{ before, after }]: this session's resolutions of each file, newest last (Undo).
const UNDO = new Map();
export const undoCount = (root, path) => UNDO.get(`${root}/${path}`)?.length ?? 0;
export const clearUndo = (root, path) => UNDO.delete(`${root}/${path}`);

/** Writes the file with these conflicts resolved. Only if it still holds what was read: an edit
 *  made meanwhile (an editor, the agent) is never overwritten. Resolves to null or an error text. */
export async function applyPicks(root, on, path, entry, picks) {
  if (on) return "Resolving here works for projects on this computer. Use the whole-file choices, or resolve it on that machine.";
  const before = entry.text, after = rebuild(entry.parsed, picks);
  if (after === before) return null;
  try { await writeTextFile(`${root}/${path}`, after, before); }
  catch { return "The file changed on disk since it was shown (an editor or the agent saved it). It's been read again: check it and try once more."; }
  const k = `${root}/${path}`;
  const list = UNDO.get(k) ?? [];
  list.push({ before, after });
  if (list.length > 30) list.shift();
  UNDO.set(k, list);
  return null;
}

/** Puts back the file as it was before the last resolution, if nothing changed it since. */
export async function undoLast(root, path) {
  const k = `${root}/${path}`, list = UNDO.get(k);
  const last = list?.at(-1);
  if (!last) return "Nothing to undo.";
  try { await writeTextFile(`${root}/${path}`, last.before, last.after); }
  catch { UNDO.delete(k); return "The file was changed after that resolution, so it can't be undone here. Use your editor's undo."; }
  list.pop();
  return null;
}

// ── Git steps ────────────────────────────────────────────────────────────────

// Writes: no prompts, no editor (a merge commit takes git's prepared message).
const act = (root, on, args, timeout = 60000) =>
  exec("sh", ["-c", 'GIT_TERMINAL_PROMPT=0 GCM_INTERACTIVE=never GIT_EDITOR=true exec git "$@"', "sh", ...args], { cwd: root, on, timeout });

/** Marks files resolved (stages them). Refuses a file that still has conflict markers: read
 *  again here, so a stale screen (or any other caller) can't stage half-resolved text. */
export async function markResolved(root, on, paths) {
  const left = [];
  for (const p of paths) {
    let text = null;
    try {
      text = on ? (await exec("sh", ["-c", 'head -c 4000001 -- "$1"', "sh", p], { cwd: root, on, timeout: 20000 })).stdout
        : await readTextFile(`${root}/${p}`);
    } catch {}
    if (text && parseConflicts(text).count > 0) left.push(p);
  }
  if (left.length) return { code: 3, stdout: "", stderr: "", markers: left };
  return act(root, on, ["--literal-pathspecs", "add", "--", ...paths]);
}
/** Keeps one side's whole file ("current" = ours, "incoming" = theirs) and marks it resolved. */
export async function keepSide(root, on, path, side) {
  const r = await act(root, on, ["--literal-pathspecs", "checkout", side === "current" ? "--ours" : "--theirs", "--", path]);
  return r.code !== 0 ? r : act(root, on, ["--literal-pathspecs", "add", "--", path]);
}
/** A delete/modify conflict: keep the file (as it is now) or delete it. */
export const keepFile = (root, on, path) => act(root, on, ["--literal-pathspecs", "add", "--", path]);
export const deleteFile = (root, on, path) => act(root, on, ["--literal-pathspecs", "rm", "-q", "--", path]);

/** Finishes or abandons the merge / rebase / cherry-pick / revert in progress. */
export async function finishOp(root, on, op, how) {
  if (how === "abort") return act(root, on, [op, "--abort"], 120000);
  return op === "merge" ? act(root, on, ["commit", "--no-edit"], 120000) : act(root, on, [op, "--continue"], 300000);
}

// ── What a conflicted file is ────────────────────────────────────────────────

/** Which sides git has for a file (index stages 1 base, 2 current, 3 incoming) in words. */
export function conflictKind(stages = "123") {
  const has = (n) => stages.includes(n);
  if (has("2") && has("3")) return has("1") ? "both-modified" : "both-added";
  if (has("2") && has("1")) return "deleted-incoming"; // incoming deleted it, current changed it
  if (has("3") && has("1")) return "deleted-current"; // current deleted it, incoming changed it
  if (has("2")) return "added-current";
  if (has("3")) return "added-incoming";
  return "deleted-both";
}
