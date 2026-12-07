-- Invite riders you know to a ride, one by one (invite_riders_to_ride), and who sent it (invited_by).
-- Each block raises an exception if a rule is broken. Uses as_user() and expect_refused() from privacy_test.sql.

insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000af001', '{"full_name":"Olly Organizer"}'),
  ('00000000-0000-0000-0000-0000000af002', '{"full_name":"Fran Friend"}'),
  ('00000000-0000-0000-0000-0000000af003', '{"full_name":"Sam Stranger"}'),
  ('00000000-0000-0000-0000-0000000af004', '{"full_name":"Bea Blocked"}'),
  ('00000000-0000-0000-0000-0000000af005', '{"full_name":"Rae Rider"}'),
  ('00000000-0000-0000-0000-0000000af006', '{"full_name":"Lou Left"}');

alter table rides disable trigger rides_limit_guard;  -- the free plan's monthly ride limit isn't under test
insert into rides (id, organizer_id, name, meet_at, meet_area_lat, meet_area_lng, visibility, invite_code, status) values
  ('af0000aa-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000af001', 'Invite Ride', now() + interval '1 day', 38, -109, 'private', 'INVITE-ME-NOW', 'scheduled'),
  ('af0000bb-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-0000000af001', 'Done Ride', now() - interval '1 day', 38, -109, 'private', 'DONE-RIDE-OLD', 'ended');
alter table rides enable trigger rides_limit_guard;

-- Olly is friends with Fran, Bea and Lou; Bea blocked Olly. Rae and Lou are on the ride (Lou left).
insert into friendships (user_lo, user_hi, requested_by, status, accepted_at) values
  ('00000000-0000-0000-0000-0000000af001', '00000000-0000-0000-0000-0000000af002', '00000000-0000-0000-0000-0000000af001', 'accepted', now()),
  ('00000000-0000-0000-0000-0000000af001', '00000000-0000-0000-0000-0000000af004', '00000000-0000-0000-0000-0000000af001', 'accepted', now()),
  ('00000000-0000-0000-0000-0000000af001', '00000000-0000-0000-0000-0000000af006', '00000000-0000-0000-0000-0000000af001', 'accepted', now());
insert into blocked_riders (blocker_id, blocked_id) values ('00000000-0000-0000-0000-0000000af004', '00000000-0000-0000-0000-0000000af001');
insert into ride_members (ride_id, user_id, status, role) values
  ('af0000aa-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000af005', 'joined', 'rider'),
  ('af0000aa-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000af006', 'cancelled', 'rider');

-- RI1. A plain rider can't invite anyone.
select as_user('00000000-0000-0000-0000-0000000af005');
set role authenticated;
select expect_refused(
  $q$select invite_riders_to_ride('af0000aa-0000-0000-0000-0000000000aa', array['00000000-0000-0000-0000-0000000af002'::uuid])$q$,
  'RI1: a rider invited someone to a ride they don''t organize');
reset role;

-- RI2. The organizer invites Fran (friend), Sam (stranger), Bea (blocked), Lou (left) and himself:
-- only Fran and Lou are invited, and the invitation says it came from Olly.
select as_user('00000000-0000-0000-0000-0000000af001');
set role authenticated;
do $$ declare n int; begin
  n := invite_riders_to_ride('af0000aa-0000-0000-0000-0000000000aa', array[
    '00000000-0000-0000-0000-0000000af002', '00000000-0000-0000-0000-0000000af003', '00000000-0000-0000-0000-0000000af004',
    '00000000-0000-0000-0000-0000000af006', '00000000-0000-0000-0000-0000000af001', '00000000-0000-0000-0000-0000000af002']::uuid[]);
  if n <> 2 then raise exception 'RI2: expected 2 invited, got %', n; end if;
  -- Asking again changes nothing.
  n := invite_riders_to_ride('af0000aa-0000-0000-0000-0000000000aa', array['00000000-0000-0000-0000-0000000af002'::uuid]);
  if n <> 0 then raise exception 'RI3: re-inviting should invite nobody, got %', n; end if;
end $$;
select expect_refused(
  $q$select invite_riders_to_ride('af0000bb-0000-0000-0000-0000000000bb', array['00000000-0000-0000-0000-0000000af002'::uuid])$q$,
  'RI4: invited riders to a ride that is over');
reset role;
do $$ begin
  if (select status::text || '/' || invited_by::text from ride_members where ride_id = 'af0000aa-0000-0000-0000-0000000000aa' and user_id = '00000000-0000-0000-0000-0000000af002')
     <> 'invited/00000000-0000-0000-0000-0000000af001' then raise exception 'RI5: Fran should be invited by Olly'; end if;
  if (select status from ride_members where ride_id = 'af0000aa-0000-0000-0000-0000000000aa' and user_id = '00000000-0000-0000-0000-0000000af006') <> 'invited' then
    raise exception 'RI6: Lou, who had left, should be invited again'; end if;
  if exists (select 1 from ride_members where ride_id = 'af0000aa-0000-0000-0000-0000000000aa' and user_id in ('00000000-0000-0000-0000-0000000af003', '00000000-0000-0000-0000-0000000af004')) then
    raise exception 'RI7: a stranger or a rider who blocked the organizer was invited'; end if;
  if (select status from ride_members where ride_id = 'af0000aa-0000-0000-0000-0000000000aa' and user_id = '00000000-0000-0000-0000-0000000af005') <> 'joined' then
    raise exception 'RI8: a rider already on the ride was touched'; end if;
end $$;

-- RI9. Fran says no thanks; inviting her again leaves her answer alone. She can still join.
select as_user('00000000-0000-0000-0000-0000000af002');
set role authenticated;
select decline_ride_invite('af0000aa-0000-0000-0000-0000000000aa');
reset role;
select as_user('00000000-0000-0000-0000-0000000af001');
set role authenticated;
do $$ begin
  if invite_riders_to_ride('af0000aa-0000-0000-0000-0000000000aa', array['00000000-0000-0000-0000-0000000af002'::uuid]) <> 0 then
    raise exception 'RI9: re-invited a rider who said no thanks'; end if;
end $$;
reset role;

-- RI10. Lou accepts from the banner: join_ride by the ride's id is enough for an invited rider.
select as_user('00000000-0000-0000-0000-0000000af006');
set role authenticated;
select join_ride(p_ride => 'af0000aa-0000-0000-0000-0000000000aa');
reset role;
do $$ begin
  if (select status from ride_members where ride_id = 'af0000aa-0000-0000-0000-0000000000aa' and user_id = '00000000-0000-0000-0000-0000000af006') <> 'joined' then
    raise exception 'RI10: an invited rider could not join by the ride''s id'; end if;
end $$;

-- RI11. my_friends lists riders with a ride name first; a blank name ('Rider') goes last.
update profiles set display_name = '' where id = '00000000-0000-0000-0000-0000000af006';
select as_user('00000000-0000-0000-0000-0000000af001');
set role authenticated;
do $$ declare names text[]; begin
  select array_agg(display_name) into names from my_friends();
  -- (Another test's founder befriends every new rider, so more names can come first.)
  if names[array_length(names, 1)] <> 'Rider' or array_position(names, 'Fran Friend') is null
     or array_position(names, 'Rider') <> array_length(names, 1) then
    raise exception 'RI11: expected named friends first, got %', names; end if;
end $$;
reset role;

do $$ begin raise notice 'ride_invites_test passed'; end $$;
