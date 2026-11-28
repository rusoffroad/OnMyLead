-- Events Found on the Web, more sources (Chris 2026-11-28: "look at every local harley davidson, and
-- motorcycle dealer", "snow mobile clubs, offroad parks"):
-- 1. Three new kinds of source, room58, dx1 and dealerspike: the events pages of three website platforms many
--    Harley-Davidson and powersports dealers use. Each source can carry its state, for a dealer
--    page whose address doesn't say it.
-- 2. The finder runs every hour (each source is still read about once a day), so a few hundred
--    sources fit.
-- 3. Dealers, clubs and parks found with app/scripts/web-events/discover.mjs, added as sources.
-- 4. The first finder run (2026-11-28) let in a few events that aren't riding
--    events: "ATV" workshops at Atlanta Tech Village, a soccer "Play Off Road Trip", a TV premiere and
-- a bikepacking class. The finder's filter is tighter now (NOT_RIDING in
-- supabase/functions/_shared/web-events.ts); this hides the ones already saved, the same way an
-- admin hides one (Show Again in Admin > Events brings one back). Only finder events (source 'web');
-- links riders pasted on purpose are left alone. Backward compatible: data only, plus one helper.

create or replace function web_event_not_riding(p_title text, p_place text default null)
returns boolean language sql immutable set search_path = public as $$
  select coalesce(lower(p_title), '') ~ ('\y(tours?|rentals?|lessons?|class(es)?|course|certification|boat|marine|yacht|bicycles?|cycling|bikepacking|mountain bik(e|es|ing)|mtb|spin|tennis|golf|texas hold''?em|poker tournament|workshops?|seminar|webinar|conference|networking|pitch|banking|startups?|investors?|premiere|screening|red carpet|soccer|football|basketball|baseball|hockey|watch party|(sc|fc) at)\y')
      or coalesce(lower(p_title), '') ~ '\yatv (sylvan|buckhead|workshop)\y'
      or coalesce(lower(p_place), '') like '%atlanta tech village%'
      or coalesce(lower(p_title), '') ~ '\yplay[- ]?offs? road trip\y';
$$;
revoke execute on function web_event_not_riding(text, text) from public, anon, authenticated;

update rider_events
   set hidden_at = now(), hidden_reason = 'Not a riding event (finder filter)'
 where source = 'web' and owner_id is null and hidden_at is null
   and web_event_not_riding(title, location_name);

alter table web_event_sources drop constraint if exists web_event_sources_kind_check;
alter table web_event_sources add constraint web_event_sources_kind_check check (kind in ('tribe', 'ics', 'jsonld', 'room58', 'dx1', 'dealerspike'));
alter table web_event_sources add column if not exists state text check (state is null or state ~ '^[A-Z]{2}$');

create or replace function admin_save_web_source(p_id uuid, p jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_before jsonb;
  v_keywords text[] := coalesce((select array_agg(lower(btrim(k))) from jsonb_array_elements_text(coalesce(p -> 'keywords', '[]')) k
                                 where btrim(k) <> ''), '{}');
  v_state text := nullif(upper(btrim(coalesce(p ->> 'state', ''))), '');
begin
  perform require_admin();
  if p_id is null then
    insert into web_event_sources (name, url, kind, activity, keywords, enabled, state)
    values (btrim(p ->> 'name'), btrim(p ->> 'url'), p ->> 'kind', p ->> 'activity', v_keywords, coalesce((p ->> 'enabled')::boolean, true), v_state)
    returning id into v_id;
  else
    select to_jsonb(s) into v_before from web_event_sources s where id = p_id;
    if v_before is null then raise exception 'source not found'; end if;
    update web_event_sources set
      name = coalesce(btrim(p ->> 'name'), name), url = coalesce(btrim(p ->> 'url'), url), kind = coalesce(p ->> 'kind', kind),
      activity = coalesce(p ->> 'activity', activity), keywords = case when p ? 'keywords' then v_keywords else keywords end,
      enabled = coalesce((p ->> 'enabled')::boolean, enabled), state = case when p ? 'state' then v_state else state end
    where id = p_id returning id into v_id;
  end if;
  perform log_admin_action(case when p_id is null then 'web_source.add' else 'web_source.edit' end, 'web_source', v_id::text, v_before, p);
  return v_id;
end;
$$;
revoke execute on function admin_save_web_source(uuid, jsonb) from public, anon;
grant execute on function admin_save_web_source(uuid, jsonb) to authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('onmylead-web-events', '17 * * * *', 'select public.web_events_nightly()');
  end if;
end $$;

-- The dealers, clubs and associations found with discover.mjs (2026-11-28). The first twelve were read
-- from here; the rest use the same website platforms but turned the test reads away (many dealer
-- sites put a bot check in front of every automated read). The finder tries them like any source;
-- one that keeps failing shows Failed in Admin > Web Events, where it can be paused.
insert into web_event_sources (name, url, kind, activity, keywords, state) values
  ('Black Gold Harley-Davidson', 'https://blackgoldhd.com/events', 'room58', 'motorcycle', '{}', 'TX'),
  ('Atlanta Harley-Davidson', 'https://atlantaharley.com/events', 'room58', 'motorcycle', '{}', 'GA'),
  ('All American Harley-Davidson', 'https://allamericanharley.com/events', 'room58', 'motorcycle', '{}', 'MD'),
  ('Harley-Davidson of Sacramento', 'https://hdsac.com/events', 'room58', 'motorcycle', '{}', 'CA'),
  ('Central Texas Harley-Davidson', 'https://centraltexasharley.com/events', 'room58', 'motorcycle', '{}', 'TX'),
  ('Longhorn Harley-Davidson', 'https://www.longhornhd.com/Events/Events-Calendar?view=list', 'dx1', 'motorcycle', '{}', 'TX'),
  ('Elkhart Indian Motorcycle', 'https://www.elkhartindianmotorcycle.com/Dealer-Info/Events', 'dx1', 'motorcycle', '{}', 'IN'),
  ('Southeast Harley-Davidson', 'https://www.southeastharley.com/--xlistevents', 'dealerspike', 'motorcycle', '{}', 'OH'),
  ('Harley-Davidson of Bloomington', 'https://www.hdbloomington.com/--xlistevents', 'dealerspike', 'motorcycle', '{}', 'IN'),
  ('South Dakota Snowmobile Association', 'https://snowmobilesd.com/wp-json/tribe/events/v1/events', 'tribe', 'snowmobile', '{}', 'SD'),
  ('New York State Snowmobile Association', 'https://nysnowmobiler.com/wp-json/tribe/events/v1/events', 'tribe', 'snowmobile', '{}', 'NY'),
  ('Snowmobile Association of Massachusetts', 'https://www.sledmass.com/wp-json/tribe/events/v1/events', 'tribe', 'snowmobile', '{}', 'MA'),
  ('Orlando Harley-Davidson', 'https://orlandoharley.com/events', 'room58', 'motorcycle', '{}', 'FL'),
  ('Pensacola Harley-Davidson', 'https://pensacolaharley.com/events', 'room58', 'motorcycle', '{}', 'FL'),
  ('Tampa Bay Harley-Davidson', 'https://tampabayhd.com/events', 'room58', 'motorcycle', '{}', 'FL'),
  ('Arrowhead Harley-Davidson', 'https://www.arrowheadharley.com/events', 'room58', 'motorcycle', '{}', 'AZ'),
  ('High Desert Harley-Davidson', 'https://highdeserthd.com/events', 'room58', 'motorcycle', '{}', 'ID'),
  ('Mile High Harley-Davidson of Parker', 'https://parker-harley.com/events', 'room58', 'motorcycle', '{}', 'CO'),
  ('Sierra Steel Harley-Davidson', 'https://sierrasteelhd.com/events', 'room58', 'motorcycle', '{}', 'CA'),
  ('Harley-Davidson of Visalia', 'https://visaliaharley.com/events', 'room58', 'motorcycle', '{}', 'CA'),
  ('Frazier''s Harley-Davidson', 'https://fraziersharleydavidson.com/events', 'room58', 'motorcycle', '{}', 'GA'),
  ('Harley-Davidson of Macon', 'https://harleydavidsonofmacon.com/events', 'room58', 'motorcycle', '{}', 'GA'),
  ('Wild West Harley-Davidson', 'https://wildwesthd.com/events', 'room58', 'motorcycle', '{}', 'TX'),
  ('Republic Harley-Davidson', 'https://republichd.com/events', 'room58', 'motorcycle', '{}', 'TX'),
  ('Lancaster Harley-Davidson', 'https://lancasterhd.com/events', 'room58', 'motorcycle', '{}', 'PA'),
  ('Towers Harley-Davidson', 'https://towersbatonrougehd.com/events', 'room58', 'motorcycle', '{}', 'LA'),
  ('House of Harley-Davidson', 'https://houseofharleydavidson.com/events', 'room58', 'motorcycle', '{}', 'WI'),
  ('Bergen County Harley-Davidson', 'https://bergenharleydavidson.com/events', 'room58', 'motorcycle', '{}', 'NJ'),
  ('Pig Trail Harley-Davidson', 'https://www.pigtrailhd.com/events', 'room58', 'motorcycle', '{}', 'AR'),
  ('Superstition Harley-Davidson', 'https://www.superstitionhd.com/--xlistevents', 'dealerspike', 'motorcycle', '{}', 'AZ'),
  ('Southern Devil Harley-Davidson', 'https://www.southerndevilhd.com/--xlistevents', 'dealerspike', 'motorcycle', '{}', 'GA'),
  ('Adventure Harley-Davidson', 'https://www.adventureharley.com/--xlistevents', 'dealerspike', 'motorcycle', '{}', 'OH'),
  ('Crystal Harley-Davidson', 'https://www.crystalharley.com/--xlistevents', 'dealerspike', 'motorcycle', '{}', 'FL'),
  ('Bert''s Barracuda Harley-Davidson', 'https://www.bertsbarracuda.com/--xlistevents', 'dealerspike', 'motorcycle', '{}', 'FL'),
  ('Harley-Davidson Folsom', 'https://www.folsomhd.com/--xlistevents', 'dealerspike', 'motorcycle', '{}', 'CA'),
  ('Antelope Valley Harley-Davidson', 'https://www.antelopevalleyhd.com/--xlistevents', 'dealerspike', 'motorcycle', '{}', 'CA'),
  ('Wisconsin Harley-Davidson', 'https://www.wishd.com/--xlistevents', 'dealerspike', 'motorcycle', '{}', 'WI'),
  ('Open Road Harley-Davidson', 'https://openroadhd.com/--xlistevents', 'dealerspike', 'motorcycle', '{}', 'WI'),
  ('Harley-Davidson World', 'https://www.harleydavidsonworld.com/--xlistevents', 'dealerspike', 'motorcycle', '{}', 'KY'),
  ('Overlanding Events', 'https://www.overlandingevents.us/events/?ical=1', 'ics', 'offroad', '{overland,overlanding,4x4,off-road,offroad,jeep,trail,expo,rally}', null)
on conflict (url) do nothing;

-- Near You with the distance set to Anywhere listed found events by date alone, so one 1,500 miles
-- away could lead the list. With the rider's location known, found events more than 500 miles away
-- now come after everything else (still by date). Riders' own events keep their order, and a
-- distance limit still leaves far events out as before.
create or replace function events_cards(p_scope text, p_lat double precision, p_lng double precision, p_miles int,
                                        p_activity text, p_web boolean)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
  v_web boolean := coalesce(p_web, false) and web_events_on();
begin
  return coalesce((
    select jsonb_agg(x.j order by x.ord, x.starts_at) from (
      select e.starts_at,
        case when p_scope = 'mine' and e.ends_at < now() then 1
             when p_scope <> 'mine' and e.source <> 'rider' and e.owner_id is null and p_lat is not null and p_lng is not null
                  and (e.area_lat is null or web_event_miles(p_lat, p_lng, e.area_lat, e.area_lng) > 500) then 1
             else 0 end as ord,
        jsonb_build_object(
          'id', e.id, 'share_code', e.share_code, 'title', e.title, 'starts_at', e.starts_at, 'ends_at', e.ends_at,
          'location_name', e.location_name, 'state', e.area_state, 'lat', e.area_lat, 'lng', e.area_lng,
          'status', e.status, 'visibility', e.visibility, 'hidden', e.hidden_at is not null,
          'presented_by', e.presented_by,
          'cover_path', (select ph.path from rider_event_photos ph where ph.event_id = e.id order by ph.sort, ph.created_at limit 1),
          'going', (select count(*) from rider_event_rsvps v where v.event_id = e.id and v.status = 'going'),
          'rides', (select count(*) from rider_event_rides er where er.event_id = e.id),
          'agenda', (select count(*) from rider_event_agenda a where a.event_id = e.id),
          'mine', (select v.status from rider_event_rsvps v where v.event_id = e.id and v.user_id = v_me),
          'i_host', is_event_host(e.id, v_me),
          'activity', e.activity,
          'source', case when e.owner_id is null then e.source else 'rider' end,
          'source_site', case when e.owner_id is null then e.source_site end,
          'distance_mi', case when p_lat is not null and p_lng is not null and e.area_lat is not null then
            round(web_event_miles(p_lat, p_lng, e.area_lat, e.area_lng)::numeric) end
        ) as j
      from rider_events e
      where (e.source = 'rider' or (v_web and e.source <> 'rider'))
        and (p_activity is null or e.activity = p_activity)
        and case when p_scope = 'mine' then
              v_me is not null and e.ends_at > now() - interval '30 days' and event_seen_by(e, v_me)
              and (is_event_host(e.id, v_me) or exists (select 1 from rider_event_rsvps v where v.event_id = e.id and v.user_id = v_me))
            else
              e.visibility = 'public' and e.hidden_at is null and e.status = 'scheduled' and e.ends_at > now()
              and (v_me is null or e.owner_id is null or not riders_blocked(v_me, e.owner_id))
              and (p_miles is null or p_miles <= 0 or p_lat is null or p_lng is null or (e.area_lat is not null and
                web_event_miles(p_lat, p_lng, e.area_lat, e.area_lng) <= p_miles))
            end
      order by e.starts_at
      limit 300
    ) x), '[]');
end;
$$;
revoke execute on function events_cards(text, double precision, double precision, int, text, boolean) from public, anon, authenticated;
