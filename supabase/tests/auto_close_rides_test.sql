-- Auto-close idle rides: a live ride with no activity for 3 days after its date ends by itself,
-- with ended_at at its last activity; recent or active rides, and scheduled rides, stay as they are.
-- Each block raises an exception if a rule is broken.

insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000ac001', '{"full_name":"Olive Organizer"}'),
  ('00000000-0000-0000-0000-0000000ac002', '{"full_name":"Rory Rider"}');

-- A: live, met 10 days ago, last chat 9 days ago -> closes, ended_at = that chat.
-- B: live, met 10 days ago, chat 1 day ago -> stays live (multi-day ride still going).
-- C: live, met 1 day ago, no activity -> stays live.
-- D: scheduled, met 10 days ago, never started -> left alone.
insert into rides (id, organizer_id, name, meet_at, meet_area_lat, meet_area_lng, status, started_at) values
  ('ac0000aa-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000ac001', 'Idle A', now() - interval '10 days', 38, -109, 'live', now() - interval '10 days'),
  ('ac0000bb-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-0000000ac001', 'Busy B', now() - interval '10 days', 38, -109, 'live', now() - interval '10 days'),
  ('ac0000cc-0000-0000-0000-0000000000cc', '00000000-0000-0000-0000-0000000ac001', 'New C', now() - interval '1 day', 38, -109, 'live', now() - interval '1 day'),
  ('ac0000dd-0000-0000-0000-0000000000dd', '00000000-0000-0000-0000-0000000ac001', 'Sched D', now() - interval '10 days', 38, -109, 'scheduled', null);
insert into ride_messages (ride_id, user_id, body, created_at) values
  ('ac0000aa-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000ac001', 'old', now() - interval '9 days'),
  ('ac0000bb-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-0000000ac001', 'still riding', now() - interval '1 day');
-- C2: a live ride met 10 days ago whose track's last point is 2 hours old stays live, even
-- though nothing else happened; E: a track row touched today whose points are 9 days old closes.
alter table rides disable trigger rides_limit_guard;  -- the free plan's monthly ride limit isn't under test
insert into rides (id, organizer_id, name, meet_at, meet_area_lat, meet_area_lng, status, started_at) values
  ('ac0000c2-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000ac001', 'Tracked C2', now() - interval '10 days', 38, -109, 'live', now() - interval '10 days'),
  ('ac0000ee-0000-0000-0000-0000000000ee', '00000000-0000-0000-0000-0000000ac001', 'Touched E', now() - interval '10 days', 38, -109, 'live', now() - interval '10 days');
alter table rides enable trigger rides_limit_guard;
insert into ride_tracks (ride_id, user_id, points, updated_at) values
  ('ac0000c2-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000ac001',
   jsonb_build_array(jsonb_build_array(-109, 38, extract(epoch from now() - interval '2 hours')::bigint, 5)), now()),
  ('ac0000ee-0000-0000-0000-0000000000ee', '00000000-0000-0000-0000-0000000ac001',
   jsonb_build_array(jsonb_build_array(-109, 38, extract(epoch from now() - interval '9 days')::bigint, 5)), now());

-- Chat stamps created_at on insert, so backdate the old message directly.
alter table ride_messages disable trigger user;
update ride_messages set created_at = now() - interval '9 days' where ride_id = 'ac0000aa-0000-0000-0000-0000000000aa';
alter table ride_messages enable trigger user;

do $$
declare n int;
begin
  n := auto_close_idle_rides();
  if n <> 2 then raise exception 'AC1: expected 2 rides closed, got %', n; end if;
  if (select status from rides where id = 'ac0000aa-0000-0000-0000-0000000000aa') <> 'ended' then
    raise exception 'AC2: idle live ride A should be ended'; end if;
  if (select abs(extract(epoch from ended_at - (now() - interval '9 days'))) from rides where id = 'ac0000aa-0000-0000-0000-0000000000aa') > 60 then
    raise exception 'AC3: ride A ended_at should be its last activity'; end if;
  if (select status from rides where id = 'ac0000bb-0000-0000-0000-0000000000bb') <> 'live' then
    raise exception 'AC4: ride B had chat yesterday and must stay live'; end if;
  if (select status from rides where id = 'ac0000cc-0000-0000-0000-0000000000cc') <> 'live' then
    raise exception 'AC5: ride C is recent and must stay live'; end if;
  if (select status from rides where id = 'ac0000dd-0000-0000-0000-0000000000dd') <> 'scheduled' then
    raise exception 'AC6: scheduled ride D must be left alone'; end if;
  if (select status from rides where id = 'ac0000c2-0000-0000-0000-0000000000c2') <> 'live' then
    raise exception 'AC6b: ride C2 has a track point 2 hours old and must stay live'; end if;
  if (select status from rides where id = 'ac0000ee-0000-0000-0000-0000000000ee') <> 'ended' then
    raise exception 'AC6c: ride E only had its track row touched and should close'; end if;
  if auto_close_idle_rides() <> 0 then raise exception 'AC7: second run should close nothing'; end if;
end $$;

-- (Execute is revoked from riders in the migration; privacy_test.sql grants every function to
-- test roles, so that part is not checked here.)
do $$ begin raise notice 'auto_close_rides_test passed'; end $$;
