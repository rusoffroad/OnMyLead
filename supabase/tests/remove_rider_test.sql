-- Remove a rider from a ride (remove_ride_member): who can, who can be removed, what it does.
-- Each block raises an exception if a rule is broken. Uses as_user() from privacy_test.sql.

insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000ae001', '{"full_name":"Oscar Organizer"}'),
  ('00000000-0000-0000-0000-0000000ae002', '{"full_name":"Lena Leader"}'),
  ('00000000-0000-0000-0000-0000000ae003', '{"full_name":"Rick Rider"}'),
  ('00000000-0000-0000-0000-0000000ae004', '{"full_name":"Tess Tail"}'),
  ('00000000-0000-0000-0000-0000000ae005', '{"full_name":"Cole CoOrg"}'),
  ('00000000-0000-0000-0000-0000000ae006', '{"full_name":"Wade Waitlist"}'),
  ('00000000-0000-0000-0000-0000000ae007', '{"full_name":"Gus Gone"}');

alter table rides disable trigger rides_limit_guard;  -- the free plan's monthly ride limit isn't under test
insert into rides (id, organizer_id, name, meet_at, meet_area_lat, meet_area_lng, status, started_at, max_riders) values
  ('ae0000aa-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000ae001', 'Kick Ride', now(), 38, -109, 'live', now(), 6),
  ('ae0000bb-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-0000000ae001', 'Over Ride', now() - interval '1 day', 38, -109, 'ended', now() - interval '1 day', null);
alter table rides enable trigger rides_limit_guard;

insert into ride_members (ride_id, user_id, status, role) values
  ('ae0000aa-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000ae002', 'joined', 'leader'),
  ('ae0000aa-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000ae003', 'joined', 'rider'),
  ('ae0000aa-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000ae004', 'joined', 'sweep'),
  ('ae0000aa-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000ae005', 'joined', 'co_organizer'),
  ('ae0000aa-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000ae007', 'joined', 'rider'),
  ('ae0000aa-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000ae006', 'waitlisted', 'rider'),
  ('ae0000bb-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-0000000ae003', 'joined', 'rider');
-- Rick and Gus are sharing their location with the live ride.
insert into location_shares (user_id, scope, ride_id) values
  ('00000000-0000-0000-0000-0000000ae003', 'ride', 'ae0000aa-0000-0000-0000-0000000000aa'),
  ('00000000-0000-0000-0000-0000000ae007', 'ride', 'ae0000aa-0000-0000-0000-0000000000aa');

-- A plain rider can't remove anyone.
select as_user('00000000-0000-0000-0000-0000000ae003');
set role authenticated;
do $$ begin
  begin
    perform remove_ride_member('ae0000aa-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000ae007');
    raise exception 'RR1: a rider removed another rider';
  exception when others then
    if sqlerrm not like '%only the organizer or leader%' then raise; end if;
  end;
end $$;
reset role;

-- The leader can't remove the organizer or a co-organizer, or themselves.
select as_user('00000000-0000-0000-0000-0000000ae002');
set role authenticated;
do $$ begin
  begin
    perform remove_ride_member('ae0000aa-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000ae001');
    raise exception 'RR2: the leader removed the organizer';
  exception when others then
    if sqlerrm not like '%organizer can''t be removed%' then raise; end if;
  end;
  begin
    perform remove_ride_member('ae0000aa-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000ae005');
    raise exception 'RR3: the leader removed a co-organizer';
  exception when others then
    if sqlerrm not like '%only the organizer can remove%' then raise; end if;
  end;
  begin
    perform remove_ride_member('ae0000aa-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000ae002');
    raise exception 'RR4: the leader removed themselves';
  exception when others then
    if sqlerrm not like '%leave ride%' then raise; end if;
  end;
end $$;

-- The leader removes Gus, who went home without tapping Leave Ride.
select remove_ride_member('ae0000aa-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000ae007');
reset role;
do $$ begin
  if (select status from ride_members where ride_id = 'ae0000aa-0000-0000-0000-0000000000aa' and user_id = '00000000-0000-0000-0000-0000000ae007') <> 'cancelled' then
    raise exception 'RR5: removed rider is still on the ride'; end if;
  if (select removed_by from ride_members where ride_id = 'ae0000aa-0000-0000-0000-0000000000aa' and user_id = '00000000-0000-0000-0000-0000000ae007') <> '00000000-0000-0000-0000-0000000ae002' then
    raise exception 'RR6: removed_by should be the leader'; end if;
  if exists (select 1 from location_shares where user_id = '00000000-0000-0000-0000-0000000ae007' and ride_id = 'ae0000aa-0000-0000-0000-0000000000aa' and revoked_at is null) then
    raise exception 'RR7: removed rider is still sharing with the ride'; end if;
  if exists (select 1 from location_shares where user_id = '00000000-0000-0000-0000-0000000ae003' and revoked_at is not null) then
    raise exception 'RR8: another rider''s share was stopped'; end if;
  if (select status from ride_members where ride_id = 'ae0000aa-0000-0000-0000-0000000000aa' and user_id = '00000000-0000-0000-0000-0000000ae006') <> 'joined' then
    raise exception 'RR9: the waitlist should move up into the open spot'; end if;
end $$;

-- The co-organizer removes the tail gunner, who goes back to the Rider role.
select as_user('00000000-0000-0000-0000-0000000ae005');
set role authenticated;
select remove_ride_member('ae0000aa-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000ae004');
reset role;
do $$ begin
  if (select status::text || '/' || role::text from ride_members where ride_id = 'ae0000aa-0000-0000-0000-0000000000aa' and user_id = '00000000-0000-0000-0000-0000000ae004') <> 'cancelled/rider' then
    raise exception 'RR10: removed tail gunner should be cancelled and a rider'; end if;
end $$;

-- The organizer can remove the leader; nobody can act on a ride that is over.
select as_user('00000000-0000-0000-0000-0000000ae001');
set role authenticated;
select remove_ride_member('ae0000aa-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000ae002');
do $$ begin
  begin
    perform remove_ride_member('ae0000bb-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-0000000ae003');
    raise exception 'RR11: removed a rider from an ended ride';
  exception when others then
    if sqlerrm not like '%ride is over%' then raise; end if;
  end;
  begin
    perform remove_ride_member('ae0000aa-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000ae007');
    raise exception 'RR12: removed a rider who is already off the ride';
  exception when others then
    if sqlerrm not like '%isn''t on this ride%' then raise; end if;
  end;
end $$;
reset role;
do $$ begin
  if (select status from ride_members where ride_id = 'ae0000aa-0000-0000-0000-0000000000aa' and user_id = '00000000-0000-0000-0000-0000000ae002') <> 'cancelled' then
    raise exception 'RR13: organizer could not remove the leader'; end if;
end $$;

-- Gus joins again: he's back on, and the removal is cleared.
-- (join_ride writes the same status change.)
update ride_members set status = 'joined' where ride_id = 'ae0000aa-0000-0000-0000-0000000000aa' and user_id = '00000000-0000-0000-0000-0000000ae007';
do $$ begin
  if (select removed_by is not null or removed_at is not null from ride_members where ride_id = 'ae0000aa-0000-0000-0000-0000000000aa' and user_id = '00000000-0000-0000-0000-0000000ae007') then
    raise exception 'RR14: joining again should clear the removal'; end if;
end $$;

-- The push goes only to a rider who is still removed.
do $$ begin
  if (select count(*) from push_batch_ride_removed('{"type":"ride_removed","ride":"ae0000aa-0000-0000-0000-0000000000aa","user":"00000000-0000-0000-0000-0000000ae007"}')) <> 0 then
    raise exception 'RR15: a rider who joined again still got the removed push'; end if;
end $$;
insert into push_tokens (user_id, token, platform) values ('00000000-0000-0000-0000-0000000ae004', 'tok-tess-0123456789abcdef', 'ios');
do $$ declare r record; begin
  select * into r from push_batch_ride_removed('{"type":"ride_removed","ride":"ae0000aa-0000-0000-0000-0000000000aa","user":"00000000-0000-0000-0000-0000000ae004"}');
  if r.user_id is distinct from '00000000-0000-0000-0000-0000000ae004' or r.title <> 'You’re off Kick Ride' then
    raise exception 'RR16: removed rider should get "You’re off Kick Ride", got %', r.title; end if;
  if r.data ->> 'inviteCode' is null and (select invite_code from rides where id = 'ae0000aa-0000-0000-0000-0000000000aa') is not null then
    raise exception 'RR17: the push should open the ride page'; end if;
end $$;

do $$ begin raise notice 'remove_rider_test passed'; end $$;
