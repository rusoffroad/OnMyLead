-- ride_members must have exactly one foreign key to profiles, or the app's
-- select('*, profiles(...)') embed on ride_members fails for every app version.
do $$
declare n int;
begin
  select count(*) into n
  from pg_constraint c
  where c.contype = 'f'
    and c.conrelid = 'public.ride_members'::regclass
    and c.confrelid = 'public.profiles'::regclass;
  if n <> 1 then
    raise exception 'RMPL1: ride_members has % foreign keys to profiles, expected 1', n;
  end if;
end $$;
select 'ride_members_profile_link_test passed';
