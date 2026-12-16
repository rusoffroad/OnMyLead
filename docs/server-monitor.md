# Server monitor

The **Server monitor** checks the live OnMyLead servers every minute and tells Chris when one goes
down and when it is back. Added 2026-12-09 after the Supabase data API froze (every app request and
the Admin Dashboard sign-in timed out with "Network request timed out" while the database itself was
healthy; a full project restart fixed it).

## How it runs

- **Every minute, inside Supabase (main):** pg_cron job `onmylead-server-monitor` calls
  `server_monitor_tick()` (migration `20261209100000_server_monitor.sql`), which posts
  `{"action":"check"}` through pg_net to the `server-alert` Edge Function with the
  `x-onmylead-push-secret` header (same Vault secrets as ride chat push and the web events finder).
  The function runs the checks, keeps its state in `server_monitor_state` over a direct database
  connection (`SUPABASE_DB_URL`, so it works while the data API is frozen) and decides what to do
  (`nextMonitorState` in `_shared/server-alert.ts`, deno tests in `server-alert_test.ts`).
  Supabase's scheduler, Edge Functions and the database kept working during the 2026-12-09 freeze.
- **Hourly backup, GitHub** (`.github/workflows/server-monitor.yml`): covers Supabase being down as a
  whole, which the inside monitor can't report. It opens one `server-down` issue that @-mentions
  `rusoffroad` and closes it when the checks pass. GitHub's schedule for this repo ran hours late on
  2026-12-09, which is why it is not the main clock. It also sends test alerts.

## What it checks

| Check | Request | Catches |
|---|---|---|
| Data API | `POST /rest/v1/rpc/public_app_settings` (the app's first call) | PostgREST frozen or its pool stuck (PGRST002/PGRST003), database down |
| Sign-in | `GET /auth/v1/health` | Supabase Auth down |
| Website | `https://onmylead.com/` | Website server down |
| Admin Dashboard page | `https://onmylead.com/admin` | Website server down |

The every-minute monitor gives each request 12 seconds, tries a failed one once more 2 seconds later, and counts a server as down after 3 failed
minutes in a row, and back up after 2 good minutes. The GitHub backup tries each 3 times, 30 seconds
apart. Both use only the public key the website already ships with.

## How Chris hears about it

- **Email and Basecamp push** (the same channels as the Pro signup alerts): a Resend email to
  `PRO_ALERTS_TO` (else `CONTACT_TO`) and a post to `PRO_ALERTS_WEBHOOK`, when a server goes down
  (about 3 minutes in), when it is back, and when the monitor restarts Supabase. One alert per
  outage. Basecamp answers 400 for `server_*` events until the Basecamp project accepts them.
- **GitHub issue** from the hourly backup, as above. The first test (2026-12-09) showed GitHub's
  mention email didn't reach Chris, which is why email goes through Resend.

## Automatic restart

Chris chose (2026-12-09) "Alert me and auto-restart". It is on while repo variable
`MONITOR_AUTO_RESTART` = `on`: each Update server run (`.github/scripts/server-monitor-key.sh`) then
gives the function the production `SUPABASE_ACCESS_TOKEN` as its `MONITOR_MANAGEMENT_TOKEN` secret,
and removes that secret when the variable is anything else (alerts keep working). Changing the
variable takes effect on the next Update server run (run it by hand to apply it now).

With the key set, when the Data API or Sign-in has been down for 10 minutes the function calls the
Management API (`POST /v1/projects/{ref}/restart`) and emails Chris that it did. At most once an
hour. Never for a website-only outage (a Supabase restart can't fix that). The GitHub backup can
also restart, on its second hourly run of an outage, at most once an hour.

A restart takes about 5 minutes and riders can't load data during it (they couldn't anyway).

## Testing the alert

Actions → Server monitor → Run workflow → simulate `down` opens a test issue and sends a test
email and push (nothing is checked or restarted; tests never restart), then simulate `up` closes
the issue quietly.

## If it goes off

1. The email lists what failed and the HTTP status. `select * from server_monitor_state` shows the
   monitor's state; Edge Function logs for `server-alert` show each check.
2. Data API or Sign-in: the auto-restart handles it. If restarts are off or it doesn't recover,
   Supabase → Settings → General → Restart project. A Fast database reboot alone did not fix the
   2026-12-09 freeze.
3. Website: check https://onmylead.com/deploy-status.json and the server (docs/server-updates.md).

## Past alerts

- **2026-12-16, 07:08–07:14 UTC (1:08–1:14 AM CST):** Website only (`/` gave no answer in 12 s);
  the Data API, Sign-in and the app kept working and nothing was restarted (as designed). No
  website deploy ran then (last deploy 10:33 UTC). The down email wrongly said riders couldn't load
  rides or sign in; a website-only alert now says the app keeps working.
  Server logs (read from the Mac): the web server was healthy the whole time (its health check
  answered 200 every 30 s, 85% idle, no restart). 4 of the monitor's 10 page requests from 07:08 to
  07:12 never reached it and others arrived 7 to 12 s late: a short network problem between
  Supabase and the server (through Cloudflare), not an outage. Fix: each check now retries once
  before it counts as failed (PR for 2026-12-16).
