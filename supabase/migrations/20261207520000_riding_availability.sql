-- Riding Availability (5.0, Chris 2026-12-07): a rider sets "Available to Ride" from Home, until a
-- date and time they pick (then it turns itself off) or Always On, so friends can see who's free to
-- ride.
--
-- Privacy:
-- - Status only: no location, no area, nothing about where the rider is.
-- - Off until the rider switches it on. Nobody is opted in.
-- - Seen only by riders who know them: an accepted friendship (not an automatic Founder one),
--   a ride together, or a shared riding group (riders_know_each_other_nearby, the same rule Out
--   Riding uses). Blocked riders never see it, either way.
-- - A rider reads and changes only their own row; everyone else goes through the functions below.
--
-- Additive only (riders on 4.1 never call any of this): one new table and new functions.

create table if not exists rider_availability (
  user_id uuid primary key references auth.users (id) on delete cascade,
  -- null = Always On (until the rider turns it off).
  available_until timestamptz,
  set_at timestamptz not null default now()
);
alter table rider_availability enable row level security;
create policy rider_availability_own_read on rider_availability for select to authenticated using (user_id = auth.uid());

-- Is this status on right now?
create or replace function rider_availability_live(a rider_availability)
returns boolean language sql stable as $$
  select a.available_until is null or a.available_until > now();
$$;

-- Switch Available to Ride on. p_until null = Always On; otherwise a time in the next year.
create or replace function set_my_availability(p_until timestamptz default null)
returns rider_availability language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
  v_row rider_availability;
begin
  if v_me is null then raise exception 'sign in first'; end if;
  if p_until is not null and p_until <= now() then raise exception 'pick a time in the future'; end if;
  if p_until is not null and p_until > now() + interval '366 days' then raise exception 'pick a time within a year'; end if;
  insert into rider_availability (user_id, available_until, set_at)
  values (v_me, p_until, now())
  on conflict (user_id) do update set available_until = excluded.available_until, set_at = excluded.set_at
  returning * into v_row;
  return v_row;
end;
$$;

-- Turn it off.
create or replace function clear_my_availability()
returns void language sql security definer set search_path = public as $$
  delete from rider_availability where user_id = auth.uid();
$$;

-- Friends and riders I know who are Available to Ride now (never blocked riders, never myself).
create or replace function available_riders()
returns table (user_id uuid, display_name text, photo_url text, available_until timestamptz, set_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
begin
  if v_me is null then raise exception 'sign in first'; end if;
  return query
  select a.user_id, coalesce(nullif(btrim(p.display_name), ''), 'Rider'), p.photo_url, a.available_until, a.set_at
  from rider_availability a
  join profiles p on p.id = a.user_id
  where a.user_id <> v_me
    and rider_availability_live(a)
    and not riders_blocked(v_me, a.user_id)
    and riders_know_each_other_nearby(v_me, a.user_id)
  order by a.set_at desc
  limit 100;
end;
$$;

-- One rider's status, for their profile: only when it's me, or a rider who knows me and isn't blocked.
create or replace function rider_availability_of(p_user uuid)
returns table (available boolean, available_until timestamptz)
language sql stable security definer set search_path = public as $$
  select true, a.available_until
  from rider_availability a
  where a.user_id = p_user
    and auth.uid() is not null
    and rider_availability_live(a)
    and (
      p_user = auth.uid()
      or (not riders_blocked(auth.uid(), p_user) and riders_know_each_other_nearby(auth.uid(), p_user))
    );
$$;

revoke execute on function set_my_availability(timestamptz), clear_my_availability(), available_riders(), rider_availability_of(uuid)
  from public, anon;
grant execute on function set_my_availability(timestamptz), clear_my_availability(), available_riders(), rider_availability_of(uuid)
  to authenticated;
