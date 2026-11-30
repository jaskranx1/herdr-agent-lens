// The Git panel's data and actions: is my work pushed, what's on the remote, history, branches,
// GitHub. Module scope: every copy shares one read.
//
// Cheap by design: one `git status --porcelain=v2 --branch` process answers branch, upstream,
// ahead/behind and the changed files; history and branches are read only when their tab is shown
// and HEAD or the upstream moved. Reads never take git's locks or run a repository's programs
// (READ in git.js). Actions run only on a click, never prompt for a password (they fail with a
// message instead), and are one at a time.

import { exec, setShared, shared, window, home } from "herdr";
import { READ } from "./git.js";
import { activeContext } from "./ctx.js";
import { refresh as refreshChanges } from "./store.js";
import { layoutGraph, graphWidth } from "./graph.js";
import { humanizeGit, humanizeError, after, asText } from "./humanize.js";

/** History is read at most this far back: "Load more" stops here. */
export const MAX_LOG = 500;
const LOG_STEP = 60;
/** More branches (local + remote) than this: the Graph opens on the current branch only. */
const MANY_REFS = 50;

// `scope` null: not chosen yet (the first load picks "all", or "branch" in a repository with many
// branches). `rows`/`gw`: the graph's layout, made once per set of commits (graph.js).
const freshLog = () => ({ sig: null, loading: false, gen: 0, items: [], rows: [], gw: 0, topo: null, mine: new Set(), localOnly: new Set(), incoming: new Set(), limit: LOG_STEP, more: false, scope: null, auto: false });
// Background fetch: when it last tried, how long to wait after failures, the one running, its error.
const freshAuto = () => ({ at: 0, wait: 0, fails: 0, running: null, error: null });

const S = {
  cwd: null, on: null, root: null, error: null, at: 0, loading: false, gen: 0,
  st: null, // { oid, head, detached, upstream, gone, ahead, behind, files: [{ xy, path }] }
  remotes: [], remotesAt: 0, gh: null, // gh: { host, owner, repo } for a GitHub remote
  fetchedAt: null, // when the remote was last fetched (FETCH_HEAD), ms
  busy: null, // the running action's name
  msg: null, // { kind: "ok" | "error" | "info", text, at, retry? }
  // History: commits in topological order with parents (for the branch tree). `scope`: "all"
  // (HEAD, every local branch, every remote branch) or "branch" (HEAD and its upstream).
  // `mine`: this branch's commits not pushed; `localOnly`: commits on no remote branch at all;
  // `incoming`: on the upstream, not here yet.
  log: freshLog(),
  details: new Map(), // sha -> { loading, body, files, error }
  branches: { sig: null, loading: false, local: [], remote: [], remoteTotal: 0 },
  pr: { key: null, at: 0, loading: false, data: null, none: false, error: null },
  ghCli: null, // the GitHub CLI is installed (checked once)
  ghPath: "gh", // where it is (Homebrew's folders aren't always on a GUI app's PATH)
  ghAuth: { at: 0, ok: null, loading: false }, // signed in to github.com (checked at most once a minute)
  op: null, // an operation waiting to be finished: "merge" | "rebase" | "cherry-pick" | "revert"
  stashes: { sig: null, loading: false, items: [] }, // [{ ref: "stash@{0}", msg, at }]
  prs: { at: 0, loading: false, items: null, error: null }, // open pull requests (gh pr list)
  autoFetch: freshAuto(),
};
export const sync = () => S;

// Every git call runs in one repository, `R` = { root, on }. Reads use the panel's own (S); an
// action keeps the one it started in, so moving to another tab while it runs never sends its later
// steps (the push after a commit, the pull after a fetch) to another repository.
const gitIn = (R, args, opts = {}) => exec("git", [...READ, ...args], { cwd: R.root, on: R.on, timeout: 30000, ...opts });
const git = (args, opts) => gitIn(S, args, opts);
// Actions: no terminal prompts (a missing login fails at once instead of hanging).
const actIn = (R, args, timeout = 120000) =>
  exec("sh", ["-c", 'GIT_TERMINAL_PROMPT=0 GCM_INTERACTIVE=never GIT_EDITOR=true exec git "$@"', "sh", ...args], { cwd: R.root, on: R.on, timeout });

// Files by state too: staging a file changes its XY, not the count.
const stamp = () => `${S.root}|${S.st?.oid}|${S.st?.head}|${S.st?.upstream}|${S.st?.gone}|${S.st?.ahead}|${S.st?.behind}|${S.st?.files.map((f) => f.xy + f.path).join("\0")}|${S.error}|${S.busy}|${S.msg?.at}|${S.fetchedAt}|${S.op}|${S.autoFetch.error}`;

// ── Status ────────────────────────────────────────────────────────────────────

function parseStatus(out) {
  const st = { oid: null, head: null, detached: false, upstream: null, gone: false, ahead: 0, behind: 0, files: [] };
  let ab = false;
  const t = out.split("\0");
  for (let i = 0; i < t.length; i++) {
    const e = t[i];
    if (!e) continue;
    if (e.startsWith("# branch.oid ")) st.oid = e.slice(13) === "(initial)" ? null : e.slice(13);
    else if (e.startsWith("# branch.head ")) { st.head = e.slice(14); st.detached = st.head === "(detached)"; }
    else if (e.startsWith("# branch.upstream ")) st.upstream = e.slice(18);
    else if (e.startsWith("# branch.ab ")) { ab = true; const m = /\+(\d+) -(\d+)/.exec(e); if (m) { st.ahead = +m[1]; st.behind = +m[2]; } }
    else if (e[0] === "1") st.files.push({ xy: e.slice(2, 4), path: e.split(" ").slice(8).join(" ") });
    else if (e[0] === "2") { st.files.push({ xy: e.slice(2, 4), path: e.split(" ").slice(9).join(" ") }); i++; } // next: the old path
    else if (e[0] === "u") st.files.push({ xy: "UU", path: e.split(" ").slice(10).join(" ") });
    else if (e[0] === "?") st.files.push({ xy: "??", path: e.slice(2) });
  }
  // git leaves out branch.ab when the upstream branch no longer exists (deleted on the remote,
  // often after a merge, and pruned by a fetch): not "in sync".
  st.gone = Boolean(st.upstream) && !ab;
  return st;
}

/** Unmerged (Merge Changes): a merge, rebase, cherry-pick or stash apply stopped on this file. */
export const isConflict = (f) => f.xy === "UU";
/** In the index (Staged Changes) / in the work tree (Changes). Porcelain v2 writes "." for "same". */
export const isStaged = (f) => f.xy !== "??" && f.xy !== "UU" && f.xy[0] !== ".";
export const isUnstaged = (f) => f.xy === "??" || f.xy === "UU" || f.xy[1] !== ".";

/** Status of repository `R`. `untracked`: "no", "normal" (a new folder is one "name/" line) or
 *  "all" (every file in it: what the private-file and size checks need). */
async function readStatusIn(R, untracked = "no") {
  const r = await gitIn(R, ["status", "--porcelain=v2", "--branch", "-z", `--untracked-files=${untracked}`]);
  if (r.code !== 0) throw new Error(r.stderr.trim() || "git status failed");
  return parseStatus(r.stdout);
}

/** `files` with each new folder ("name/") replaced by the files in it, as `git add` would take them. */
async function expandFolders(R, files) {
  const dirs = files.filter((f) => f.xy === "??" && f.path.endsWith("/")).map((f) => f.path);
  if (!dirs.length) return files;
  const r = await gitIn(R, ["--literal-pathspecs", "ls-files", "--others", "--exclude-standard", "-z", "--", ...dirs]);
  if (r.code !== 0) throw new Error(r.stderr.trim() || "git ls-files failed");
  return [...files.filter((f) => !dirs.includes(f.path)), ...r.stdout.split("\0").filter(Boolean).map((path) => ({ xy: "??", path }))];
}

/** HEAD is on a remote branch (pushed, or the branch was started from a pushed commit), so
 *  rewriting it (amend, undo) would need a force-push. */
async function headOnRemote(R) {
  const r = await gitIn(R, ["rev-list", "-n1", "HEAD", "--not", "--remotes"]);
  if (r.code !== 0) throw new Error(r.stderr.trim() || "git rev-list failed while checking whether the last commit is pushed");
  return !r.stdout.trim();
}

/** What to call the remote in messages: GitHub only when it is GitHub. */
const where = (gh = Boolean(S.gh)) => (gh ? "GitHub" : "the remote");
const Where = (gh = Boolean(S.gh)) => (gh ? "GitHub" : "The remote");

/** GitHub owner/repo from a remote URL (https, ssh, scp-style), else null. */
export function githubOf(url) {
  const m = /^(?:https?:\/\/(?:[^@/]+@)?|ssh:\/\/git@|git@)(github\.com)[:/]([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?\/?$/.exec((url ?? "").trim());
  return m ? { host: m[1], owner: m[2], repo: m[3] } : null;
}

async function remotesOf(R) {
  const r = await gitIn(R, ["remote", "-v"]);
  const seen = new Map();
  for (const l of r.stdout.split("\n")) {
    const m = /^(\S+)\t(\S+) \((fetch|push)\)$/.exec(l);
    if (m && !seen.has(m[1])) seen.set(m[1], { name: m[1], url: m[2] });
  }
  return [...seen.values()];
}
function setRemotes(list) {
  S.remotes = list;
  const main = list.find((x) => x.name === "origin") ?? list[0];
  S.gh = main ? githubOf(main.url) : null;
  S.remotesAt = Date.now();
}

// When the remote was last fetched, and whether a merge/rebase/cherry-pick/revert is half done
// (VS Code's "Merge Changes" state), in one process.
const REPO_INFO = 'g=$(git rev-parse --git-dir 2>/dev/null) || exit 0; c=$(git rev-parse --git-common-dir 2>/dev/null); f="$c/FETCH_HEAD"; '
  + 'if [ -f "$f" ]; then stat -c %Y "$f" 2>/dev/null || stat -f %m "$f"; else echo 0; fi; '
  + 'if [ -d "$g/rebase-merge" ] || [ -d "$g/rebase-apply" ]; then echo rebase; elif [ -f "$g/MERGE_HEAD" ]; then echo merge; '
  + 'elif [ -f "$g/CHERRY_PICK_HEAD" ]; then echo cherry-pick; elif [ -f "$g/REVERT_HEAD" ]; then echo revert; else echo none; fi';
async function repoInfo(R) {
  const r = await exec("sh", ["-c", REPO_INFO], { cwd: R.root, on: R.on, timeout: 5000 });
  const [t, op] = r.stdout.trim().split("\n");
  const s = Number(t);
  return { fetchedAt: s > 0 ? s * 1000 : null, op: op && op !== "none" ? op : null };
}

/** Forgets what was read for the previous repository (another repository, or none, is shown now). */
function resetRepo(root) {
  Object.assign(S, { root, st: null, error: null, remotes: [], remotesAt: 0, gh: null, fetchedAt: null, msg: null, op: null });
  S.log = freshLog();
  S.branches = { sig: null, loading: false, local: [], remote: [], remoteTotal: 0 };
  S.pr = { key: null, at: 0, loading: false, data: null, none: false, error: null };
  S.stashes = { sig: null, loading: false, items: [] };
  S.prs = { at: 0, loading: false, items: null, error: null };
  S.autoFetch = freshAuto();
  S.details.clear();
}

/** Refreshes when older than `maxAge` (or the folder changed); redraws `cx` only on a change.
 *  Moving to another folder of the same repository (a terminal in api/, one at the root) keeps
 *  everything read so far: only another repository (or machine) starts over. Only the newest read
 *  may write (like store.js): an older one still running for the previous folder is dropped. */
export function refreshSync(cx, maxAge = 3000) {
  const ctx = activeContext();
  const moved = ctx.cwd !== S.cwd || ctx.on !== S.on;
  if (!moved && (S.loading || S.busy || Date.now() - S.at < maxAge)) return;
  if (moved) {
    if (ctx.on !== S.on) resetRepo(null); // another machine is another repository
    // Coming from a folder with no repository: its "not a repository" must not show (with its
    // Initialize button) for the new folder while that one is looked up.
    if (!S.root) S.error = null;
    S.cwd = ctx.cwd; S.on = ctx.on;
  }
  const gen = ++S.gen, cwd = S.cwd, on = S.on, resolve = moved || !S.root;
  const stale = () => gen !== S.gen;
  S.loading = true;
  const before = stamp();
  cx.spawn(async (cx) => {
    try {
      if (!cwd) { if (S.root || S.st) resetRepo(null); S.error = "no-folder"; }
      else {
        let root = S.root;
        if (resolve) {
          const top = await exec("git", [...READ, "rev-parse", "--show-toplevel"], { cwd, on, timeout: 10000 });
          if (stale()) return;
          root = top.code === 0 ? top.stdout.trim() : null;
          if (root !== S.root) resetRepo(root);
        }
        if (!root) { S.error = "not-a-repo"; S.st = null; }
        else {
          const R = { root, on };
          const r = await gitIn(R, ["status", "--porcelain=v2", "--branch", "-z", "--untracked-files=normal"]);
          if (stale()) return;
          if (r.code !== 0) throw new Error(r.stderr.trim() || "git status failed");
          const st = parseStatus(r.stdout);
          const remotes = Date.now() - S.remotesAt > 60000 ? await remotesOf(R) : null;
          if (stale()) return;
          const info = await repoInfo(R);
          if (stale()) return;
          S.st = st;
          S.error = null;
          if (remotes) setRemotes(remotes);
          S.fetchedAt = info.fetchedAt;
          S.op = info.op;
        }
      }
    } catch (e) {
      if (stale()) return;
      S.error = String(e?.message ?? e);
    }
    S.at = Date.now();
    S.loading = false;
    publish();
    if (stamp() !== before) cx.notify();
  });
}

/** The push state every view can show (the mode bar's ↑ ↓), shared only when it changes. A branch
 *  whose upstream was deleted counts as not published. */
function publish() {
  const st = S.st;
  const v = !st || !S.root ? null : `${st.head}|${st.gone ? "" : st.upstream ?? ""}|${st.ahead}|${st.behind}|${S.remotes.length}`;
  if ((shared("lens.sync") ?? null) !== v) setShared("lens.sync", v);
}
/** { branch, upstream, ahead, behind, remotes } from the shared summary, or null. */
export function syncSummary() {
  const v = shared("lens.sync");
  if (!v) return null;
  const [branch, upstream, ahead, behind, remotes] = v.split("|");
  return { branch, upstream: upstream || null, ahead: +ahead, behind: +behind, remotes: +remotes };
}

/** What the branch's push state is, in words: the panel's headline. */
// ── Safety: never sweep private files into a commit ─────────────────────────

/** The repository is a whole home folder (or the disk's root): almost always a `git init` run in
 *  the wrong place. Committing there would take SSH keys, shell history and app data along. */
/** A home folder or the disk's root: never a repository Agent Lens commits, inits or clones into. */
export function homeLike(path) {
  const r = (path ?? "").replace(/\/+$/, "");
  if (r === "" || r === "/" || /^\/(Users|home)$/.test(r)) return true;
  if (!S.on && r === home().replace(/\/+$/, "")) return true;
  return /^\/(Users|home)\/[^/]+$|^\/root$/.test(r);
}

export function unsafeRoot(root = S.root, on = S.on) {
  const r = (root ?? "").replace(/\/+$/, "");
  if (!r) return false;
  if (r === "" || r === "/" || /^\/(Users|home)$/.test(r)) return true;
  if (!on && r === home().replace(/\/+$/, "")) return true;
  return /^\/(Users|home)\/[^/]+$|^\/root$/.test(r);
}

// Files that hold secrets or private history. Untracked folders show as "name/", so a folder
// like ".ssh/" matches before its contents are listed.
const SECRET = /(^|\/)(\.ssh|\.gnupg|\.aws|\.azure|\.kube|\.docker|\.config\/gh|\.password-store)(\/|$)|(^|\/)(id_rsa|id_dsa|id_ecdsa|id_ed25519)(\.pub)?$|(^|\/)\.env(\.[\w.-]+)?$|(^|\/)(\.netrc|\.npmrc|\.pypirc|\.git-credentials|credentials(\.json)?|secrets?\.(json|ya?ml|toml)|service-account[\w-]*\.json)$|\.(pem|key|p12|pfx|keystore|jks|kdbx)$|(^|\/)\.(bash|zsh|python|node_repl|psql|mysql)_history$|(^|\/)\.zsh_sessions(\/|$)|(^|\/)Library\/(Keychains|Cookies)(\/|$)/i;
const ENV_EXAMPLE = /(^|\/)\.env\.(example|sample|template|dist)$/i;
/** Changed files that look private (keys, .env, credentials, shell history). */
export function riskyFiles(files = S.st?.files ?? []) {
  return files.map((f) => f.path).filter((p) => SECRET.test(p) && !ENV_EXAMPLE.test(p));
}

export function syncState() {
  const st = S.st;
  if (!st) return null;
  if (unsafeRoot()) return { id: "unsafe", title: "This is your whole home folder", body: `“${S.root}” has been made a git repository, so every file under it counts as a change, including SSH keys, shell history and app data. Agent Lens won't commit, push or publish here. If you ran “git init” here by mistake, delete its .git folder (nothing is lost but git's copy), and run it inside a project folder instead.` };
  if (st.detached) return { id: "detached", title: "Not on a branch", body: "A single commit is checked out, not a branch, so new commits wouldn't belong to any branch. Create a branch here (Branches), or switch to one." };
  if (!st.oid) return { id: "empty", title: "No commits yet", body: "Make the first commit below." };
  if (!S.remotes.length) return { id: "no-remote", title: "Not connected to a remote", body: "This repository has no remote yet, so nothing can be pushed. Publish it below." };
  if (!st.upstream) return { id: "unpublished", title: `Branch not on ${where()} yet`, body: `“${st.head}” exists only on this computer. Publish it to push it.` };
  if (st.gone) return { id: "gone", title: `This branch was deleted on ${where()}`, body: `“${st.head}” follows ${st.upstream}, which no longer exists there (branches are often deleted after a merge). Commits made since may not be on ${where()}. Publish the branch to push it again, or switch to another branch.` };
  if (st.ahead && st.behind) return { id: "diverged", title: `${st.ahead} to push, ${st.behind} to pull`, body: `Your branch and ${st.upstream} both have new commits. Pull first (with rebase), then push.` };
  if (st.ahead) return { id: "ahead", title: `${st.ahead} ${st.ahead === 1 ? "commit" : "commits"} not pushed`, body: `Committed here but not on ${st.upstream} yet.` };
  if (st.behind) return { id: "behind", title: `${st.behind} new ${st.behind === 1 ? "commit" : "commits"} to pull`, body: `${st.upstream} has commits you don't have yet.` };
  return { id: "synced", title: "Everything is pushed", body: `Your commits are on ${st.upstream}. Fetch now and then to see new commits from others.` };
}

/** Background poll: often while the Git panel shows, rarely otherwise (for the mode bar). */
export function pollSync(cx, visible, liteAge) {
  cx.timer.every(3000, (cx) => {
    if (window()?.visible === false) return;
    refreshSync(cx, liteAge(visible() ? 3000 : 15000));
    // Keep the remote fresh while you look at the panel (every 10 minutes, quietly).
    if (visible()) autoFetch(cx, liteAge(600000));
  });
}

/**
 * The background fetch, at most every `every` ms (and only in a repository fetched before). It
 * never makes the panel busy: buttons stay usable (an action waits for it to finish first). After
 * a failure (offline, an expired login) it waits `every`, then twice that, and so on (at most 4
 * hours), and says so once, quietly. git rewrites FETCH_HEAD even when a fetch fails, so the
 * attempt time is kept here rather than read from it.
 */
function autoFetch(cx, every) {
  const A = S.autoFetch;
  if (A.running || S.busy || !S.root || !S.st?.upstream || S.st.gone || S.fetchedAt == null) return;
  if (Date.now() - S.fetchedAt < every || Date.now() - A.at < Math.max(every, A.wait)) return;
  const R = { root: S.root, on: S.on };
  A.at = Date.now();
  A.running = actIn(R, ["fetch", "--all", "--prune"], 60000).catch((e) => ({ code: -1, stdout: "", stderr: String(e?.message ?? e) }));
  cx.spawn(async (cx) => {
    const r = await A.running;
    A.running = null;
    if (S.autoFetch !== A) return; // another repository is shown now
    if (r.code === 0) Object.assign(A, { fails: 0, wait: 0, error: null });
    else {
      A.fails++;
      A.wait = Math.min(4 * 3600000, every * 2 ** (A.fails - 1));
      const h = explain(r, "check the remote for new commits");
      A.error = h.body;
      const mins = Math.round(A.wait / 60000);
      if (A.fails === 1 && !S.msg) S.msg = { kind: "info", title: h.title, text: `${h.body} Agent Lens checks again by itself in ${mins} ${mins === 1 ? "minute" : "minutes"}.`, detail: h.detail, at: Date.now() };
    }
    S.at = 0;
    refreshSync(cx, 0);
    cx.notify();
  });
}

// ── History ──────────────────────────────────────────────────────────────────

const LOG_FORMAT = "%H%x1f%h%x1f%P%x1f%an%x1f%at%x1f%s%x1f%D%x1e";
const parseLog = (out) => out.split("\x1e").map((r) => r.trim()).filter(Boolean).map((r) => {
  const [sha, short, parents, author, at, subject, refs] = r.split("\x1f");
  return { sha, short, parents: (parents ?? "").split(" ").filter(Boolean), author, at: Number(at) * 1000, subject, refs: (refs ?? "").split(", ").filter(Boolean) };
});
const lines = (r) => new Set((r?.stdout ?? "").split("\n").filter(Boolean));

const logSig = (st, L) => `${st.oid}|${st.upstream}|${st.gone}|${st.ahead}|${st.behind}|${L.limit}|${L.scope}|${S.fetchedAt}`;

export function loadLog(cx, force = false) {
  const st = S.st, L = S.log;
  if (!S.root || !st?.oid) return;
  if (!force && (L.sig === logSig(st, L) || L.loading)) return;
  L.loading = true;
  // Only the newest load of this repository's history may write.
  const gen = ++L.gen, R = { root: S.root, on: S.on }, remotes = S.remotes.length > 0;
  const live = () => S.log === L && L.gen === gen;
  const upstream = st.upstream && !st.gone;
  cx.spawn(async (cx) => {
    try {
      if (!L.scope) {
        // First load: with many branches (hundreds of remote ones) every tip would be a lane of
        // its own, so the Graph opens on this branch and its upstream. The toggle shows them all.
        const c = await gitIn(R, ["for-each-ref", `--count=${MANY_REFS + 1}`, "--format=x", "refs/heads", "refs/remotes"]);
        if (!live()) return;
        L.auto = c.stdout.split("\n").filter(Boolean).length > MANY_REFS;
        L.scope = L.auto ? "branch" : "all";
      }
      const n = L.limit;
      const refs = L.scope === "all" ? ["HEAD", "--branches", ...(remotes ? ["--remotes"] : [])] : ["HEAD", ...(upstream ? ["@{upstream}"] : [])];
      const [log, mine, localOnly, incoming] = await Promise.all([
        gitIn(R, ["log", "--no-color", "--topo-order", `-n${n + 1}`, `--format=${LOG_FORMAT}`, ...refs]),
        // Not pushed: past the upstream, or (no upstream) on no remote branch at all.
        upstream ? gitIn(R, ["rev-list", "@{upstream}..HEAD"]) : gitIn(R, ["rev-list", "-n", "500", "HEAD", "--not", "--remotes"]),
        gitIn(R, ["rev-list", "-n", "1000", "HEAD", "--branches", "--not", "--remotes"]),
        upstream && st.behind ? gitIn(R, ["rev-list", "-n", "500", "HEAD..@{upstream}"]) : null,
      ]);
      if (!live()) return;
      const items = parseLog(log.stdout), shown = items.slice(0, n);
      // The lanes depend only on the commits and their parents: laid out again only when those
      // change (a new commit, a fetch, Load more), never on a redraw.
      const topo = shown.map((x) => `${x.sha}:${x.parents.join(",")}`).join(" ");
      if (topo !== L.topo) { L.rows = layoutGraph(shown); L.gw = graphWidth(L.rows); L.topo = topo; }
      L.more = items.length > n;
      L.items = shown;
      L.mine = lines(mine);
      L.localOnly = lines(localOnly);
      L.incoming = lines(incoming);
    } catch {}
    if (!live()) return;
    L.sig = logSig(st, L); // also after a failure: tried once per change, not on every redraw
    L.loading = false;
    cx.notify();
  });
}
export function moreLog(cx) {
  if (S.log.limit >= MAX_LOG) return;
  S.log.limit = Math.min(MAX_LOG, S.log.limit + LOG_STEP);
  loadLog(cx, true);
}
export function setLogScope(cx, scope) { if (S.log.scope !== scope) { S.log.scope = scope; S.log.auto = false; S.log.limit = LOG_STEP; loadLog(cx, true); } }

/** A commit's full message and files, loaded when it's opened. */
export function detailOf(cx, sha) {
  const have = S.details.get(sha);
  if (have) return have;
  const d = { loading: true, body: "", files: [], error: null };
  S.details.set(sha, d);
  if (S.details.size > 40) S.details.delete(S.details.keys().next().value);
  cx.spawn(async (cx) => {
    try {
      const r = await git(["show", "--no-color", "--no-ext-diff", "--no-textconv", "--numstat", "--format=%B%x1e", sha]);
      const k = r.stdout.indexOf("\x1e");
      d.body = r.stdout.slice(0, k).trim();
      d.files = r.stdout.slice(k + 1).split("\n").filter(Boolean).map((l) => {
        const [a, del, ...p] = l.split("\t");
        return { path: p.join("\t"), add: a === "-" ? null : +a, del: del === "-" ? null : +del };
      }).slice(0, 200);
    } catch (e) { d.error = String(e?.message ?? e); }
    d.loading = false;
    cx.notify();
  });
  return d;
}

// ── Branches ─────────────────────────────────────────────────────────────────

export function loadBranches(cx, force = false) {
  if (!S.root || !S.st) return;
  const B = S.branches;
  const sig = `${S.st.oid}|${S.st.head}|${S.st.upstream}|${S.st.ahead}|${S.st.behind}|${S.fetchedAt}`;
  if (!force && (B.sig === sig || B.loading)) return;
  B.loading = true;
  const R = { root: S.root, on: S.on };
  cx.spawn(async (cx) => {
    try {
      const r = await gitIn(R, ["for-each-ref", "--sort=-committerdate",
        "--format=%(HEAD)%1f%(refname)%1f%(refname:short)%1f%(upstream:short)%1f%(upstream:track,nobracket)%1f%(committerdate:unix)%1f%(subject)",
        "refs/heads", "refs/remotes"]);
      if (S.branches !== B) return; // another repository now
      const local = [], remote = [];
      for (const l of r.stdout.split("\n").filter(Boolean)) {
        const [head, ref, name, upstream, track, at, subject] = l.split("\x1f");
        const b = { name, upstream: upstream || null, at: Number(at) * 1000, subject, current: head === "*" };
        b.ahead = +(/ahead (\d+)/.exec(track)?.[1] ?? 0);
        b.behind = +(/behind (\d+)/.exec(track)?.[1] ?? 0);
        b.gone = track === "gone";
        if (ref.startsWith("refs/heads/")) local.push(b);
        else if (!ref.endsWith("/HEAD")) remote.push(b);
      }
      const tracked = new Set(local.map((b) => b.upstream).filter(Boolean));
      const only = remote.filter((b) => !tracked.has(b.name));
      B.local = local;
      B.remote = only.slice(0, 100); // the newest; the panel says how many there are
      B.remoteTotal = only.length;
    } catch {}
    if (S.branches !== B) return;
    B.sig = sig;
    B.loading = false;
    cx.notify();
  });
}

// ── GitHub (pull request and checks through the GitHub CLI, when installed) ───

export function loadPr(cx, force = false) {
  if (!S.gh || !S.st?.head || S.st.detached || S.on) return; // gh runs here, for local repositories
  const key = `${S.root}|${S.st.head}`;
  if (!force && S.pr.key === key && (S.pr.loading || Date.now() - S.pr.at < 60000)) return;
  S.pr = { ...S.pr, key, loading: true };
  cx.spawn(async (cx) => {
    try {
      await findGh();
      if (!S.ghCli) { S.pr = { ...S.pr, loading: false, at: Date.now() }; cx.notify(); return; }
      const r = await exec(S.ghPath, ["pr", "view", "--json", "number,title,state,url,isDraft,reviewDecision,statusCheckRollup,mergeStateStatus"], { cwd: S.root, timeout: 20000 });
      if (S.pr.key !== key) return;
      if (r.code === 0) {
        const d = JSON.parse(r.stdout);
        const checks = (d.statusCheckRollup ?? []).map((x) => x.conclusion || x.state || x.status || "");
        const ok = checks.filter((x) => /^(SUCCESS|NEUTRAL|SKIPPED)$/.test(x)).length;
        const bad = checks.filter((x) => /^(FAILURE|ERROR|TIMED_OUT|CANCELLED|ACTION_REQUIRED|STARTUP_FAILURE)$/.test(x)).length;
        S.pr = { key, at: Date.now(), loading: false, none: false, error: null, data: { ...d, checks: { total: checks.length, ok, bad, pending: checks.length - ok - bad } } };
      } else if (/no pull requests found/i.test(r.stderr)) S.pr = { key, at: Date.now(), loading: false, none: true, data: null, error: null };
      else S.pr = { key, at: Date.now(), loading: false, none: false, data: null, error: /auth|login/i.test(r.stderr) ? "Sign in to the GitHub CLI to see this branch's pull request: run gh auth login in a terminal." : asText(humanizeError(r, "load the pull request")) };
    } catch (e) { S.pr = { key, at: Date.now(), loading: false, none: false, data: null, error: asText(humanizeError(e, "load the pull request")) }; }
    cx.notify();
  });
}

/** Finds the GitHub CLI once: on PATH, else Homebrew's usual folders. */
/** Stashes (the Stashes section), read when it's open and something changed. */
export function loadStashes(cx, force = false) {
  const T = S.stashes;
  const sig = `${S.root}|${S.st?.oid}|${S.st?.files.length}`;
  if (!S.root || T.loading || (!force && T.sig === sig)) return;
  T.loading = true;
  cx.spawn(async (cx) => {
    let items = [];
    try { items = await stashList(); } catch {}
    if (S.stashes !== T) return; // another repository now
    T.items = items;
    T.sig = sig; T.loading = false;
    cx.notify();
  });
}
async function stashList() {
  const r = await git(["stash", "list", "--format=%gd%x1f%s%x1f%ct"]);
  return r.stdout.split("\n").filter(Boolean).map((l) => {
    const [ref, msg, t] = l.split("\x1f");
    return { ref, msg: (msg ?? "").replace(/^(WIP on|On) [^:]+: /, ""), at: Number(t) * 1000 };
  });
}

/** Open pull requests of this repository (GitHub section), at most once a minute. */
export function loadPrs(cx, force = false) {
  const P = S.prs;
  if (!S.root || !S.gh || S.on || P.loading || (!force && Date.now() - P.at < 60000)) return;
  P.loading = true;
  cx.spawn(async (cx) => {
    let items = [], error = null;
    try { items = await prList(); } catch (e) { error = String(e?.message ?? e); }
    if (S.prs !== P) return; // another repository now
    P.items = items; P.error = error;
    P.at = Date.now(); P.loading = false;
    cx.notify();
  });
}
async function prList() {
  await findGh();
  if (!S.ghCli) throw new Error("Install the GitHub CLI (gh) to list pull requests here.");
  const r = await exec(S.ghPath, ["pr", "list", "--limit", "50", "--json", "number,title,headRefName,author,isDraft,updatedAt,url"], { cwd: S.root, timeout: 30000 });
  if (r.code !== 0) throw new Error(/auth|login/i.test(r.stderr) ? "Sign in to the GitHub CLI to see pull requests: run gh auth login in a terminal." : asText(humanizeError(r, "list the pull requests")));
  return JSON.parse(r.stdout || "[]");
}

/**
 * Items for the panel's quick pick (VS Code's "Select a branch…" lists). Each item:
 * { label, detail?, value, icon? }. Read on demand, never polled.
 */
export async function listOf(kind) {
  switch (kind) {
    case "branches":
    case "local":
    case "remote-branches": {
      const refs = kind === "local" ? ["refs/heads"] : kind === "remote-branches" ? ["refs/remotes"] : ["refs/heads", "refs/remotes"];
      const r = await git(["for-each-ref", "--sort=-committerdate", "--format=%(refname)%1f%(refname:short)%1f%(subject)", ...refs]);
      return r.stdout.split("\n").filter(Boolean).map((l) => l.split("\x1f"))
        .filter(([full]) => !/\/HEAD$/.test(full))
        .filter(([, short]) => short !== S.st?.head || kind === "remote-branches")
        .map(([full, short, subj]) => ({ label: short, detail: subj, value: short, icon: full.startsWith("refs/remotes/") ? "cloud" : "git-branch" }));
    }
    case "remotes":
      return (await remotesOf(S)).map((x) => ({ label: x.name, detail: x.url, value: x.name, icon: "cloud" }));
    case "tags": {
      const r = await git(["tag", "--sort=-creatordate"]);
      return r.stdout.split("\n").filter(Boolean).map((t) => ({ label: t, value: t, icon: "tag" }));
    }
    case "stashes":
      return (await stashList()).map((x) => ({ label: x.ref, detail: x.msg, value: x.ref, icon: "archive" }));
    case "prs":
      return (await prList()).map((p) => ({ label: `#${p.number} ${p.title}`, detail: `${p.headRefName} · ${p.author?.login ?? ""}${p.isDraft ? " · draft" : ""}`, value: String(p.number), icon: "git-pull-request" }));
    case "ghrepos": {
      // Your repositories, newest first (GitHub CLI). Others' public ones: type owner/name.
      await findGh();
      if (!S.ghCli) return [];
      const r = await exec(S.ghPath, ["repo", "list", "--limit", "200", "--json", "nameWithOwner,description,isPrivate,updatedAt"], { timeout: 30000 });
      if (r.code !== 0) return [];
      return JSON.parse(r.stdout || "[]").map((x) => ({ label: x.nameWithOwner, detail: `${x.isPrivate ? "Private" : "Public"}${x.description ? ` · ${x.description}` : ""}`, value: x.nameWithOwner, icon: "github" }));
    }
    default: return [];
  }
}

/** The GitHub CLI is installed and signed in (Clone from GitHub lists your repositories). */
export async function ghReady() {
  await findGh();
  if (!S.ghCli) return false;
  const r = await exec(S.ghPath, ["auth", "status", "--hostname", "github.com"], { timeout: 15000 });
  return r.code === 0;
}

async function findGh() {
  if (S.ghCli !== null) return;
  try {
    const r = await exec("sh", ["-c", 'command -v gh || for p in /opt/homebrew/bin/gh /usr/local/bin/gh /home/linuxbrew/.linuxbrew/bin/gh; do [ -x "$p" ] && { echo "$p"; break; }; done; exit 0'], { timeout: 5000 });
    const p = r.stdout.trim().split("\n")[0];
    S.ghCli = Boolean(p); if (p) S.ghPath = p;
  } catch { S.ghCli = false; }
}

/** Whether the GitHub CLI is signed in here (for one-click publishing). Local repositories only. */
export function checkGhAuth(cx, force = false) {
  const A = S.ghAuth;
  if (S.on || A.loading || (!force && Date.now() - A.at < 60000)) return;
  A.loading = true;
  cx.spawn(async (cx) => {
    try {
      await findGh();
      A.ok = S.ghCli ? (await exec(S.ghPath, ["auth", "status", "--hostname", "github.com"], { timeout: 15000 })).code === 0 : false;
    } catch { A.ok = false; }
    A.at = Date.now(); A.loading = false;
    cx.notify();
  });
}

/** A repository name GitHub accepts, from a folder name. */
export const repoNameFor = (root) => ((root ?? "").split("/").pop() || "my-project").replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^[-.]+|[-.]+$/g, "").slice(0, 100) || "my-project";
const REPO_NAME = /^[A-Za-z0-9._-]{1,100}$/;
// A remote to connect: https or ssh, plain characters only (it's passed to git as one argument).
const REMOTE_URL = /^(https:\/\/[A-Za-z0-9.-]+(:\d+)?\/[A-Za-z0-9_.~\/-]+|git@[A-Za-z0-9.-]+:[A-Za-z0-9_.~\/-]+|ssh:\/\/git@[A-Za-z0-9.-]+(:\d+)?\/[A-Za-z0-9_.~\/-]+)$/;
export const validRemoteUrl = (u) => REMOTE_URL.test((u ?? "").trim());

/** GitHub web pages for this repository. Only built from a validated owner/repo. */
export function ghUrl(kind, arg) {
  if (!S.gh) return null;
  const base = `https://github.com/${S.gh.owner}/${S.gh.repo}`;
  const ref = (b) => b.split("/").map(encodeURIComponent).join("/");
  switch (kind) {
    case "repo": return base;
    case "branch": return `${base}/tree/${ref(arg)}`;
    case "commits": return `${base}/commits/${ref(arg)}`;
    case "commit": return /^[0-9a-f]{7,40}$/.test(arg) ? `${base}/commit/${arg}` : null;
    case "compare": return `${base}/compare/${ref(arg)}?expand=1`;
    case "pulls": return `${base}/pulls`;
    case "issues": return `${base}/issues`;
    case "actions": return `${base}/actions`;
    default: return null;
  }
}

export function openUrl(url) {
  if (!url || !/^https:\/\/github\.com\/[A-Za-z0-9_.~\/?=&%-]*$/.test(url)) return;
  exec(window()?.platform === "macos" ? "open" : "xdg-open", [url], { timeout: 10000 }).catch(() => {});
}

// ── Actions ──────────────────────────────────────────────────────────────────

/** Git's error in words (humanize.js): { title, body, detail }. `action` reads after "Couldn't"
 *  ("push to the remote"); "the remote" becomes "GitHub" when it is GitHub. */
function explain(r, action, gh = Boolean(S.gh)) {
  return humanizeGit(r, action.replace("the remote", where(gh)), { remote: where(gh) });
}

const ok = (text) => ({ kind: "ok", text, at: Date.now() });
/** A failure for the message area: a plain sentence (something Agent Lens refused), or
 *  { title, body, detail } (what git said, in words). `text` is always the sentence to read;
 *  `title` and `detail` come along when there are any. */
const fail = (x, retry) => (typeof x === "string"
  ? { kind: "error", text: x, at: Date.now(), retry }
  : { kind: "error", title: x.title, text: x.body, detail: x.detail ?? null, at: Date.now(), retry });

/** Pushes `head` of repository `R` as a new branch on `remote` (no upstream, or it was deleted). */
async function publishBranch(R, remote, head) {
  if (!remote) return fail("There's no remote to push to. Add one (or publish to GitHub) first.");
  const p = await actIn(R, ["push", "-u", remote, head]);
  return p.code === 0 ? ok(`Published “${head}” to ${remote}.`) : fail(explain(p, "publish the branch"), "push");
}

/** A `pull --rebase` failed. Called only when nothing was in progress before it, so a rebase in
 *  progress now is the one it started: that one is aborted (everything back as it was). Any other
 *  failure (offline, a login) is explained as is; a rebase you started yourself is never touched. */
async function failedRebasePull(R, r) {
  if ((await repoInfo(R)).op !== "rebase") return fail(explain(r, "pull with rebase"));
  await actIn(R, ["rebase", "--abort"], 30000);
  return fail({ title: "Your commits conflict with the remote's", body: "Nothing was changed. To combine them, ask your agent (or use a terminal) to pull with rebase and resolve the conflicts.", detail: explain(r, "pull with rebase").detail });
}
/** A merge, rebase, cherry-pick or revert is half done: pulls wait for it. */
async function busyOp(R) {
  const op = (await repoInfo(R)).op;
  return op ? fail({ title: `A ${op} is still in progress`, body: "Finish it with Continue, or undo it with Abort (above), then try again.", detail: null }) : null;
}

/** VS Code's Sync Changes: pull (rebasing your commits on top if both sides moved), then push.
 *  A branch with no upstream (or a deleted one) is published instead. Returns the message to show. */
async function syncNow(R, remote) {
  const st = await readStatusIn(R);
  if (!st.head || st.detached) return fail("You're not on a branch, so there's nothing to sync. Switch to a branch first.");
  if (!st.upstream || st.gone) return publishBranch(R, remote, st.head);
  const waiting = await busyOp(R);
  if (waiting) return waiting;
  const f = await actIn(R, ["fetch", "--prune"], 60000);
  if (f.code !== 0) return fail(explain(f, "fetch from the remote"), "fetch");
  const now = await readStatusIn(R);
  if (now.gone) return publishBranch(R, remote, now.head); // the fetch just pruned it
  let pulled = 0;
  if (now.behind) {
    const r = await actIn(R, ["pull", ...(now.ahead ? ["--rebase", "--autostash"] : ["--ff-only"])]);
    if (r.code !== 0) return now.ahead ? failedRebasePull(R, r) : fail(explain(r, "pull the new commits"), "pull");
    pulled = now.behind;
  }
  let pushed = 0;
  if (now.ahead) {
    const p = await actIn(R, ["push"]);
    if (p.code !== 0) return fail(pulled ? after(`Pulled ${pulled} ${pulled === 1 ? "commit" : "commits"}`, explain(p, "push to the remote")) : explain(p, "push to the remote"), "push");
    pushed = now.ahead;
  }
  const n = (k, w) => `${k} ${k === 1 ? "commit" : "commits"} ${w}`;
  return ok(pulled || pushed ? `Synced: ${[pulled && n(pulled, "pulled"), pushed && n(pushed, "pushed")].filter(Boolean).join(", ")}.` : "Already in sync.");
}

/** Runs one action (a click). `opts`: { message, branch, quiet }. */
// Actions that work without a repository (they make one).
const NO_REPO = new Set(["init", "clone"]);
const refOk = (r) => typeof r === "string" && r.length > 0 && r.length < 256 && !r.startsWith("-") && !/[\s\0]/.test(r);
const shaOk = (h) => typeof h === "string" && /^[0-9a-f]{7,40}$/.test(h);
const plural = (n, w) => `${n} ${n === 1 ? w : `${w}s`}`;
/** owner/name typed or picked: GitHub. */
const SLUG = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

/** What each action does, as it reads after "Couldn't", for a failure nothing else explained. */
const DOING = {
  fetch: "fetch from the remote", "fetch-from": "fetch from the remote", pull: "pull the new commits", "pull-from": "pull the new commits",
  rebase: "pull with rebase", push: "push to the remote", "push-to": "push to the remote", "push-force": "force-push", sync: "sync with the remote",
  commit: "commit", "commit-push": "commit and push", "commit-sync": "commit and sync", "commit-amend": "amend the last commit", undo: "undo the last commit",
  stage: "stage the files", unstage: "unstage the files", discard: "discard the changes", publish: "publish to GitHub", connect: "connect the remote",
  switch: "switch branches", track: "check out the branch", create: "create the branch", "create-from": "create the branch", rename: "rename the branch",
  delete: "delete the branch", "delete-force": "delete the branch", "delete-remote": "delete the branch on the remote", init: "create the repository",
  clone: "clone the repository", merge: "merge", "rebase-onto": "rebase", abort: "abort", continue: "continue", resolve: "resolve the conflict",
  stash: "stash your changes", "stash-apply": "apply the stash", "stash-pop": "apply the stash", "stash-drop": "drop the stash", "stash-clear": "drop the stashes",
  "remote-add": "add the remote", "remote-remove": "remove the remote", tag: "create the tag", "tag-delete": "delete the tag",
  "tag-delete-remote": "delete the tag on the remote", "push-tags": "push the tags", "checkout-commit": "check out the commit",
  "cherry-pick": "cherry-pick the commit", revert: "revert the commit", "pr-checkout": "check out the pull request",
};

// Actions that change files or the index only: no branch, commit or remote moves, so history,
// branches, stashes and pull requests needn't be read again.
const FILES_ONLY = new Set(["stage", "unstage", "discard", "resolve"]);

/** Runs one action (a click). `opts` depend on the action (message, branch, files, ref…);
 *  `opts.done({ msg, committed }, cx)` is called when it has finished. */
export function act(cx, what, opts = {}) {
  if (S.busy || (!S.root && !NO_REPO.has(what))) return;
  S.busy = what;
  if (!opts.quiet) S.msg = null;
  cx.notify();
  // Everything this action needs, fixed now: if you move to another tab or repository while it
  // runs, its later steps still happen here (see gitIn).
  const R = { root: S.root, on: S.on }, cwd0 = S.cwd, st = S.st, gh = Boolean(S.gh), auto = S.autoFetch;
  const remote = S.remotes.find((x) => x.name === "origin")?.name ?? S.remotes[0]?.name ?? null;
  const remoteNames = S.remotes.map((x) => x.name);
  cx.spawn(async (cx) => {
    const git = (args, o) => gitIn(R, args, o);
    const gitAct = (args, timeout) => actIn(R, args, timeout);
    const readStatus = (untracked) => readStatusIn(R, untracked);
    // A background fetch still running here finishes first (two fetches would trip on git's locks).
    if (auto.running) await auto.running;
    let msg = null, committed = false;
    try {
      switch (what) {
        case "fetch": {
          const r = await gitAct(["fetch", "--all", "--prune"], 60000);
          msg = r.code === 0 ? ok(`Fetched. You're seeing the latest from ${where(gh)}.`) : fail(explain(r, "fetch from the remote"), "fetch");
          if (r.code === 0) Object.assign(auto, { fails: 0, wait: 0, error: null });
          break;
        }
        case "pull": {
          const r = await gitAct(["pull", "--ff-only"]);
          msg = r.code === 0 ? ok(/Already up to date/.test(r.stdout) ? "Already up to date." : "Pulled the new commits.") : fail(explain(r, "pull the new commits"), /fast-forward|diverg/i.test(r.stderr) ? "rebase" : "pull");
          break;
        }
        case "rebase": {
          // Never over a merge or rebase already in progress (a stale "Pull with rebase" button
          // must not abort yours); uncommitted changes are put aside and back (--autostash).
          const waiting = await busyOp(R);
          if (waiting) { msg = waiting; break; }
          const r = await gitAct(["pull", "--rebase", "--autostash"]);
          msg = r.code === 0 ? ok("Pulled and replayed your commits on top. Push when ready.") : await failedRebasePull(R, r);
          break;
        }
        case "push": {
          if (unsafeRoot(R.root, R.on)) { msg = fail("This repository is your whole home folder. Agent Lens won't push it."); break; }
          if (!st?.head || st.detached || (!st.upstream && !remote)) { msg = fail("There's no branch or remote to push to."); break; }
          // No upstream, or it was deleted on the remote: publish the branch (again).
          if (!st.upstream || st.gone) { msg = await publishBranch(R, remote, st.head); break; }
          const r = await gitAct(["push"]);
          msg = r.code === 0 ? ok(`Pushed. ${Where(gh)} has your commits.`) : fail(explain(r, "push to the remote"), "push");
          break;
        }
        case "commit":
        case "commit-push":
        case "commit-sync": {
          const message = (opts.message ?? "").trim();
          if (!message) { msg = fail("Write a commit message first."); break; }
          if (unsafeRoot(R.root, R.on)) { msg = fail("This repository is your whole home folder. Agent Lens won't commit here."); break; }
          // Read the change list fresh (it may have grown since the last poll) and stop before
          // `git add -A` if anything private would go in. Every file, including those inside new
          // folders (a plain status shows a new folder as one "name/" line).
          const now = await readStatus("all");
          // Like VS Code: with something staged, commit just that; with nothing staged, commit
          // every change (stage all first).
          // `only`: "staged" (VS Code's Commit Staged) or "all" (Commit All); otherwise smart commit.
          const staged = now.files.filter(isStaged);
          if (opts.only === "staged" && !staged.length) { msg = fail("Nothing is staged. Stage files with + first, or use Commit All."); break; }
          const useAll = opts.only === "all" || !staged.length;
          const going = useAll ? now.files : staged;
          if (!going.length) { msg = fail("Nothing to commit."); break; }
          if (going.some(isConflict)) { msg = fail("Some files still have conflicts. Fix them under Merge Changes and stage them first."); break; }
          const risky = riskyFiles(going);
          if (risky.length) { msg = fail({ title: "Not committed: some files look private", body: `${risky.slice(0, 4).join(", ")}${risky.length > 4 ? ` and ${risky.length - 4} more` : ""} look like keys, passwords or shell history. Add them to .gitignore, or commit in a terminal if you're sure.`, detail: null }); break; }
          if (going.length > 2000) { msg = fail({ title: "Not committed: too many files", body: `${going.length} files changed, far more than a project usually has. Check you're in the right folder and that build output is in .gitignore.`, detail: null }); break; }
          if (useAll) {
            const add = await gitAct(["add", "-A"], 180000);
            if (add.code !== 0) { msg = fail(explain(add, "stage the files")); break; }
          }
          const c = await gitAct(["commit", "-m", message], 60000);
          if (c.code !== 0) { msg = fail(explain(c, "commit")); break; }
          committed = true;
          const what1 = !useAll ? `Committed ${staged.length} staged ${staged.length === 1 ? "file" : "files"}` : "Committed";
          if (what === "commit") { msg = ok(`${what1}. It's on this computer only until you push.`); break; }
          if (what === "commit-sync") { const m = await syncNow(R, remote); msg = m.kind === "ok" ? ok(`${what1}. ${m.text}`) : fail(after(what1, { title: m.title ?? "Couldn't sync", body: m.text, detail: m.detail }), m.retry); break; }
          const fresh = await readStatus();
          const p = fresh.detached ? null : fresh.upstream && !fresh.gone ? await gitAct(["push"]) : remote ? await gitAct(["push", "-u", remote, fresh.head]) : null;
          if (!p) msg = fail({ title: `${what1}, but couldn't push`, body: "There's no branch or remote to push to yet.", detail: null });
          else msg = p.code === 0 ? ok(`${what1} and pushed.`) : fail(after(what1, explain(p, "push to the remote")), "push");
          break;
        }
        case "sync": {
          msg = await syncNow(R, remote);
          break;
        }
        case "stage": {
          // `files`: [{ xy, path }], or `all` for every change. Never stages what looks private,
          // also inside a new folder (checked file by file, as `git add` would take them).
          if (unsafeRoot(R.root, R.on)) { msg = fail("This repository is your whole home folder. Agent Lens won't stage files here."); break; }
          const files = opts.all ? (await readStatus("all")).files.filter(isUnstaged) : await expandFolders(R, opts.files ?? []);
          const risky = riskyFiles(files);
          if (risky.length) { msg = fail({ title: "Not staged: some files look private", body: `${risky.slice(0, 4).join(", ")}${risky.length > 4 ? ` and ${risky.length - 4} more` : ""} look like keys, passwords or shell history. Add them to .gitignore.`, detail: null }); break; }
          if (!files.length) break;
          const r = await gitAct(["--literal-pathspecs", "add", "-A", "--", ...(opts.all ? ["."] : (opts.files ?? []).map((f) => f.path))], 180000);
          if (r.code !== 0) msg = fail(explain(r, "stage the files"));
          break;
        }
        case "unstage": {
          const paths = opts.all ? ["."] : (opts.files ?? []).map((f) => f.path);
          if (!paths.length) break;
          // No commit yet: there's no HEAD to restore from, so take them out of the index instead.
          const r = st?.oid ? await gitAct(["--literal-pathspecs", "restore", "--staged", "--", ...paths], 60000)
            : await gitAct(["--literal-pathspecs", "rm", "--cached", "-r", "-q", "--", ...paths], 60000);
          if (r.code !== 0) msg = fail(explain(r, "unstage the files"));
          break;
        }
        case "discard": {
          // Puts files back as they were at the last stage/commit; new (untracked) files are deleted.
          // The panel asks first. Conflicted files are left alone.
          if (unsafeRoot(R.root, R.on)) { msg = fail("This repository is your whole home folder. Agent Lens won't discard anything here."); break; }
          const files = (opts.all ? (await readStatus("normal")).files.filter(isUnstaged) : opts.files ?? []).filter((f) => f.xy !== "UU");
          const tracked = files.filter((f) => f.xy !== "??").map((f) => f.path), untracked = files.filter((f) => f.xy === "??").map((f) => f.path);
          if (tracked.length) {
            const r = await gitAct(["--literal-pathspecs", "restore", "--worktree", "--", ...tracked], 60000);
            if (r.code !== 0) { msg = fail(explain(r, "discard the changes")); break; }
          }
          if (untracked.length) {
            const r = await gitAct(["--literal-pathspecs", "clean", "-f", "-d", "-q", "--", ...untracked], 60000);
            if (r.code !== 0) { msg = fail(explain(r, "delete the new files")); break; }
          }
          if (files.length) msg = ok(`Discarded changes in ${files.length} ${files.length === 1 ? "file" : "files"}.`);
          break;
        }
        case "publish": {
          // One click: create the GitHub repository from this folder and push (GitHub CLI, here).
          const name = (opts.name ?? "").trim();
          if (unsafeRoot(R.root, R.on)) { msg = fail("This repository is your whole home folder. Agent Lens won't publish it."); break; }
          if (!REPO_NAME.test(name)) { msg = fail(`“${name}” isn't a valid repository name: letters, numbers, - _ . only.`); break; }
          if (!st?.oid) { msg = fail("Make a first commit, then publish."); break; }
          const vis = opts.visibility === "private" ? "--private" : "--public";
          const r = await exec(S.ghPath, ["repo", "create", name, vis, "--source", ".", "--remote", "origin", "--push"], { cwd: R.root, timeout: 180000 });
          msg = r.code === 0 ? ok(`Published to GitHub as ${opts.visibility === "private" ? "a private" : "a public"} repository “${name}”.`)
            : fail(/already exists/i.test(r.stderr) ? `You already have a repository named “${name}” on GitHub. Pick another name, or connect to it with its URL below.` : explain(r, "publish to GitHub"));
          break;
        }
        case "connect": {
          // The web way: you made an empty repository on github.com; connect it and push.
          const url = (opts.url ?? "").trim();
          if (unsafeRoot(R.root, R.on)) { msg = fail("This repository is your whole home folder. Agent Lens won't connect it to GitHub."); break; }
          if (!validRemoteUrl(url)) { msg = fail("That doesn't look like a repository URL. Copy it from GitHub's green Code button (https://github.com/you/name.git)."); break; }
          if (!st?.oid || st.detached) { msg = fail("Make a first commit on a branch, then connect."); break; }
          const add = await gitAct(["remote", "add", "origin", url], 10000);
          if (add.code !== 0) { msg = fail(explain(add, "connect the remote")); break; }
          const p = await gitAct(["push", "-u", "origin", st.head]);
          msg = p.code === 0 ? ok(`Connected and pushed “${st.head}”.`) : fail(after("Connected the remote", explain(p, "push to the remote")), "push");
          break;
        }
        case "switch": {
          const r = await gitAct(["switch", opts.branch], 60000);
          msg = r.code === 0 ? ok(`Switched to “${opts.branch}”.`) : fail(explain(r, "switch branches"));
          break;
        }
        case "track": {
          // origin/feature: a local "feature" may already exist. If it tracks this remote branch,
          // switch to it; if not, say so (git would refuse to make a second "feature").
          const b = opts.branch ?? "";
          if (!refOk(b)) break;
          const rem = remoteNames.filter((n) => b.startsWith(`${n}/`)).sort((x, y) => y.length - x.length)[0];
          const local = rem ? b.slice(rem.length + 1) : null;
          if (local) {
            const have = await git(["for-each-ref", "--format=%(refname)%1f%(upstream:short)", `refs/heads/${local}`]);
            const line = have.stdout.split("\n").find((l) => l.split("\x1f")[0] === `refs/heads/${local}`);
            if (line) {
              const up = line.split("\x1f")[1] ?? "";
              if (up === b) {
                const r = await gitAct(["switch", local], 60000);
                msg = r.code === 0 ? ok(`Switched to “${local}” (it tracks ${b}).`) : fail(explain(r, "switch branches"));
              } else msg = fail(`A local branch “${local}” already exists${up ? ` (it tracks ${up})` : ""}, so ${b} wasn't checked out again. Switch to “${local}” in Branches, or rename it first.`);
              break;
            }
          }
          const r = await gitAct(["switch", "--track", b], 60000);
          msg = r.code === 0 ? ok(`Checked out “${b}”.`) : fail(explain(r, "check out the branch"));
          break;
        }
        case "create": {
          const name = (opts.branch ?? "").trim();
          const v = await git(["check-ref-format", "--branch", name]);
          if (!name || v.code !== 0 || name.startsWith("-")) { msg = fail(`“${name}” can't be used as a branch name. Avoid spaces, “..” and the characters ~ ^ : ? * [ \\.`); break; }
          const r = await gitAct(["switch", "-c", name], 60000);
          msg = r.code === 0 ? ok(`Created and switched to “${name}”. Publish it to put it on ${where(gh)}.`) : fail(explain(r, "create the branch"));
          break;
        }
        case "delete": {
          // -d refuses a branch whose commits aren't merged anywhere: nothing is lost.
          const r = await gitAct(["branch", "-d", opts.branch], 30000);
          msg = r.code === 0 ? ok(`Deleted “${opts.branch}”.`) : /not fully merged/i.test(r.stderr)
            ? { ...fail(`“${opts.branch}” has commits that aren't merged anywhere, so it was kept.`), action: { label: "Force delete", what: "delete-force", opts: { branch: opts.branch } } }
            : fail(explain(r, "delete the branch"));
          break;
        }
        // ── Repository ──────────────────────────────────────────────────────────
        case "init": {
          const dir = (cwd0 ?? "").replace(/\/+$/, "");
          if (!dir) { msg = fail("Open a tab in a project folder first."); break; }
          if (homeLike(dir)) { msg = fail("This is your home folder (or the disk's root). Initialize a repository inside a project folder instead."); break; }
          // Never a repository inside another one (a stale "no repository" view, a click in a subfolder).
          const inside = await exec("git", [...READ, "rev-parse", "--show-toplevel"], { cwd: dir, on: R.on, timeout: 10000 });
          if (inside.code === 0) { msg = fail(`This folder is already inside the git repository at ${inside.stdout.trim()}.`); if (S.cwd === cwd0 && S.on === R.on) S.root = null; break; }
          const r = await exec("git", ["init"], { cwd: dir, on: R.on, timeout: 30000 });
          msg = r.code === 0 ? ok("Initialized an empty git repository. Write a message and Commit to make the first commit.") : fail(explain(r, "create the repository"));
          if (S.cwd === cwd0 && S.on === R.on) S.root = null; // look for the new repository again
          break;
        }
        case "clone": {
          // VS Code's Clone Repository: a URL or owner/name, into a folder you pick.
          const src = (opts.url ?? "").trim().replace(/\/+$/, "");
          const slug = SLUG.test(src) ? src : null;
          const gh = !slug && githubOf(src);
          const url = slug ? `https://github.com/${slug}.git` : src;
          if (!slug && !validRemoteUrl(url)) { msg = fail("That isn't a repository URL. Use https://github.com/owner/name, git@github.com:owner/name.git or owner/name."); break; }
          const parent = (opts.parent ?? "").replace(/\/+$/, "") || "/";
          if (!parent.startsWith("/") || /[\n\0]/.test(parent)) { msg = fail("Pick the folder to clone into."); break; }
          const name = (url.split(/[/:]/).pop() || "").replace(/\.git$/, "");
          if (!REPO_NAME.test(name)) { msg = fail(`Couldn't tell the repository's name from “${src}”.`); break; }
          const dest = `${parent === "/" ? "" : parent}/${name}`;
          const there = await exec("sh", ["-c", '[ -e "$1" ] && echo yes || echo no', "sh", dest], { on: R.on, timeout: 5000 });
          if (there.stdout.trim() === "yes") { msg = fail(`“${dest}” already exists. Pick another folder, or open that one.`); break; }
          await findGh();
          const ghSlug = slug ?? (gh ? `${gh.owner}/${gh.repo}` : null);
          // The GitHub CLI clones private repositories with your login; plain git otherwise.
          const r = ghSlug && !R.on && S.ghCli
            ? await exec(S.ghPath, ["repo", "clone", ghSlug, dest], { cwd: parent, timeout: 900000 })
            : await exec("sh", ["-c", 'GIT_TERMINAL_PROMPT=0 GCM_INTERACTIVE=never exec git clone -- "$1" "$2"', "sh", url, dest], { cwd: parent, on: R.on, timeout: 900000 });
          msg = r.code === 0 ? { ...ok(`Cloned ${ghSlug ?? name} into ${dest}.`), open: { path: dest, name } } : fail(explain(r, "clone the repository"));
          break;
        }
        // ── Commit ──────────────────────────────────────────────────────────────
        case "commit-amend": {
          if (!st?.oid) { msg = fail("There's no commit to amend yet."); break; }
          if (unsafeRoot(R.root, R.on)) { msg = fail("This repository is your whole home folder. Agent Lens won't commit here."); break; }
          // On any remote branch (not only this one's upstream): amending would need a force-push.
          if (await headOnRemote(R)) { msg = fail(`The last commit is already on ${where(gh)}. Amending it would rewrite pushed history, so make a new commit instead.`); break; }
          const now = await readStatus("all");
          const going = opts.only === "all" ? now.files : now.files.filter(isStaged);
          const risky = riskyFiles(going);
          if (risky.length) { msg = fail({ title: "Not amended: some files look private", body: `${risky.slice(0, 4).join(", ")}${risky.length > 4 ? ` and ${risky.length - 4} more` : ""} look like keys, passwords or shell history. Add them to .gitignore.`, detail: null }); break; }
          if (going.some(isConflict)) { msg = fail("Some files still have conflicts. Fix them first."); break; }
          if (opts.only === "all" && going.length) {
            const add = await gitAct(["add", "-A"], 180000);
            if (add.code !== 0) { msg = fail(explain(add, "stage the files")); break; }
          }
          const message = (opts.message ?? "").trim();
          const r = await gitAct(["commit", "--amend", ...(message ? ["-m", message] : ["--no-edit"])], 60000);
          if (r.code === 0) committed = true;
          msg = r.code === 0 ? ok(`Amended the last commit${going.length ? ` with ${plural(going.length, "file")}` : ""}${message ? " and its message" : ""}.`) : fail(explain(r, "amend the last commit"));
          break;
        }
        case "undo": {
          // VS Code's Undo Last Commit: the commit goes, its changes come back staged.
          if (!st?.oid) { msg = fail("There's no commit to undo."); break; }
          if (await headOnRemote(R)) { msg = fail(`The last commit is already on ${where(gh)}. Undoing it here would make your branch differ from it. Revert it from the Graph instead.`); break; }
          const parent = await git(["rev-parse", "--verify", "-q", "HEAD~1"]);
          const r = parent.code === 0 ? await gitAct(["reset", "--soft", "HEAD~1"], 30000) : await gitAct(["update-ref", "-d", "HEAD"], 30000);
          msg = r.code === 0 ? ok("Undid the last commit. Its changes are staged again.") : fail(explain(r, "undo the last commit"));
          break;
        }
        // ── Merge, rebase, conflicts ────────────────────────────────────────────
        case "merge":
        case "rebase-onto": {
          if (!refOk(opts.branch)) { msg = fail("Pick a branch."); break; }
          if (!st?.head || st.detached) { msg = fail("Switch to a branch first."); break; }
          const r = what === "merge" ? await gitAct(["merge", "--no-edit", opts.branch], 180000) : await gitAct(["rebase", opts.branch], 180000);
          const out = `${r.stdout}\n${r.stderr}`;
          if (r.code === 0) msg = ok(/up to date|up-to-date/i.test(out) ? "Already up to date." : what === "merge" ? `Merged “${opts.branch}” into “${st.head}”.` : `Rebased “${st.head}” onto “${opts.branch}”.`);
          else {
            const h = explain(r, what === "merge" ? `merge “${opts.branch}”` : `rebase onto “${opts.branch}”`);
            msg = fail(/CONFLICT|could not apply/i.test(out)
              ? { title: `${what === "merge" ? "The merge" : "The rebase"} stopped on conflicts`, body: "Some files were changed on both sides. Fix them under Merge Changes, stage them, then press Continue, or Abort to go back.", detail: h.detail }
              : h);
          }
          break;
        }
        case "abort":
        case "continue": {
          const op = (await repoInfo(R)).op;
          if (!op) { msg = fail("There's no merge or rebase in progress."); break; }
          if (what === "continue") {
            const now = await readStatus("no");
            if (now.files.some(isConflict)) { msg = fail("Some files still have conflicts. Fix them, stage them with +, then Continue."); break; }
          }
          const r = what === "abort" ? await gitAct([op, "--abort"], 60000)
            : op === "merge" ? await gitAct(["commit", "--no-edit"], 60000) : await gitAct([op, "--continue"], 120000);
          msg = r.code === 0 ? ok(what === "abort" ? `Aborted the ${op}. Everything is back as it was.` : `Finished the ${op}.`) : fail(explain(r, what === "abort" ? `abort the ${op}` : `finish the ${op}`));
          break;
        }
        case "resolve": {
          // Accept Current (ours) or Incoming (theirs) for whole files, then mark them resolved.
          const paths = (opts.files ?? []).map((f) => f.path);
          if (!paths.length || !["ours", "theirs"].includes(opts.side)) break;
          const r = await gitAct(["--literal-pathspecs", "checkout", `--${opts.side}`, "--", ...paths], 60000);
          if (r.code !== 0) { msg = fail(explain(r, `keep the ${opts.side === "ours" ? "current" : "incoming"} version`)); break; }
          const a = await gitAct(["--literal-pathspecs", "add", "--", ...paths], 60000);
          msg = a.code === 0 ? ok(`Kept the ${opts.side === "ours" ? "current" : "incoming"} version of ${plural(paths.length, "file")}.`) : fail(explain(a, "stage the files"));
          break;
        }
        // ── Stash ───────────────────────────────────────────────────────────────
        case "stash": {
          if (unsafeRoot(R.root, R.on)) { msg = fail("This repository is your whole home folder. Agent Lens won't stash here."); break; }
          const m = (opts.message ?? "").trim();
          const r = await gitAct(["stash", "push", ...(opts.mode === "untracked" ? ["--include-untracked"] : opts.mode === "staged" ? ["--staged"] : []), ...(m ? ["-m", m] : [])], 120000);
          msg = r.code !== 0 ? fail(explain(r, "stash your changes")) : /No local changes/i.test(r.stdout) ? fail("There are no changes to stash.") : ok("Stashed. Find it under Stashes to apply or pop it.");
          break;
        }
        case "stash-apply":
        case "stash-pop":
        case "stash-drop": {
          const ref = opts.ref ?? "stash@{0}";
          if (!/^stash@\{\d+\}$/.test(ref)) { msg = fail("Pick a stash."); break; }
          const verb = what.slice(6);
          const r = await gitAct(["stash", verb, ref], 120000);
          const out = `${r.stdout}\n${r.stderr}`;
          msg = r.code === 0 ? ok(verb === "drop" ? `Dropped ${ref}.` : verb === "pop" ? "Applied the stash and removed it." : "Applied the stash. It's kept under Stashes.")
            : fail(/CONFLICT/i.test(out) ? { title: "The stash conflicts with your changes", body: "Fix the files under Merge Changes and stage them. The stash is kept.", detail: explain(r, "apply the stash").detail } : explain(r, verb === "drop" ? "drop the stash" : "apply the stash"));
          break;
        }
        case "stash-clear": {
          const r = await gitAct(["stash", "clear"], 30000);
          msg = r.code === 0 ? ok("Dropped every stash.") : fail(explain(r, "drop the stashes"));
          break;
        }
        // ── Branches ────────────────────────────────────────────────────────────
        case "create-from": {
          const name = (opts.branch ?? "").trim();
          const v = await git(["check-ref-format", "--branch", name]);
          if (!name || v.code !== 0 || name.startsWith("-")) { msg = fail(`“${name}” can't be used as a branch name. Avoid spaces, “..” and the characters ~ ^ : ? * [ \\.`); break; }
          if (!refOk(opts.base)) { msg = fail("Pick what to start the branch from."); break; }
          const r = await gitAct(["switch", "-c", name, opts.base], 60000);
          msg = r.code === 0 ? ok(`Created “${name}” from ${opts.base.length === 40 ? opts.base.slice(0, 7) : opts.base} and switched to it.`) : fail(explain(r, "create the branch"));
          break;
        }
        case "rename": {
          const to = (opts.to ?? "").trim();
          const v = await git(["check-ref-format", "--branch", to]);
          if (!to || v.code !== 0 || to.startsWith("-")) { msg = fail(`“${to}” can't be used as a branch name. Avoid spaces, “..” and the characters ~ ^ : ? * [ \\.`); break; }
          if (!refOk(opts.branch)) break;
          const r = await gitAct(["branch", "-m", opts.branch, to], 30000);
          msg = r.code === 0 ? ok(`Renamed “${opts.branch}” to “${to}”.${st?.upstream && opts.branch === st.head ? ` Its copy on ${where(gh)} keeps the old name until you publish this one.` : ""}`) : fail(explain(r, "rename the branch"));
          break;
        }
        case "delete-force": {
          if (!refOk(opts.branch)) break;
          const r = await gitAct(["branch", "-D", opts.branch], 30000);
          msg = r.code === 0 ? ok(`Deleted “${opts.branch}”, including its unmerged commits.`) : fail(explain(r, "delete the branch"));
          break;
        }
        case "delete-remote": {
          // "origin/feature" → git push origin --delete feature
          const i = (opts.branch ?? "").indexOf("/");
          const rem = opts.branch?.slice(0, i), br = opts.branch?.slice(i + 1);
          if (i < 1 || !refOk(rem) || !refOk(br)) break;
          const r = await gitAct(["push", rem, "--delete", br]);
          msg = r.code === 0 ? ok(`Deleted “${br}” on ${rem}.`) : fail(explain(r, "delete the branch on the remote"));
          break;
        }
        // ── Remotes, pull and push ──────────────────────────────────────────────
        case "remote-add": {
          const name = (opts.name ?? "").trim(), url = (opts.url ?? "").trim();
          if (!/^[A-Za-z0-9._-]{1,60}$/.test(name)) { msg = fail(`“${name}” can't be used as a remote name. Use letters, numbers, dots, dashes or underscores.`); break; }
          if (!validRemoteUrl(url)) { msg = fail("That doesn't look like a repository URL. Use an https:// or git@ address, like https://github.com/you/name.git."); break; }
          const r = await gitAct(["remote", "add", name, url], 10000);
          if (r.code !== 0) { msg = fail(explain(r, "add the remote")); break; }
          const f = await gitAct(["fetch", name], 60000);
          if (f.code === 0) { msg = ok(`Added the remote “${name}” and fetched it.`); break; }
          const h = explain(f, "fetch from the remote");
          msg = { ...ok(`Added the remote “${name}”, but couldn't fetch from it. ${h.body}`), detail: h.detail };
          break;
        }
        case "remote-remove": {
          if (!refOk(opts.name)) break;
          const r = await gitAct(["remote", "remove", opts.name], 10000);
          msg = r.code === 0 ? ok(`Removed the remote “${opts.name}”. Nothing on ${where(gh)} was deleted.`) : fail(explain(r, "remove the remote"));
          break;
        }
        case "fetch-from": {
          if (!refOk(opts.remote)) break;
          const r = await gitAct(["fetch", "--prune", opts.remote], 60000);
          msg = r.code === 0 ? ok(`Fetched ${opts.remote}.`) : fail(explain(r, "fetch from the remote"), "fetch");
          break;
        }
        case "pull-from": {
          if (!refOk(opts.remote) || !refOk(opts.branch)) break;
          const r = await gitAct(["pull", "--no-rebase", "--no-edit", opts.remote, opts.branch]);
          msg = r.code === 0 ? ok(/Already up to date/.test(r.stdout) ? "Already up to date." : `Pulled ${opts.remote}/${opts.branch}.`) : fail(explain(r, "pull the new commits"));
          break;
        }
        case "push-to": {
          if (unsafeRoot(R.root, R.on)) { msg = fail("This repository is your whole home folder. Agent Lens won't push it."); break; }
          if (!refOk(opts.remote) || !st?.head || st.detached) { msg = fail("There's no branch to push."); break; }
          const r = await gitAct(["push", ...(st.upstream ? [] : ["-u"]), opts.remote, st.head]);
          msg = r.code === 0 ? ok(`Pushed “${st.head}” to ${opts.remote}.`) : fail(explain(r, "push to the remote"), "push");
          break;
        }
        case "push-force": {
          // VS Code's Push (Force), only after its confirm step (`confirmed`). --force-with-lease
          // alone would trust the remote branch as last fetched, and the panel fetches in the
          // background, so --force-if-includes also refuses when the remote has commits that were
          // fetched but never taken into this branch (nobody's work is overwritten unseen).
          if (opts.confirmed !== true) break;
          if (unsafeRoot(R.root, R.on) || !st?.upstream || st.gone) { msg = fail("This branch isn't on a remote yet."); break; }
          const r = await gitAct(["push", "--force-with-lease", "--force-if-includes"]);
          msg = r.code === 0 ? ok("Force-pushed (with lease). The remote now matches your branch.") : fail(explain(r, "force-push"));
          break;
        }
        // ── Tags ────────────────────────────────────────────────────────────────
        case "tag": {
          const name = (opts.name ?? "").trim();
          const v = await git(["check-ref-format", `refs/tags/${name}`]);
          if (!name || v.code !== 0 || name.startsWith("-")) { msg = fail(`“${name}” can't be used as a tag name. Avoid spaces, “..” and the characters ~ ^ : ? * [ \\.`); break; }
          if (opts.at && !shaOk(opts.at)) break;
          const m = (opts.message ?? "").trim();
          const r = await gitAct(["tag", ...(m ? ["-a", name, "-m", m] : [name]), ...(opts.at ? [opts.at] : [])], 30000);
          msg = r.code === 0 ? ok(`Tagged ${opts.at ? opts.at.slice(0, 7) : "HEAD"} as “${name}”. Push Tags to put it on ${where(gh)}.`) : fail(explain(r, "create the tag"));
          break;
        }
        case "tag-delete": {
          if (!refOk(opts.name)) break;
          const r = await gitAct(["tag", "-d", opts.name], 30000);
          msg = r.code === 0 ? ok(`Deleted the tag “${opts.name}” here.`) : fail(explain(r, "delete the tag"));
          break;
        }
        case "tag-delete-remote": {
          if (!refOk(opts.name) || !remote) break;
          const r = await gitAct(["push", remote, "--delete", `refs/tags/${opts.name}`]);
          msg = r.code === 0 ? ok(`Deleted the tag “${opts.name}” on ${remote}.`) : fail(explain(r, "delete the tag on the remote"));
          break;
        }
        case "push-tags": {
          if (!remote) { msg = fail("There's no remote to push to."); break; }
          const r = await gitAct(["push", remote, "--tags"]);
          msg = r.code === 0 ? ok(`Pushed tags to ${remote}.`) : fail(explain(r, "push the tags"));
          break;
        }
        // ── A commit in the Graph ───────────────────────────────────────────────
        case "checkout-commit": {
          if (!shaOk(opts.sha)) break;
          const r = await gitAct(["switch", "--detach", opts.sha], 60000);
          msg = r.code === 0 ? ok(`Checked out ${opts.sha.slice(0, 7)}. You're not on a branch now: create one here before making commits you want to keep.`) : fail(explain(r, "check out the commit"));
          break;
        }
        case "cherry-pick":
        case "revert": {
          if (!shaOk(opts.sha)) break;
          const r = await gitAct(what === "revert" ? ["revert", "--no-edit", opts.sha] : ["cherry-pick", opts.sha], 120000);
          msg = r.code === 0 ? ok(what === "revert" ? `Reverted ${opts.sha.slice(0, 7)} with a new commit.` : `Cherry-picked ${opts.sha.slice(0, 7)} onto “${st?.head}”.`)
            : fail(explain(r, what === "revert" ? "revert the commit" : "cherry-pick the commit"));
          break;
        }
        // ── GitHub ──────────────────────────────────────────────────────────────
        case "pr-checkout": {
          const n = Number(opts.number);
          if (!Number.isInteger(n) || n < 1 || R.on) break;
          await findGh();
          if (!S.ghCli) { msg = fail("Checking out a pull request needs the GitHub CLI (gh). Install it, then try again."); break; }
          const r = await exec(S.ghPath, ["pr", "checkout", String(n)], { cwd: R.root, timeout: 180000 });
          msg = r.code === 0 ? ok(`Checked out pull request #${n}.`) : fail(explain(r, "check out the pull request"));
          break;
        }
        default:
      }
    } catch (e) { msg = fail(humanizeError(e, (DOING[what] ?? "finish that").replace("the remote", where(gh)), { remote: where(gh) })); }
    S.busy = null;
    // Still showing the repository it ran in? (You may have moved to another one meanwhile.)
    const here = S.root === R.root && S.on === R.on;
    if (msg) {
      // Another repository's result: named, and without buttons (they would act on this one).
      const repo = R.root?.split("/").pop();
      S.msg = here || !R.root ? msg : msg.title
        ? { kind: msg.kind, title: `${repo}: ${msg.title}`, text: msg.text, detail: msg.detail, at: msg.at }
        : { kind: msg.kind, text: `${repo}: ${msg.text}`, detail: msg.detail, at: msg.at };
    }
    if (here) {
      if (!FILES_ONLY.has(what)) { S.remotesAt = 0; S.log.sig = null; S.branches.sig = null; S.pr.at = 0; S.stashes.sig = null; S.prs.at = 0; }
      S.loading = false; // a status read that started during the action is out of date: read again
    }
    S.at = 0;
    try { opts.done?.({ msg, committed }, cx); } catch {}
    refreshSync(cx, 0);
    refreshChanges(cx, 0);
    cx.notify();
  });
}
