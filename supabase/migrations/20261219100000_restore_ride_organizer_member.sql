-- New rides stopped getting their organizer's ride_members row on production after 2026-12-15
-- (found in 5.1.1 testing: rides created on 2026-12-19 had no organizer row, so Home showed no
-- Live Now card or Your Ride bar, and share-on-join never started). That row comes only from the
-- on_ride_created trigger (20261007000000_init.sql). This puts the trigger and its function back
-- exactly as init made them, and adds the missing organizer rows for recent rides.
-- Safe to run more than once; changes nothing where the trigger was already there.

do $$
declare
  v_state "char";
begin
  select t.tgenabled into v_state
  from pg_trigger t
  where t.tgrelid = 'public.rides'::regclass and t.tgname = 'on_ride_created' and not t.tgisinternal;
  raise notice 'on_ride_created before this migration: %',
    case when v_state is null then 'missing' when v_state = 'D' then 'disabled' else 'enabled (' || v_state::text || ')' end;
end $$;

-- The organizer is automatically the first joined member of their ride.
create or replace function handle_new_ride()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into ride_members (ride_id, user_id, status, role)
  values (new.id, new.organizer_id, 'joined', 'organizer')
  on conflict (ride_id, user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_ride_created on rides;
create trigger on_ride_created after insert on rides
  for each row execute function handle_new_ride();

-- Rides made since the trigger went missing get their organizer row. Older rides are left as
-- they are, so nothing changes for history from before 2026-12-15.
do $$
declare n int;
begin
  insert into ride_members (ride_id, user_id, status, role)
  select r.id, r.organizer_id, 'joined', 'organizer'
  from rides r
  where r.created_at >= timestamptz '2026-12-15 00:00:00+00'
    and not exists (select 1 from ride_members m where m.ride_id = r.id and m.user_id = r.organizer_id)
  on conflict (ride_id, user_id) do nothing;
  get diagnostics n = row_count;
  raise notice 'organizer rows added: %', n;
end $$;
