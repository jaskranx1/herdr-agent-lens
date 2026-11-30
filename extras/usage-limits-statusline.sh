#!/bin/sh
# Claude Code status line for Agent Lens (Herdr): saves the plan's 5-hour and weekly usage
# (`rate_limits` in the status line input) to ~/.claude/usage-limits.json, where Agent Lens's
# Agent card reads it. Claude Code only sends `rate_limits` for Claude.ai plans, after the
# session's first reply; until then the last saved figures stay.
#
# Alone it prints nothing, so the terminal looks the same as without a status line. Given a
# command, it runs that with the same input and shows its output: keep a status line you already
# have by putting it after this script, e.g.
#   "command": "sh ~/.claude/usage-limits-statusline.sh bash ~/.claude/my-statusline.sh"
# Remove: put your old "statusLine" back in ~/.claude/settings.json (or delete it).
in=$(cat)
out="$HOME/.claude/usage-limits.json"
tmp="$out.$$"
if printf '%s' "$in" | jq -c --argjson now "$(date +%s)" 'select(.rate_limits != null) | {at: $now, rate_limits}' > "$tmp" 2>/dev/null && [ -s "$tmp" ]; then
  mv -f "$tmp" "$out"
else
  rm -f "$tmp"
fi
[ $# -gt 0 ] && printf '%s' "$in" | "$@"
exit 0
