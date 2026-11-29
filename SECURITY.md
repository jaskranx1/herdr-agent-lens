# Security

Agent Lens is a Herdr mod: it runs inside Herdr with your user's permissions. What it runs and
reads is listed in the README under "What it can access".

## Reporting a problem

Please report security issues privately through GitHub: **Security → Report a vulnerability**
on this repository. Don't open a public issue for them. Include what you saw, the steps to
reproduce, and your Herdr and OS versions.

## Design rules this repo keeps

- No web requests from the mod (`fetch` is not used).
- Shell snippets get every path and value as an argument (`"$1"`, `"$@"`), never by pasting
  it into the script text.
- `git` reads run with repository-configured programs turned off (`core.fsmonitor=false`,
  `--no-ext-diff`, `--no-textconv`, `--no-optional-locks`). Git writes happen only on a click,
  one at a time, with every value passed as an argument (branch, tag, remote and stash names are
  checked first and can't start with `-`), `GIT_TERMINAL_PROMPT=0` so nothing waits on a hidden
  password prompt, and `GIT_EDITOR=true` so nothing waits on an editor. The only force-push is
  **Push (Force)**, after a confirm, with `--force-with-lease`. Destructive actions (discard, force
  delete, drop stash, delete on the remote, revert) ask first.
- The Git panel refuses to commit, push, publish or `git init` a home folder, and stops a commit
  or stage that would include files that look private (SSH keys, .env, credentials, shell
  history). Clone accepts only https / ssh repository URLs or a GitHub owner/name, and never
  clones over an existing folder.
- Links open only `https://github.com/<owner>/<repo>/…` built from a validated remote URL.
- `claude -p` runs only on click, read-only (`Read`, `Grep`, `Glob`), without MCP servers,
  project settings, hooks or a saved session; answers are labelled AI-generated.
- Nothing personal is stored in the repository: state lives in Herdr's own `shared.json`,
  `localStorage` and `data/` folders on each machine.
