-- Take a rider off a ride (Chris, 2026-12-06, after the Hidden Falls ride: "Allow the leader to
-- kick someone from a ride. Example, some people joined the ride and left, but they were still
-- showing."). Riders who head home without tapping Leave Ride stay on the roster and on the map
-- at their last spot, so the people running the ride can now take them off.
--
-- remove_ride_member(ride, rider):
--   * Who can: the organizer (anyone but themselves), a co-organizer or a rider given the Leader
--     role (riders and the tail gunner only, never the organizer, a co-organizer or a leader).
--   * Only while the ride is scheduled or live, and only riders still on it (joined, asking to
--     join, waitlisted or invited).
--   * The rider leaves exactly as with leave_ride (status cancelled, left_at), goes back to the
--     Rider role, their ride location share stops (so their dot goes away and their phone stops
--     sending), and the waitlist moves up.
--   * removed_by / removed_at say who did it (Admin and the rider's own app read them); joining
--     again clears them. A removed rider can join again, like anyone who left.
--   * The rider hears it by push ({"type":"ride_removed"}, push_batch_ride_removed, sent by
--     notify-ride-message), under their Ride Changes notification setting.
--
-- Additive only: two nullable columns, one trigger, three new functions. Older app builds never
-- call it and keep working; a removed rider on an older build just sees the ride gone from
-- their list, as if they had left.

alter table ride_members add column if not exists removed_by uuid references profiles (id) on delete set null;
alter table ride_members add column if not exists removed_at timestamptz;

-- Joining again (join_ride, an approval) clears the removal.
create or replace function ride_member_clear_removed()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.status <> 'cancelled' and (new.removed_by is not null or new.removed_at is not null) then
    new.removed_by := null;
    new.removed_at := null;
  end if;
  return new;
end;
$$;
drop trigger if exists ride_members_clear_removed on ride_members;
create trigger ride_members_clear_removed before update of status on ride_members
  for each row execute function ride_member_clear_removed();

create or replace function remove_ride_member(p_ride uuid, p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
  v_ride rides;
  v_mine ride_members;
  v_target ride_members;
  v_is_organizer boolean;
begin
  if v_me is null then raise exception 'not signed in'; end if;
  select * into v_ride from rides where id = p_ride for update;
  if not found then raise exception 'ride not found'; end if;
  if v_ride.status not in ('scheduled', 'live') then raise exception 'this ride is over'; end if;
  if p_user = v_me then raise exception 'use leave ride to leave'; end if;
  if p_user = v_ride.organizer_id then raise exception 'the organizer can''t be removed'; end if;

  v_is_organizer := v_ride.organizer_id = v_me;
  select * into v_mine from ride_members where ride_id = p_ride and user_id = v_me and status = 'joined';
  if not v_is_organizer and (v_mine.user_id is null or v_mine.role not in ('co_organizer', 'leader')) then
    raise exception 'only the organizer or leader can remove riders';
  end if;

  select * into v_target from ride_members where ride_id = p_ride and user_id = p_user for update;
  if v_target.user_id is null or v_target.status not in ('joined', 'pending', 'waitlisted', 'invited') then
    raise exception 'that rider isn''t on this ride';
  end if;
  if not v_is_organizer and v_target.role not in ('rider', 'sweep') then
    raise exception 'only the organizer can remove a co-organizer or leader';
  end if;

  update ride_members
  set status = 'cancelled', left_at = now(), role = 'rider', removed_by = v_me, removed_at = now()
  where ride_id = p_ride and user_id = p_user;
  update location_shares set revoked_at = now()
  where user_id = p_user and ride_id = p_ride and revoked_at is null;
  perform promote_waitlist(p_ride);

  perform queue_push(jsonb_build_object('type', 'ride_removed', 'ride', p_ride, 'user', p_user, 'actor', v_me));
end;
$$;
revoke execute on function remove_ride_member(uuid, uuid) from public, anon;
grant execute on function remove_ride_member(uuid, uuid) to authenticated;

-- What to send (service role only, like push_batch):
--   {"type":"ride_removed","ride":<uuid>,"user":<uuid>,"actor":<uuid>}
-- Only while the rider is still off the ride (they may have joined again before it went out).
-- A tap opens the ride page, where they can join again.
create or replace function push_batch_ride_removed(p_event jsonb)
returns table (user_id uuid, token text, platform text, title text, body text, thread_id text, data jsonb)
language plpgsql stable security invoker set search_path = public as $$
declare
  v_ride rides;
  v_user uuid := (p_event ->> 'user')::uuid;
begin
  if current_user not in ('service_role', 'postgres') then
    raise exception 'not allowed';
  end if;
  if p_event ->> 'type' is distinct from 'ride_removed' then return; end if;
  select * into v_ride from rides where id = (p_event ->> 'ride')::uuid;
  if not found then return; end if;
  if not exists (
    select 1 from ride_members m
    where m.ride_id = v_ride.id and m.user_id = v_user and m.status = 'cancelled' and m.removed_by is not null
  ) then
    return;
  end if;

  return query
  select t.user_id, t.token, t.platform,
         left('You’re off ' || v_ride.name, 80),
         'The ride’s leader took you off the ride. Tap to see it or join again.'::text,
         v_ride.id::text,
         jsonb_build_object('type', 'member', 'change', 'removed', 'rideId', v_ride.id, 'inviteCode', v_ride.invite_code)
  from push_tokens t
  where t.user_id = v_user
    and wants_push(t.user_id, 'ride_changes');
end;
$$;
revoke execute on function push_batch_ride_removed(jsonb) from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function push_batch_ride_removed(jsonb) to service_role;
  end if;
end $$;
