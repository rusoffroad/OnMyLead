-- Events Found on the Web (20261128100000_web_events.sql). Runs after events_test.sql and
-- admin_test.sql (run_local.sh), reusing Eve (e0e01, Pro), Rita (e0e03, Free) and the admin ad01.

-- privacy_test.sql grants every function to riders; put back the migration's own grants.
revoke execute on function web_events_ingest(uuid, jsonb, uuid), web_source_ran(uuid, boolean, text, int, int), web_events_on(),
  web_event_duplicate(text, text, text, timestamptz, double precision, double precision), web_event_problem(jsonb),
  events_cards(text, double precision, double precision, int, text, boolean), web_events_nightly() from anon, authenticated;
revoke execute on function request_web_event_change(uuid, text, text), event_link_import_check(), admin_web_sources(),
  admin_save_web_source(uuid, jsonb), admin_delete_web_source(uuid), admin_web_requests(text), admin_resolve_web_request(uuid, boolean) from anon;
revoke select, insert, update, delete on web_event_sources, web_event_geocodes, web_event_requests from authenticated;

-- Dates a set number of days from now, so the test never ages out (found events must be within 400 days).
create function pg_temp.wd(p_days int, p_hours int default 0) returns text language sql stable as $$
  select to_char((date_trunc('day', now()) + make_interval(days => p_days, hours => 15 + p_hours)) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
$$;

-- W1. The finder saves strict, upcoming events only, and a second run updates instead of adding.
create temp table wf (k text, r jsonb);
insert into wf values ('rows', jsonb_build_array(
  jsonb_build_object('key', 'test.example|1|2030-06-01', 'title', 'Moab Jeep Jamboree', 'details', 'Trail rides all weekend.',
    'starts_at', pg_temp.wd(60), 'ends_at', pg_temp.wd(62), 'location_name', 'Spanish Trail Arena',
    'location_address', '3641 S Hwy 191, Moab, UT', 'lat', 38.53, 'lng', -109.5, 'state', 'UT',
    'website_url', 'https://test.example/jamboree', 'source_url', 'https://test.example/events/1', 'source_site', 'test.example', 'activity', 'offroad'),
  jsonb_build_object('key', 'test.example|2|2030-06-01', 'title', 'No Place Rally', 'starts_at', pg_temp.wd(60),
    'location_name', 'Somewhere', 'source_url', 'https://test.example/events/2', 'activity', 'offroad'),
  jsonb_build_object('key', 'test.example|3|2020-06-01', 'title', 'Old Rally', 'starts_at', '2020-06-01T15:00:00Z',
    'location_name', 'Moab', 'lat', 38.5, 'lng', -109.5, 'source_url', 'https://test.example/events/3', 'activity', 'offroad'),
  jsonb_build_object('key', 'test.example|4|2030-07-01', 'title', 'Sled Run', 'starts_at', pg_temp.wd(90),
    'ends_at', pg_temp.wd(150), 'location_name', 'Eagle River', 'lat', 45.9, 'lng', -89.2,
    'source_url', 'https://test.example/events/4', 'activity', 'snowmobile')));
do $$
declare o jsonb := web_events_ingest(null, (select r from wf));
begin
  if (o -> 0 ->> 'result') <> 'added' or (o -> 0 ->> 'needs_photo')::boolean is not true then raise exception 'FAIL: W1 good event not added: %', o; end if;
  if (o -> 1 ->> 'result') <> 'skipped' or (o -> 1 ->> 'reason') <> 'place not found on the map' then raise exception 'FAIL: W1 event without coordinates: %', o -> 1; end if;
  if (o -> 2 ->> 'reason') <> 'over' then raise exception 'FAIL: W1 past event: %', o -> 2; end if;
  if (o -> 3 ->> 'reason') <> 'longer than 31 days' then raise exception 'FAIL: W1 long event: %', o -> 3; end if;
  o := web_events_ingest(null, (select jsonb_build_array(jsonb_set(r -> 0, '{title}', '"Moab Jeep Jamboree 2030"')) from wf));
  if (o -> 0 ->> 'result') <> 'updated' then raise exception 'FAIL: W1 second run added again: %', o; end if;
  if (select count(*) from rider_events where found_key = 'test.example|1|2030-06-01') <> 1 then raise exception 'FAIL: W1 duplicate rows'; end if;
  if (select title from rider_events where found_key = 'test.example|1|2030-06-01') <> 'Moab Jeep Jamboree 2030' then raise exception 'FAIL: W1 not refreshed'; end if;
  if (select owner_id is not null or source <> 'web' from rider_events where found_key = 'test.example|1|2030-06-01') then raise exception 'FAIL: W1 found event has an owner'; end if;
end $$;

-- W2. The same event found on another site is a repeat, not a second event.
do $$
declare o jsonb := web_events_ingest(null, jsonb_build_array(jsonb_build_object('key', 'other.example|9|2030-06-01',
  'title', 'The 2030 Moab Jeep Jamboree', 'starts_at', pg_temp.wd(60, 1), 'location_name', 'Moab', 'lat', 38.6, 'lng', -109.55,
  'source_url', 'https://other.example/e/9', 'activity', 'offroad')));
begin
  if (o -> 0 ->> 'result') <> 'duplicate' then raise exception 'FAIL: W2 repeat added: %', o; end if;
end $$;

create temp table wid (k int, id uuid);
grant select on wid to authenticated, anon;
insert into wid select 1, id from rider_events where found_key = 'test.example|1|2030-06-01';

-- W3. Riders and the finder can't call the finder's functions.
select as_user('00000000-0000-0000-0000-0000000e0e03');
set role authenticated;
select expect_refused($q$select web_events_ingest(null, '[]')$q$, 'a rider called web_events_ingest');
select expect_refused($q$select admin_web_sources()$q$, 'a rider read the web sources');
select expect_refused($q$select admin_resolve_web_request(gen_random_uuid(), true)$q$, 'a rider resolved a request');
reset role;

-- W4. Old builds' events_list leaves found events out; events_list_v2 has them, tagged, unless the
-- rider switched them off, and only for the activity asked for.
select as_user('00000000-0000-0000-0000-0000000e0e03');
set role authenticated;
do $$
declare v jsonb;
begin
  if exists (select 1 from jsonb_array_elements(events_list('upcoming')) x where x ->> 'title' like 'Moab Jeep Jamboree%') then
    raise exception 'FAIL: W4 events_list lists a found event';
  end if;
  if exists (select 1 from jsonb_array_elements(events_list_for('offroad', 'upcoming')) x where x ->> 'title' like 'Moab Jeep Jamboree%') then
    raise exception 'FAIL: W4 events_list_for lists a found event';
  end if;
  select x into v from jsonb_array_elements(events_list_v2('offroad', 'upcoming')) x where x ->> 'title' like 'Moab Jeep Jamboree%';
  if v is null then raise exception 'FAIL: W4 events_list_v2 misses the found event'; end if;
  if v ->> 'source' <> 'web' or v ->> 'source_site' <> 'test.example' then raise exception 'FAIL: W4 card not tagged: %', v; end if;
  if exists (select 1 from jsonb_array_elements(events_list_v2('offroad', 'upcoming', null, null, null, false)) x where x ->> 'source' <> 'rider') then
    raise exception 'FAIL: W4 switched off but still listed';
  end if;
  if exists (select 1 from jsonb_array_elements(events_list_v2('snowmobile', 'upcoming')) x where x ->> 'title' like 'Moab Jeep%') then
    raise exception 'FAIL: W4 wrong activity';
  end if;
  -- Rider events are still in the new list.
  if not exists (select 1 from jsonb_array_elements(events_list_v2(null, 'upcoming')) x where x ->> 'source' = 'rider') then
    raise exception 'FAIL: W4 rider events missing from events_list_v2';
  end if;
  -- The page says where it came from.
  v := event_detail((select id::text from wid where k = 1));
  if v ->> 'source' <> 'web' or v ->> 'source_url' <> 'https://test.example/events/1' or (v ->> 'claimed')::boolean then
    raise exception 'FAIL: W4 event_detail source: %', v;
  end if;
  if v -> 'owner' <> 'null'::jsonb then raise exception 'FAIL: W4 found event shows an owner'; end if;
end $$;
reset role;

-- W5. The Admin > Features switch hides them everywhere.
update app_settings set value = value || '{"web_events": false}' where key = 'flags';
insert into app_settings (key, value) select 'flags', '{"web_events": false}' where not exists (select 1 from app_settings where key = 'flags');
set role anon;
do $$ begin
  if exists (select 1 from jsonb_array_elements(events_list_v2(null, 'upcoming')) x where x ->> 'source' <> 'rider') then
    raise exception 'FAIL: W5 flag off but listed';
  end if;
end $$;
reset role;
update app_settings set value = value - 'web_events' where key = 'flags';
set role anon;
do $$ begin
  if not exists (select 1 from jsonb_array_elements(events_list_v2(null, 'upcoming')) x where x ->> 'source' = 'web') then
    raise exception 'FAIL: W5 signed out riders do not see found events';
  end if;
end $$;
reset role;

-- W6. Any rider adds a ride they organize to an unclaimed found event and RSVPs; nobody adds
-- someone else's ride, and only hosts add rides to a rider's event (as before).
select as_user('00000000-0000-0000-0000-0000000e0e01');
insert into rides (id, organizer_id, name, meet_at, meet_area_lat, meet_area_lng, visibility)
values ('00000000-0000-0000-0000-0000000e0b01', '00000000-0000-0000-0000-0000000e0e01', 'Jamboree Group Ride', pg_temp.wd(61)::timestamptz, 38.58, -109.52, 'public');
set role authenticated;
select link_event_ride((select id from wid where k = 1), '00000000-0000-0000-0000-0000000e0b01', null);
reset role;
select as_user('00000000-0000-0000-0000-0000000e0e03');
set role authenticated;
select rsvp_event((select id from wid where k = 1), 'going');
select expect_refused($q$select link_event_ride((select id from wid where k = 1), '00000000-0000-0000-0000-0000000e0a01', null)$q$, 'a rider added someone else''s ride');
select expect_refused($q$select link_event_ride((select id from pr_ids), '00000000-0000-0000-0000-0000000e0b01', null)$q$, 'a rider added a ride to a rider''s event');
do $$ begin
  if jsonb_array_length(event_detail((select id::text from wid where k = 1)) -> 'rides') <> 1 then
    raise exception 'FAIL: W6 ride not on the event';
  end if;
  if (event_detail((select id::text from wid where k = 1)) -> 'rsvp' ->> 'mine') <> 'going' then raise exception 'FAIL: W6 rsvp'; end if;
end $$;
reset role;

-- W7. Claim This Event waits for the admin; approving makes the rider the owner and drops the tag.
select as_user('00000000-0000-0000-0000-0000000e0e01');
set role authenticated;
select expect_refused($q$select request_web_event_change((select id from wid where k = 1), 'claim', '')$q$, 'a claim without a note');
select request_web_event_change((select id from wid where k = 1), 'claim', 'I run the Jamboree');
select expect_refused($q$select request_web_event_change((select id from pr_ids), 'remove', null)$q$, 'removal of a rider''s event');
do $$ begin
  if (event_detail((select id::text from wid where k = 1)) -> 'my_requests') <> '["claim"]'::jsonb then
    raise exception 'FAIL: W7 open claim not shown';
  end if;
end $$;
reset role;
insert into wid select 7, id from web_event_requests where kind = 'claim' and status = 'open' limit 1;
select as_admin_session('00000000-0000-0000-0000-00000000ad01', 'aal2');
set role authenticated;
select admin_resolve_web_request((select id from wid where k = 7), true);
do $$ begin
  if jsonb_array_length(admin_web_requests('approved')) < 1 then raise exception 'FAIL: W7 approved claim not listed'; end if;
  if jsonb_array_length(admin_web_sources()) < 5 then raise exception 'FAIL: W7 seeded sources missing'; end if;
  if (select count(*) from jsonb_array_elements(admin_events('web') -> 'rows')) < 1 then raise exception 'FAIL: W7 admin web filter'; end if;
end $$;
reset role;
select as_user('00000000-0000-0000-0000-0000000e0e01');
set role authenticated;
do $$
declare v jsonb := event_detail((select id::text from wid where k = 1));
begin
  if not (v ->> 'am_owner')::boolean or v ->> 'source' <> 'rider' or not (v ->> 'claimed')::boolean then raise exception 'FAIL: W7 claim not applied: %', v; end if;
end $$;
-- The finder no longer changes a claimed event.
reset role;
do $$
declare o jsonb := web_events_ingest(null, (select jsonb_build_array(jsonb_set(r -> 0, '{title}', '"Renamed by the finder"')) from wf));
begin
  if (select title from rider_events where found_key = 'test.example|1|2030-06-01') = 'Renamed by the finder' then raise exception 'FAIL: W7 finder edited a claimed event'; end if;
end $$;

-- W8. Ask to Remove hides a found event at once, and the finder never brings it back.
do $$ begin
  perform web_events_ingest(null, jsonb_build_array(jsonb_build_object('key', 'test.example|5|2030-08-01', 'title', 'Hill Climb Weekend',
    'starts_at', pg_temp.wd(120), 'location_name', 'Pocahontas County', 'lat', 38.2, 'lng', -80.1,
    'source_url', 'https://test.example/events/5', 'activity', 'offroad')));
end $$;
insert into wid select 5, id from rider_events where found_key = 'test.example|5|2030-08-01';
select as_user('00000000-0000-0000-0000-0000000e0e03');
set role authenticated;
select request_web_event_change((select id from wid where k = 5), 'remove', 'I am the organizer');
do $$ begin
  if exists (select 1 from jsonb_array_elements(events_list_v2(null, 'upcoming')) x where x ->> 'title' = 'Hill Climb Weekend') then
    raise exception 'FAIL: W8 removed event still listed';
  end if;
end $$;
reset role;
do $$
declare o jsonb := web_events_ingest(null, jsonb_build_array(jsonb_build_object('key', 'test.example|5|2030-08-01', 'title', 'Hill Climb Weekend',
    'starts_at', pg_temp.wd(120), 'location_name', 'Pocahontas County', 'lat', 38.2, 'lng', -80.1,
    'source_url', 'https://test.example/events/5', 'activity', 'offroad')));
begin
  if (o -> 0 ->> 'result') <> 'removed' then raise exception 'FAIL: W8 finder result %', o; end if;
  if (select hidden_at is null from rider_events where found_key = 'test.example|5|2030-08-01') then raise exception 'FAIL: W8 brought back'; end if;
end $$;

-- W9. Paste an Event Link is Pro: a Free rider is refused, a Pro rider passes.
select as_user('00000000-0000-0000-0000-0000000e0e03');
set role authenticated;
select expect_refused($q$select event_link_import_check()$q$, 'a Free rider imported a link');
reset role;
select as_user('00000000-0000-0000-0000-0000000e0e01');
set role authenticated;
select event_link_import_check();
reset role;
do $$
declare o jsonb := web_events_ingest(null, jsonb_build_array(jsonb_build_object('key', 'link|https://www.facebook.com/events/123', 'title', 'Bike Night',
    'starts_at', pg_temp.wd(125), 'location_name', 'Main Street Saloon', 'lat', 35.1, 'lng', -90.0,
    'source_url', 'https://www.facebook.com/events/123', 'source_site', 'Facebook', 'activity', 'motorcycle')), '00000000-0000-0000-0000-0000000e0e01');
begin
  if (select source <> 'link' or found_by <> '00000000-0000-0000-0000-0000000e0e01' or owner_id is not null from rider_events where id = (o -> 0 ->> 'id')::uuid) then
    raise exception 'FAIL: W9 pasted link saved wrong';
  end if;
end $$;

-- W10. A rider event can never lose its owner.
select expect_refused($q$update rider_events set owner_id = null where source = 'rider' and title = 'RUS Offroad Fall Rally'$q$, 'a rider event without an owner');

-- W11. The tighter filter (20261128200000) names what isn't a riding event.
do $$
begin
  if not web_event_not_riding('ATV Workshop: Know Your Margins') or not web_event_not_riding('Roadies Play Off Road Trip: Nashville SC at Cincinnati')
     or not web_event_not_riding('Pitch Practice- ATV Sylvan') or not web_event_not_riding('Anything', 'Atlanta Tech Village - Sylvan')
     or not web_event_not_riding('Jeep Sessions Season 1 Premiere') or not web_event_not_riding('Bikepacking 101') then
    raise exception 'FAIL: W11 a non-riding title passed';
  end if;
  if web_event_not_riding('Bayou Jeep Bash 2027') or web_event_not_riding('Tillman Ranch Trail Ride & Bonfire', '3161 Cedar Springs Rd')
     or web_event_not_riding('Mid-America Offroad') or web_event_not_riding('Bike Night') then
    raise exception 'FAIL: W11 a riding event was flagged';
  end if;
end $$;

-- W12. Dealer website kinds and a source's state (20261128200000).
reset role;
insert into web_event_sources (name, url, kind, activity, state) values ('Test Dealer', 'https://dealer.example.com/events', 'room58', 'motorcycle', 'TX');
do $$
begin
  if (select state from web_event_sources where url = 'https://dealer.example.com/events') <> 'TX' then raise exception 'FAIL: W12 state'; end if;
  if (select count(*) from web_event_sources where kind in ('room58', 'dx1', 'dealerspike')) < 30 then raise exception 'FAIL: W12 dealer sources not seeded'; end if;
end $$;
select expect_refused($q$insert into web_event_sources (name, url, kind, activity) values ('Bad', 'https://bad.example.com', 'scrape', 'motorcycle')$q$, 'an unknown kind of source');
select expect_refused($q$insert into web_event_sources (name, url, kind, activity, state) values ('Bad', 'https://bad2.example.com', 'dx1', 'motorcycle', 'Texas')$q$, 'a state that is not two letters');
delete from web_event_sources where url = 'https://dealer.example.com/events';

-- W13. With a location and no distance limit, found events far away come after the rest.
reset role;
do $$
declare
  o jsonb := web_events_ingest(null, jsonb_build_array(
    jsonb_build_object('key', 'w13|far', 'title', 'Far Away Jeep Bash', 'starts_at', pg_temp.wd(2), 'location_name', 'Wildwood Boardwalk', 'lat', 38.99, 'lng', -74.81,
      'source_url', 'https://example.org/far', 'source_site', 'example.org', 'activity', 'offroad'),
    jsonb_build_object('key', 'w13|near', 'title', 'Nearby Trail Day', 'starts_at', pg_temp.wd(40), 'location_name', 'Sand Flats', 'lat', 38.58, 'lng', -109.52,
      'source_url', 'https://example.org/near', 'source_site', 'example.org', 'activity', 'offroad')));
  l jsonb := events_cards('upcoming', 38.57, -109.55, null, 'offroad', true);
  far int; near int;
begin
  select min(i) into far from generate_series(0, jsonb_array_length(l) - 1) i where l -> i ->> 'title' = 'Far Away Jeep Bash';
  select min(i) into near from generate_series(0, jsonb_array_length(l) - 1) i where l -> i ->> 'title' = 'Nearby Trail Day';
  if far is null or near is null or far < near then raise exception 'FAIL: W13 far found event ahead of a near one (far %, near %)', far, near; end if;
  if jsonb_array_length(events_cards('upcoming', 38.57, -109.55, 100, 'offroad', true)) >= jsonb_array_length(l) then raise exception 'FAIL: W13 distance limit'; end if;
end $$;

-- W14. Events Near You (20261128500000_events_near_push.sql): looking at Events keeps a rounded area,
-- the weekly push picks one new nearby event, only when the feature is on, and never twice.
reset role;
revoke execute on function events_near_send(), event_near_pick(uuid), events_near_push_on(), push_batch_events_near(jsonb) from anon, authenticated;
revoke select, insert, update, delete on rider_event_areas, event_near_pushes from anon, authenticated;
insert into push_tokens (user_id, token, platform) values ('00000000-0000-0000-0000-0000000e0e03', 'tok-rita-events-near-000000', 'ios') on conflict do nothing;
select as_user('00000000-0000-0000-0000-0000000e0e03');
set role authenticated;
select jsonb_array_length(events_list_v2('offroad', 'upcoming', 38.5733, -109.5498, 50, true)) > 0 as listed;
select expect_refused($q$select * from rider_event_areas$q$, 'a rider reading saved areas');
select expect_refused($q$select events_near_send()$q$, 'a rider running the Events Near You timer');
reset role;
do $$
declare
  v_rita uuid := '00000000-0000-0000-0000-0000000e0e03';
  a rider_event_areas;
  v_pick uuid;
  v_title text;
  n int;
begin
  select * into a from rider_event_areas where user_id = v_rita;
  if a.lat <> 38.6 or a.lng <> -109.5 or a.activity <> 'offroad' then raise exception 'FAIL: W14 area not rounded to a tenth: %', a; end if;
  -- Switched off (Admin > Features), nothing goes out. 20261130000000 turned it on, so switch it off
  -- here; otherwise this check failed between 10 AM and 6 PM Central, when the push is allowed to send.
  update app_settings set value = value || '{"events_near_push": false}'::jsonb where key = 'flags';
  if events_near_send() <> 0 or exists (select 1 from event_near_pushes) then raise exception 'FAIL: W14 sent while the feature is off'; end if;
  update app_settings set value = value || '{"events_near_push": true}'::jsonb where key = 'flags';
  -- "Nearby Trail Day" (W13: 40 days out, a few miles away, just added) is the pick; the far one never is.
  v_pick := event_near_pick(v_rita);
  select title into v_title from rider_events where id = v_pick;
  if v_title is distinct from 'Nearby Trail Day' then raise exception 'FAIL: W14 picked %', v_title; end if;
  -- The push itself: needs the sent row, opens the event, says how far.
  if exists (select 1 from push_batch_events_near(jsonb_build_object('type', 'event_near', 'event', v_pick, 'user', v_rita))) then
    raise exception 'FAIL: W14 a push with no sent row';
  end if;
  insert into event_near_pushes (user_id, event_id) values (v_rita, v_pick);
  select count(*) into n from push_batch_events_near(jsonb_build_object('type', 'event_near', 'event', v_pick, 'user', v_rita)) b
    where b.title = 'Near You: Nearby Trail Day' and b.data ->> 'type' = 'event_invite' and (b.data ->> 'near')::boolean and b.body like '%mi away. Tap to see the event.';
  if n <> 1 then raise exception 'FAIL: W14 push wording or data'; end if;
  -- Told once: the same event is never picked again.
  if event_near_pick(v_rita) is not distinct from v_pick then raise exception 'FAIL: W14 picked the same event twice'; end if;
  -- A rider who turned found events off isn't told about one.
  delete from event_near_pushes;
  insert into rider_settings (user_id, settings) values (v_rita, '{"events.webFound.v1": {"v": "off", "at": 1}}')
    on conflict (user_id) do update set settings = excluded.settings;
  if event_near_pick(v_rita) is not null then raise exception 'FAIL: W14 found event picked with found events off'; end if;
  delete from rider_settings where user_id = v_rita;
  -- Turning Events Near You off stops the push and forgets the area.
  insert into notification_settings (user_id, events_near_you) values (v_rita, false)
    on conflict (user_id) do update set events_near_you = false;
  if exists (select 1 from rider_event_areas where user_id = v_rita) then raise exception 'FAIL: W14 area kept after turning it off'; end if;
end $$;
select as_user('00000000-0000-0000-0000-0000000e0e03');
set role authenticated;
select jsonb_array_length(events_list_v2('offroad', 'upcoming', 38.5733, -109.5498, 50, true)) > 0 as listed;
reset role;
do $$ begin
  if exists (select 1 from rider_event_areas where user_id = '00000000-0000-0000-0000-0000000e0e03') then raise exception 'FAIL: W14 area saved while Events Near You is off'; end if;
end $$;
update notification_settings set events_near_you = true where user_id = '00000000-0000-0000-0000-0000000e0e03';
delete from push_tokens where token = 'tok-rita-events-near-000000';

-- W15. Store filler (20261129100000_web_events_store_filler.sql).
do $$ begin
  if not web_event_store_filler('FREE Gift Wrapping & Hot Cocoa') or not web_event_store_filler('Ladies'' Night Out Paint & Sip Party')
     or not web_event_store_filler('Guys Night Out Shopping Event') then raise exception 'FAIL: W15 store filler kept'; end if;
  if web_event_store_filler('Photos With Santa') or web_event_store_filler('Annual Polar Bear Run') or web_event_store_filler('Holiday Open House') then
    raise exception 'FAIL: W15 a real event dropped'; end if;
end $$;

select 'web_events_test passed' as result;
