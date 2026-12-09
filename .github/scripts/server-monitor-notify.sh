#!/usr/bin/env bash
# Sends a Server monitor alert to Chris by email and Basecamp push through the server-alert Edge
# Function (supabase/functions/server-alert). Usage: server-monitor-notify.sh down|up|restarted|test
# Env: SUPABASE_ACCESS_TOKEN (production environment), SUPABASE_URL, FAILING, DETAILS, ISSUE_URL.
# The function's token is derived from the access token, and set as its SERVER_MONITOR_TOKEN secret
# through the Management API the first time it is refused, so nobody copies a secret by hand.
# Exit 1 when nothing reached Chris (the GitHub issue that @-mentions him is still there).
set -uo pipefail
state=$1
ref=${SUPABASE_URL#https://}; ref=${ref%%.*}
token=$(printf '%s:server-monitor' "$SUPABASE_ACCESS_TOKEN" | sha256sum | cut -c1-64)
body=$(jq -n --arg s "$state" --arg f "${FAILING:-}" --arg d "${DETAILS:-}" --arg u "${ISSUE_URL:-}" \
  '{state:$s, failing:$f, details:$d, issueUrl:$u}')

send() {
  curl -s -o /tmp/alert.json -w '%{http_code}' -m 30 -X POST "$SUPABASE_URL/functions/v1/server-alert" \
    -H 'content-type: application/json' -H "x-monitor-token: $token" -d "$body"
}

code=$(send)
if [ "$code" = 401 ]; then
  echo "Setting the function's token secret"
  curl -s -o /dev/null -w 'secret %{http_code}\n' -m 30 -X POST "https://api.supabase.com/v1/projects/$ref/secrets" \
    -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" -H 'content-type: application/json' \
    -d "$(jq -n --arg v "$token" '[{name:"SERVER_MONITOR_TOKEN", value:$v}]')"
  for i in 1 2 3 4 5 6; do sleep 15; code=$(send); [ "$code" = 401 ] || break; done
fi
echo "server-alert answered $code: $(cat /tmp/alert.json 2>/dev/null)"
[ "$code" = 200 ]
