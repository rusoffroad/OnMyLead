#!/usr/bin/env bash
# Opens, keeps or closes the `server-down` issue for .github/workflows/server-monitor.yml, and
# decides whether the restart job runs. Inputs: DOWN (comma list, empty = all up), the probe's
# details in $DETAILS_FILE or the step output, GH_TOKEN, GITHUB_REPOSITORY, LABEL, AUTO_RESTART.
set -euo pipefail
out=${GITHUB_OUTPUT:-/dev/stdout}
repo=$GITHUB_REPOSITORY
now=$(date -u +%FT%TZ)
central=$(TZ=America/Chicago date '+%-I:%M %p %Z')

gh api "repos/$repo/labels" -f name="$LABEL" -f color=B60205 -f description="Server monitor: a server is down" >/dev/null 2>&1 || true
open=$(gh api "repos/$repo/issues?labels=$LABEL&state=open&per_page=1" --jq '.[0].number // empty')
url() { echo "https://github.com/$repo/issues/$1"; }

if [ -z "${DOWN:-}" ]; then
  if [ -n "$open" ]; then
    gh api "repos/$repo/issues/$open/comments" -f body="Back up at $central: every check passes again. Closing." >/dev/null
    gh api -X PATCH "repos/$repo/issues/$open" -f state=closed -f state_reason=completed >/dev/null
    echo "Recovered; closed #$open"
    title=$(gh api "repos/$repo/issues/$open" --jq .title)
    [[ "$title" == *"(test)"* ]] || { echo "notify=up"; echo "issue_url=$(url "$open")"; } >> "$out"
  else
    echo "All up"
  fi
  echo "restart=no" >> "$out"
  exit 0
fi

details=$(printf '%s' "${DETAILS:-}")
if [ -z "$open" ]; then
  body=$(cat <<BODY
@rusoffroad OnMyLead server down since about $central ($now).

Failing (each tried 3 times, 30 seconds apart):
$details

What riders see: the app and onmylead.com can't load rides, maps data or sign in, and the Admin Dashboard says "Network request timed out".

$( [ "${AUTO_RESTART:-}" = on ] && [[ "$DOWN" =~ Data\ API|Sign-in ]] && [[ "$DOWN" != *"(test)"* ]] && echo "If it is still down on the next check (5 to 15 minutes), the monitor restarts the Supabase project by itself." || echo "Fix: Supabase → Settings → General → Restart project (about 5 minutes)." )

This issue closes itself when the checks pass again. docs/server-monitor.md
BODY
)
  n=$(gh api "repos/$repo/issues" -f title="Server down: $DOWN" -f body="$body" -f "labels[]=$LABEL" --jq .number)
  echo "Opened #$n"
  notify=down; [[ "$DOWN" == *"(test)"* ]] && notify=test
  { echo "issue=$n"; echo "restart=no"; echo "notify=$notify"; echo "issue_url=$(url "$n")"; } >> "$out"
  exit 0
fi

# Still down. Restart once the outage has lasted a check, if switched on, at most once an hour,
# and only for the Supabase checks (a restart can't fix the website server).
echo "Still down (#$open)"
restart=no
if [ "${AUTO_RESTART:-}" = on ] && [[ "$DOWN" =~ Data\ API|Sign-in ]] && [[ "$DOWN" != *"(test)"* ]]; then
  last=$(gh api "repos/$repo/issues/comments?since=$(date -u -d '-60 min' +%FT%TZ)&per_page=100" \
    --jq "[.[] | select(.body | startswith(\"<!-- auto-restart -->\"))] | length")
  [ "${last:-0}" = 0 ] && restart=yes
fi
{ echo "issue=$open"; echo "restart=$restart"; echo "issue_url=$(url "$open")"; } >> "$out"
