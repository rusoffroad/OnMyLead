-- Easy private ride invites (Chris after the Hidden Falls ride, 2026-12-06: "its also very hard
-- to share an invite to join a private ride ... if a rider is invited to a ride, maybe we should
-- show a banner").
--
-- 1. ride_members.invited_by: who sent an invitation, so the invited rider's banner can say
--    "From Chris". Deliberately no foreign key: ride_members already embeds profiles through
--    user_id, and a second key to profiles would make that embed ambiguous for app builds in
--    riders' hands. Cleared by nothing; it only means something while status = 'invited'.
-- 2. invite_riders_to_ride(): an organizer or co-organizer invites riders they know (friends,
--    riding group mates, riders they've ridden with) one by one, not only a whole group. Each
--    gets the existing 'invite' push (ride_invite_notify) and the new in-app banner.
-- 3. invite_group_to_ride() now records invited_by too (same signature and behaviour).
--
-- Additive only: one nullable column, one new function, one replaced function body. Every app
-- build already in riders' hands keeps working.

alter table ride_members add column if not exists invited_by uuid;

create or replace function invite_riders_to_ride(p_ride uuid, p_riders uuid[])
returns int language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
  v_status ride_status;
  v_count int;
begin
  if v_me is null or not is_ride_manager(p_ride, v_me) then
    raise exception 'only the ride''s organizers can invite riders';
  end if;
  select status into v_status from rides where id = p_ride;
  if v_status not in ('scheduled', 'live') then raise exception 'ride is %', v_status; end if;
  if coalesce(array_length(p_riders, 1), 0) > 50 then
    raise exception 'invite up to 50 riders at a time';
  end if;

  -- Only riders you know (friends, a riding group you share, a ride you were both on), never
  -- anyone either of you blocked. Riders already on the ride, waiting, invited or who said no
  -- thanks are left alone; a rider who left gets the invitation again.
  insert into ride_members (ride_id, user_id, status, invited_by)
  select p_ride, u.id, 'invited', v_me
  from (select distinct unnest(p_riders) as id) u
  where u.id is not null
    and u.id <> v_me
    and riders_know_each_other(v_me, u.id)
    and not riders_blocked(v_me, u.id)
  on conflict (ride_id, user_id) do update
    set status = 'invited', left_at = null, created_at = now(), invited_by = excluded.invited_by
    where ride_members.status = 'cancelled';
  get diagnostics v_count = row_count;

  insert into events (user_id, name, props)
  values (v_me, 'ride_riders_invited', jsonb_build_object('ride_id', p_ride, 'invited', v_count));
  return v_count;
end;
$$;
revoke execute on function invite_riders_to_ride(uuid, uuid[]) from public, anon;
grant execute on function invite_riders_to_ride(uuid, uuid[]) to authenticated;

-- Same as 20261017430000_riding_groups.sql, plus invited_by.
create or replace function invite_group_to_ride(p_ride uuid, p_group uuid)
returns int language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
  v_status ride_status;
  v_count int;
begin
  if v_me is null or not is_ride_manager(p_ride, v_me) then
    raise exception 'only the ride''s organizers can invite a group';
  end if;
  if not is_group_member(p_group, v_me) then raise exception 'group not found'; end if;
  select status into v_status from rides where id = p_ride;
  if v_status not in ('scheduled', 'live') then raise exception 'ride is %', v_status; end if;

  insert into ride_members (ride_id, user_id, status, invited_by)
  select p_ride, u.user_id, 'invited', v_me
  from (
    select owner_id as user_id from riding_groups where id = p_group
    union
    select user_id from riding_group_members where group_id = p_group
  ) u
  where u.user_id <> v_me
  on conflict (ride_id, user_id) do update
    set status = 'invited', left_at = null, created_at = now(), invited_by = excluded.invited_by
    where ride_members.status = 'cancelled';
  get diagnostics v_count = row_count;

  insert into events (user_id, name, props)
  values (v_me, 'ride_group_invited', jsonb_build_object('ride_id', p_ride, 'invited', v_count));
  return v_count;
end;
$$;
grant execute on function invite_group_to_ride(uuid, uuid) to authenticated;
