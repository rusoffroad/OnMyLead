-- Pass the lead from Ride Mode (pass_ride_lead): who can, who can take it, what changes.
-- Each block raises an exception if a rule is broken. Uses as_user() from privacy_test.sql.

insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000af001', '{"full_name":"Olga Organizer"}'),
  ('00000000-0000-0000-0000-0000000af002', '{"full_name":"Rita Rider"}'),
  ('00000000-0000-0000-0000-0000000af003', '{"full_name":"Sam Sweep"}'),
  ('00000000-0000-0000-0000-0000000af004', '{"full_name":"Pete Pending"}'),
  ('00000000-0000-0000-0000-0000000af005', '{"full_name":"Cora CoOrg"}');

alter table rides disable trigger rides_limit_guard;  -- the free plan's monthly ride limit isn't under test
insert into rides (id, organizer_id, name, meet_at, meet_area_lat, meet_area_lng, status, started_at) values
  ('af0000aa-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000af001', 'Lead Ride', now(), 38, -109, 'live', now()),
  ('af0000bb-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-0000000af001', 'Done Ride', now() - interval '1 day', 38, -109, 'ended', now() - interval '1 day');
alter table rides enable trigger rides_limit_guard;

insert into ride_members (ride_id, user_id, status, role) values
  ('af0000aa-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000af002', 'joined', 'rider'),
  ('af0000aa-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000af003', 'joined', 'sweep'),
  ('af0000aa-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000af004', 'pending', 'rider'),
  ('af0000aa-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000af005', 'joined', 'co_organizer'),
  ('af0000bb-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-0000000af002', 'joined', 'rider');

create or replace function pl_role(p_user uuid) returns text language sql as $$
  select role::text from ride_members where ride_id = 'af0000aa-0000-0000-0000-0000000000aa' and user_id = p_user;
$$;

-- A rider who doesn't lead can't pass the lead.
select as_user('00000000-0000-0000-0000-0000000af002');
set role authenticated;
do $$ begin
  begin
    perform pass_ride_lead('af0000aa-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000af002');
    raise exception 'PL1: a rider took the lead';
  exception when others then
    if sqlerrm not like '%only the leader can pass%' then raise; end if;
  end;
end $$;
reset role;

-- The organizer leads (nobody has the Leader role) and can't pass it to someone who hasn't joined,
-- or on a ride that's over.
select as_user('00000000-0000-0000-0000-0000000af001');
set role authenticated;
do $$ begin
  begin
    perform pass_ride_lead('af0000aa-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000af004');
    raise exception 'PL2: the lead went to a pending rider';
  exception when others then
    if sqlerrm not like '%joined the ride first%' then raise; end if;
  end;
  begin
    perform pass_ride_lead('af0000bb-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-0000000af002');
    raise exception 'PL3: the lead passed on an ended ride';
  exception when others then
    if sqlerrm not like '%ride is over%' then raise; end if;
  end;
  begin
    perform pass_ride_lead('af0000aa-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000af001');
    raise exception 'PL4: the organizer passed the lead to themselves while leading';
  exception when others then
    if sqlerrm not like '%already lead%' then raise; end if;
  end;
end $$;

-- The organizer passes the lead to Rita: she leads, Olga stays organizer.
select pass_ride_lead('af0000aa-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000af002');
reset role;
do $$ begin
  if pl_role('00000000-0000-0000-0000-0000000af002') <> 'leader' then raise exception 'PL5: Rita should lead'; end if;
  if (select organizer_id from rides where id = 'af0000aa-0000-0000-0000-0000000000aa') <> '00000000-0000-0000-0000-0000000af001' then
    raise exception 'PL6: the organizer changed'; end if;
  if pl_role('00000000-0000-0000-0000-0000000af001') is distinct from 'organizer' and pl_role('00000000-0000-0000-0000-0000000af001') is not null then
    raise exception 'PL7: the organizer''s role changed'; end if;
  if not is_ride_leader('af0000aa-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000af002') then
    raise exception 'PL8: leader-only chat should follow Rita'; end if;
end $$;

-- Rita, now leading, passes it to Sam the tail gunner: Rita rides, Sam leads (no longer tail gunner).
select as_user('00000000-0000-0000-0000-0000000af002');
set role authenticated;
select pass_ride_lead('af0000aa-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000af003');
do $$ begin
  begin
    perform pass_ride_lead('af0000aa-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000af002');
    raise exception 'PL9: Rita took the lead back after passing it';
  exception when others then
    if sqlerrm not like '%only the leader can pass%' then raise; end if;
  end;
end $$;
reset role;
do $$ begin
  if pl_role('00000000-0000-0000-0000-0000000af002') <> 'rider' then raise exception 'PL10: Rita should be a rider again'; end if;
  if pl_role('00000000-0000-0000-0000-0000000af003') <> 'leader' then raise exception 'PL11: Sam should lead'; end if;
  if (select count(*) from ride_members where ride_id = 'af0000aa-0000-0000-0000-0000000000aa' and role = 'leader') <> 1 then
    raise exception 'PL12: there should be one leader'; end if;
end $$;

-- Sam can't pass it to himself; a co-organizer can move it on any time (Sam's phone died).
select as_user('00000000-0000-0000-0000-0000000af003');
set role authenticated;
do $$ begin
  begin
    perform pass_ride_lead('af0000aa-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000af003');
    raise exception 'PL13: passing the lead to the leader did something';
  exception when others then
    if sqlerrm not like '%already lead%' then raise; end if;
  end;
end $$;
reset role;
select as_user('00000000-0000-0000-0000-0000000af005');
set role authenticated;
select pass_ride_lead('af0000aa-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000af002');
reset role;
do $$ begin
  if pl_role('00000000-0000-0000-0000-0000000af002') <> 'leader' or pl_role('00000000-0000-0000-0000-0000000af003') <> 'rider' then
    raise exception 'PL14: the co-organizer should have moved the lead to Rita'; end if;
end $$;

-- Rita hands it back to the organizer: the Leader role clears and Olga leads again.
select as_user('00000000-0000-0000-0000-0000000af002');
set role authenticated;
select pass_ride_lead('af0000aa-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000af001');
reset role;
do $$ begin
  if exists (select 1 from ride_members where ride_id = 'af0000aa-0000-0000-0000-0000000000aa' and role = 'leader') then
    raise exception 'PL15: the Leader role should clear when the organizer leads again'; end if;
  if pl_role('00000000-0000-0000-0000-0000000af002') <> 'rider' then raise exception 'PL16: Rita should ride'; end if;
end $$;

drop function pl_role(uuid);
do $$ begin raise notice 'pass_lead_test passed'; end $$;
