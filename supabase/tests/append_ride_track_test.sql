-- Append-only ride track upload (append_ride_track): only new points travel, a retry doesn't add
-- the same points twice, older whole-row saves still work, and only joined riders can write.
-- Each block raises an exception if a rule is broken.

insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000a7001', '{"full_name":"Tess Tracker"}'),
  ('00000000-0000-0000-0000-0000000a7002', '{"full_name":"Nate Nonmember"}');
alter table rides disable trigger rides_limit_guard;  -- the free plan's monthly ride limit isn't under test
insert into rides (id, organizer_id, name, meet_at, meet_area_lat, meet_area_lng, status, started_at) values
  ('a7000000-0000-0000-0000-0000000000a7', '00000000-0000-0000-0000-0000000a7001', 'Track Append', now(), 38, -109, 'live', now());
alter table rides enable trigger rides_limit_guard;

select as_user('00000000-0000-0000-0000-0000000a7001');
set role authenticated;
do $$
declare n int;
begin
  -- First upload creates the row.
  n := append_ride_track('a7000000-0000-0000-0000-0000000000a7', '[[-109,38,1000,5],[-109.001,38,1005,5]]');
  if n <> 2 then raise exception 'AT1: expected 2 points added, got %', n; end if;
  -- Next upload adds to the end.
  n := append_ride_track('a7000000-0000-0000-0000-0000000000a7', '[[-109.002,38,1010,5,1200,8]]');
  if n <> 1 then raise exception 'AT2: expected 1 point added, got %', n; end if;
  -- A retry of the same batch (answer lost) adds nothing; a batch that overlaps adds only the new part.
  n := append_ride_track('a7000000-0000-0000-0000-0000000000a7', '[[-109.002,38,1010,5,1200,8]]');
  if n <> 0 then raise exception 'AT3: a repeated batch must add nothing, got %', n; end if;
  n := append_ride_track('a7000000-0000-0000-0000-0000000000a7', '[[-109.002,38,1010,5],[-109.003,38,1015,5],["bad"]]');
  if n <> 1 then raise exception 'AT4: an overlapping batch must add only the new point, got %', n; end if;
  if (select jsonb_array_length(points) from ride_tracks where ride_id = 'a7000000-0000-0000-0000-0000000000a7') <> 4 then
    raise exception 'AT5: track should hold 4 points'; end if;
  if (select (points -> -1 ->> 2)::int from ride_tracks where ride_id = 'a7000000-0000-0000-0000-0000000000a7') <> 1015 then
    raise exception 'AT6: newest point should be last'; end if;
end $$;

-- Older builds' whole-row save still works alongside it.
insert into ride_tracks (ride_id, user_id, points)
values ('a7000000-0000-0000-0000-0000000000a7', auth.uid(), '[[-109,38,1000,5],[-109.001,38,1005,5],[-109.002,38,1010,5],[-109.003,38,1015,5],[-109.004,38,1020,5]]')
on conflict (ride_id, user_id) do update set points = excluded.points;
do $$ begin
  if append_ride_track('a7000000-0000-0000-0000-0000000000a7', '[[-109.005,38,1025,5]]') <> 1 then
    raise exception 'AT7: append after an old-style save should add the new point'; end if;
  if (select jsonb_array_length(points) from ride_tracks where ride_id = 'a7000000-0000-0000-0000-0000000000a7') <> 6 then
    raise exception 'AT8: track should hold 6 points'; end if;
end $$;
reset role;

-- Someone who isn't on the ride is refused with 42501 (the app drops those points for good).
select as_user('00000000-0000-0000-0000-0000000a7002');
set role authenticated;
do $$ begin
  begin
    perform append_ride_track('a7000000-0000-0000-0000-0000000000a7', '[[-109,38,2000,5]]');
    raise exception 'AT9: a non-member must not write a track';
  exception when insufficient_privilege then null;
  end;
  begin
    perform append_ride_track('a7000000-0000-0000-0000-0000000000a7', '[]');
    raise exception 'AT10: a non-member must be refused even with nothing new';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
select as_user(null);
