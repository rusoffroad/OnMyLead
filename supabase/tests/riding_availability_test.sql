-- Riding Availability (5.0): who sees that a rider is Available to Ride. Runs after privacy_test.sql
-- (as_user). Each block raises an exception if a rule is broken.
--
--   Ada  a1  friends with Ben, Dee and Fox (Fox's is an automatic Founder friendship)
--   Ben  a2  friends with Ada
--   Cal  a3  a stranger
--   Dee  a4  friends with Ada, then blocks her
--   Fox  a6  Founder friend of Ada only
insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000ab001', '{"full_name":"Ada Avail"}'),
  ('00000000-0000-0000-0000-0000000ab002', '{"full_name":"Ben Avail"}'),
  ('00000000-0000-0000-0000-0000000ab003', '{"full_name":"Cal Avail"}'),
  ('00000000-0000-0000-0000-0000000ab004', '{"full_name":"Dee Avail"}'),
  ('00000000-0000-0000-0000-0000000ab006', '{"full_name":"Fox Avail"}');
insert into friendships (user_lo, user_hi, requested_by, status, accepted_at, founder) values
  ('00000000-0000-0000-0000-0000000ab001', '00000000-0000-0000-0000-0000000ab002', '00000000-0000-0000-0000-0000000ab001', 'accepted', now(), false),
  ('00000000-0000-0000-0000-0000000ab001', '00000000-0000-0000-0000-0000000ab004', '00000000-0000-0000-0000-0000000ab001', 'accepted', now(), false),
  ('00000000-0000-0000-0000-0000000ab001', '00000000-0000-0000-0000-0000000ab006', '00000000-0000-0000-0000-0000000ab006', 'accepted', now(), true);

create function avail_seen_by(p_viewer text) returns text[] language plpgsql as $$
declare v text[];
begin
  perform as_user(p_viewer::uuid);
  execute 'set local role authenticated';
  select coalesce(array_agg(display_name order by display_name), '{}') into v from available_riders();
  execute 'reset role';
  return v;
end $$;

-- RA1. Off until a rider switches it on: nobody is listed.
do $$ begin
  if avail_seen_by('00000000-0000-0000-0000-0000000ab002') <> '{}' then raise exception 'RA1 FAIL: someone listed before switching on'; end if;
end $$;

-- Ada switches on until tomorrow.
select as_user('00000000-0000-0000-0000-0000000ab001');
set role authenticated;
select set_my_availability(now() + interval '1 day');
reset role;

-- RA2. Her friend Ben sees her; the stranger, Dee and the Founder friend don't; she doesn't list herself.
do $$ begin
  if avail_seen_by('00000000-0000-0000-0000-0000000ab002') <> '{"Ada Avail"}' then raise exception 'RA2 FAIL: friend should see Ada'; end if;
  if avail_seen_by('00000000-0000-0000-0000-0000000ab003') <> '{}' then raise exception 'RA2 FAIL: stranger saw Ada'; end if;
  if avail_seen_by('00000000-0000-0000-0000-0000000ab006') <> '{}' then raise exception 'RA2 FAIL: a Founder friendship showed Ada'; end if;
  if avail_seen_by('00000000-0000-0000-0000-0000000ab001') <> '{}' then raise exception 'RA2 FAIL: Ada listed herself'; end if;
end $$;

-- RA3. Blocking hides it both ways.
do $$ begin
  if avail_seen_by('00000000-0000-0000-0000-0000000ab004') <> '{"Ada Avail"}' then raise exception 'RA3 FAIL: Dee should see Ada before the block'; end if;
end $$;
select as_user('00000000-0000-0000-0000-0000000ab004');
set role authenticated;
insert into blocked_riders (blocked_id) values ('00000000-0000-0000-0000-0000000ab001');
select set_my_availability(null);
reset role;
do $$ begin
  if avail_seen_by('00000000-0000-0000-0000-0000000ab004') <> '{}' then raise exception 'RA3 FAIL: blocker still sees Ada'; end if;
  if avail_seen_by('00000000-0000-0000-0000-0000000ab001') <> '{}' then raise exception 'RA3 FAIL: blocked Ada sees Dee'; end if;
end $$;

-- RA4. The profile check follows the same rules; my own always shows.
do $$
declare n int;
begin
  perform as_user('00000000-0000-0000-0000-0000000ab002');
  set local role authenticated;
  select count(*) into n from rider_availability_of('00000000-0000-0000-0000-0000000ab001');
  reset role;
  if n <> 1 then raise exception 'RA4 FAIL: friend can''t see Ada on her profile'; end if;
  perform as_user('00000000-0000-0000-0000-0000000ab003');
  set local role authenticated;
  select count(*) into n from rider_availability_of('00000000-0000-0000-0000-0000000ab001');
  reset role;
  if n <> 0 then raise exception 'RA4 FAIL: stranger saw Ada on her profile'; end if;
  perform as_user('00000000-0000-0000-0000-0000000ab004');
  set local role authenticated;
  select count(*) into n from rider_availability_of('00000000-0000-0000-0000-0000000ab004');
  reset role;
  if n <> 1 then raise exception 'RA4 FAIL: Dee can''t see her own Always On status'; end if;
end $$;

-- RA5. Nobody reads another rider's row directly, and times in the past or over a year are refused.
do $$
declare n int;
begin
  perform as_user('00000000-0000-0000-0000-0000000ab002');
  set local role authenticated;
  select count(*) into n from rider_availability;
  reset role;
  if n <> 0 then raise exception 'RA5 FAIL: Ben read other riders'' rows'; end if;
end $$;
do $$ begin
  perform as_user('00000000-0000-0000-0000-0000000ab002');
  set local role authenticated;
  begin
    perform set_my_availability(now() - interval '1 minute');
    raise exception 'RA5 FAIL: a past time was accepted';
  exception when others then
    if sqlerrm like 'RA5%' then raise; end if;
  end;
  begin
    perform set_my_availability(now() + interval '400 days');
    raise exception 'RA5 FAIL: a time over a year away was accepted';
  exception when others then
    if sqlerrm like 'RA5%' then raise; end if;
  end;
  reset role;
end $$;

-- RA6. It turns itself off at the chosen time, and Turn Off removes it.
update rider_availability set available_until = now() - interval '1 second'
where user_id = '00000000-0000-0000-0000-0000000ab001';
do $$ begin
  if avail_seen_by('00000000-0000-0000-0000-0000000ab002') <> '{}' then raise exception 'RA6 FAIL: an ended status still shows'; end if;
end $$;
select as_user('00000000-0000-0000-0000-0000000ab001');
set role authenticated;
select set_my_availability(null);
select clear_my_availability();
reset role;
do $$ begin
  if avail_seen_by('00000000-0000-0000-0000-0000000ab002') <> '{}' then raise exception 'RA6 FAIL: Turn Off didn''t'; end if;
end $$;

select 'riding_availability_test passed';
