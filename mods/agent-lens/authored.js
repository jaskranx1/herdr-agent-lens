// Which uncommitted changes the shown agent made (Understand's "<name>'s changes"), read from its
// own session log on its machine. Claude Code: the results of Edit, MultiEdit and Write (its
// sub-agents' logs too); Codex: the patches it applied. Per file: whether the agent created it and
// the lines it added and removed, so a file someone else changed as well is split by hunk.
// A file a command of the agent changed (`sed -i`, a script, an install) counts too, whole (its
// log can't say which lines): when the file last changed while that command ran and the command
// names it, or it's a package manager and the file its manifest or lock file. Edits from an earlier
// session of the same agent (before a /clear) count too. Read-only: one grep over the bytes added
// to its logs since the last look, and one look at when the changed files last changed.

import { exec, setShared } from "herdr";
import { cutBytes } from "./ai.js";

// The first reading of an agent's logs, or of a repository's file times, changes what other views
// show too (the Learn panel's concepts follow Understand's scope): every view redraws, once.
let SIGNAL = 0;
const signal = () => { try { setShared("lens.authored", ++SIGNAL); } catch {} };

// Every log the agent wrote while Agent Lens watched it, newest last (session.js tells this).
const HISTORY = new Map(); // who -> [{ kind, file }]
// Each set of logs' reading so far (module scope: every copy of the mod shares it).
const LOGS = new Map(); // `${on}\n${kind}\n${files}` -> state (see stateFor)

/** session.js: the log an agent writes now (found by its own look, not guessed). */
export function rememberLog(who, kind, file) {
  if (!who || !file || (kind !== "claude" && kind !== "codex")) return;
  const list = (HISTORY.get(who) ?? []).filter((x) => x.file !== file);
  list.push({ kind, file });
  HISTORY.delete(who);
  HISTORY.set(who, list.slice(-6));
  if (HISTORY.size > 40) HISTORY.delete(HISTORY.keys().next().value);
}

// One scan per log file: the matching lines, then a line "\x01<file>\t<from>\t<to>" (the bytes
// read: after them, so output cut short leaves the offset where it was). Whole lines only: a log
// that doesn't end in a newline at its size is mid-write, so that part waits for the next look.
// The big strings inside a line (whole files, old and new text, a command's output) are blanked
// before they leave the machine: paths, patch lines, commands and times are all this needs.
const SCAN_FN = String.raw`export LC_ALL=C
scan() {
  f=$1; off=$2
  s=$(stat -c %s "$f" 2>/dev/null || stat -f %z "$f" 2>/dev/null) || return 0
  [ -n "$s" ] || return 0
  [ "$s" -lt "$off" ] && off=0
  if [ "$s" -gt "$off" ]; then last=$(tail -c +"$s" "$f" | head -c 1 | od -An -tx1 | tr -d ' \n'); [ "$last" = 0a ] || s=$off; fi
  [ "$s" -gt "$off" ] && tail -c +$((off + 1)) "$f" | head -c $((s - off)) | pick
  printf '\001%s\t%s\t%s\n' "$f" "$off" "$s"
  return 0
}
`;
// The logs to read: the agent's own (`mains`, then "--"), then "file offset" pairs already read;
// with SUB=1 also each main log's sub-agent logs (Claude Code: <session>/subagents/*.jsonl).
const DRIVE = String.raw`mains=""
while [ $# -gt 0 ] && [ "$1" != "--" ]; do mains="$mains$1
"; shift; done
[ $# -gt 0 ] && shift
seen="
"
while [ $# -ge 2 ]; do scan "$1" "$2"; seen="$seen$1
"; shift 2; done
printf %s "$mains" | while IFS= read -r m; do
  [ -n "$m" ] || continue
  case "$seen" in *"
$m
"*) ;; *) scan "$m" 0;; esac
  [ "$SUB" = 1 ] || continue
  d=$(printf %s "$m" | sed 's/\.jsonl$//')/subagents
  [ -d "$d" ] || continue
  for f in "$d"/*.jsonl; do
    [ -f "$f" ] || continue
    case "$seen" in *"
$f
"*) continue;; esac
    scan "$f" 0
  done
done
exit 0`;
// Claude Code: an edit's result starts with its file's path (a Read result doesn't); a command is
// a Bash call, then a result that starts with its output.
const CLAUDE = SCAN_FN + String.raw`SUB=1
pick() { grep -a -F -e '"toolUseResult":{"filePath":"' -e '"toolUseResult":{"type":"create","filePath":"' -e '"toolUseResult":{"type":"update","filePath":"' -e '"toolUseResult":{"stdout":"' -e '"name":"Bash","input":{' | sed -E 's/"(originalFile|originalFileContents|content|oldString|newString|stdout|stderr)":"([^"\\]|\\.)*"/"\1":""/g'; }
` + DRIVE;
// Codex: the result of an applied patch (the patch text itself stays: its lines are the edit), and
// of a command.
const CODEX = SCAN_FN + String.raw`SUB=0
pick() { grep -a -F -e '"type":"patch_apply_end"' -e '"type":"exec_command_end"' | sed -E 's/"(content|stdout|stderr|aggregated_output|formatted_output)":"([^"\\]|\\.)*"/"\1":""/g'; }
` + DRIVE;

// A line, as compared: spaces collapsed (a tab in the log is two spaces in a diff here).
const norm = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
// A line that says something: "}", "});" or "" match too much to tell whose a change is.
const telling = (t) => t.length >= 6 && /[\p{L}\p{N}]/u.test(t);
const MAX_LINES = 20000; // per file and side: a giant generated file needn't be kept line by line

const blank = () => ({ edits: 0, created: false, deleted: false, blind: false, plus: new Set(), minus: new Set() });
function addLines(rec, lines) {
  for (const raw of lines) {
    const l = String(raw ?? "");
    const sign = l[0];
    if ((sign !== "+" && sign !== "-") || l.startsWith("+++") || l.startsWith("---")) continue;
    const t = norm(l.slice(1));
    if (!telling(t)) continue;
    const set = sign === "+" ? rec.plus : rec.minus;
    if (set.size < MAX_LINES) set.add(t);
  }
}

// ── Commands ────────────────────────────────────────────────────────────────

const SLACK = 1000;           // ms either side: a command's log lines are written just before and after it
const CMD_SPAN = 15 * 60000;  // a longer one (an approval it waited for included) counts its last 15 minutes
const MAX_WINS = 6000;        // the newest commands kept
const MAX_TEXT = 4000;        // of each command's text: a script piped in names its files at the top
// A package manager: it rewrites its manifest and lock file without naming them.
const PM = /(^|[\s;&|(])(npm|npx|yarn|pnpm|bun|cargo|go|pip3?|uv|poetry|pipenv|bundle|gem|composer|mix|dotnet|swift|flutter|dart|deno)\s/;
const MANIFEST = /^(package(-lock)?\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|Cargo\.(toml|lock)|go\.(mod|sum)|requirements[\w.-]*\.txt|pyproject\.toml|poetry\.lock|uv\.lock|Pipfile(\.lock)?|Gemfile(\.lock)?|composer\.(json|lock)|mix\.(exs|lock)|Package\.(swift|resolved)|pubspec\.(yaml|lock)|deno\.(json|lock))$/;
const baseOf = (p) => String(p ?? "").slice(String(p ?? "").lastIndexOf("/") + 1);
const globRe = (g) => new RegExp(`^${g.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*+/g, "[^/]*").replace(/\?/g, "[^/]")}$`);

/** A command as kept: the start of its text (what it names), the globs in it (`*.js`), whether it
 *  runs a package manager, and a few words for a tooltip (`label`: its description, if any). */
function command(cmd, label) {
  const text = String(cmd ?? "").slice(0, MAX_TEXT);
  const globs = [];
  for (const tok of text.split(/[\s'"`;|&<>(){},=]+/)) {
    const base = baseOf(tok);
    if (/[*?]/.test(base) && /[\w]/.test(base) && globs.length < 16) try { globs.push(globRe(base)); } catch {}
  }
  const first = String(label || text).split("\n").find((l) => l.trim()) ?? "";
  return { text, globs, pm: PM.test(text), label: first.trim().slice(0, 90) };
}

// A name as a whole word of a command: "a.js" is in "node src/a.js", not in "data.json".
const WORD = new Map();
function named(text, name) {
  if (!name || !text.includes(name)) return false;
  let re = WORD.get(name);
  if (!re) {
    re = new RegExp(`(^|[^\\w.-])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^\\w-]|\\.[^\\w])`);
    WORD.set(name, re);
    if (WORD.size > 2000) WORD.delete(WORD.keys().next().value);
  }
  return re.test(text);
}

function addWin(st, s, e, cmd) {
  if (!Number.isFinite(s) || !Number.isFinite(e) || e < s) return;
  st.wins.push({ s: Math.max(s, e - CMD_SPAN), e, ...cmd });
  if (st.wins.length > MAX_WINS) st.wins.splice(0, st.wins.length - MAX_WINS);
}

// ── Reading the logs ────────────────────────────────────────────────────────

function claudeLine(st, line) {
  let d;
  try { d = JSON.parse(line); } catch { return; }
  if (!d || typeof d !== "object") return;
  const uid = typeof d.uuid === "string" ? d.uuid : null;
  if (uid && st.ids.has(uid)) return;
  const t = d.toolUseResult;
  const at = Date.parse(d.timestamp ?? "");
  const blocks = Array.isArray(d.message?.content) ? d.message.content : [];
  // A command it asked for (a background one changes files after its result: not counted)...
  if (!t || typeof t !== "object") {
    if (uid) st.ids.add(uid);
    for (const b of blocks) {
      if (b?.type !== "tool_use" || b.name !== "Bash" || typeof b.id !== "string" || b.input?.run_in_background || !Number.isFinite(at)) continue;
      if (st.starts.has(b.id)) continue; // written again: the first is when it was asked for
      st.starts.set(b.id, { at, cmd: command(b.input?.command, b.input?.description) });
      if (st.starts.size > 400) st.starts.delete(st.starts.keys().next().value);
    }
    return;
  }
  // ...and its result: it ran between the two.
  if (typeof t.filePath !== "string" || !t.filePath) {
    if (uid) st.ids.add(uid);
    if (!("stdout" in t)) return;
    for (const b of blocks) {
      const s = b?.type === "tool_result" ? st.starts.get(b.tool_use_id) : null;
      if (!s) continue;
      st.starts.delete(b.tool_use_id);
      addWin(st, s.at, at, s.cmd);
    }
    return;
  }
  const path = t.filePath;
  const id = uid ?? `${path}:${d.timestamp ?? ""}`;
  if (st.ids.has(id)) return;
  st.ids.add(id);
  const rec = st.files.get(path) ?? blank();
  st.files.set(path, rec);
  rec.edits++;
  if (t.type === "create") rec.created = true;
  if (Array.isArray(t.structuredPatch)) for (const h of t.structuredPatch) addLines(rec, Array.isArray(h?.lines) ? h.lines : []);
  else if (t.type !== "create") rec.blind = true; // no patch to tell its lines by: the whole file counts
}

// Codex commands that only read (its own parse of the command says so).
const READS = new Set(["read", "search", "list_files"]);

function codexLine(st, line) {
  let d;
  try { d = JSON.parse(line); } catch { return; }
  const p = d?.payload;
  if (p?.type === "exec_command_end") {
    const id = p.call_id ?? `${d.timestamp ?? ""}:exec`;
    if (st.ids.has(id)) return;
    st.ids.add(id);
    const parsed = Array.isArray(p.parsed_cmd) ? p.parsed_cmd : [];
    if (parsed.length && parsed.every((x) => READS.has(x?.type))) return;
    const end = Date.parse(d.timestamp ?? "");
    const dur = p.duration && typeof p.duration === "object" ? (Number(p.duration.secs) || 0) * 1000 + (Number(p.duration.nanos) || 0) / 1e6 : 0;
    const cmd = Array.isArray(p.command) ? p.command.at(-1) : p.command;
    addWin(st, end - dur, end, command(cmd));
    return;
  }
  if (p?.type !== "patch_apply_end" || p.success === false || !p.changes || typeof p.changes !== "object") return;
  const id = p.call_id ?? `${d.timestamp ?? ""}:${Object.keys(p.changes).join(",")}`;
  if (st.ids.has(id)) return;
  st.ids.add(id);
  for (const [path, ch] of Object.entries(p.changes)) {
    const rec = st.files.get(path) ?? blank();
    st.files.set(path, rec);
    rec.edits++;
    const type = ch?.type ?? "update";
    if (type === "add") rec.created = true;
    else if (type === "delete") rec.deleted = true;
    else if (typeof ch?.unified_diff === "string") addLines(rec, ch.unified_diff.split("\n"));
    else rec.blind = true;
    // Moved: the new path holds the same edit.
    const to = ch?.move_path;
    if (typeof to === "string" && to) {
      const r2 = st.files.get(to) ?? blank();
      st.files.set(to, r2);
      r2.edits++; r2.blind = r2.blind || rec.blind;
      for (const t of rec.plus) r2.plus.add(t);
      for (const t of rec.minus) r2.minus.add(t);
      if (type === "add") r2.created = true;
    }
  }
}

/** A set of logs' reading so far. A new log added to an agent's (after a /clear) goes on from its
 *  earlier ones' reading, so what's shown doesn't go back to "Finding…". */
function stateFor(kind, logs, on) {
  const key = `${on ?? ""}\n${kind}\n${logs.join("\n")}`;
  let st = LOGS.get(key);
  if (st) return st;
  for (const [k, s] of LOGS) {
    if (s.on !== on || s.kind !== kind || !s.logs.every((f) => logs.includes(f))) continue;
    LOGS.delete(k);
    st = s;
    break;
  }
  st ??= { on, kind, logs, offsets: new Map(), ids: new Set(), starts: new Map(), files: new Map(), wins: [], version: 0, at: 0, busy: false, done: false, error: null, fails: 0 };
  st.logs = logs;
  LOGS.set(key, st);
  if (LOGS.size > 24) LOGS.delete(LOGS.keys().next().value);
  return st;
}

/** Reads what's new in a set of logs, then notifies `cx` if anything was added (or on the first
 *  read, or the first failure). */
function read(cx, st) {
  st.busy = true;
  const args = [...st.logs, "--", ...[...st.offsets].flatMap(([f, o]) => [f, String(o)])];
  cx.spawn(async (cx) => {
    let added = false, failed = null;
    try {
      const r = await exec("sh", ["-c", st.kind === "codex" ? CODEX : CLAUDE, "sh", ...args], { on: st.on, timeout: 120000 });
      for (const line of r.stdout.split("\n")) {
        if (line.startsWith("\u0001")) {
          const [file, , to] = line.slice(1).split("\t");
          if (file && Number.isFinite(Number(to))) st.offsets.set(file, Number(to));
          continue;
        }
        if (!line) continue;
        const before = st.ids.size;
        (st.kind === "codex" ? codexLine : claudeLine)(st, line);
        if (st.ids.size !== before) added = true;
      }
    } catch (e) { failed = e; }
    st.at = Date.now();
    st.busy = false;
    const was = { done: st.done, error: st.error };
    if (failed) { st.fails++; st.error = String(failed?.message ?? failed); }
    else { st.fails = 0; st.error = null; st.done = true; }
    if (added) st.version++;
    if (st.done && !was.done) signal();
    if (added || st.done !== was.done || (!st.done && st.error !== was.error)) cx.notify();
  });
}

/** The shown agent's edits: `{ ready, error, files: Map(absolute path -> rec), wins, version,
 *  log }`, or null when its log isn't known. `error`: its logs couldn't be read (nothing read yet).
 *  With `cx`, reads what's new when the last look is older than `maxAge` (after a failure, later
 *  each time). */
export function editsOf(who, on, cx = null, maxAge = 4000) {
  const list = who ? HISTORY.get(who) ?? [] : [];
  if (!list.length) return null;
  const kind = list.at(-1).kind;
  const logs = list.filter((x) => x.kind === kind).map((x) => x.file);
  const st = stateFor(kind, logs, on ?? null);
  const wait = st.fails ? Math.min(300000, 15000 * 2 ** (st.fails - 1)) : maxAge;
  if (cx && !st.busy && Date.now() - st.at > wait) read(cx, st);
  // Looked up for every changed file on each draw: once per version of the edits.
  if (st.byPathAt !== st.version || !st.byPath) {
    st.byPath = new Map([...st.files].map(([k, v]) => [canon(k), v]));
    st.wins.sort((a, b) => a.e - b.e);
    st.byPathAt = st.version;
  }
  return { ready: st.done, error: st.done ? null : st.error, files: st.files, byPath: st.byPath, wins: st.wins, version: st.version, log: logs.at(-1), kind };
}

// ── When the changed files changed ──────────────────────────────────────────

// Each path's last change, in seconds (fractions kept): GNU find, else BSD stat (macOS).
const STAT = String.raw`if find . -maxdepth 0 -printf '' >/dev/null 2>&1; then
  find "$@" -maxdepth 0 -printf '%T@\t%p\n' 2>/dev/null
else
  stat -f '%Fm%t%N' -- "$@" 2>/dev/null
fi
exit 0`;
const TIMES = new Map(); // `${on}\n${root}` -> { key, at, busy, map }
// Whose times tell: the file's; a deleted one's folder (it changed when the file went); a new or
// moved file's folder too (moving a file keeps its own time).
const folderOf = (p) => (p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : ".");
const timePaths = (f) => (f.status === "deleted" ? [folderOf(f.path)] : f.status === "added" || f.status === "renamed" ? [f.path, folderOf(f.path)] : [f.path]);

/** When each changed file last changed (ms; a deleted one: its folder), a Map by path, or null
 *  before the first look. Looked at again when the change set moves (`key`) or after `maxAge`. */
export function changeTimes(cx, root, on, files, key, maxAge = 10000) {
  const k = `${on ?? ""}\n${root}`;
  let m = TIMES.get(k);
  if (!m) {
    m = { key: null, at: 0, busy: false, map: null };
    TIMES.set(k, m);
    if (TIMES.size > 8) TIMES.delete(TIMES.keys().next().value);
  }
  if (cx && root && !m.busy && (m.key !== key || Date.now() - m.at > maxAge)) {
    const want = [...new Set(files.filter((f) => !f.folder).slice(0, 500).flatMap(timePaths))];
    m.busy = true;
    cx.spawn(async (cx) => {
      const map = new Map();
      try {
        if (want.length) {
          const r = await exec("sh", ["-c", STAT, "sh", ...want.map((p) => `./${p}`)], { cwd: root, on, timeout: 15000 });
          for (const line of r.stdout.split("\n")) {
            const i = line.indexOf("\t");
            const t = i > 0 ? Number(line.slice(0, i)) * 1000 : NaN;
            if (Number.isFinite(t)) map.set(line.slice(i + 1).replace(/^\.\//, ""), t);
          }
        }
      } catch {}
      const first = !m.map;
      const moved = first || map.size !== m.map.size || [...map].some(([p, t]) => m.map.get(p) !== t);
      m.map = map; m.key = key; m.at = Date.now(); m.busy = false;
      if (first) signal();
      if (moved) cx.notify();
    });
  }
  return m.map;
}

/** The agent's command that changed a file, or null: the file (timePaths) last changed while the
 *  command ran, and the command names it (or runs a package manager and the file is a manifest or
 *  lock file). `times`: changeTimes. */
export function commandFor(edits, f, times) {
  const w = edits?.wins;
  if (!w?.length || !times || f.folder) return null;
  const base = baseOf(f.path), old = f.oldPath ? baseOf(f.oldPath) : null;
  for (const p of timePaths(f)) {
    const t = times.get(p);
    if (t == null) continue;
    // Sorted by end: from the first that ends at or after t, until one too late to hold t.
    let lo = 0, hi = w.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (w[mid].e + SLACK < t) lo = mid + 1; else hi = mid; }
    for (let i = lo; i < w.length && w[i].e - CMD_SPAN - SLACK <= t; i++) {
      const x = w[i];
      if (x.s - SLACK > t) continue;
      if (named(x.text, base) || (old && named(x.text, old)) || x.globs.some((re) => re.test(base)) || (x.pm && MANIFEST.test(base))) return x;
    }
  }
  return null;
}

// ── Which changes are the agent's ───────────────────────────────────────────

// macOS shows /tmp and /var as /private/tmp and /private/var to some tools and not to others.
function canon(p) { return String(p ?? "").replace(/^\/private(?=\/(tmp|var|etc)\/)/, "").replace(/\/+$/, ""); }

/** The agent's record for a changed file (by its path in the repository, or its old path), with
 *  `ran` (commandFor) the whole file: `byCommand` says which command. */
export function recFor(edits, root, f, ran = null) {
  let rec = null;
  if (edits?.byPath && root && f) {
    const base = canon(root);
    for (const p of [f.path, f.oldPath]) if (p && edits.byPath.has(`${base}/${p}`)) { rec = edits.byPath.get(`${base}/${p}`); break; }
  }
  if (!ran) return rec;
  return { ...(rec ?? blank()), blind: true, deleted: Boolean(rec?.deleted || f.status === "deleted"), byCommand: ran.label || "a command" };
}

/** Whether a changed file is (at least partly) the agent's, before its diff is read. A file the
 *  agent edited and someone deleted since isn't. */
export function touched(rec, f) {
  if (!rec || f.folder) return false;
  if (f.status === "deleted") return rec.deleted;
  return true;
}

/** Every hunk is the agent's without looking: it created the file, or its log can't tell lines. */
export const wholeFile = (rec, f) => Boolean(rec && (rec.blind || f.binary || (rec.created && f.status === "added")));

/** Which of a file's hunks the agent made: a hunk with a changed line the agent wrote (or one it
 *  removed). A hunk with no telling line goes with the file. When no hunk shows one of its lines,
 *  they were reworded since (a formatter, say): the whole file counts as the agent's. */
export function mineHunks(rec, f, hunks) {
  if (!rec) return hunks.map(() => false);
  if (wholeFile(rec, f)) return hunks.map(() => true);
  const verdict = hunks.map((h) => {
    let tell = 0;
    for (const l of h.lines) {
      if (l.sign === " ") continue;
      const t = norm(l.code);
      if (!telling(t)) continue;
      tell++;
      if ((l.sign === "+" ? rec.plus : rec.minus).has(t)) return true;
    }
    return tell === 0 ? null : false;
  });
  if (!verdict.some((v) => v === true)) return hunks.map(() => true);
  return verdict.map((v) => v !== false);
}

export function countSigns(hunks) {
  let add = 0, del = 0;
  for (const h of hunks) for (const l of h.lines) { if (l.sign === "+") add++; else if (l.sign === "-") del++; }
  return { add, del };
}

/** A unified diff of some files' chosen hunks, for a prompt: parts [{ f, hunks, note? }]. */
export function patchText(parts, maxBytes) {
  let out = "";
  for (const { f, hunks, note } of parts) {
    const a = f.oldPath ?? f.path;
    let s = `diff --git a/${a} b/${f.path}\n`;
    if (f.status === "added") s += `new file\n--- /dev/null\n+++ b/${f.path}\n`;
    else if (f.status === "deleted") s += `deleted file\n--- a/${a}\n+++ /dev/null\n`;
    else s += `--- a/${a}\n+++ b/${f.path}\n`;
    if (note) s += `${note}\n`;
    for (const h of hunks) {
      const oldLen = h.lines.filter((l) => l.sign !== "+").length, newLen = h.lines.filter((l) => l.sign !== "-").length;
      s += `@@ -${h.oldStart},${oldLen} +${h.newStart},${newLen} @@${h.context ? ` ${h.context}` : ""}\n`;
      for (const l of h.lines) s += `${l.sign}${l.code}\n`;
    }
    out += s;
    if (out.length > maxBytes) break;
  }
  const cut = cutBytes(out, maxBytes);
  return cut.length < out.length ? `${cut}\n… (diff truncated)` : out;
}
