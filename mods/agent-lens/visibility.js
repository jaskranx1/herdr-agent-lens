// What shows, hides or is switched off, and why: one module, so every view asks the same rules and
// every hidden or disabled control has a reason a person can read (shown as its tooltip).
//
// Each rule returns { show, disabled, why }: `show` false hides it; `disabled` true keeps it in
// place but off; `why` says why it's off (or hidden, for tooltips nearby).

import { machines, layout } from "herdr";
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
