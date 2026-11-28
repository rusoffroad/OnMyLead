-- Events Found on the Web (Chris 2026-11-28: "Do it, I don't want to have to approve. Also, make a
-- way for the user to turn off results that are publicly sourced ... allow the user to create a
-- group ride for the event ... include any images or logos").
--
-- A nightly job (the find-web-events edge function, started by pg_cron below or by Find Now on
-- Admin > Web Events) reads public event calendars and event listings for every activity, keeps
-- only events with a clear date and place, drops past events and repeats, and saves each one as an
-- event with source 'web', no owner, and the page it was found on. Riders can also paste an event
-- link (a Facebook event, say), saved with source 'link'. Facebook is never read automatically.
--
-- They publish on their own (no approval step). What keeps bad finds out is the strict checks in
-- web_events_ingest and the finder, a Hide button on Admin > Events, and Ask to Remove on the event
-- page, which hides a found event straight away. An organizer can claim one; the owner approves the
-- claim on Admin > Web Events, and the organizer then owns it like any event they created.
--
-- Backward compatible with every build in riders' hands:
--   * new columns have defaults; rider_events.owner_id becomes nullable, but only found events
--     have no owner (a check keeps rider events owned);
--   * events_list (and events_list_for, built on it) keep returning rider events only, so older
--     builds, which can't show the Found on the Web tag, never list a found event;
--   * event_detail and admin_events gain keys older builds ignore; link_event_ride also lets any
--     rider add a ride they organize to an unclaimed found event (hosts as before);
--   * everything else is new: events_list_v2, the request and admin functions, two tables.

-- ---------------------------------------------------------------------------
-- Where the finder looks
-- ---------------------------------------------------------------------------
create table if not exists web_event_sources (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 80),
  url text not null unique check (char_length(url) <= 500 and url ~* '^https://[^[:space:]]+$'),
  -- tribe: a WordPress "The Events Calendar" site's REST feed; ics: an iCalendar feed;
  -- jsonld: a page with schema.org Event data (an event page or a list of them).
  kind text not null check (kind in ('tribe', 'ics', 'jsonld')),
  activity text not null check (activity ~ '^[a-z][a-z_]{1,23}$'),
  -- Words an event must have (in its title, or twice in its description) to be kept. Empty keeps
  -- every event on a site that only lists this activity's events.
  keywords text[] not null default '{}' check (cardinality(keywords) <= 40),
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  last_run_at timestamptz,
  last_ok boolean,
  last_message text check (last_message is null or char_length(last_message) <= 500),
  last_found int,
  last_added int
);
alter table web_event_sources enable row level security;

-- Place lookups the finder already made, so each address is looked up once.
create table if not exists web_event_geocodes (
  query text primary key check (char_length(query) <= 300),
  lat double precision,
  lng double precision,
  state text,
  looked_up_at timestamptz not null default now()
);
alter table web_event_geocodes enable row level security;

-- ---------------------------------------------------------------------------
-- Found events are events
-- ---------------------------------------------------------------------------
alter table rider_events add column if not exists source text not null default 'rider'
  check (source in ('rider', 'web', 'link'));
alter table rider_events add column if not exists source_url text
  check (source_url is null or (char_length(source_url) <= 500 and source_url ~* '^https?://[^[:space:]]+$'));
alter table rider_events add column if not exists source_site text
  check (source_site is null or char_length(source_site) <= 80);
-- The finder's key for the event (site + its id or link + start day), so a second run updates it.
alter table rider_events add column if not exists found_key text check (found_key is null or char_length(found_key) <= 300);
alter table rider_events add column if not exists found_at timestamptz;
alter table rider_events add column if not exists found_seen_at timestamptz;
alter table rider_events add column if not exists found_by uuid references profiles (id) on delete set null;
alter table rider_events add column if not exists web_source_id uuid references web_event_sources (id) on delete set null;
alter table rider_events add column if not exists claimed_at timestamptz;
create unique index if not exists rider_events_found_key_idx on rider_events (found_key) where found_key is not null;
create index if not exists rider_events_source_idx on rider_events (source, ends_at) where source <> 'rider';

alter table rider_events alter column owner_id drop not null;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'rider_events_owned_unless_found') then
    alter table rider_events add constraint rider_events_owned_unless_found check (owner_id is not null or source <> 'rider');
  end if;
end $$;

-- Ask to Remove and Claim This Event.
create table if not exists web_event_requests (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references rider_events (id) on delete cascade,
  user_id uuid not null references profiles (id) on delete cascade,
  kind text not null check (kind in ('claim', 'remove')),
  note text check (note is null or char_length(note) <= 1000),
  status text not null default 'open' check (status in ('open', 'approved', 'dismissed')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references profiles (id) on delete set null
);
create unique index if not exists web_event_requests_open_idx on web_event_requests (event_id, user_id, kind) where status = 'open';
alter table web_event_requests enable row level security;

-- The Admin > Features switch. Unset means on (flags are kill switches).
create or replace function web_events_on()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select (value ->> 'web_events')::boolean from app_settings where key = 'flags'), true);
$$;
revoke execute on function web_events_on() from public, anon, authenticated;

-- A title for comparing two events: lower case letters and digits, no years or "annual".
create or replace function web_event_title_key(p text)
returns text language sql immutable as $$
  select regexp_replace(regexp_replace(lower(coalesce(p, '')),
    '\m(20[0-9]{2}|annual|the|[0-9]+(st|nd|rd|th))\M', '', 'g'), '[^a-z0-9]+', '', 'g');
$$;

create or replace function web_event_miles(a_lat double precision, a_lng double precision, b_lat double precision, b_lng double precision)
returns double precision language sql immutable as $$
  select case when a_lat is null or b_lat is null then null else
    3958.8 * 2 * asin(sqrt(power(sin(radians(b_lat - a_lat) / 2), 2)
      + cos(radians(a_lat)) * cos(radians(b_lat)) * power(sin(radians(b_lng - a_lng) / 2), 2))) end;
$$;

-- Another event (a rider's, or one found elsewhere) that is the same event: same activity, starts
-- within a day, within 30 miles, and one title holds the other.
create or replace function web_event_duplicate(p_key text, p_activity text, p_title text, p_starts timestamptz,
                                               p_lat double precision, p_lng double precision)
returns uuid language sql stable security definer set search_path = public as $$
  select e.id from rider_events e
  where (p_key is null or e.found_key is distinct from p_key)
    and e.activity = p_activity
    and e.starts_at between p_starts - interval '1 day' and p_starts + interval '1 day'
    and coalesce(web_event_miles(e.area_lat, e.area_lng, p_lat, p_lng), 0) <= 30
    and char_length(web_event_title_key(p_title)) >= 4
    and (position(web_event_title_key(p_title) in web_event_title_key(e.title)) > 0
         or position(web_event_title_key(e.title) in web_event_title_key(p_title)) > 0)
  order by (e.source = 'rider') desc, e.created_at
  limit 1;
$$;
revoke execute on function web_event_duplicate(text, text, text, timestamptz, double precision, double precision) from public, anon, authenticated;

-- One found event, checked. Returns null when it's fine, else why it was turned down.
create or replace function web_event_problem(r jsonb)
returns text language plpgsql stable set search_path = public as $$
declare
  v_starts timestamptz;
  v_ends timestamptz;
begin
  begin
    v_starts := (r ->> 'starts_at')::timestamptz;
    v_ends := coalesce((r ->> 'ends_at')::timestamptz, v_starts);
  exception when others then return 'bad date';
  end;
  if v_starts is null then return 'no date'; end if;
  if v_ends < v_starts then return 'ends before it starts'; end if;
  if v_ends > v_starts + interval '31 days' then return 'longer than 31 days'; end if;
  if v_ends < now() then return 'over'; end if;
  if v_starts > now() + interval '400 days' then return 'too far ahead'; end if;
  if char_length(btrim(coalesce(r ->> 'title', ''))) not between 2 and 100 then return 'no name'; end if;
  if char_length(btrim(coalesce(r ->> 'location_name', ''))) not between 1 and 120 then return 'no place'; end if;
  if (r ->> 'lat') is null or (r ->> 'lng') is null then return 'place not found on the map'; end if;
  if abs((r ->> 'lat')::double precision) > 90 or abs((r ->> 'lng')::double precision) > 180 then return 'bad place'; end if;
  if coalesce(r ->> 'activity', '') !~ '^[a-z][a-z_]{1,23}$' then return 'no activity'; end if;
  if coalesce(r ->> 'source_url', '') !~* '^https?://[^[:space:]]+$' or char_length(r ->> 'source_url') > 500 then return 'no source link'; end if;
  if coalesce(r ->> 'key', '') = '' or char_length(r ->> 'key') > 300 then return 'no key'; end if;
  return null;
end;
$$;
revoke execute on function web_event_problem(jsonb) from public, anon, authenticated;

-- Saves what the finder found: adds new events, refreshes ones it found before (unless claimed or
-- removed), and skips repeats of events already in OnMyLead. Service role only.
-- p_rows: [{key, title, details, starts_at, ends_at, location_name, location_address, lat, lng, state,
--           website_url, source_url, source_site, activity}]
-- Returns [{key, id, result: added|updated|duplicate|skipped|removed, reason, needs_photo}].
create or replace function web_events_ingest(p_source uuid, p_rows jsonb, p_found_by uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  r jsonb;
  v_out jsonb := '[]'::jsonb;
  v_problem text;
  v_id uuid;
  v_dupe uuid;
  e rider_events;
  v_web text;
  v_state text;
begin
  for r in select * from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) loop
    v_problem := web_event_problem(r);
    if v_problem is not null then
      v_out := v_out || jsonb_build_object('key', r ->> 'key', 'result', 'skipped', 'reason', v_problem);
      continue;
    end if;
    v_web := nullif(btrim(coalesce(r ->> 'website_url', '')), '');
    if v_web is not null and (v_web !~* '^https?://[^[:space:]]+$' or char_length(v_web) > 300) then v_web := null; end if;
    v_state := nullif(upper(btrim(coalesce(r ->> 'state', ''))), '');
    if v_state !~ '^[A-Z]{2}$' then v_state := null; end if;

    select * into e from rider_events where found_key = r ->> 'key';
    if e.id is not null then
      if e.hidden_at is not null then
        v_out := v_out || jsonb_build_object('key', r ->> 'key', 'id', e.id, 'result', 'removed');
      elsif e.owner_id is not null then
        update rider_events set found_seen_at = now() where id = e.id;
        v_out := v_out || jsonb_build_object('key', r ->> 'key', 'id', e.id, 'result', 'updated', 'reason', 'claimed');
      else
        update rider_events set
          title = left(btrim(r ->> 'title'), 100),
          details = nullif(left(btrim(coalesce(r ->> 'details', '')), 5000), ''),
          starts_at = (r ->> 'starts_at')::timestamptz,
          ends_at = coalesce((r ->> 'ends_at')::timestamptz, (r ->> 'starts_at')::timestamptz),
          location_name = left(btrim(r ->> 'location_name'), 120),
          location_address = nullif(left(btrim(coalesce(r ->> 'location_address', '')), 200), ''),
          area_lat = round((r ->> 'lat')::numeric, 3)::double precision,
          area_lng = round((r ->> 'lng')::numeric, 3)::double precision,
          area_state = v_state, website_url = v_web,
          source_url = r ->> 'source_url', source_site = left(nullif(btrim(coalesce(r ->> 'source_site', '')), ''), 80),
          found_seen_at = now(), updated_at = now()
        where id = e.id;
        v_out := v_out || jsonb_build_object('key', r ->> 'key', 'id', e.id, 'result', 'updated',
          'needs_photo', not exists (select 1 from rider_event_photos ph where ph.event_id = e.id));
      end if;
      continue;
    end if;

    v_dupe := web_event_duplicate(r ->> 'key', r ->> 'activity', r ->> 'title', (r ->> 'starts_at')::timestamptz,
                                  (r ->> 'lat')::double precision, (r ->> 'lng')::double precision);
    if v_dupe is not null then
      v_out := v_out || jsonb_build_object('key', r ->> 'key', 'id', v_dupe, 'result', 'duplicate');
      continue;
    end if;

    insert into rider_events (owner_id, source, title, details, starts_at, ends_at, location_name, location_address,
                              area_lat, area_lng, area_state, website_url, visibility, activity,
                              source_url, source_site, found_key, found_at, found_seen_at, found_by, web_source_id)
    values (null, case when p_found_by is null then 'web' else 'link' end,
            left(btrim(r ->> 'title'), 100), nullif(left(btrim(coalesce(r ->> 'details', '')), 5000), ''),
            (r ->> 'starts_at')::timestamptz, coalesce((r ->> 'ends_at')::timestamptz, (r ->> 'starts_at')::timestamptz),
            left(btrim(r ->> 'location_name'), 120), nullif(left(btrim(coalesce(r ->> 'location_address', '')), 200), ''),
            round((r ->> 'lat')::numeric, 3)::double precision, round((r ->> 'lng')::numeric, 3)::double precision,
            v_state, v_web, 'public', r ->> 'activity',
            r ->> 'source_url', left(nullif(btrim(coalesce(r ->> 'source_site', '')), ''), 80),
            r ->> 'key', now(), now(), p_found_by, p_source)
    returning id into v_id;
    v_out := v_out || jsonb_build_object('key', r ->> 'key', 'id', v_id, 'result', 'added', 'needs_photo', true);
  end loop;
  return v_out;
end;
$$;
revoke execute on function web_events_ingest(uuid, jsonb, uuid) from public, anon, authenticated;

-- The finder's own bookkeeping: what it ran and how it went.
create or replace function web_source_ran(p_source uuid, p_ok boolean, p_message text, p_found int, p_added int)
returns void language sql security definer set search_path = public as $$
  update web_event_sources set last_run_at = now(), last_ok = p_ok, last_message = left(p_message, 500),
    last_found = p_found, last_added = p_added
  where id = p_source;
$$;
revoke execute on function web_source_ran(uuid, boolean, text, int, int) from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function web_events_ingest(uuid, jsonb, uuid), web_source_ran(uuid, boolean, text, int, int),
                              web_events_on() to service_role;
    grant select, insert, update on web_event_geocodes to service_role;
    grant select on web_event_sources to service_role;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Reading: the lists and the event page
-- ---------------------------------------------------------------------------
-- The event cards behind events_list (rider events only, as before) and events_list_v2 (found
-- events too, with their source). p_activity null: every activity.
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
        case when p_scope = 'mine' and e.ends_at < now() then 1 else 0 end as ord,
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

-- Older builds: rider events only, the same cards as before (plus keys they ignore).
create or replace function events_list(p_scope text default 'upcoming', p_lat double precision default null,
                                       p_lng double precision default null, p_miles int default null)
returns jsonb language sql stable security definer set search_path = public as $$
  select events_cards(p_scope, p_lat, p_lng, p_miles, null, false);
$$;

-- 4.1: one activity (null: all), with or without events found on the web (the rider's switch).
create or replace function events_list_v2(p_activity text default null, p_scope text default 'upcoming',
                                          p_lat double precision default null, p_lng double precision default null,
                                          p_miles int default null, p_web boolean default true)
returns jsonb language sql stable security definer set search_path = public as $$
  select events_cards(p_scope, p_lat, p_lng, p_miles, p_activity, p_web);
$$;
revoke execute on function events_list_v2(text, text, double precision, double precision, int, boolean) from public;
grant execute on function events_list_v2(text, text, double precision, double precision, int, boolean) to anon, authenticated;

-- The event page: the same as 20261104130000_event_presenter.sql plus where a found event came from.
create or replace function event_detail(p_code text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
  e rider_events;
  v_host boolean;
  v_found boolean;
begin
  e := event_for_caller(p_code);
  v_host := is_event_host(e.id, v_me);
  v_found := e.source <> 'rider';
  return jsonb_build_object(
    'id', e.id, 'share_code', e.share_code, 'title', e.title, 'details', e.details,
    'starts_at', e.starts_at, 'ends_at', e.ends_at,
    'location_name', e.location_name, 'location_address', e.location_address,
    'lat', e.area_lat, 'lng', e.area_lng, 'state', e.area_state, 'website_url', e.website_url,
    'visibility', e.visibility, 'status', e.status, 'hidden', e.hidden_at is not null,
    'hidden_reason', case when v_host then e.hidden_reason end,
    'presented_by', e.presented_by,
    'created_at', e.created_at, 'updated_at', e.updated_at,
    'activity', e.activity,
    -- Found on the web: 'web' (the finder) or 'link' (a rider pasted it). A claimed one is the
    -- organizer's own event, so it reads as 'rider' and loses the tag.
    'source', case when v_found and e.owner_id is null then e.source else 'rider' end,
    'source_url', case when v_found then e.source_url end,
    'source_site', case when v_found then e.source_site end,
    'found_at', case when v_found then e.found_at end,
    'claimed', v_found and e.owner_id is not null,
    'my_requests', case when v_me is null or not v_found then '[]'::jsonb else coalesce((
      select jsonb_agg(q.kind) from web_event_requests q where q.event_id = e.id and q.user_id = v_me and q.status = 'open'), '[]') end,
    'am_owner', v_me is not null and e.owner_id = v_me,
    'am_host', v_host,
    'owner', event_person(e.owner_id),
    'hosts', case when v_me is null then '[]'::jsonb else coalesce((
      select jsonb_agg(event_person(h.user_id) order by h.created_at)
      from rider_event_hosts h where h.event_id = e.id and not riders_blocked(v_me, h.user_id)), '[]') end,
    'photos', coalesce((
      select jsonb_agg(jsonb_build_object('id', ph.id, 'path', ph.path) order by ph.sort, ph.created_at)
      from rider_event_photos ph where ph.event_id = e.id), '[]'),
    'agenda', coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id, 'kind', a.kind, 'title', a.title, 'starts_at', a.starts_at,
               'ends_at', a.ends_at, 'place', a.place, 'details', a.details) order by a.starts_at, a.created_at)
      from rider_event_agenda a where a.event_id = e.id), '[]'),
    'rides', coalesce((
      select jsonb_agg(x.j order by x.meet_at) from (
        select r.meet_at, jsonb_build_object(
          'ride_id', r.id, 'name', r.name, 'meet_at', r.meet_at, 'status', r.status, 'label', er.label,
          'meet_area_label', r.meet_area_label, 'visibility', r.visibility, 'join_policy', r.join_policy,
          'route_miles', r.route_miles, 'difficulty', r.difficulty,
          'invite_code', case when r.visibility <> 'private' or v_host or is_ride_member(r.id, v_me, '{joined,pending,waitlisted,invited}')
                              or r.organizer_id = v_me then r.invite_code end,
          'going', (select coalesce(sum(m.riders), 0) from ride_members m where m.ride_id = r.id and m.status = 'joined'),
          'manager', event_person(er.manager_id),
          'my_status', (select m.status from ride_members m where m.ride_id = r.id and m.user_id = v_me),
          'i_manage', v_me is not null and is_ride_manager(r.id, v_me)) as j
        from rider_event_rides er join rides r on r.id = er.ride_id
        where er.event_id = e.id
      ) x), '[]'),
    'rsvp', jsonb_build_object(
      'going', (select count(*) from rider_event_rsvps where event_id = e.id and status = 'going'),
      'interested', (select count(*) from rider_event_rsvps where event_id = e.id and status = 'interested'),
      'mine', (select status from rider_event_rsvps where event_id = e.id and user_id = v_me)),
    'going_riders', case when v_me is null then '[]'::jsonb else coalesce((
      select jsonb_agg(event_person(x.user_id) order by x.created_at) from (
        select v.user_id, v.created_at from rider_event_rsvps v
        where v.event_id = e.id and v.status = 'going' and not riders_blocked(v_me, v.user_id)
        order by v.created_at limit 60) x), '[]') end);
end;
$$;

-- ---------------------------------------------------------------------------
-- Riders and found events
-- ---------------------------------------------------------------------------
-- Adding a ride to an event: its hosts, as before, and now any rider for a found event nobody has
-- claimed ("allow the user to create a group ride for the event"). The ride is still the rider's
-- own (creating it is the Pro step); only rides they organize can be added.
create or replace function link_event_ride(p_event uuid, p_ride uuid, p_label text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
  v_status ride_status;
  e rider_events;
begin
  select * into e from rider_events where id = p_event;
  if e.id is null then raise exception 'event not found'; end if;
  if not (is_event_host(p_event, v_me)
          or (v_me is not null and e.source <> 'rider' and e.owner_id is null and e.hidden_at is null
              and e.status = 'scheduled' and e.visibility = 'public' and e.ends_at > now())) then
    raise exception 'only the event''s hosts can do that';
  end if;
  select status into v_status from rides where id = p_ride;
  if v_status is null then raise exception 'ride not found'; end if;
  if not is_ride_manager(p_ride, v_me) then raise exception 'you can add rides you organize'; end if;
  if v_status in ('ended', 'cancelled') then raise exception 'ride is %', v_status; end if;
  if exists (select 1 from rider_event_rides where ride_id = p_ride and event_id <> p_event) then
    raise exception 'that ride is already part of another event';
  end if;
  if (select count(*) from rider_event_rides where event_id = p_event) >= 30 then
    raise exception 'an event can have up to 30 rides';
  end if;
  insert into rider_event_rides (event_id, ride_id, label, added_by)
  values (p_event, p_ride, nullif(btrim(coalesce(p_label, '')), ''), v_me)
  on conflict (event_id, ride_id) do update set label = excluded.label;
end;
$$;

-- Ask to Remove (hides a found event at once, for everyone) or Claim This Event (the owner
-- approves it on Admin > Web Events). Signed-in riders, found events only.
create or replace function request_web_event_change(p_event uuid, p_kind text, p_note text default null)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
  e rider_events;
  v_note text := nullif(left(btrim(coalesce(p_note, '')), 1000), '');
begin
  if v_me is null then raise exception 'sign in first'; end if;
  if p_kind not in ('claim', 'remove') then raise exception 'pick claim or remove'; end if;
  select * into e from rider_events where id = p_event for update;
  if e.id is null or e.source = 'rider' then raise exception 'event not found'; end if;
  if e.owner_id is not null then raise exception 'this event already belongs to its organizer'; end if;
  if (select count(*) from web_event_requests where user_id = v_me and created_at > now() - interval '1 day') >= 20 then
    raise exception 'too many requests today. Try again tomorrow.';
  end if;
  if p_kind = 'claim' and v_note is null then raise exception 'say who you are with the event, so we can check'; end if;
  insert into web_event_requests (event_id, user_id, kind, note, status, resolved_at)
  values (p_event, v_me, p_kind, v_note, case when p_kind = 'remove' then 'approved' else 'open' end,
          case when p_kind = 'remove' then now() end)
  on conflict (event_id, user_id, kind) where status = 'open' do update set note = excluded.note;
  if p_kind = 'remove' then
    update rider_events set hidden_at = now(), hidden_reason = 'Removal requested' where id = p_event and hidden_at is null;
    return 'removed';
  end if;
  return 'requested';
end;
$$;
revoke execute on function request_web_event_change(uuid, text, text) from public, anon;
grant execute on function request_web_event_change(uuid, text, text) to authenticated;

-- Paste an Event Link: the find-web-events function asks this as the rider before it reads the
-- page or saves the event. Adding an event is Pro (like creating one), 10 links a day.
create or replace function event_link_import_check()
returns void language plpgsql stable security definer set search_path = public as $$
declare v_me uuid := auth.uid();
begin
  if v_me is null then raise exception 'sign in first'; end if;
  perform pro_required(v_me, 'create_events');
  if (select count(*) from rider_events where found_by = v_me and created_at > now() - interval '1 day') >= 10 then
    raise exception 'you''ve added 10 event links today. Try again tomorrow.';
  end if;
end;
$$;
revoke execute on function event_link_import_check() from public, anon;
grant execute on function event_link_import_check() to authenticated;

-- ---------------------------------------------------------------------------
-- Admin > Web Events
-- ---------------------------------------------------------------------------
create or replace function admin_web_sources()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform require_admin();
  return coalesce((select jsonb_agg(to_jsonb(x) order by x.activity, x.name) from (
    select s.*,
      (select count(*) from rider_events e where e.web_source_id = s.id and e.ends_at > now() and e.hidden_at is null) as live
    from web_event_sources s) x), '[]');
end;
$$;
revoke execute on function admin_web_sources() from public, anon;
grant execute on function admin_web_sources() to authenticated;

create or replace function admin_save_web_source(p_id uuid, p jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_before jsonb;
  v_keywords text[] := coalesce((select array_agg(lower(btrim(k))) from jsonb_array_elements_text(coalesce(p -> 'keywords', '[]')) k
                                 where btrim(k) <> ''), '{}');
begin
  perform require_admin();
  if p_id is null then
    insert into web_event_sources (name, url, kind, activity, keywords, enabled)
    values (btrim(p ->> 'name'), btrim(p ->> 'url'), p ->> 'kind', p ->> 'activity', v_keywords, coalesce((p ->> 'enabled')::boolean, true))
    returning id into v_id;
  else
    select to_jsonb(s) into v_before from web_event_sources s where id = p_id;
    if v_before is null then raise exception 'source not found'; end if;
    update web_event_sources set
      name = coalesce(btrim(p ->> 'name'), name), url = coalesce(btrim(p ->> 'url'), url), kind = coalesce(p ->> 'kind', kind),
      activity = coalesce(p ->> 'activity', activity), keywords = case when p ? 'keywords' then v_keywords else keywords end,
      enabled = coalesce((p ->> 'enabled')::boolean, enabled)
    where id = p_id returning id into v_id;
  end if;
  perform log_admin_action(case when p_id is null then 'web_source.add' else 'web_source.edit' end, 'web_source', v_id::text, v_before, p);
  return v_id;
end;
$$;
revoke execute on function admin_save_web_source(uuid, jsonb) from public, anon;
grant execute on function admin_save_web_source(uuid, jsonb) to authenticated;

-- Deleting a source keeps the events it found (they lose the link to it).
create or replace function admin_delete_web_source(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_before jsonb;
begin
  perform require_admin();
  select to_jsonb(s) into v_before from web_event_sources s where id = p_id;
  if v_before is null then raise exception 'source not found'; end if;
  delete from web_event_sources where id = p_id;
  perform log_admin_action('web_source.delete', 'web_source', p_id::text, v_before, null);
end;
$$;
revoke execute on function admin_delete_web_source(uuid) from public, anon;
grant execute on function admin_delete_web_source(uuid) to authenticated;

create or replace function admin_web_requests(p_status text default 'open')
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform require_admin();
  return coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
    select q.id, q.kind, q.note, q.status, q.created_at, q.resolved_at, q.user_id,
           coalesce(nullif(btrim(p.display_name), ''), 'Rider') as user_name,
           e.id as event_id, e.share_code, e.title, e.starts_at, e.ends_at, e.location_name, e.area_state as state,
           e.source_url, e.source_site, e.hidden_at is not null as hidden, e.owner_id is not null as claimed
    from web_event_requests q
    join rider_events e on e.id = q.event_id
    left join profiles p on p.id = q.user_id
    where coalesce(p_status, 'open') = 'all' or q.status = coalesce(p_status, 'open')
    order by q.created_at desc
    limit 200) x), '[]');
end;
$$;
revoke execute on function admin_web_requests(text) from public, anon;
grant execute on function admin_web_requests(text) to authenticated;

-- Approve: a claim makes the rider the event's owner (it loses the Found on the Web tag); a
-- removal keeps it hidden. Dismiss: a claim is turned down; a removal shows the event again.
create or replace function admin_resolve_web_request(p_id uuid, p_approve boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  q web_event_requests;
begin
  perform require_admin();
  select * into q from web_event_requests where id = p_id for update;
  if q.id is null then raise exception 'request not found'; end if;
  if q.kind = 'claim' then
    if q.status <> 'open' then raise exception 'that claim was already answered'; end if;
    if p_approve then
      update rider_events set owner_id = q.user_id, claimed_at = now(), updated_at = now() where id = q.event_id and owner_id is null;
      if not found then raise exception 'someone already owns this event'; end if;
      update web_event_requests set status = 'dismissed', resolved_at = now(), resolved_by = auth.uid()
      where event_id = q.event_id and kind = 'claim' and status = 'open' and id <> q.id;
    end if;
  else
    update rider_events set hidden_at = case when p_approve then coalesce(hidden_at, now()) end,
                            hidden_reason = case when p_approve then coalesce(hidden_reason, 'Removal requested') end
    where id = q.event_id;
  end if;
  update web_event_requests set status = case when p_approve then 'approved' else 'dismissed' end,
    resolved_at = now(), resolved_by = auth.uid()
  where id = p_id;
  perform log_admin_action('web_event.' || q.kind || case when p_approve then '.approve' else '.dismiss' end,
                           'event', q.event_id::text, to_jsonb(q), jsonb_build_object('approve', p_approve));
end;
$$;
revoke execute on function admin_resolve_web_request(uuid, boolean) from public, anon;
grant execute on function admin_resolve_web_request(uuid, boolean) to authenticated;

-- Admin > Events: a Found on the Web filter, and where each event came from.
create or replace function admin_events(p_filter text default 'all', p_page int default 0, p_page_size int default 50)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_rows jsonb; v_total bigint;
begin
  perform require_admin();
  p_page_size := least(greatest(coalesce(p_page_size, 50), 1), 200);
  p_page := greatest(coalesce(p_page, 0), 0);
  with f as (
    select e.id, e.share_code, e.title, e.starts_at, e.ends_at, e.location_name, e.area_state as state, e.visibility,
           e.status, e.hidden_at, e.hidden_reason, e.presented_by, e.presented_at, e.created_at, e.owner_id, p.display_name as owner_name,
           e.source, e.source_url, e.source_site, e.activity, e.claimed_at,
           (select count(*) from rider_event_rsvps v where v.event_id = e.id and v.status = 'going') as going,
           (select count(*) from rider_event_rides er where er.event_id = e.id) as rides,
           (select count(*) from rider_event_photos ph where ph.event_id = e.id) as photos,
           (select count(*) from reports x where x.event_id = e.id) as reports,
           (select count(*) from reports x where x.event_id = e.id and x.status in ('open', 'reviewing')) as open_reports
    from rider_events e left join profiles p on p.id = e.owner_id
    where case coalesce(p_filter, 'all')
      when 'reported' then exists (select 1 from reports x where x.event_id = e.id)
      when 'hidden' then e.hidden_at is not null
      when 'presented' then e.presented_by is not null
      when 'upcoming' then e.ends_at > now()
      when 'web' then e.source <> 'rider' and e.ends_at > now()
      else true end
  )
  select (select count(*) from f),
         coalesce((select jsonb_agg(to_jsonb(x) order by x.open_reports desc, x.created_at desc) from (
           select * from f order by open_reports desc, created_at desc offset p_page * p_page_size limit p_page_size) x), '[]')
    into v_total, v_rows;
  return jsonb_build_object('rows', v_rows, 'total', v_total);
end;
$$;

-- ---------------------------------------------------------------------------
-- Where to start: public calendars and listings for each activity (Admin > Web Events adds more).
-- Checked 2026-11-28: each one answered with events in the format given.
-- ---------------------------------------------------------------------------
insert into web_event_sources (name, url, kind, activity, keywords) values
  ('Backroads of Appalachia: Off-Road', 'https://backroadsofappalachia.org/wp-json/tribe/events/v1/events?categories=off-road', 'tribe', 'offroad', '{}'),
  ('Eventbrite: Off-Road', 'https://www.eventbrite.com/d/united-states/off-road/', 'jsonld', 'offroad',
   '{off-road,offroad,off road,4x4,jeep,bronco,atv,utv,sxs,side by side,overland,rock crawl,mud,ohv,jamboree,trail ride,dirt bike,dual sport}'),
  ('Eventbrite: Jeep', 'https://www.eventbrite.com/d/united-states/jeep/', 'jsonld', 'offroad',
   '{jeep,4x4,off-road,offroad,trail ride,jamboree,bronco,overland}'),
  ('Eventbrite: ATV and UTV', 'https://www.eventbrite.com/d/united-states/atv/', 'jsonld', 'offroad',
   '{atv,utv,sxs,side by side,off-road,offroad,ohv,mud,trail ride}'),
  ('Lightning Customs: Motorcycle Events', 'https://www.lightningcustoms.com/wp-json/tribe/events/v1/events', 'tribe', 'motorcycle', '{}'),
  ('Eventbrite: Motorcycle Rallies', 'https://www.eventbrite.com/d/united-states/motorcycle-rally/', 'jsonld', 'motorcycle',
   '{motorcycle,biker,bike week,bike night,bike rally,bike show,harley,h.o.g.,hog chapter,poker run,adv rally,dual sport,moto}'),
  ('Eventbrite: Poker Runs', 'https://www.eventbrite.com/d/united-states/poker-run/', 'jsonld', 'motorcycle',
   '{motorcycle,biker,bike,harley,h.o.g.,motorcycle poker run}'),
  ('American Collectors: Car Shows and Cruises', 'https://americancollectors.com/wp-json/tribe/events/v1/events', 'tribe', 'road_trip', '{}'),
  ('Eventbrite: Car Shows', 'https://www.eventbrite.com/d/united-states/car-show/', 'jsonld', 'road_trip',
   '{car show,auto show,cars and coffee,cars & coffee,cruise in,cruise-in,cruise night,car club,road rally,road trip,classic car,hot rod,truck show,car meet}'),
  ('Eventbrite: Cars and Coffee', 'https://www.eventbrite.com/d/united-states/cars-and-coffee/', 'jsonld', 'road_trip',
   '{cars and coffee,cars & coffee,car show,car meet,cruise in,cruise-in}'),
  ('Eventbrite: Snowmobile', 'https://www.eventbrite.com/d/united-states/snowmobile/', 'jsonld', 'snowmobile',
   '{snowmobile,snowmobiling,snowmobiler,sled,snocross,snow cross,radar run,ride-in,ride in,vintage sled}')
on conflict (url) do nothing;

-- ---------------------------------------------------------------------------
-- Every 3 hours, when pg_cron and pg_net are switched on: call the finder with the same Vault
-- secrets as ride chat push (onmylead_push_url's server, onmylead_push_secret). Each run reads the
-- sources not read in the last 20 hours, oldest first, for up to about two minutes, so every source
-- is read once a day however long the place lookups take. Without them nothing is scheduled, and
-- Find Now on Admin > Web Events still works.
-- ---------------------------------------------------------------------------
create or replace function web_events_nightly()
returns void language plpgsql security definer set search_path = public as $$
declare
  v_url text;
  v_secret text;
begin
  if not web_events_on() then return; end if;
  if to_regclass('vault.decrypted_secrets') is null or to_regnamespace('net') is null then return; end if;
  execute $q$select decrypted_secret from vault.decrypted_secrets where name = 'onmylead_push_url'$q$ into v_url;
  execute $q$select decrypted_secret from vault.decrypted_secrets where name = 'onmylead_push_secret'$q$ into v_secret;
  if v_url is null or v_secret is null then return; end if;
  execute $q$select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 150000)$q$
    using regexp_replace(v_url, '/functions/v1/.*$', '') || '/functions/v1/find-web-events',
          jsonb_build_object('action', 'run'),
          jsonb_build_object('Content-Type', 'application/json', 'x-onmylead-push-secret', v_secret);
exception when others then
  raise warning 'web_events_nightly: %', sqlerrm;
end;
$$;
revoke execute on function web_events_nightly() from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('onmylead-web-events', '17 */3 * * *', 'select public.web_events_nightly()');
  end if;
end $$;
