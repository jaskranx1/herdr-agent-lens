#!/bin/sh
# A small project stopped in the middle of a merge, to try Agent Lens's conflict resolver
# (Changes mode). Run it again any time to start over.
#
#   sh extras/merge-conflict-demo.sh            # makes ~/merge-demo
#   sh extras/merge-conflict-demo.sh ~/elsewhere
#
# Then open that folder as a project in Herdr and pick Changes. What's in it:
#   src/auth/token.ts  two conflicts: one real choice (both sides rewrote isExpired), and one that
#                      "Resolve simple" settles (each side changed a different line)
#   src/config.ts      one conflict "Resolve simple" settles line by line
#   web/legacy-login.md deleted on the incoming branch, changed on main: Keep file or Delete file
#   src/api/client.ts  changed only on the incoming branch: merged by git, shown as a normal diff
# Commits are made as "Demo <demo@example.com>" in this repository only.
set -e
dir=${1:-$HOME/merge-demo}
if [ -e "$dir" ] && [ ! -f "$dir/.merge-demo" ]; then
  echo "$dir exists and isn't a merge demo: pick another folder." >&2
  exit 1
fi
rm -rf "$dir"
mkdir -p "$dir/src/auth" "$dir/src/api" "$dir/web"
cd "$dir"
touch .merge-demo
git init -q -b main
git config user.name Demo
git config user.email demo@example.com
printf '.merge-demo\n' > .gitignore

cat > src/auth/token.ts <<'EOF'
import { session } from "./session";

/** True once the token can no longer be used. */
export function isExpired(token: { exp: number }) {
  const now = Date.now();
  return now > token.exp;
}

/**
 * When to ask for a new token: a little before it runs out, so a request
 * started now doesn't fail half way. The margin is in the same unit as exp,
 * and the unit is shown in the settings screen next to it.
 *
 * Used by the API client before every request.
 */
export function needsRefresh(token: { exp: number }) {
  const margin = 60;
  const unit = "seconds";
  return isExpired({ exp: token.exp - margin });
}

export { session };
EOF
cat > src/config.ts <<'EOF'
export const LIMITS = {
  retries: 3,
  timeout: 3000,
  backoff: "linear",
};
EOF
cat > src/api/client.ts <<'EOF'
import { LIMITS } from "../config";

export async function get(url: string) {
  return fetch(url, { signal: AbortSignal.timeout(LIMITS.timeout) });
}
EOF
cat > web/legacy-login.md <<'EOF'
# Legacy login

The old cookie login, kept for the mobile app.
EOF
git add -A
git commit -qm "Token helpers and config"

# The incoming branch: allow for clock skew, slower timeouts, retire the legacy docs.
git checkout -qb feature/clock-skew
cat > src/auth/token.ts <<'EOF'
import { session } from "./session";

const SKEW = 30;

/** True once the token can no longer be used. */
export function isExpired(token: { exp: number }) {
  const now = Date.now();
  return now >= token.exp - SKEW;
}

/**
 * When to ask for a new token: a little before it runs out, so a request
 * started now doesn't fail half way. The margin is in the same unit as exp,
 * and the unit is shown in the settings screen next to it.
 *
 * Used by the API client before every request.
 */
export function needsRefresh(token: { exp: number }) {
  const margin = 60;
  const unit = "s";
  return isExpired({ exp: token.exp - margin });
}

export { session };
EOF
cat > src/config.ts <<'EOF'
export const LIMITS = {
  retries: 3,
  timeout: 8000,
  backoff: "linear",
};
EOF
cat > src/api/client.ts <<'EOF'
import { LIMITS } from "../config";

export async function get(url: string, retries = LIMITS.retries) {
  for (let i = 0; ; i++) {
    try { return await fetch(url, { signal: AbortSignal.timeout(LIMITS.timeout) }); }
    catch (e) { if (i >= retries) throw e; }
  }
}
EOF
git rm -q web/legacy-login.md
git commit -qam "Allow for clock skew, slower networks"

# main moved on meanwhile: seconds instead of milliseconds, more retries, a note in the docs.
git checkout -q main
cat > src/auth/token.ts <<'EOF'
import { session } from "./session";

/** True once the token can no longer be used. */
export function isExpired(token: { exp: number }) {
  const now = Date.now() / 1000;
  return now >= token.exp;
}

/**
 * When to ask for a new token: a little before it runs out, so a request
 * started now doesn't fail half way. The margin is in the same unit as exp,
 * and the unit is shown in the settings screen next to it.
 *
 * Used by the API client before every request.
 */
export function needsRefresh(token: { exp: number }) {
  const margin = 120;
  const unit = "seconds";
  return isExpired({ exp: token.exp - margin });
}

export { session };
EOF
cat > src/config.ts <<'EOF'
export const LIMITS = {
  retries: 5,
  timeout: 3000,
  backoff: "linear",
};
EOF
cat > web/legacy-login.md <<'EOF'
# Legacy login

The old cookie login, kept for the mobile app until version 4.
EOF
git commit -qam "Use seconds, retry more"

git merge feature/clock-skew >/dev/null 2>&1 || true
echo "Ready: $dir is in the middle of merging feature/clock-skew into main."
git status --short
