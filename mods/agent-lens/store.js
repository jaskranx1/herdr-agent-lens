// One shared read of the shown space's uncommitted changes, for every Agent Lens view.
// Module scope: copies share it. Reads git only (see git.js).

import { shared, setShared, window } from "herdr";
import { repoOf, changes, fileDiff } from "./git.js";
import { activeContext, showPanel } from "./ctx.js";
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

/** Points at a changed file in the Git panel: the panel opens with the file highlighted (its
 *  section unfolded). Changes itself opens from there, when the file is clicked. */
export function revealInGit(root, path) {
  if (root && path) selectFile(root, path);
  showPanel("changes");
  setShared("lens.gitReveal", { root: root ?? null, path: path ?? null, at: Date.now() });
}

export const FILE_STATUS = {
  added: { label: "Added", letter: "A", tone: "success" },
  modified: { label: "Modified", letter: "M", tone: "warning" },
  deleted: { label: "Deleted", letter: "D", tone: "error" },
  renamed: { label: "Renamed", letter: "R", tone: "purple" },
  conflict: { label: "Conflict", letter: "!", tone: "error" },
};

// ── The office (office.js): every agent is a person at a desk ─────────────────────────────────
// A name, a look and a seat per agent terminal (its address), the person's own data: kept in
// localStorage across restarts, renamable, dropped 30 days after the agent was last seen.
// `lens.people` (shared) is bumped on every change so each view re-reads it.

const NAMES = ["Riya", "Marco", "Aisha", "Kenji", "Lena", "Omar", "Priya", "Diego", "Mei", "Sam", "Noor", "Theo",
  "Zara", "Ivan", "Ama", "Luca", "Sofia", "Arjun", "Nia", "Felix", "Yuki", "Hana", "Ravi", "Elif", "Tomas", "Ines",
  "Kofi", "Maya", "Leo", "Sana", "Jonas", "Ana", "Dev", "Tara", "Emil", "Lina", "Kai", "Rosa", "Amir", "Jun"];
export const LOOKS = 8; // office/dev-<look>-<face>.png (extras/office-art/people.js)
const KEEP_MS = 30 * 86400000;
const SEEN_EVERY = 3600000;

let PEOPLE = null; // address -> { name, look, zone, seat, seen }
let PEOPLE_AT = null;
function people() {
  const stamp = shared("lens.people") ?? 0;
  if (PEOPLE && PEOPLE_AT === stamp) return PEOPLE;
  try { PEOPLE = JSON.parse(localStorage.getItem("office.people") ?? "{}"); } catch { PEOPLE = {}; }
  if (!PEOPLE || typeof PEOPLE !== "object" || Array.isArray(PEOPLE)) PEOPLE = {};
  PEOPLE_AT = stamp;
  return PEOPLE;
}
function savePeople() {
  try { localStorage.setItem("office.people", JSON.stringify(PEOPLE)); } catch {}
  PEOPLE_AT = Date.now();
  setShared("lens.people", PEOPLE_AT);
}

// Seats waiting for an agent that's about to start: a desk someone clicked, or a restart (which
// also hands over the name and look). Taken by the next new agent of that program in that zone.
let WAITING = [];
const WAIT_MS = 120000;
/** `want`: { zone, program, seat?, name?, look? }. */
export function reserveSeat(want) {
  WAITING = [...WAITING.filter((w) => Date.now() - w.at < WAIT_MS && !(w.zone === want.zone && w.seat === want.seat && want.seat != null)), { ...want, at: Date.now() }];
}

const pick = (list, used) => {
  const free = list.filter((x) => !used.has(x));
  const from = free.length ? free : list;
  return from[Math.floor(Math.random() * from.length)];
};

/**
 * Gives every live agent a person and a desk, keeping what each already had. `zones`: [{ zone,
 * list }] (agents per project, in order). Returns address -> { name, look, seat }. Seats are
 * stable: an agent keeps its desk while others come and go; a zone is packed again only when two
 * or more desks in the middle stand empty.
 */
export function seatPeople(zones) {
  const P = people();
  const now = Date.now();
  let dirty = false;
  const live = new Set(zones.flatMap((z) => z.list.map((a) => a.address)));
  const usedNames = new Set(zones.flatMap((z) => z.list.map((a) => P[a.address]?.name).filter(Boolean)));
  for (const { zone, list } of zones) {
    const taken = new Map(); // seat -> address
    const fresh = [];
    for (const a of list) {
      const p = P[a.address];
      if (p && p.zone === zone && Number.isInteger(p.seat) && !taken.has(p.seat)) taken.set(p.seat, a.address);
      else fresh.push(a);
    }
    for (const a of fresh) {
      const program = a.program?.key ?? "";
      const w = WAITING.find((x) => x.zone === zone && (!x.program || x.program === program) && now - x.at < WAIT_MS && (x.seat == null || !taken.has(x.seat)));
      if (w) WAITING = WAITING.filter((x) => x !== w);
      let seat = w?.seat;
      if (seat == null || taken.has(seat)) { seat = 0; while (taken.has(seat)) seat++; }
      taken.set(seat, a.address);
      const had = P[a.address];
      const looksHere = new Set(list.map((x) => P[x.address]?.look).filter((l) => l != null));
      const name = w?.name ?? had?.name ?? pick(NAMES, usedNames);
      usedNames.add(name);
      const look = w?.look ?? had?.look ?? pick([...Array(LOOKS).keys()], looksHere);
      P[a.address] = { name, look, zone, seat, seen: now };
      dirty = true;
    }
    // Pack the zone when two or more desks in the middle are free.
    const seats = [...taken.keys()].sort((x, y) => x - y);
    if (seats.length && seats.at(-1) + 1 - seats.length >= 2) {
      seats.forEach((s, i) => { P[taken.get(s)].seat = i; });
      dirty = true;
    }
    for (const a of list) {
      const p = P[a.address];
      if (now - (p.seen ?? 0) > SEEN_EVERY) { p.seen = now; dirty = true; }
    }
  }
  for (const [k, p] of Object.entries(P)) if (!live.has(k) && now - (p.seen ?? 0) > KEEP_MS) { delete P[k]; dirty = true; }
  if (dirty) savePeople();
  return Object.fromEntries([...live].map((k) => [k, P[k]]));
}

/** The person at an agent's desk (null before the office has seated it). */
export const personOf = (address) => people()[address] ?? null;

/** Renames the person at an agent's desk. Blank keeps the old name. */
export function renamePerson(address, name) {
  const P = people();
  const n = (name ?? "").replace(/\s+/g, " ").trim().slice(0, 24);
  if (!n || !P[address] || P[address].name === n) return false;
  P[address].name = n;
  savePeople();
  return true;
}
