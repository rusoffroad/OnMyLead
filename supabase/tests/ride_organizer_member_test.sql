-- A new ride's organizer is its first joined member (on_ride_created). Home, the Your Ride bar
-- and share-on-join all read the rider's ride_members rows, so a ride without one is invisible.
-- Each block raises an exception if a rule is broken.

insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000e0001', '{"full_name":"Orla Organizer"}');

alter table rides disable trigger rides_limit_guard;  -- the free plan's monthly ride limit isn't under test
insert into rides (id, organizer_id, name, meet_at, meet_area_lat, meet_area_lng) values
  ('e0000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000e0001', 'Fresh Ride', now() + interval '1 day', 38, -109);
alter table rides enable trigger rides_limit_guard;

do $$
begin
  if not exists (
    select 1 from pg_trigger
    where tgrelid = 'public.rides'::regclass and tgname = 'on_ride_created' and tgenabled <> 'D'
  ) then
    raise exception 'on_ride_created trigger is missing or disabled';
  end if;
  if not exists (
    select 1 from ride_members
    where ride_id = 'e0000000-0000-0000-0000-0000000000e1'
      and user_id = '00000000-0000-0000-0000-0000000e0001'
      and status = 'joined' and role = 'organizer'
  ) then
    raise exception 'a new ride has no joined organizer row';
  end if;
end $$;
