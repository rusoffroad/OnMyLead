-- Append-only ride track upload (battery and Disk IO, after the Dec 2026 Hidden Falls ride).
-- Older app builds read the whole ride_tracks row and upsert it back every two minutes, so each
-- save moved the whole track both ways (megabytes on a 30-hour ride). Newer builds send only the
-- new points and the server adds them to the end. Additive only: the table, its rules and the old
-- whole-row upsert are unchanged, so every build in riders' hands keeps working.
--
-- Security invoker: the existing ride_tracks rules decide, exactly as for the old upsert (a rider
-- writes only their own track, and only while a joined member of the ride; otherwise 42501).
-- A retry after a lost answer must not add the same points twice, so only points newer than the
-- track's last point are added (each point is [lng, lat, epochSeconds, ...], in time order).

create or replace function append_ride_track(p_ride uuid, p_points jsonb)
returns int language plpgsql security invoker set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_last double precision;
  v_new jsonb;
begin
  if v_uid is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if p_points is null or jsonb_typeof(p_points) <> 'array' then
    raise exception 'points must be an array' using errcode = '22023';
  end if;
  if jsonb_array_length(p_points) > 20000 then
    raise exception 'too many points in one upload' using errcode = '22023';
  end if;

  select case when jsonb_typeof(t.points) = 'array' and jsonb_array_length(t.points) > 0
                and jsonb_typeof(t.points -> -1 -> 2) = 'number'
              then (t.points -> -1 ->> 2)::double precision end
    into v_last
    from ride_tracks t where t.ride_id = p_ride and t.user_id = v_uid;

  select coalesce(jsonb_agg(p order by n), '[]'::jsonb) into v_new
    from jsonb_array_elements(p_points) with ordinality as x(p, n)
    where jsonb_typeof(p) = 'array' and jsonb_typeof(p -> 2) = 'number'
      and (v_last is null or (p ->> 2)::double precision > v_last);

  if jsonb_array_length(v_new) = 0 then
    -- Nothing new, but still say no to a rider who isn't on the ride, like the upsert would.
    if not is_ride_member(p_ride, v_uid) then
      raise exception 'not a member of this ride' using errcode = '42501';
    end if;
    return 0;
  end if;

  insert into ride_tracks as t (ride_id, user_id, points, updated_at)
    values (p_ride, v_uid, v_new, now())
  on conflict (ride_id, user_id) do update
    set points = case when jsonb_typeof(t.points) = 'array' then t.points else '[]'::jsonb end || excluded.points,
        updated_at = now();
  return jsonb_array_length(v_new);
end;
$$;

revoke execute on function append_ride_track(uuid, jsonb) from public, anon;
grant execute on function append_ride_track(uuid, jsonb) to authenticated;
