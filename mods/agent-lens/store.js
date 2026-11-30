// One shared read of the shown space's uncommitted changes, for every Agent Lens view.
// Module scope: copies share it. Reads git only (see git.js).

import { shared, setShared, window } from "herdr";
import { repoOf, changes, fileDiff } from "./git.js";
import { activeContext } from "./ctx.js";
import { age } from "./perf.js";

const S = { cwd: null, on: null, root: null, data: null, error: null, at: 0, loading: false, loadingAt: 0, diffs: new Map(), gen: 0 };

export const store = () => S;

/** What a file holds now, as far as the diff cache is concerned: its kind, counts and content. */
export const fileSig = (f) => `${f.status}:${f.stages ?? ""}:${f.add}:${f.del}:${f.oid ?? ""}`;

/** Refresh if older than `maxAge` ms; notifies `cx` when new data lands. */
export function refresh(cx, maxAge = 3000) {
  const ctx = activeContext();
  const moved = ctx.cwd !== S.cwd || ctx.on !== S.on;
  // A read whose view closed mid-way never clears `loading`: after a minute, read again.
  const busy = S.loading && Date.now() - S.loadingAt < 60000;
  if (!moved && (busy || Date.now() - S.at < maxAge)) {
    return;
  }
  S.loading = true;
  S.loadingAt = Date.now();
  // Another folder: keep what's shown until its repository is known. Another terminal in the same
  // repository (api/ -> quasar_app/) keeps everything; a different one starts over below.
  if (moved) { S.cwd = ctx.cwd; S.on = ctx.on; S.error = null; }
  const before = `${S.root}|${S.error}|${S.sig}|${S.data?.branch}|${Boolean(S.data)}`;
  // Only the newest read may write: switching projects starts a new one while an older read of
  // the previous folder can still be running, and that one must not land on top of it.
  const gen = ++S.gen, cwd = S.cwd, on = S.on;
  const stale = () => gen !== S.gen;
  cx.spawn(async (cx) => {
    try {
      const root = await repoOf(cwd, on);
      if (stale()) return;
      if (root !== S.root) { S.data = null; S.sig = null; S.diffs.clear(); }
      if (!root) {
        S.root = null; S.data = null; S.sig = null; S.error = S.cwd ? "not-a-repo" : "no-folder";
        if ((shared("lens.changeCount") ?? 0) !== 0) setShared("lens.changeCount", 0);
      }
      else {
        const data = await changes(root, on);
        if (stale()) return;
        // A file's diff is kept until what it holds changes (counts or content).
        const sig = new Map(data.files.map((f) => [f.path, fileSig(f)]));
        for (const [p, d] of S.diffs) if (sig.get(p) !== d.sig) S.diffs.delete(p);
        data.paths = new Set(data.files.map((f) => f.path)); // "is this path changed?" without a scan
        S.root = root; S.data = data; S.error = null;
        pruneReviews(root, sig);
        const n = data.files.length;
        if ((shared("lens.changeCount") ?? 0) !== n) setShared("lens.changeCount", n);
        // Every view redraws when the change set itself changes (not on every poll).
        const sigAll = `${root}|${data.merge ? `${data.merge.op}:${data.merge.conflicts}` : ""}|${[...sig].map(([p, v]) => p + v).join(",")}`;
        if (sigAll !== S.sig) { S.sig = sigAll; setShared("lens.changesSig", sigAll.length + ":" + Date.now()); }
      }
    } catch (e) {
      if (stale()) return;
      S.error = String(e?.message ?? e);
    }
    S.at = Date.now();
    S.loading = false;
    // Redraw only when the change set (or the repo, or an error) changed: most polls find nothing new.
    if (`${S.root}|${S.error}|${S.sig}|${S.data?.branch}|${Boolean(S.data)}` !== before) cx.notify();
  });
}

/** A file's parsed diff, loaded on first ask. */
export function diffOf(cx, f) {
  if (!S.data || !f) return null;
  const sig = fileSig(f);
  const have = S.diffs.get(f.path);
  if (have && have.sig === sig) return have;
  const entry = { sig, loading: true, diff: null, error: null };
  S.diffs.set(f.path, entry);
  const { root, on } = S, hasHead = S.data.hasHead;
  cx.spawn(async (cx) => {
    try { entry.diff = await fileDiff(root, on, f, hasHead); } catch (e) { entry.error = String(e?.message ?? e); }
    entry.loading = false;
    cx.notify();
  });
  return entry;
}

/** Poll while shown: often when this view is on screen, rarely otherwise. */
export function poll(cx, visible) {
  cx.timer.every(4000, (cx) => {
    if (window()?.visible === false) return;
    refresh(cx, age(visible() ? 3500 : 30000));
  });
}

// Per-file review marks are the person's own (shared, persisted): Herdr never approves anything.
export const REVIEW = {
  none: { label: "Not reviewed", icon: "circle" },
  reviewed: { label: "Reviewed", icon: "circle-check" },
  question: { label: "Has a question", icon: "message-circle-question" },
  attention: { label: "Needs attention", icon: "triangle-alert" },
};
// A mark belongs to the content it was given for ("status|fileSig"): once the file changes again,
// it reads "Not reviewed". Marks made before this (a bare status) still count until the file changes.
const markOf = (v) => (typeof v === "string" ? { status: v.split("|")[0], sig: v.includes("|") ? v.slice(v.indexOf("|") + 1) : null } : { status: "none", sig: null });
/** The mark on a changed file; `f` (the file now) makes a mark for older content lapse. */
export function reviewOf(root, path, f = S.data?.root === root ? S.data.files.find((x) => x.path === path) : null) {
  const m = markOf(shared("lens.reviews")?.[root]?.[path]);
  if (m.sig && f && m.sig !== fileSig(f)) return "none";
  return m.status;
}
export function setReview(root, path, status, f = S.data?.root === root ? S.data.files.find((x) => x.path === path) : null) {
  const all = { ...(shared("lens.reviews") ?? {}) };
  const mine = { ...(all[root] ?? {}) };
  if (status === "none") delete mine[path]; else mine[path] = f ? `${status}|${fileSig(f)}` : status;
  all[root] = mine;
  setShared("lens.reviews", all);
}
/** Marks on files that are no longer changed (committed, reverted) go, so they can't come back. */
function pruneReviews(root, sig) {
  const mine = shared("lens.reviews")?.[root];
  if (!mine) return;
  const gone = Object.keys(mine).filter((p) => !sig.has(p));
  if (!gone.length) return;
  const keep = { ...mine };
  for (const p of gone) delete keep[p];
  setShared("lens.reviews", { ...shared("lens.reviews"), [root]: keep });
}

export const selectedFile = (root) => shared("lens.file")?.[root] ?? null;
export function selectFile(root, path) {
  setShared("lens.file", { ...(shared("lens.file") ?? {}), [root]: path });
}

export const FILE_STATUS = {
  added: { label: "Added", letter: "A", tone: "success" },
  modified: { label: "Modified", letter: "M", tone: "warning" },
  deleted: { label: "Deleted", letter: "D", tone: "error" },
  renamed: { label: "Renamed", letter: "R", tone: "purple" },
  conflict: { label: "Conflict", letter: "!", tone: "error" },
};
