# Server monitor

**Server monitor** (`.github/workflows/server-monitor.yml`) checks the live OnMyLead servers every
5 minutes and tells Chris when one goes down and when it is back. Added 2026-12-09 after the
Supabase data API froze (every app request and the Admin Dashboard sign-in timed out with
"Network request timed out" while the database itself was healthy; a full project restart fixed it).

## What it checks

Each check is tried 3 times, 30 seconds apart, and only counts as down when all 3 fail
(`.github/scripts/server-monitor-probe.sh`):

| Check | Request | Catches |
|---|---|---|
| Data API | `POST /rest/v1/rpc/public_app_settings` (the app's first call) | PostgREST frozen or its pool stuck (PGRST002/PGRST003), database down |
| Sign-in | `GET /auth/v1/health` | Supabase Auth down |
| Website | `https://onmylead.com/` | Website server down |
| Admin Dashboard page | `https://onmylead.com/admin` | Website server down |

It uses only the public key the website already ships with, so it can't change anything.

## How Chris hears about it

- **Down:** one GitHub issue labelled `server-down`, titled with what failed, that @-mentions
  `rusoffroad`. GitHub emails it and pushes it to the GitHub app. Later checks that are still down
  add nothing, so there is one alert per outage.
- **Back up:** the monitor comments "Back up" and closes the issue.
- GitHub's schedule runs every 5 minutes but can start a few minutes late, so an alert usually
  arrives 5 to 15 minutes after the server goes down.

## Automatic restart

Chris chose (2026-12-09) "Alert me and auto-restart". With repo variable `MONITOR_AUTO_RESTART` =
`on`: when the Data API or Sign-in is still down on the check after the issue opened, the
**Restart Supabase** job calls the Management API (`POST /v1/projects/{ref}/restart`) with the
`production` environment's `SUPABASE_ACCESS_TOKEN`, then comments on the issue. At most once an
hour. It never restarts for a website-only outage (a Supabase restart can't fix that). Set the
variable to anything else to stop restarts; alerts keep working.

A restart takes about 5 minutes and riders can't load data during it (they couldn't anyway).

## Testing the alert

Actions → Server monitor → Run workflow → simulate `down` opens a test issue (nothing is checked
or restarted; tests never restart), then simulate `up` closes it.

## If it goes off

1. Open the issue: it lists what failed and the HTTP status (or "no answer in 15 s").
2. Data API or Sign-in: the auto-restart handles it. If restarts are off or it doesn't recover,
   Supabase → Settings → General → Restart project. A Fast database reboot alone did not fix the
   2026-12-09 freeze.
3. Website: check https://onmylead.com/deploy-status.json and the server (docs/server-updates.md).
