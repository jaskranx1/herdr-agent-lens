// The Claude plan's usage limits (the 5-hour and weekly windows) for the Session card.
// Claude Code reports them only to status line scripts, as `rate_limits` (used_percentage,
// resets_at in epoch seconds). ~/.claude/usage-limits-statusline.sh, set as the statusLine in
// ~/.claude/settings.json, saves the latest report to ~/.claude/usage-limits.json; this reads it.
// Setup: extras/usage-limits-statusline.sh in the Agent Lens repository (see the README).

import { readTextFile, exec, home } from "herdr";

const L = new Map(); // machine ("" here) -> { at, loading, text, data }

/** The last report on that machine: { at, rate_limits } (null: none saved; undefined: not read yet). */
export const limits = (on) => L.get(on ?? "")?.data;

/** Re-reads the saved report when it's older than maxAge; redraws only when it changed. */
export function refreshLimits(cx, on, maxAge = 15000) {
  const k = on ?? "";
  let s = L.get(k);
  if (!s) L.set(k, (s = { at: 0, loading: false, text: undefined, data: undefined }));
  if (s.loading || Date.now() - s.at < maxAge) return;
  s.loading = true;
  cx.spawn(async (cx) => {
    let text = null;
    try {
      text = on
        ? (await exec("sh", ["-c", 'cat "$HOME/.claude/usage-limits.json" 2>/dev/null; exit 0'], { on, timeout: 10000 })).stdout || null
        : await readTextFile(`${home()}/.claude/usage-limits.json`);
    } catch {}
    s.loading = false;
    s.at = Date.now();
    if (text === s.text) return;
    s.text = text;
    try { s.data = text ? JSON.parse(text) : null; } catch { s.data = null; }
    cx.notify();
  });
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const hm = (d) => d.toTimeString().slice(0, 5);

/** A reset time in a few characters: "22:55" today, "Wed 00:30" this week, "Dec 7" later. */
export function when(sec) {
  const d = new Date(sec * 1000);
  const now = new Date();
  // Today, or within the next day (a 5-hour window crossing midnight): the time is enough.
  if (d.toDateString() === now.toDateString() || d - now < 86400000) return hm(d);
  if (d - now < 6 * 86400000) return `${DAYS[d.getDay()]} ${hm(d)}`;
  return `${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

/** One window for display: { pct, sub, tip } (pct null when there's no current figure). */
export function windowOf(w, label) {
  if (w?.used_percentage == null) return { pct: null, sub: "Not reported", tip: `Claude Code didn't report a ${label} for your plan.` };
  const reset = Number(w.resets_at) || null;
  // The window rolled over since the last report: the old figure no longer applies.
  if (reset && reset * 1000 <= Date.now()) return { pct: null, sub: `Reset at ${when(reset)}`, tip: `The ${label} window reset at ${when(reset)}. The new figure shows after Claude's next reply.` };
  const pct = Math.max(0, Math.round(w.used_percentage));
  return { pct, sub: reset ? `Resets ${when(reset)}` : "Reset time not reported", tip: null };
}
