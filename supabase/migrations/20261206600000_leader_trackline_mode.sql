-- Leader Trackline: clear behind the group (Chris, 2026-12-06, after the Hidden Falls ride: "change
-- it so that clears after the last person in line passes it ... Make a toggle in the map settings
-- to make it so that you can have a disappearing track line, or a permanent one for the ride").
--
-- Each phone still draws the line from the leader's live spots it already receives; this only holds
-- the leader's choice for the ride, so every phone follows the same one:
--   'clear' (default) the line clears once the last rider in line has passed it
--   'keep'            the whole line stays for the ride (how it worked before)
--
-- Additive only: one column with a default and one function. Old app builds never read the column
-- and keep drawing the whole line; nothing is dropped or rewritten.

alter table rides add column if not exists leader_trackline_mode text not null default 'clear';

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'rides_leader_trackline_mode_check') then
    alter table rides add constraint rides_leader_trackline_mode_check check (leader_trackline_mode in ('clear', 'keep'));
  end if;
end $$;

-- The same riders who turn the line on or off (set_leader_trackline): the leader, or the organizer
-- when nobody holds the Leader role, and co-organizers.
create or replace function set_leader_trackline_mode(p_ride uuid, p_mode text)
returns text language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in first.' using errcode = '42501';
  end if;
  if p_mode is null or p_mode not in ('clear', 'keep') then
    raise exception 'Pick Disappearing or Permanent.' using errcode = '22023';
  end if;
  if not can_share_waypoint(p_ride, auth.uid()) then
    raise exception 'Only the leader can do that.' using errcode = '42501';
  end if;
  update rides set leader_trackline_mode = p_mode where id = p_ride;
  if not found then
    raise exception 'Ride not found.' using errcode = 'P0002';
  end if;
  return p_mode;
end $$;

revoke all on function set_leader_trackline_mode(uuid, text) from public, anon;
grant execute on function set_leader_trackline_mode(uuid, text) to authenticated;
