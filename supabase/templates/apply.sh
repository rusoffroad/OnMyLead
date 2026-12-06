#!/usr/bin/env bash
# Puts the live sign-in emails (build.mjs LIVE) and their sender on the Supabase project.
# Run by the "Update server" workflow when supabase/templates changes (docs/server-updates.md).
# Needs SUPABASE_ACCESS_TOKEN and SUPABASE_PROJECT_REF. Changes only the fields build.mjs --live
# prints: the sender name and address and the live templates. SMTP host, user and password stay.
set -euo pipefail
api="https://api.supabase.com/v1/projects/${SUPABASE_PROJECT_REF}/config/auth"
auth=(-H "Authorization: Bearer ${SUPABASE_ACCESS_TOKEN}")

# Custom templates only go out through custom SMTP; without it Supabase's own mailer would be used.
host=$(curl -fsS "${auth[@]}" "$api" | jq -r '.smtp_host // empty')
[ -n "$host" ] || { echo "::error::Custom SMTP isn't set on the project, so the sign-in emails weren't changed."; exit 1; }

body=$(node "$(dirname "$0")/build.mjs" --live)
curl -fsS -X PATCH "${auth[@]}" -H 'Content-Type: application/json' --data-binary "$body" "$api" > /dev/null

# Check the server kept what was sent.
curl -fsS "${auth[@]}" "$api" > /tmp/auth-config.json
for key in $(jq -r 'keys[]' <<<"$body"); do
  [ "$(jq -r --arg k "$key" '.[$k]' <<<"$body")" = "$(jq -r --arg k "$key" '.[$k]' /tmp/auth-config.json)" ] \
    || { echo "::error::Supabase didn't keep $key."; exit 1; }
done
echo "Sign-in emails live: sender $(jq -r '.smtp_sender_name + " <" + .smtp_admin_email + ">"' <<<"$body"), templates: $(jq -r '[keys[] | select(startswith("mailer_subjects_")) | ltrimstr("mailer_subjects_")] | join(", ")' <<<"$body")."
