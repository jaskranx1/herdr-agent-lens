// The office's faces (office.js). expressionOf() is the one place that decides how a developer
// looks: their agent's state, plus what its session log and the plan's limits say. Change the
// rules here and every desk, tooltip and menu follows.

import { fmtK } from "./kit.js";
import { windowOf } from "./limits.js";

export const TIRED_AFTER = 45 * 60000;  // working this long in one go
export const AWAY_AFTER = 30 * 60000;   // idle this long: away, not just idle
export const FAILED_FOR = 10 * 60000;   // a failed command shows this long, unless a newer step worked
export const HAPPY_FOR = 3 * 60000;     // a finished agent stays happy this long after you look at it
const CONTEXT_NEAR = 0.8;               // share of the context window
const LIMIT_NEAR = [["five_hour", "5-hour", 90], ["seven_day", "weekly", 95]];

/** The context window a Claude Code session most likely has: 1M once it's past 200k, else 200k
 *  (its log doesn't say which). */
export const contextWindow = (tokens) => (tokens > 200000 ? 1000000 : 200000);

export function dur(ms) {
  const m = Math.floor(ms / 60000);
  if (m < 1) return "under a minute";
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h}h ${m % 60 ? `${m % 60}m` : ""}`.trim() : `${Math.floor(h / 24)}d`;
}

export const FACES = ["neutral", "thinking", "happy", "angry", "tired", "sleeping"];

/**
 * How a developer looks.
 *   a  the agent, from herdr's agents(): status working | blocked | done | idle, and `since`.
 *   s  what else is known: { tokens, failedAt, failed, okAt } from its Claude Code log
 *      (agentlog.js readMood), `limits` (limits.js report, Claude agents only), `finishedAt`
 *      (when the office saw it stop working), `now`.
 * Returns { face, bubble, label, detail, tone }: bubble is office/bubble-<name>.png or "zzz";
 * tone names a status color (working, warning, error, done, idle).
 *
 * First match wins:
 *   Angry      it needs you (a permission or a question), or its newest command failed
 *   Exhausted  context or the plan's usage near the limit, or working 45+ minutes in one go
 *   Thinking   working ("…")
 *   Happy      done, and for a few minutes after you've looked
 *   Sleeping   idle; "Away" after 30 minutes
 *   Neutral    no state reported yet
 */
export function expressionOf(a, s = {}) {
  const now = s.now ?? Date.now();
  const since = a?.since ? Math.max(0, now - a.since) : null;
  const status = a?.status ?? null;
  const working = status === "working";

  if (status === "blocked") {
    return { face: "angry", bubble: "alert", label: "Needs you", tone: "warning", detail: "Waiting for your answer or permission" };
  }
  if (s.failedAt && now - s.failedAt < FAILED_FOR && !(s.okAt > s.failedAt)) {
    return { face: "angry", bubble: "error", label: "Command failed", tone: "error", detail: s.failed || "Its newest command failed" };
  }
  if (s.tokens != null && s.tokens >= CONTEXT_NEAR * contextWindow(s.tokens)) {
    const cap = contextWindow(s.tokens) === 1000000 ? "1M" : "200k";
    return { face: "tired", bubble: working ? "think" : "tired", label: "Tired", tone: "warning", detail: `${fmtK(s.tokens)} tokens in context, near the ${cap} limit` };
  }
  for (const [key, name, near] of LIMIT_NEAR) {
    const pct = s.limits?.rate_limits?.[key] ? windowOf(s.limits.rate_limits[key], name).pct : null;
    if (pct != null && pct >= near) {
      return { face: "tired", bubble: working ? "think" : "tired", label: "Tired", tone: "warning", detail: `${pct}% of the plan's ${name} limit used` };
    }
  }
  if (working && since != null && since >= TIRED_AFTER) {
    return { face: "tired", bubble: "think", label: "Working long", tone: "warning", detail: `Working for ${dur(since)} in one go` };
  }
  if (working) {
    return { face: "thinking", bubble: "think", label: "Thinking", tone: "working", detail: since != null ? `Working for ${dur(since)}` : "Working" };
  }
  if (status === "done" || (status === "idle" && s.finishedAt && now - s.finishedAt < HAPPY_FOR)) {
    const ago = s.finishedAt ? now - s.finishedAt : since;
    return { face: "happy", bubble: "done", label: "Done", tone: "done", detail: ago != null ? `Finished ${ago < 60000 ? "just now" : `${dur(ago)} ago`}` : "Finished" };
  }
  if (status === "idle") {
    const away = since != null && since >= AWAY_AFTER;
    return { face: "sleeping", bubble: "zzz", label: away ? "Away" : "Idle", tone: "idle", detail: since != null ? `Idle for ${dur(since)}` : "Idle" };
  }
  return { face: "neutral", bubble: null, label: "No status", tone: "idle", detail: "This agent hasn't reported what it's doing yet" };
}
