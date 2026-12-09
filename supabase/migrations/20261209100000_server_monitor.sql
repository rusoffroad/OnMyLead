-- Server monitor, every minute from Supabase's own scheduler (docs/server-monitor.md).
--
-- Chris 2026-12-09, after the data API froze and the Admin Dashboard timed out: "add a monitor to
-- tell me when they go down in the future", and chose "Alert me and auto-restart". GitHub's
-- schedule for this repo runs hours late, but pg_cron kept running through that freeze, so pg_cron
-- calls the server-alert Edge Function every minute ({"action":"check"}). The function checks the
-- data API, sign-in, onmylead.com and /admin, emails Chris (and Basecamp push) when something has
-- been down 3 minutes and when it is back, and restarts the project after 10 minutes of a data API
-- or sign-in outage (at most hourly). It keeps its state in server_monitor_state through a direct
-- database connection, which works while the data API is frozen.
--
-- Uses the same Vault secrets as ride chat push and the web events finder (onmylead_push_url's
-- server, onmylead_push_secret). Without pg_cron, pg_net or those secrets nothing is scheduled.
-- Additive only: one table nobody else reads, one function, one cron job.

create table if not exists server_monitor_state (
  id int primary key check (id = 1),
  state jsonb not null default '{}'::jsonb,
  checked_at timestamptz not null default now()
);
alter table server_monitor_state enable row level security;
-- No policies: only the service connection (the Edge Function) reads or writes it.
revoke all on server_monitor_state from anon, authenticated;

create or replace function server_monitor_tick()
returns void language plpgsql security definer set search_path = public as $$
declare
  v_url text;
  v_secret text;
begin
  if to_regclass('vault.decrypted_secrets') is null or to_regnamespace('net') is null then return; end if;
  execute $q$select decrypted_secret from vault.decrypted_secrets where name = 'onmylead_push_url'$q$ into v_url;
  execute $q$select decrypted_secret from vault.decrypted_secrets where name = 'onmylead_push_secret'$q$ into v_secret;
  if v_url is null or v_secret is null then return; end if;
  execute $q$select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 50000)$q$
    using regexp_replace(v_url, '/functions/v1/.*$', '') || '/functions/v1/server-alert',
          jsonb_build_object('action', 'check'),
          jsonb_build_object('Content-Type', 'application/json', 'x-onmylead-push-secret', v_secret);
exception when others then
  raise warning 'server_monitor_tick: %', sqlerrm;
end;
$$;
revoke execute on function server_monitor_tick() from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('onmylead-server-monitor', '* * * * *', 'select public.server_monitor_tick()');
  end if;
end $$;
