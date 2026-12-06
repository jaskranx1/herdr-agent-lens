// What shows, hides or is switched off, and why: one module, so every view asks the same rules and
// every hidden or disabled control has a reason a person can read (shown as its tooltip).
//
// Each rule returns { show, disabled, why }: `show` false hides it; `disabled` true keeps it in
// place but off; `why` says why it's off (or hidden, for tooltips nearby).

import { machines, layout, home, knownAgents, checking } from "herdr";
import { find } from "./kit.js";

const rule = (show, disabled = false, why = null) => ({ show, disabled: show && disabled, why });

/** The machine an agent or project lives on: connected, or why not. */
export function machineState(on) {
  if (!on) return { ok: true, why: null };
  const m = machines().find((x) => x.name === on);
  if (!m) return { ok: false, why: `${on} isn't one of your machines any more` };
  if (m.layout === "ready") return { ok: true, why: null };
  return { ok: false, why: m.layout === "loading" ? `Still connecting to ${on}` : `${on} isn't connected` };
}

// ── The office's desks (office.js) ───────────────────────────────────────────────────────────

/** Stop: while the agent works or waits for you (it's Esc in the agent). */
export const canStop = (a) => (a?.status === "working" || a?.status === "blocked")
  ? rule(true)
  : rule(false, false, "Nothing to stop: it isn't working");

/** Restart: when it's idle, done or away (Stop instead while it works). `known`: Herdr knows how
 *  to start this agent (programs.json); `on`: its machine. */
export function canRestart(a, { known = true, on = null } = {}) {
  if (!a) return rule(false);
  if (a.status === "working" || a.status === "blocked") return rule(false, false, "It's working: stop it first");
  const m = machineState(on);
  if (!m.ok) return rule(true, true, `Can't restart: ${m.why}`);
  if (!known) return rule(true, true, `Can't restart: Herdr doesn't know how to start ${a.program?.name ?? "this agent"} again`);
  return rule(true);
}

/** A new agent at a free desk or a zone's +: off while the project's machine is away. */
export function canStartAgent(space) {
  const m = machineState(space?.machine ?? null);
  return m.ok ? rule(true) : rule(true, true, `Can't start an agent: ${m.why}`);
}

/** The agent sheet (the Build, Understand and Activity views beside the office) is open. */
export const sheetOpen = () => {
  const n = find(layout(), "workbench-col");
  return Boolean(n && !n.hidden);
};

/** The office's own keys (arrows, Enter, F2, the menu key) work only while nothing is open over
 *  it: with the agent sheet open the keyboard belongs to the agent (Esc still closes the sheet). */
export const officeKeys = () => (sheetOpen()
  ? rule(false, false, "The agent sheet is open: Enter types to its agent, Esc closes it")
  : rule(true));

// ── The Editor tab, ⌘P and ⌘⇧F (editor.js) ───────────────────────────────────────────────────

/** Save (⌘S): a file is open, it has changes, and it can be written. */
export function canSave(f) {
  if (!f || !f.state) return rule(false, false, "No file is open");
  if (f.readonly) return rule(true, true, f.why ?? "This file is read-only");
  if (f.saving) return rule(true, true, "Saving…");
  if (!f.dirty) return rule(true, true, "No changes to save");
  return rule(true);
}

/** ⌘P and ⌘⇧F: the shown project has a folder of its own (not your whole home folder), on a
 *  machine that's connected. */
export function finderRule(root, on = null) {
  const r = (root ?? "").replace(/\/+$/, "");
  if (!r) return rule(false, false, "Open a project folder first");
  const isHome = r === "/" || (!on && r === home().replace(/\/+$/, "")) || /^\/(Users|home)\/[^/]+$|^\/root$/.test(r);
  if (isHome) return rule(false, false, "This is your home folder: open a project folder first");
  const m = machineState(on);
  if (!m.ok) return rule(true, true, m.why);
  return rule(true);
}

/** ⌘⇧F runs once the query has two characters. */
export const searchRule = (q) => ((q ?? "").trim().length < 2 ? rule(true, true, "Type at least 2 characters") : rule(true));

// ── The Git panel (gitpanel.js): its controls keep their look; the ones that are off say why ────

/** Every git action while another one runs. `busy`: what's running ("Pushing…"). */
export const gitIdle = (busy) => (busy ? rule(true, true, `Git is busy: ${busy}`) : rule(true));

/** Commit: changed files that can go in, and a message. `held`: private files held back. */
export function canCommit({ files = 0, held = 0, message = "", busy = null } = {}) {
  if (busy) return gitIdle(busy);
  if (!files) return rule(true, true, "Nothing to commit: no changed files");
  if (held) return rule(true, true, `${held === 1 ? "A private file is" : `${held} private files are`} held back: see the note above`);
  if (!String(message).trim()) return rule(true, true, "Write a commit message first");
  return rule(true);
}

/** Push / Publish: a remote to push to, from a branch with commits. */
export function canPush({ remotes = 0, detached = false, commits = true, busy = null } = {}) {
  if (!remotes) return rule(false, false, "No remote yet: publish the repository first");
  if (detached) return rule(true, true, "Switch to a branch to push");
  if (!commits) return rule(true, true, "Make a first commit, then push");
  return gitIdle(busy);
}

/** Continue a merge, rebase, cherry-pick or revert: once no file has conflicts left. */
export function canContinue({ conflicts = 0, busy = null } = {}) {
  if (busy) return gitIdle(busy);
  if (conflicts) return rule(true, true, `Resolve ${conflicts === 1 ? "1 file" : `${conflicts} files`} first`);
  return rule(true);
}

// ── Asking Claude: Understand's Explain (ai.js runs `claude -p` where the project is) ───────────

const CLAUDE = {}; // machine ("" for this one) -> Claude Code installed there
const ASKED = {};  // machine -> when it was last asked
/** Finds out once per machine (again after a minute if the check failed) whether Claude Code is
 *  installed, for canExplain. */
export function checkClaude(on, cx) {
  const k = on ?? "";
  if (k in CLAUDE || checking() || Date.now() - (ASKED[k] ?? 0) < 60000) return;
  ASKED[k] = Date.now();
  cx.spawn(async (cx) => {
    try {
      const a = (await knownAgents({ on })).find((x) => x.key === "claude");
      if (a) { CLAUDE[k] = Boolean(a.installed); cx.notify(); }
    } catch {}
  });
}

/** Explain: off while Claude is at it, or when Claude Code isn't installed where the project is. */
export function canExplain({ on = null, loading = false } = {}) {
  if (loading) return rule(true, true, "Claude is explaining…");
  if (CLAUDE[on ?? ""] === false) return rule(true, true, `Install Claude Code${on ? ` on ${on}` : ""} for explanations`);
  return rule(true);
}

// ── The composer (live.js) ───────────────────────────────────────────────────────────────────

/** Model, Effort and Mode: only for agents Agent Lens can drive (Claude Code, Codex: the caller
 *  hides them for others); off while another one is switching, while an agent that changes them
 *  only between turns is busy, or with no list to pick from. */
export function settingRule({ name, status, idleOnly = false, listed = true, switching = null }) {
  if (switching) return rule(true, true, `Switching the ${switching}…`);
  if (idleOnly && (status === "working" || status === "blocked")) return rule(true, true, `${name} changes these between turns`);
  if (!listed) return rule(true, true, `${name}'s model list isn't available`);
  return rule(true);
}

/** Send: with something written. */
export const canSend = (has) => (has ? rule(true) : rule(true, true, "Write a message, or press / for commands"));
