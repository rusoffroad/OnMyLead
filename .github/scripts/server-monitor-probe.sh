#!/usr/bin/env bash
# Probes the live servers for .github/workflows/server-monitor.yml. Writes `down` (a comma list of
# what failed, empty when all is well) and `details` to $GITHUB_OUTPUT. A check counts as down only
# when all 3 tries, 30 s apart, fail, so one slow answer never alerts.
# SIMULATE=down|up fakes the result (tests the alert without touching anything).
set -uo pipefail
out=${GITHUB_OUTPUT:-/dev/stdout}
TRIES=${TRIES:-3}
GAP=${GAP:-30}

# name|method|url|expected status
checks=(
  "Data API|POST|$SUPABASE_URL/rest/v1/rpc/public_app_settings|200"
  "Sign-in|GET|$SUPABASE_URL/auth/v1/health|200"
  "Website|GET|https://onmylead.com/|200"
  "Admin Dashboard page|GET|https://onmylead.com/admin|200"
)

probe() { # method url -> "status seconds"
  curl -s -o /dev/null -m 15 -w '%{http_code} %{time_total}' -X "$1" \
    -H "apikey: $SUPABASE_PUBLISHABLE_KEY" -H 'content-type: application/json' \
    $([ "$1" = POST ] && echo "-d {}") "$2" 2>/dev/null || true
}

down=(); details=()
if [ "${SIMULATE:-}" = down ]; then
  down=("Data API (test)"); details=("Data API (test): simulated, nothing was checked")
elif [ "${SIMULATE:-}" != up ]; then
  for c in "${checks[@]}"; do
    IFS='|' read -r name method url want <<<"$c"
    ok=no; last=""
    for i in $(seq 1 "$TRIES"); do
      r=$(probe "$method" "$url"); last=${r:-"000 timeout"}
      [ "${r%% *}" = "$want" ] && { ok=yes; break; }
      [ "$i" -lt "$TRIES" ] && sleep "$GAP"
    done
    code=${last%% *}; [ "$code" = 000 ] && code="no answer in 15 s"
    if [ $ok = yes ]; then echo "OK   $name ($last s)"
    else echo "DOWN $name: $code"; down+=("$name"); details+=("$name: $code ($url)"); fi
  done
fi

{
  echo "down=$(IFS=,; echo "${down[*]:-}")"
  echo "details<<EOF_DETAILS"; printf -- '- %s\n' "${details[@]}"; echo "EOF_DETAILS"
} >> "$out"
