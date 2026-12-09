#!/usr/bin/env bash
# Gives the server-alert function the Supabase access token it needs to restart the project
# (function secret MONITOR_MANAGEMENT_TOKEN) while AUTO_RESTART is "on", and takes it away when not.
# Env: SUPABASE_ACCESS_TOKEN, SUPABASE_PROJECT_REF, AUTO_RESTART. Never prints the token.
set -euo pipefail
api="https://api.supabase.com/v1/projects/$SUPABASE_PROJECT_REF/secrets"
auth=(-H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN")
have=$(curl -sf -m 30 "${auth[@]}" "$api" | jq -r '.[] | select(.name=="MONITOR_MANAGEMENT_TOKEN") | .value // ""') \
  || { echo "::warning::Couldn't read function secrets; the monitor's restart key is unchanged."; exit 0; }
want=$(printf '%s' "$SUPABASE_ACCESS_TOKEN" | sha256sum | cut -c1-64)
if [ "${AUTO_RESTART:-}" = on ]; then
  if [ "$have" = "$want" ]; then echo "Restart key is current."; exit 0; fi
  curl -sf -o /dev/null -m 30 -X POST "${auth[@]}" -H 'content-type: application/json' "$api" \
    -d "$(jq -n --arg v "$SUPABASE_ACCESS_TOKEN" '[{name:"MONITOR_MANAGEMENT_TOKEN", value:$v}]')"
  echo "Restart key set."
elif [ -n "$have" ]; then
  curl -sf -o /dev/null -m 30 -X DELETE "${auth[@]}" -H 'content-type: application/json' "$api" \
    -d '["MONITOR_MANAGEMENT_TOKEN"]'
  echo "Auto-restart is off: restart key removed."
else
  echo "Auto-restart is off."
fi
