// Plain words for what went wrong. Every failure Agent Lens shows goes through here: git,
// herdr-core (hc), Claude Code (`claude -p`) and exec itself. Each helper returns
// { title, body, detail }:
//   title   what happened, in plain words, no trailing period ("Couldn't push to the remote")
//   body    why (when it's known) and what to do next, one or two short sentences
//   detail  the tool's own words, trimmed to the lines that matter (hints and progress removed),
//           for a quiet "details" line: never the main message. null when there's nothing.
// `r` is whatever failed: an exec result ({ code, stdout, stderr }), an Error, or a string.
// Pure functions with no herdr imports, so they can be tested in node.

const ANSI = /\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g;

/** The text of a failure, whatever shape it came in. */
export function textOf(r) {
  if (r == null) return "";
  if (typeof r === "string") return r.replace(ANSI, "");
  if (typeof r === "object" && ("stderr" in r || "stdout" in r)) return `${r.stderr ?? ""}\n${r.stdout ?? ""}`.replace(ANSI, "");
  if (typeof r === "object" && "message" in r) return String(r.message ?? "").replace(ANSI, "");
  return String(r).replace(ANSI, "");
}
const isResult = (r) => r != null && typeof r === "object" && "code" in r && ("stderr" in r || "stdout" in r);
const exitOf = (r) => (isResult(r) && typeof r.code === "number" ? r.code : null);

/** herdr-core's JSON error ({"error": {kind, message, hint}}) in a text, or null. */
export function hcErrorOf(text) {
  for (const raw of String(text ?? "").split("\n").map((l) => l.trim()).filter((l) => l.startsWith("{"))) {
    try {
      const e = JSON.parse(raw)?.error;
      if (e && (e.message || e.kind)) return { kind: e.kind ?? null, message: e.message ?? "", hint: e.hint ?? null };
    } catch {}
  }
  return null;
}

// Lines that never explain a failure: git's hints and progress, status advice, the warnings
// Claude Code prints on every run.
const NOISE = [
  /^hint:/i, /^Disable this message/i, /^\(use "git /, /^To (https?:|ssh:|git@|\/)/,
  /^(remote: )?(Enumerating|Counting|Compressing|Writing|Total|Delta compression|Resolving deltas|Receiving objects|Unpacking objects)\b/i,
  /^On branch /, /^Your branch is (up to date|ahead|behind)/, /^See git-\w+\(1\)/,
  /^Permission (allow|deny|ask) rule/, /^Warning: this sign-in/, /^Replace that/,
];
// Lines that do: preferred over the rest when there are any.
const KEY = /^(fatal|error|CONFLICT|Could not apply|! \[|remote: (error|fatal|GH\d+)|ssh:|gpg:|Error:|API Error|husky - |✖)|Permission denied/i;

/** The tool's own words, trimmed: its error lines (else its last lines), at most `lines` of them. */
export function detailOf(r, { lines = 4, chars = 400 } = {}) {
  const text = textOf(r);
  const hc = hcErrorOf(text);
  let s;
  if (hc) s = [hc.message, hc.hint ? `(${hc.hint})` : ""].filter(Boolean).join(" ");
  else {
    const all = text.split(/\r?\n/).map((l) => l.trim().replace(/[ \t]{2,}/g, " ")).filter((l) => l && !NOISE.some((re) => re.test(l)));
    const key = all.filter((l) => KEY.test(l));
    s = (key.length ? key : all).slice(-lines).join("\n");
  }
  s = s.trim();
  if (s.length > chars) s = s.slice(0, chars - 1).trimEnd() + "…";
  return s || null;
}

const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const short = (p) => (p.length > 60 ? `…${p.slice(-58)}` : p);
/** Up to three of the tab-indented file names git lists under a "the following files" line. */
function listed(text, after) {
  const lines = text.split("\n");
  const i = lines.findIndex((l) => after.test(l));
  if (i < 0) return null;
  const files = [];
  for (let k = i + 1; k < lines.length && /^\t/.test(lines[k]); k++) files.push(lines[k].trim());
  if (!files.length) return null;
  const shown = files.slice(0, 3).map((f) => short(f)).join(", ");
  return files.length > 3 ? `${shown} and ${files.length - 3} more` : shown;
}

/** "Committed, but couldn't push to the remote": a failure after something that worked. */
export function after(prefix, h) {
  const t = h.title ?? "";
  const keep = /^(GitHub|Git\b|Claude|AWS|herdr-core)/.test(t);
  return { ...h, title: `${prefix}, but ${keep ? t : t.charAt(0).toLowerCase() + t.slice(1)}` };
}

/** One line for places that only take text (a toast body, an older reader): "Title. Body" */
export function asText(h) {
  if (!h) return "";
  if (typeof h === "string") return h;
  return [h.title ? `${h.title}.` : "", h.body ?? ""].filter(Boolean).join(" ");
}

// ── exec itself ───────────────────────────────────────────────────────────────

// exec rejects (no result) when it can't start, times out or the output is over 8 MiB.
const TIMED_OUT = /\btimed out after\b|^timed? ?out\b|\btimeout\b/i;
const TOO_LARGE = /output too large/i;
const NO_START = /No such file or directory|os error 2\b|ENOENT|command not found|not found in PATH/i;
const AWAY = /\bis unreachable\b|Host is unreachable|needs_login|needs a login|machine .*(not connected|unavailable)/i;

// ── git ───────────────────────────────────────────────────────────────────────

/** The command to run in a terminal to sign in, from the action. */
function gitCmd(action = "") {
  if (/^(push|publish|force-push|delete .* on the remote|delete the tag on)/.test(action)) return "git push";
  if (/^pull/.test(action)) return "git pull";
  if (/^(fetch|check the remote)/.test(action)) return "git fetch";
  if (/^clone/.test(action)) return "git clone";
  return "the same git command";
}

/**
 * A git failure in words. `action`: what was being done, as it reads after "Couldn't"
 * ("push to the remote", "switch branches"). `remote`: what to call the remote ("GitHub" only
 * when it is GitHub). `cmd`: what to run in a terminal to sign in (from the action otherwise).
 */
export function humanizeGit(r, action, { remote = "the remote", cmd = null } = {}) {
  const t = textOf(r);
  const code = exitOf(r);
  const detail = detailOf(r);
  const R = remote, Rc = cap(remote);
  const run = cmd ?? gitCmd(action);
  const title0 = action ? `Couldn't ${action}` : "Git couldn't finish";
  const say = (body, title = title0) => ({ title, body, detail });
  let m;

  // exec's own failures (no git output at all; a caught rejection may come as code -1).
  if (!isResult(r) || !t.trim() || (code != null && code < 0)) {
    if (TIMED_OUT.test(t)) return say("Git took too long and was stopped. A slow network or a very large repository can cause this. Try again.");
    if (TOO_LARGE.test(t)) return say("Git's output was too large to read (over 8 MB). A huge change set usually means build output or dependencies aren't in .gitignore.");
    if (AWAY.test(t)) return say("The machine this repository is on can't be reached right now. Check that it's connected, then try again.");
    if (NO_START.test(t) && !/^(fatal|error):/m.test(t)) return say("Git couldn't start: it may not be installed, or this folder no longer exists.");
  }

  if ((m = /detected dubious ownership in repository at '([^']+)'/.exec(t)))
    return say(`Git won't work in this folder because another user owns it. If you trust it, run git config --global --add safe.directory ${m[1]} in a terminal, then try again.`);
  if ((m = /Unable to create '([^']+\.lock)': File exists/.exec(t)) || /another git process seems to be running/i.test(t)) {
    const p = m ? (m[1].includes("/.git/") ? m[1].slice(m[1].lastIndexOf("/.git/") + 1) : m[1]) : ".git/index.lock";
    return say(`Another git command is using this repository right now. Wait for it to finish, then try again. If nothing else is running, delete ${p}.`);
  }

  // Signing in.
  if (/Permission denied \(publickey/i.test(t))
    return say(`${Rc} didn't accept your SSH key. Check that the key is loaded (ssh-add -l) and added to your account, then try again.`);
  const authFail = /terminal prompts disabled|could not read (Username|Password)|Authentication failed|Invalid username or password|Invalid credentials|returned error: 40[13]\b|\bHTTP\/[\d.]+ 40[13]\b|\b40[13] (Forbidden|Unauthorized)\b|bad credentials/i;
  if (authFail.test(t)) {
    if (/git-codecommit\./i.test(t))
      return say(`AWS CodeCommit didn't accept your credentials; they may have expired. Renew your AWS credentials (or run ${run} once in a terminal to see what it asks for), then try again.`);
    if (R === "GitHub" || /github\.com/i.test(t))
      return say(`GitHub didn't accept your login (it may have expired). Run ${run} once in a terminal, or gh auth login, to sign in again, then try again.`);
    if (/terminal prompts disabled|could not read (Username|Password)/i.test(t))
      return say(`${Rc} needs you to sign in, and Agent Lens can't show a password prompt. Run ${run} once in a terminal to sign in, then try again.`);
    if (/40[3]/.test(t))
      return say(`${Rc} refused access: your login may have expired, or it can't reach this repository. Run ${run} once in a terminal to check, then try again.`);
    return say(`${Rc} didn't accept your login (it may have expired). Run ${run} once in a terminal to sign in again, then try again.`);
  }

  // Pushing.
  if (/exceeds GitHub's file size limit|GH001|Large files detected|RPC failed; HTTP 413|pack exceeds maximum allowed size|file size limit/i.test(t))
    return say(`${Rc} refused a file that's too large. Take it out of the commit (or use Git LFS), then push again.`);
  if (/\[remote rejected\]|pre-receive hook declined|protected branch|GH006|denied to push|denying non-fast-forward/i.test(t))
    return say(`${Rc} refused the push: a rule on the server (a protected branch or a hook) didn't allow it. Its reason is in the details.`);
  if (/\(stale info\)|remote ref updated since checkout|force-if-includes/i.test(t))
    return say(`The branch on ${R} changed since you last fetched, so the force-push was stopped to protect that work. Fetch and look at the new commits first.`);
  if (/\[rejected\][^\n]*\((fetch first|non-fast-forward)\)|Updates were rejected because|non-fast-forward/i.test(t))
    return say(`${Rc} has commits you don't have yet. Pull first, then push again.`);

  // Pulling, merging, switching.
  if (/Not possible to fast-forward|have diverged|divergent branches|reconcile divergent/i.test(t))
    return say(`Your branch and ${R} both have new commits, so they can't simply be lined up. Use Pull with rebase to put your commits on top of theirs.`);
  if (/resolve your current index first|you have unmerged (paths|files)|Committing is not possible because you have unmerged|\bis unmerged\b/i.test(t))
    return say("Some files still have unresolved conflicts from an earlier merge or rebase. Fix them under Merge Changes, stage them, then try again.");
  if (/^CONFLICT\b|^Could not apply\b|after resolving the conflicts|Automatic merge failed|Merge conflict in/im.test(t))
    return say("Some files were changed on both sides. Fix them under Merge Changes (keep one version or edit the file), stage them, then press Continue, or Abort to go back.", "Stopped on conflicts");
  if (/untracked working tree files would be (overwritten|removed)/i.test(t)) {
    const f = listed(t, /untracked working tree files would be/i);
    return say(`New files here${f ? ` (${f})` : ""} have the same names as files coming in. Move, delete or commit them, then try again.`);
  }
  if (/would be overwritten by|Please commit your changes or stash them|You have unstaged changes|Your index contains uncommitted changes|contains uncommitted changes/i.test(t)) {
    const f = listed(t, /would be overwritten by/i);
    return say(`You have uncommitted changes${f ? ` to ${f}` : ""} that this would overwrite. Commit or stash them first, then try again.`);
  }
  if (/refusing to merge unrelated histories/i.test(t))
    return say("The two branches don't share any history, so git won't combine them on its own. If that's expected, merge them in a terminal with --allow-unrelated-histories.");
  if (/has no upstream branch|no tracking information/i.test(t))
    return say(`This branch isn't on ${R} yet. Publish it first, then try again.`);
  if ((m = /couldn't find remote ref (\S+)/i.exec(t)))
    return say(`There's no branch called “${m[1]}” on ${R}; it may have been deleted. Fetch to refresh the list, then pick another branch.`);
  if (/You are not currently on a branch|HEAD detached|detached HEAD/i.test(t))
    return say("You're not on a branch right now (a single commit is checked out). Switch to a branch, or create one here, then try again.");
  if (/Repository not found|does not appear to be a git repository|repository '[^']*' not found/i.test(t))
    return say("The repository wasn't found at that address, or your login can't see it. Check the URL and that you have access.");

  // Names.
  if ((m = /pathspec '([^']+)' did not match/i.exec(t)))
    return say(`There's no file or branch called “${short(m[1])}” here. It may have been renamed or deleted: refresh, then try again.`);
  if ((m = /invalid reference: (\S+)/i.exec(t)))
    return say(`There's no branch or commit called “${m[1]}”. It may have been renamed or deleted: refresh, then try again.`);
  if ((m = /a branch named '([^']+)' already exists/i.exec(t)))
    return say(`A branch called “${m[1]}” already exists. Pick another name, or switch to that branch.`);
  if ((m = /remote (\S+) already exists/i.exec(t)))
    return say(`A remote called “${m[1]}” already exists. Pick another name.`);
  if ((m = /tag '([^']+)' already exists/i.exec(t)))
    return say(`A tag called “${m[1]}” already exists. Pick another name.`);
  if ((m = /destination path '([^']+)' already exists/i.exec(t)))
    return say(`“${short(m[1])}” already exists and isn't empty. Pick another folder.`);
  if ((m = /'([^']+)' is not a valid (branch|tag) name/i.exec(t)))
    return say(`“${m[1]}” can't be used as a ${m[2]} name. Avoid spaces, “..” and the characters ~ ^ : ? * [ \\.`);
  if ((m = /cannot delete branch '([^']+)' (checked out|used by worktree)/i.exec(t)))
    return say(`“${m[1]}” is checked out${/worktree/i.test(m[2]) ? " in another folder (a worktree)" : ""}, so it can't be deleted. Switch to another branch first.`);
  if (/No stash entries found|No stash found|is not a valid reference.*stash/i.test(t))
    return say("There are no stashes.", "Nothing to apply");
  if (/nothing added to commit but untracked files present/i.test(t))
    return say("Only new files changed, and none of them are staged. Stage them first, then commit.", "Nothing to commit");
  if (/nothing to commit|no changes added to commit/i.test(t))
    return say("There are no changes to commit.", "Nothing to commit");
  if (/not a git repository/i.test(t))
    return say("This folder isn't inside a git repository. Open a project folder, or initialize a repository here.");

  // Your setup.
  if (/Please tell me who you are|Author identity unknown|unable to auto-detect email address|no email was given/i.test(t))
    return say('Git doesn\'t know your name and email yet. Run git config --global user.name "Your Name" and git config --global user.email "you@example.com" in a terminal, then try again.');
  if (/gpg failed to sign|^gpg:|signing failed|failed to sign the data/im.test(t))
    return say("Git couldn't sign the commit. Check that your signing key is available (or turn commit signing off), then try again.");
  if (/husky - |\bhook (exited|failed)|pre-commit hook|commit-msg hook|pre-push hook|lint-staged/i.test(t))
    return say("A git hook in this repository (a check that runs before git does) stopped it. Fix what it reports in the details, then try again.");
  if (/No space left on device|ENOSPC|Disk quota exceeded/i.test(t))
    return say("The disk is full. Free up some space, then try again.");
  if (/Permission denied|insufficient permission|Operation not permitted|Read-only file system/i.test(t))
    return say("Git isn't allowed to change some files here. Check who owns the repository's files (files created with sudo are a common cause), then try again.");

  // The network.
  if ((m = /Could not resolve host(?:name)?:? '?([^\s:'"]+)/i.exec(t)) || /Temporary failure in name resolution|EAI_AGAIN/i.test(t))
    return say(`Couldn't find ${m ? m[1] : R}. Check your internet or VPN connection, then try again.`);
  if (/SSL certificate problem|certificate verify failed|server certificate verification failed/i.test(t))
    return say(`Couldn't make a secure connection to ${R}: its certificate couldn't be checked. A proxy or VPN can cause this. Check your network settings, then try again.`);
  if (/Failed to connect|Connection refused|Connection timed out|Operation timed out|Network is unreachable|Connection reset|ssh: connect to host|early EOF|remote end hung up unexpectedly|RPC failed|gnutls_handshake|SSL_connect|SSL_ERROR|Could not connect/i.test(t))
    return say(`Couldn't reach ${R}. Check your internet or VPN connection, then try again.`);
  if (/Could not read from remote repository/i.test(t))
    return say(`Couldn't talk to ${R}. Check your connection and that you still have access to the repository, then try again.`);
  if (TIMED_OUT.test(t))
    return say("Git took too long and was stopped. A slow network or a very large repository can cause this. Try again.");

  return say(detail
    ? "Git's own message is shown below. Try again, or run the same command in a terminal for more."
    : `Git stopped without saying why${code != null ? ` (exit code ${code})` : ""}. Try the same command in a terminal to see more.`);
}

// ── herdr-core (hc) ───────────────────────────────────────────────────────────

/**
 * An hc failure in words. `action`: as it reads after "Couldn't" ("send the message"). `agent`:
 * what to call the agent ("Claude Code"). `about: "machine"` for `hc machine …` commands, which
 * fail on ssh and the other machine's setup rather than on a terminal.
 */
export function humanizeHc(r, action, { agent = "the agent", about = "terminal" } = {}) {
  const t = textOf(r);
  const e = hcErrorOf(t);
  const code = exitOf(r);
  const kind = e?.kind ?? { 3: "not_found", 7: "needs_target", 9: "blocked", 10: "status_mismatch", 11: "finished" }[code] ?? null;
  const msg = e ? `${e.message} ${e.hint ?? ""}` : t;
  const title = action ? `Couldn't ${action}` : "herdr-core couldn't do that";
  const say = (body) => ({ title, body, detail: detailOf(r) });
  const A = cap(agent);
  if (!isResult(r) && TIMED_OUT.test(t)) return say("herdr-core didn't answer in time. Try again in a moment.");
  if (about === "machine") {
    if (/Permission denied|publickey|Too many authentication failures|Host key verification failed|needs_login|needs a login/i.test(msg))
      return say("The machine didn't accept your SSH login. Check that ssh to it works in a terminal (or run its hc machine login), then try again.");
    if (/herdr-core is not installed/i.test(msg))
      return say("herdr-core isn't installed on that machine. Install it there (Settings → Machines shows how), then try again.");
    if (/Could not resolve hostname|Connection refused|Connection timed out|No route to host|Host is unreachable|is unreachable|Network is unreachable/i.test(msg))
      return say("The machine can't be reached. Check that it's switched on and that ssh to it works, then try again.");
    if (kind === "not_found" || /no machine\b/i.test(msg))
      return say("Herdr doesn't know a machine by that name any more. Add it again from Settings → Machines.");
  }
  if (kind === "blocked" || /\bis blocked\b/i.test(msg)) return say(`${A} is waiting for your answer in its terminal. Answer it there, then try again.`);
  if (kind === "status_mismatch" || /\b(is working|still working|is busy)\b/i.test(msg)) return say(`${A} is busy with a turn. Wait until it finishes, then try again.`);
  if (kind === "finished" || /\bhas finished\b|\bhas exited\b/i.test(msg)) return say("The program in that terminal has ended. Start a new session, then try again.");
  if (kind === "not_found" || /no terminal\b|bad terminal address|unknown (terminal|address)/i.test(msg))
    return say("That terminal is gone: it was closed, or its program ended. Pick another agent, or start a new one.");
  if (kind === "usage" || /unexpected argument|unknown option|unrecognized option|invalid value/i.test(msg))
    return say("herdr-core didn't accept an option Agent Lens sent, so it may be out of date. Run hc update in a terminal, then try again.");
  if (AWAY.test(msg)) return say("The machine this agent runs on can't be reached right now. Check that it's online (Settings → Machines), then try again.");
  if (/Connection refused|core closed the connection|core stopped|no core\b|server start|not running|could not connect|os error (2|111)\b/i.test(msg))
    return say("herdr-core, which runs your terminals, isn't answering. Run hc server start in a terminal, then try again.");
  if (TIMED_OUT.test(msg)) return say("herdr-core didn't answer in time. Try again in a moment.");
  return say("herdr-core reported a problem; its own message is shown below. Try again in a moment.");
}

// ── Claude Code (claude -p) ───────────────────────────────────────────────────

/** A `claude -p` failure in words. `minutes`: the time limit it ran under, when one stopped it. */
export function humanizeClaude(r, { minutes = null } = {}) {
  const t = textOf(r);
  const code = exitOf(r);
  const detail = detailOf(r);
  const say = (title, body) => ({ title, body, detail });
  let m;
  if (code === 127 || (!isResult(r) && /command not found|claude: not found|No such file or directory/i.test(t)))
    return say("Couldn't start Claude Code", "The claude command wasn't found. Install Claude Code, or make sure claude is on your PATH, then try again.");
  if (code === 124 || (!isResult(r) && TIMED_OUT.test(t)))
    return say("Claude didn't answer in time", `It was stopped after ${minutes ? `${minutes} minutes` : "the time limit"}. Try again, or ask about a smaller part of the change.`);
  if (/Argument list too long|E2BIG|os error 7\b/i.test(t))
    return say("This is too big to send to Claude", "Ask about a smaller part, such as one file or a few lines.");
  if (TOO_LARGE.test(t) && !isResult(r))
    return say("Claude's answer was too long to read", "Ask about a smaller part of the change.");
  if (isResult(r) && (code === 130 || code === 137 || code === 143))
    return say("Claude was stopped before it finished", "The run was cancelled, for example because Herdr reloaded Agent Lens. Try again.");
  if (/OAuth token (has )?expired|token (has )?expired|session expired/i.test(t))
    return say("Your Claude Code sign-in has expired", "Run claude in a terminal and type /login, then try again.");
  if (/not logged in|Invalid API key|please run \/login|run `?\/login|authentication_error|\b401\b/i.test(t))
    return say("Claude Code isn't signed in", "Run claude in a terminal and type /login, then try again.");
  if (/credit balance is too low/i.test(t))
    return say("Your Anthropic credit balance is too low", "Add credits to your account, then try again.");
  if (/usage limit|limit reached|out of (extra )?usage|5-hour limit|weekly limit/i.test(t)) {
    let when = null;
    if ((m = /usage limit reached\|(\d{9,})/i.exec(t))) when = new Date(Number(m[1]) * 1000).toTimeString().slice(0, 5);
    else if ((m = /resets? (?:at )?([^\n·|]+?)(?:\.|$|\n)/im.exec(t))) when = m[1].trim();
    return say("Claude usage limit reached", when ? `Your plan's limit is used up until it resets at ${when}. Try again after that.` : "Your plan's limit is used up for now. Try again after it resets.");
  }
  if (/rate.?limit|\b429\b|Too many requests/i.test(t))
    return say("Claude is getting too many requests", "Wait a minute, then try again.");
  if (/overloaded|\b529\b/i.test(t))
    return say("Claude is overloaded right now", "This is on Anthropic's side, not your setup. Wait a moment, then try again.");
  if (/API Error: 5\d\d|\b50[0234]\b|Internal server error|Service Unavailable|Bad Gateway|"type":"api_error"/i.test(t))
    return say("Claude's service had a problem", "This is on Anthropic's side, not your setup. Wait a moment, then try again.");
  if (/ENOTFOUND|ECONNREFUSED|ECONNRESET|ETIMEDOUT|EAI_AGAIN|getaddrinfo|fetch failed|Connection error|Unable to connect|socket hang up|network error|certificate/i.test(t))
    return say("Couldn't reach Claude", "Check your internet or VPN connection, then try again.");
  if (/unknown option|error: option .*is invalid|Allowed choices are|unexpected argument|unknown argument/i.test(t))
    return say("Claude Code didn't accept an option", "Agent Lens uses options your Claude Code doesn't know, so it may be out of date. Run claude update in a terminal, then try again.");
  if (!isResult(r) && AWAY.test(t))
    return say("Couldn't reach the machine", "The machine this repository is on can't be reached right now. Check that it's connected, then try again.");
  if (isResult(r) && code == null)
    return say("Claude was stopped before it finished", "The run was cancelled, for example because Herdr reloaded Agent Lens. Try again.");
  return say("Claude couldn't answer", `Claude Code stopped with an error${code != null ? ` (exit code ${code})` : ""}. Try again; if it keeps failing, run claude in a terminal to see what's wrong.`);
}

// ── Anything else ─────────────────────────────────────────────────────────────

/**
 * Any thrown error or failed result in words. Hands git, hc and Claude failures to their own
 * helpers; otherwise says what it can. `action`: as it reads after "Couldn't".
 */
export function humanizeError(e, action, opts = {}) {
  const t = textOf(e);
  if (hcErrorOf(t)) return humanizeHc(e, action, opts);
  if (/^(fatal|error): |^CONFLICT\b|\bgit\b|\.git\//im.test(t)) return humanizeGit(e, action, opts);
  const title = action ? `Couldn't ${action}` : "Something went wrong";
  const say = (body) => ({ title, body, detail: detailOf(e) });
  if (TIMED_OUT.test(t)) return say("It took too long and was stopped. Try again.");
  if (TOO_LARGE.test(t)) return say("The output was too large to read (over 8 MB).");
  if (/Argument list too long|E2BIG|os error 7\b/i.test(t)) return say("What Agent Lens tried to send was too large. Try a smaller part.");
  if (AWAY.test(t)) return say("The machine it runs on can't be reached right now. Check that it's connected, then try again.");
  if (/No space left on device|ENOSPC/i.test(t)) return say("The disk is full. Free up some space, then try again.");
  if (/Permission denied|EACCES|Operation not permitted/i.test(t)) return say("Agent Lens isn't allowed to read or write a file it needs. Check the file's permissions, then try again.");
  if (NO_START.test(t)) return say("A program or folder it needs wasn't found. The folder may have moved, or the program isn't installed.");
  return say(detailOf(e) ? "Try again in a moment. The details below say what failed." : "Try again in a moment.");
}
