// The shown agent's session, read from its transcript (agentlog.js). Shared by every view.

import { window } from "herdr";
import { activeContext } from "./ctx.js";
import { findTranscript, readTranscript, forgetTranscript } from "./agentlog.js";
import { findCodexLog, readCodexLog, forgetCodexLog } from "./codexlog.js";
import { agentKind } from "./agents.js";
import { rememberLog } from "./authored.js";
import { age } from "./perf.js";

// Agents whose own session log Agent Lens can read, and how.
const LOGS = {
  claude: { find: findTranscript, read: readTranscript },
  codex: { find: findCodexLog, read: readCodexLog },
};

const S = { address: null, who: null, kind: null, agent: null, found: null, data: null, reason: null, at: 0, loading: false, sure: false };
export const session = () => S;

// Which agent a session belongs to. A terminal address alone ("t1q") is not enough: Herdr hands
// the same short address to a new terminal after a restart, and an agent can be quit and another
// started in the same terminal in another folder. Keyed by address alone, a new agent in one
// project showed the conversation of an old one from another project.
const whoOf = (a, ctx) => (a ? JSON.stringify([ctx.on ?? null, a.address, a.pane ?? null, ctx.pane?.cwd ?? ctx.cwd ?? null]) : null);

// Each agent's last session, kept when another is shown: switching back (or to an agent read
// before) draws at once and refreshes underneath. Before, every switch emptied the view until its
// log was found and read again (seconds while the Git panel or a big log loaded too).
const MEMO = new Map(); // who -> { kind, found, data, reason }
const remember = () => {
  if (!S.who || !S.data) return;
  MEMO.delete(S.who);
  MEMO.set(S.who, { kind: S.kind, found: S.found, data: S.data, reason: S.reason });
  if (MEMO.size > 8) MEMO.delete(MEMO.keys().next().value);
};

/** A compact copy of the shown session that survives a reload of the mod (saving any of its files
 *  restarts every view): the newest 80 steps, at most ~500 KB. null when there's nothing to keep. */
export function sessionSnapshot() {
  if (!S.who || !S.data) return null;
  const d = S.data;
  let events = d.events.slice(-80);
  let json = null;
  for (;;) {
    json = JSON.stringify({ who: S.who, address: S.address, kind: S.kind, found: S.found, data: { ...d, events } });
    if (json.length < 500000 || events.length <= 10) break;
    events = events.slice(Math.ceil(events.length / 4));
  }
  return json;
}
/** Puts a snapshot back (Live's init, after a reload), only if nothing was read meanwhile. */
export function restoreSnapshot(json) {
  try {
    const x = JSON.parse(json);
    // Snapshots from before `who` existed can't say which agent they belong to: dropped.
    if (!x?.who || !x.data?.events) return;
    const m = { kind: x.kind, found: x.found, data: { ...x.data, version: `${x.data.version}:saved` }, reason: null };
    if (!MEMO.has(x.who)) MEMO.set(x.who, m);
    // Another view already started reading this agent: show the saved copy meanwhile.
    if (S.who === x.who && S.kind === x.kind && !S.data) { S.found = m.found; S.data = m.data; S.reason = null; }
  } catch {}
}

// A conversation cleared from here (/clear, /new): what came before is hidden until the agent's
// new session log appears, so the view empties at once like the terminal does.
const CLEARED = new Map(); // address -> { at, file }

/** The agent's session may have changed (/clear, /resume, /new): look for its log again now. */
export function sessionMoved(address, { cleared = false } = {}) {
  forgetTranscript(address);
  forgetCodexLog(address);
  if (cleared) CLEARED.set(address, { at: Date.now(), file: S.address === address ? S.found?.file ?? null : null });
  if (S.address === address) S.at = 0;
}

const afterClear = (data, at) => ({
  ...data, events: data.events.filter((e) => e.time && Date.parse(e.time) > at), plan: null, title: null,
  lastPrompt: null, context: null, lastResponse: null, version: `${data.version}:cleared`,
});
/** Changes whenever what a view would draw from the session changes. */
export const sessionStamp = () => `${S.who}|${S.kind}|${S.reason}|${S.data?.file ?? ""}|${S.data?.version ?? ""}`;

export function refreshSession(cx, maxAge = 3000) {
  const ctx = activeContext();
  const a = ctx.agent;
  // A new terminal, or another agent started in the same one (Codex quit, Claude Code started).
  const kind = agentKind(a);
  const who = whoOf(a, ctx);
  const moved = who !== S.who || kind !== S.kind;
  if (!moved && (S.loading || Date.now() - S.at < maxAge)) return;
  // The old agent's reason ("No session log yet") must not show for the new one while it reads.
  if (moved) {
    remember();
    S.address = a?.address ?? null; S.who = who; S.kind = kind; S.found = null; S.data = null; S.reason = null; S.loading = false;
    // Not yet found for this agent by a look of its own: a remembered copy is only a guess.
    S.sure = false;
    // Read before: draw what was there at once; the read below brings it up to date.
    const m = who ? MEMO.get(who) : null;
    if (m && m.kind === kind) { S.found = m.found; S.data = m.data; S.reason = m.reason; }
  }
  S.agent = a;
  if (!a) { S.reason = "no-agent"; S.data = null; S.at = Date.now(); return; }
  const log = LOGS[kind];
  if (!log) { S.reason = "not-reported"; S.data = null; S.at = Date.now(); return; }
  S.loading = true;
  const before = sessionStamp();
  const mine = `${S.who}|${S.kind}`;
  cx.spawn(async (cx) => {
    try {
      // The agent may change while this reads: then its own read takes over and this one stops.
      const stale = () => `${S.who}|${S.kind}` !== mine;
      const found = await log.find(a, ctx.pane?.cwd ?? ctx.cwd, ctx.on);
      if (stale()) return;
      // Not found this time but found before by this agent's own look: a passing miss keeps what's
      // drawn. A remembered or saved copy that was never confirmed is dropped instead: it may be
      // another conversation (a new agent that hasn't written its log yet).
      if (!found && S.sure && S.found && S.data) { S.at = Date.now(); S.loading = false; return; }
      // Found a different log than the remembered copy's: start from the new one, not the old events.
      if (found && S.found?.file && found.file !== S.found.file) S.data = null;
      S.found = found;
      if (found) S.sure = true;
      // Understand's "<name>'s changes" reads this log's edits, and earlier ones of the same agent.
      if (found?.file) rememberLog(S.who, kind, found.file);
      if (!found) { S.reason = "no-transcript"; S.data = null; }
      else {
        let data = await log.read(found.file, ctx.on);
        if (stale()) return;
        const cl = CLEARED.get(a.address);
        if (cl && data) {
          if (!cl.file || found.file !== cl.file) CLEARED.delete(a.address); // the new conversation's own log
          else data = afterClear(data, cl.at);
        }
        // A failed read keeps what is drawn (an empty view for a passing hiccup was worse).
        if (data || !S.data) { S.data = data; S.reason = data ? null : "unreadable"; }
        remember();
      }
    } catch (e) {
      if (`${S.who}|${S.kind}` !== mine) return;
      S.reason = "unreadable";
    }
    S.at = Date.now();
    S.loading = false;
    // Redraw only when there is something new to draw (a re-read usually finds nothing).
    if (sessionStamp() !== before) cx.notify();
  });
}

/** Often while the view is shown and the agent works, rarely otherwise. */
export function pollSession(cx, visible, drawn) {
  cx.timer.every(3000, (cx) => {
    if (window()?.visible === false) return;
    const working = S.agent?.status === "working";
    const shown = visible();
    refreshSession(cx, age(shown ? (working ? 4000 : 10000) : 30000));
    // Data another view fetched: redraw this one too, only while it is shown.
    if (shown && drawn && drawn() !== sessionStamp()) cx.notify();
  });
}

// [title, body] for each reason there's no session to show.
export const REASONS = {
  "no-agent": ["No agent in this tab", "Start Claude Code (or another agent) in this tab with the + button, and its activity shows up here."],
  "not-reported": ["This agent doesn't share its activity", "Activity, plans and context use come from the agent's session log, and only Claude Code and Codex write one Agent Lens can read. The Terminal tab still shows this agent's live screen, and its status shows here."],
  "no-transcript": ["No session log yet", "The agent starts its session log once you send it a first message. Its activity shows up here after that."],
  unreadable: ["Couldn't open the agent's session log", "Agent Lens found the log but couldn't read it. It tries again by itself every few seconds; if this stays, check that the log file still exists."],
};
