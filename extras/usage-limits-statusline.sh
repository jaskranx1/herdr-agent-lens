#!/bin/sh
# Claude Code status line for Agent Lens (Herdr): saves the plan's 5-hour and weekly usage
# (`rate_limits` in the status line input) to ~/.claude/usage-limits.json, where Agent Lens's
# Session card reads it. Prints nothing, so the terminal looks the same as without a status line.
# Claude Code only sends `rate_limits` for Claude.ai plans, after the session's first reply; until
# then the last saved figures stay. Remove: delete "statusLine" from ~/.claude/settings.json.
out="$HOME/.claude/usage-limits.json"
tmp="$out.$$"
if jq -c --argjson now "$(date +%s)" 'select(.rate_limits != null) | {at: $now, rate_limits}' > "$tmp" 2>/dev/null && [ -s "$tmp" ]; then
  mv -f "$tmp" "$out"
else
  rm -f "$tmp"
fi
exit 0
