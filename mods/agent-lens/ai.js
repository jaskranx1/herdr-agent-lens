// On-demand explanations from Claude Code in headless mode. Runs only when the person clicks.
// Read-only: the model may Read, Grep and Glob the repository, nothing else. No hooks, and the
// session isn't saved (so it never shows up as an agent transcript). Every answer is labelled
// AI-generated where it's shown.
//
// The diff and the repository may come from someone else (a cloned project), so their text can
// try to steer the model. It gets no way to act on that: no shell, no edits, no web, no MCP
// servers (--strict-mcp-config with none given), and only your user settings (a repository's
// own .claude/settings*.json and .mcp.json are ignored). Headless runs refuse anything that
// would need a permission prompt, so reads stay inside the repository.

import { exec, setShared } from "herdr";
import { humanizeClaude, asText } from "./humanize.js";

/** UTF-8 size of a string, without allocating (an argument over 128 KB fails with E2BIG on Linux). */
export function utf8Bytes(s) {
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    n += c < 0x80 ? 1 : c < 0x800 ? 2 : c >= 0xd800 && c <= 0xdbff ? (i++, 4) : 3;
  }
  return n;
}
/** The longest start of `s` that fits in `max` UTF-8 bytes. */
export function cutBytes(s, max) {
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    const w = c < 0x80 ? 1 : c < 0x800 ? 2 : c >= 0xd800 && c <= 0xdbff ? 4 : 3;
    if (n + w > max) return s.slice(0, i);
    n += w;
    if (w === 4) i++;
  }
  return s;
}
// The prompt is one command-line argument: Linux refuses one over 131,072 bytes.
const MAX_PROMPT_BYTES = 120000;

const STYLE = [
  "You are explaining code changes to a developer who is learning.",
  "Write clear, complete, friendly English sentences. Never use terse, abbreviated or 'caveman' style.",
  "Only state what the provided diff, files or tools show. If something cannot be known from them, say so plainly.",
  "Use Markdown: short paragraphs, `code` for identifiers, fenced code blocks for examples.",
].join(" ");

// Module scope: answers survive a mode switch and are shared by every copy of the mod.
// A failed one also has { title, body, detail } (humanize.js); its `text` is "Title. Body".
const ANSWERS = new Map(); // key -> { status: "loading" | "done" | "error", text, json, at }
const listeners = new Set();
let VERSION = 0; // bumps when any answer is added, finished or removed (views persist on change only)
export const version = () => VERSION;

export function answer(key) {
  return ANSWERS.get(key) ?? null;
}
export function forget(key) {
  if (ANSWERS.delete(key)) VERSION++;
}
export const keys = () => [...ANSWERS.keys()];
/** A finished answer saved by a view (localStorage), put back after a restart. */
export function restore(key, v) {
  if (!v?.text) return;
  ANSWERS.set(key, { status: "done", text: v.text, json: /^(explain|file):/.test(key) ? parseJson(v.text) : null, at: v.at ?? 0 });
  VERSION++;
}

/** Records a failure that happened before Claude ran (the diff couldn't be read), so the view
 *  shows it with Try again instead of waiting for an answer that never comes. `problem`: a
 *  sentence, or { title, body, detail } from humanize.js. */
export function fail(key, problem) {
  ANSWERS.set(key, errorEntry(typeof problem === "string" ? { title: null, body: problem, detail: null } : problem));
  VERSION++;
}
/** An answer that failed, in words: the parts for views that lay them out, and one line for the rest. */
const errorEntry = (h) => ({ status: "error", title: h.title ?? null, body: h.body ?? "", detail: h.detail ?? null, text: asText(h), json: null, at: Date.now() });

/** Asks once per key; later calls return the stored answer. `json`: parse the reply as JSON. */
export function ask(key, { prompt, cwd, on, json = false }, cx) {
  const have = ANSWERS.get(key);
  if (have && have.status !== "error") return have;
  const entry = { status: "loading", text: "", json: null, at: Date.now() };
  ANSWERS.set(key, entry);
  if (utf8Bytes(prompt) > MAX_PROMPT_BYTES) prompt = cutBytes(prompt, MAX_PROMPT_BYTES) + "\n… (cut to fit)";
  cx.spawn(async (cx) => {
    try {
      // stdin closed: with it left open (as exec leaves it) `claude -p` waits for input until the
      // timeout kills it, and only its settings warnings were left to show as the "error".
      const r = await exec("sh", ["-c", 'exec claude "$@" </dev/null', "sh",
        "-p", prompt,
        "--output-format", "text",
        "--no-session-persistence",
        "--tools", "Read,Grep,Glob",
        "--disallowedTools", "Bash,Edit,Write,NotebookEdit,WebFetch,WebSearch,Task",
        "--strict-mcp-config",
        "--setting-sources", "user",
        "--permission-mode", "manual", // "default" before 2.1; prompts are refused in -p runs
        // Diff explanations don't need the deepest thinking: medium is faster and uses far less of
        // the plan than a user default of xhigh. The model stays the person's own default.
        "--effort", "medium",
        "--settings", JSON.stringify({ disableAllHooks: true }),
        "--append-system-prompt", STYLE,
      ], { cwd, on, timeout: 300000 });
      if (r.code !== 0) throw Object.assign(new Error("claude failed"), { result: r });
      entry.text = r.stdout.trim();
      if (json) entry.json = parseJson(entry.text);
      entry.status = "done";
    } catch (e) {
      // Claude's own failure (sign-in, limits, overload), or exec's (timed out, couldn't start).
      Object.assign(entry, errorEntry(humanizeClaude(e?.result ?? e, { minutes: 5 })), { at: entry.at });
    }
    VERSION++;
    // Every view that shows answers (Learn in the side panel too) redraws, not only the asker.
    setShared("lens.ai", VERSION);
    cx.notify();
  });
  return entry;
}

/** The JSON object in a reply: the whole text, else from its first "{" to its last "}", else a
 *  code fence around the whole reply. (A fence search first broke on any ``` inside a string:
 *  the prompt asks for fenced examples, so valid replies were shown as raw JSON.) */
export function parseJson(text) {
  const t = (text ?? "").trim();
  const tries = [t];
  const a = t.indexOf("{"), b = t.lastIndexOf("}");
  if (a >= 0 && b > a) tries.push(t.slice(a, b + 1));
  const whole = /^```(?:json)?\s*([\s\S]*?)\s*```$/.exec(t);
  if (whole) tries.push(whole[1]);
  for (const raw of tries) {
    try { const v = JSON.parse(raw); if (v && typeof v === "object") return v; } catch {}
  }
  return null;
}

// ── Prompts ──────────────────────────────────────────────────────────────────

const LEVEL = {
  beginner: "The reader is a beginner: avoid jargon, define every technical term in plain words, use an everyday analogy.",
  intermediate: "The reader knows the language basics: explain design choices and how the pieces connect.",
  advanced: "The reader is experienced: be precise and concise, focus on architecture, trade-offs and risks.",
};

export function explainChangesPrompt(diff, level, context) {
  return `${LEVEL[level] ?? LEVEL.intermediate}

Below is the uncommitted git diff of this repository${context ? ` (${context})` : ""}. You may read files in the repository for more context.

Reply with ONLY a JSON object, no prose before or after, with this shape:
{
  "title": "one sentence naming what the change does",
  "objective": "one sentence: the goal the change appears to serve",
  "sections": [
    { "id": "what", "title": "What changed", "body": "markdown" },
    { "id": "why", "title": "Why it changed", "body": "markdown (say 'likely' when inferring intent)" },
    { "id": "how", "title": "How the new code works", "body": "markdown",
      "steps": [ { "text": "markdown, one step", "file": "path/in/repo", "line": 12 } ] },
    { "id": "impact", "title": "What it could affect", "body": "markdown" }
  ],
  "concepts": [ { "name": "Concept", "short": "one sentence", "inThisCode": "where it appears in this diff", "example": "a tiny standalone code example" } ],
  "approach": { "chosen": "markdown", "alternatives": [ { "name": "...", "summary": "...", "better": "when it would be better" } ], "tradeoff": "one sentence" }
}
Use 3-6 steps and 2-5 concepts. Paths must be real paths from the diff.

DIFF:
${diff}`;
}

export const CODE_ACTIONS = [
  { id: "explain", label: "Explain this code", ask: "Explain what this code does and how it works." },
  { id: "function", label: "Explain this function", ask: "Explain the function (or method) this code belongs to: its inputs, outputs and purpose." },
  { id: "lines", label: "Line by line", ask: "Explain this code line by line. Use a list where each item starts with the line number like `L12`." },
  { id: "why", label: "Why is it needed?", ask: "Explain why this code is needed in the context of the change: what would be missing without it." },
  { id: "removed", label: "What if removed?", ask: "Explain what would happen if this code were removed." },
  { id: "deps", label: "Dependencies", ask: "Explain what this code depends on (imports, functions, types, state) and what depends on it. Search the repository to confirm." },
  { id: "example", label: "Show an example", ask: "Show a small, realistic usage example of this code and explain it." },
  { id: "edge", label: "Edge cases", ask: "List the edge cases and possible failure modes for this code, and whether the code handles each one." },
];

export function codeActionPrompt(action, { path, startLine, endLine, code, level }) {
  const a = CODE_ACTIONS.find((x) => x.id === action) ?? CODE_ACTIONS[0];
  return `${LEVEL[level] ?? LEVEL.intermediate}

${a.ask}

File: ${path}, lines ${startLine}-${endLine} (changed in the current uncommitted diff). You may read the file and the repository for context.

\`\`\`
${code}
\`\`\``;
}

export function fileChangePrompt(path, diff, level) {
  return `${LEVEL[level] ?? LEVEL.intermediate}

Explain this change to ${path}. Reply with ONLY a JSON object:
{ "summary": "markdown, 1-2 sentences", "why": "markdown", "what": "markdown: what the new code does", "effect": "markdown: how it affects the app", "risk": "markdown or null: one concrete risk worth checking" }

DIFF:
${diff}`;
}

export function hunkPrompt(path, hunkText) {
  return `In one or two plain sentences, explain what this hunk of the change to ${path} does. No preamble.

\`\`\`diff
${hunkText}
\`\`\``;
}

/** `who`: the person is studying one agent's changes; `diff` holds those and `others` the rest of
 *  the uncommitted changes, so a question about any of them can be answered. */
export function questionPrompt(question, diff, level, file, { who = null, others = null } = {}) {
  if (!who) return `${LEVEL[level] ?? LEVEL.intermediate}

Answer this question about the current uncommitted changes${file ? ` (the person is looking at ${file})` : ""}: ${question}

Answer only from the diff and the repository (you may read files). If the answer can't be known from them, say so.

DIFF:
${diff}`;
  return `${LEVEL[level] ?? LEVEL.intermediate}

Answer this question about the current uncommitted changes${file ? ` (the person is looking at ${file})` : ""}: ${question}

The person is studying the changes ${who} made, so those come first below. The repository's other uncommitted changes (made by someone or something else) follow them: if the question is about those, answer from them. When it matters, say whose change you're describing.

Answer only from the diffs and the repository (you may read files). If the answer can't be known from them, say so.

CHANGES ${who.toUpperCase()} MADE:
${diff || "(none)"}

OTHER UNCOMMITTED CHANGES:
${others || "(none)"}`;
}
