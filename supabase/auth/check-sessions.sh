#!/usr/bin/env bash
# Read-only: shows the Supabase Auth settings that decide how long riders stay signed in, and
# warns when one of them would sign riders out on its own (docs/server-updates.md).
# Riders stay signed in until they sign out (Chris, 2026-12-07), so a time limit, an idle limit or
# one-device-at-a-time should all be off. Run by the "Update server" workflow; changes nothing and
# never fails the update. Needs SUPABASE_ACCESS_TOKEN and SUPABASE_PROJECT_REF.
set -uo pipefail
api="https://api.supabase.com/v1/projects/${SUPABASE_PROJECT_REF}/config/auth"
cfg=$(curl -fsS -H "Authorization: Bearer ${SUPABASE_ACCESS_TOKEN}" "$api") || { echo "::warning::Couldn't read the sign-in settings."; exit 0; }
jq '{jwt_exp, refresh_token_rotation_enabled, security_refresh_token_reuse_interval, sessions_timebox, sessions_inactivity_timeout, sessions_single_per_user}' <<<"$cfg"
on() { local v; v=$(jq -r --arg k "$1" '.[$k] // 0' <<<"$cfg"); [ "$v" != 0 ] && [ "$v" != false ] && [ "$v" != null ]; }
on sessions_timebox && echo "::warning::Supabase Auth has a session time limit (sessions_timebox): riders get signed out when it runs out."
on sessions_inactivity_timeout && echo "::warning::Supabase Auth has an idle limit (sessions_inactivity_timeout): riders who don't open the app for a while get signed out."
on sessions_single_per_user && echo "::warning::Supabase Auth allows one device at a time (sessions_single_per_user): signing in on the website signs the phone out."
exit 0
