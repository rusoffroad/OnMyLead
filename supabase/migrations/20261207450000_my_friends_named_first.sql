-- Invite Riders You Know showed "Rider" on every row (Chris testing 5.0, 2026-12-07). my_friends
-- coalesces a blank ride name to 'Rider' but sorted on the raw name, and a blank name sorts before
-- every letter, so riders who never picked a ride name filled the top of the list (Chris, as
-- founder, is friends with every rider). Same function, same columns, same rows: riders with a
-- ride name now come first, A to Z ignoring case, and riders without one go last.
-- Server only: every app build already in riders' hands keeps working.

create or replace function my_friends()
returns table (
  user_id uuid, display_name text, photo_url text, status text, since timestamptz,
  out_now boolean, miles int, spot text, riding_types text[]
)
language plpgsql stable security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
  v_mine out_riding;
begin
  if v_me is null then raise exception 'sign in first'; end if;
  select * into v_mine from out_riding o where o.user_id = v_me and out_riding_live(o);
  return query
  select o.id,
         coalesce(nullif(btrim(p.display_name), ''), 'Rider'),
         p.photo_url,
         case when f.status = 'accepted' then 'friends' when f.requested_by = v_me then 'sent' else 'received' end,
         coalesce(f.accepted_at, f.created_at),
         vis.ok,
         case
           when not vis.ok then null
           when d.mi < 1 then 0
           when d.mi < 10 then round(d.mi)::int
           else (round(d.mi / 5) * 5)::int
         end,
         case when vis.ok then r.spot end,
         p.riding_types
  from friendships f
  cross join lateral (select case when f.user_lo = v_me then f.user_hi else f.user_lo end as id) o
  join profiles p on p.id = o.id
  left join out_riding r on r.user_id = o.id
  cross join lateral (select (f.status = 'accepted' and v_mine.user_id is not null and out_riding_visible(v_me, o.id)) as ok) vis
  cross join lateral (
    select case when vis.ok then miles_between(v_mine.area_lat, v_mine.area_lng, r.area_lat, r.area_lng) end as mi
  ) d
  where v_me in (f.user_lo, f.user_hi)
    and not riders_blocked(v_me, o.id)
  order by (f.status = 'accepted') desc, vis.ok desc,
           (nullif(btrim(p.display_name), '') is null), lower(p.display_name), o.id;
end;
$$;
