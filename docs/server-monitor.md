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

- **Email and Basecamp push** (the same channels as the Pro signup alerts): the **Alert Chris** job
  calls the `server-alert` Edge Function, which sends a Resend email to `PRO_ALERTS_TO` (else
  `CONTACT_TO`) and posts to `PRO_ALERTS_WEBHOOK`. Sent when a server goes down, when it is back
  up, when the monitor restarts Supabase, and for a test. Edge Functions kept working while the
  data API was frozen on 2026-12-09. The function only accepts the monitor's token: the job derives
  it from the production `SUPABASE_ACCESS_TOKEN` and sets it as the function's
  `SERVER_MONITOR_TOKEN` secret through the Management API the first time it is refused.
- **Backup, GitHub:** one GitHub issue labelled `server-down`, titled with what failed, that @-mentions
  `rusoffroad`. GitHub emails it and pushes it to the GitHub app. Later checks that are still down
  add nothing, so there is one alert per outage.
- **Back up:** the monitor comments "Back up" and closes the issue.
- The first test (2026-12-09) showed the GitHub mention lands in Chris's GitHub inbox but its email
  didn't reach him, which is why email now goes through Resend as well.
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

Actions → Server monitor → Run workflow → simulate `down` opens a test issue and sends a test
email and push (nothing is checked or restarted; tests never restart), then simulate `up` closes
the issue quietly.

## If it goes off

1. Open the issue: it lists what failed and the HTTP status (or "no answer in 15 s").
2. Data API or Sign-in: the auto-restart handles it. If restarts are off or it doesn't recover,
   Supabase → Settings → General → Restart project. A Fast database reboot alone did not fix the
   2026-12-09 freeze.
3. Website: check https://onmylead.com/deploy-status.json and the server (docs/server-updates.md).
