-- Pass the lead from Ride Mode (5.0, Chris 2026-12-06): "allow the ability to pass the leader of a
-- group ride to a new rider by clicking on their dot in either the map or the bar".
--
-- pass_ride_lead hands just the lead to another joined rider. Unlike hand_off_ride (the roster's
-- Give Them the Ride), the organizer stays the organizer: only who leads changes.
--   - Who can: whoever leads now (a rider with the Leader role, or the organizer when nobody has
--     it, as the app's rideLeaderIds reads it), plus the organizer and co-organizers at any time
--     (they already can through Make Leader), so a lead whose phone died can be moved on.
--   - What it does: every other Leader goes back to Rider, and the new rider gets the Leader role.
--     Passing it to the organizer clears the Leader role, so the organizer leads again. A tail
--     gunner who is handed the lead stops being tail gunner (one role each, as before).
--   - Leader-only chat (is_ride_leader) reads the role, so it follows the new leader at once.
-- Additive: one new function. hand_off_ride, set_tail_gunner and every table stay as they are, so
-- app builds already in riders' hands keep working.

create or replace function pass_ride_lead(p_ride uuid, p_to uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
  v_ride rides;
  v_to_role member_role;
  v_leads boolean;
begin
  select * into v_ride from rides where id = p_ride for update;
  if v_ride.id is null or v_me is null then raise exception 'ride not found'; end if;
  if v_ride.status in ('ended', 'cancelled') then raise exception 'this ride is over'; end if;
  if p_to is null then raise exception 'pick another rider'; end if;

  -- Whoever leads now: the joined Leaders, else the organizer.
  if exists (select 1 from ride_members where ride_id = p_ride and status = 'joined' and role = 'leader') then
    v_leads := exists (select 1 from ride_members where ride_id = p_ride and user_id = v_me and status = 'joined' and role = 'leader');
  else
    v_leads := v_ride.organizer_id = v_me;
  end if;
  if not (v_leads or is_ride_manager(p_ride, v_me)) then
    raise exception 'only the leader can pass the lead';
  end if;

  select role into v_to_role from ride_members where ride_id = p_ride and user_id = p_to and status = 'joined';
  if v_to_role is null and p_to is distinct from v_ride.organizer_id then
    raise exception 'they need to have joined the ride first';
  end if;

  if p_to = v_ride.organizer_id then
    -- The organizer leads again.
    if not exists (select 1 from ride_members where ride_id = p_ride and status = 'joined' and role = 'leader') then
      raise exception 'they already lead';
    end if;
    update ride_members set role = 'rider' where ride_id = p_ride and role = 'leader';
  else
    if v_to_role = 'leader' and not exists (
      select 1 from ride_members where ride_id = p_ride and status = 'joined' and role = 'leader' and user_id <> p_to
    ) then
      raise exception 'they already lead';
    end if;
    update ride_members set role = 'rider' where ride_id = p_ride and role = 'leader' and user_id <> p_to;
    update ride_members set role = 'leader' where ride_id = p_ride and user_id = p_to;
  end if;
end;
$$;

revoke execute on function pass_ride_lead(uuid, uuid) from public, anon;
grant execute on function pass_ride_lead(uuid, uuid) to authenticated;
