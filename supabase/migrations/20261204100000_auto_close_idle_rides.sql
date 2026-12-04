-- Auto-close rides left open (Chris, 2026-12-04): a ride still marked live with no activity for
-- 3 days after its date ends by itself. Activity = the ride's planned times, when it started, and
-- the newest track point (the time recorded in the point, not the row's updated_at, which batch
-- jobs touch), rider status, ride chat message or regroup point.
-- The ride's ended_at is set to that last activity (not the time of the sweep), so ride time,
-- miles, badges and referral rules see the real ride. Ending fires the usual triggers (credit
-- miles and badges); the ride-change push only fires for live/cancelled, so riders get no push.
-- Scheduled rides that never started are left as they are. Server only: no app change.

create or replace function ride_last_activity(p_ride uuid)
returns timestamptz language sql stable security definer set search_path = public as $$
  select greatest(
    r.meet_at, r.depart_at, r.expected_finish_at, r.started_at,
    (select max(to_timestamp((t.points -> -1 ->> 2)::double precision)) from ride_tracks t
      where t.ride_id = r.id and jsonb_typeof(t.points) = 'array' and jsonb_array_length(t.points) > 0
        and jsonb_typeof(t.points -> -1 -> 2) = 'number'),
    (select max(s.created_at) from rider_statuses s where s.ride_id = r.id),
    (select max(m.created_at) from ride_messages m where m.ride_id = r.id),
    (select max(g.created_at) from regroup_points g where g.ride_id = r.id))
  from rides r where r.id = p_ride;
$$;
revoke execute on function ride_last_activity(uuid) from public, anon, authenticated;

create or replace function auto_close_idle_rides(p_idle interval default interval '3 days')
returns int language plpgsql security definer set search_path = public as $$
declare
  r record;
  v_n int := 0;
begin
  for r in
    select x.id, ride_last_activity(x.id) as last_at
    from rides x
    where x.status = 'live' and x.meet_at < now() - p_idle
  loop
    continue when r.last_at is null or r.last_at >= now() - p_idle;
    update rides set status = 'ended', ended_at = coalesce(ended_at, greatest(r.last_at, started_at, meet_at))
    where id = r.id and status = 'live';
    update location_shares set revoked_at = now() where ride_id = r.id and revoked_at is null;
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;
revoke execute on function auto_close_idle_rides(interval) from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function auto_close_idle_rides(interval) to service_role;
  end if;
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('onmylead-auto-close-rides', '29 * * * *', 'select public.auto_close_idle_rides()');
  end if;
end $$;
