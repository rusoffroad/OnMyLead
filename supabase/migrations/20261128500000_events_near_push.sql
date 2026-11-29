-- Events Near You (Chris, 2026-11-28: "send a push notification if an event is found within 50 miles
-- of the rider ... a way to get the user back in the app, without annoying them. Allow them to
-- easily turn that off").
--
-- At most one push a week per rider, about one new event within 50 miles of where they last looked
-- at Events, sent in the daytime where they are and never in their quiet hours. The switch is
-- Events Near You in Settings > Notifications (app 4.1); Account notifications off also stops it,
-- which is the off switch for older app builds.
--
-- Ships OFF: Admin > Features flag `events_near_push`. Turn it on once 4.1 (which has the switch) is
-- live in both stores.
--
-- Where a rider is: Events already sends the phone's position to list events nearest first. From
-- now on events_list_v2 keeps that position for the signed-in rider, rounded to a tenth of a degree
-- (about 7 miles), in a table nobody but the server reads. A rider who turns Events Near You off has
-- their row deleted and no new one saved.

alter table notification_settings add column if not exists events_near_you boolean not null default true;

create table if not exists rider_event_areas (
  user_id uuid primary key references auth.users (id) on delete cascade,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  activity text check (activity is null or activity ~ '^[a-z][a-z_]{1,23}$'),
  updated_at timestamptz not null default now()
);
alter table rider_event_areas enable row level security;
revoke all on rider_event_areas from public, anon, authenticated;

-- One row per push sent, so a rider hears about an event once and at most once a week.
create table if not exists event_near_pushes (
  user_id uuid not null references auth.users (id) on delete cascade,
  event_id uuid not null references rider_events (id) on delete cascade,
  sent_at timestamptz not null default now(),
  primary key (user_id, event_id)
);
create index if not exists event_near_pushes_recent_idx on event_near_pushes (user_id, sent_at desc);
alter table event_near_pushes enable row level security;
revoke all on event_near_pushes from public, anon, authenticated;

create or replace function events_near_push_on()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select (value ->> 'events_near_push')::boolean from app_settings where key = 'flags'), false);
$$;
revoke execute on function events_near_push_on() from public, anon, authenticated;

-- The same list as before; a signed-in rider's rounded position is kept for Events Near You.
create or replace function events_list_v2(p_activity text default null, p_scope text default 'upcoming',
                                          p_lat double precision default null, p_lng double precision default null,
                                          p_miles int default null, p_web boolean default true)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  v_me uuid := auth.uid();
begin
  if v_me is not null and p_scope = 'upcoming' and p_lat between -90 and 90 and p_lng between -180 and 180 then
    begin
      if coalesce((select s.events_near_you from notification_settings s where s.user_id = v_me), true) then
        insert into rider_event_areas as a (user_id, lat, lng, activity)
        values (v_me, round(p_lat::numeric, 1), round(p_lng::numeric, 1),
                case when p_activity ~ '^[a-z][a-z_]{1,23}$' then p_activity end)
        on conflict (user_id) do update
          set lat = excluded.lat, lng = excluded.lng, activity = excluded.activity, updated_at = now()
          where a.lat <> excluded.lat or a.lng <> excluded.lng or a.activity is distinct from excluded.activity
             or a.updated_at < now() - interval '1 day';
      end if;
    exception when others then
      null; -- the list matters more than the note of where it was asked from
    end;
  end if;
  return events_cards(p_scope, p_lat, p_lng, p_miles, p_activity, p_web);
end;
$$;
revoke execute on function events_list_v2(text, text, double precision, double precision, int, boolean) from public;
grant execute on function events_list_v2(text, text, double precision, double precision, int, boolean) to anon, authenticated;

-- Turning Events Near You off forgets where the rider was.
create or replace function events_near_forget()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not new.events_near_you then
    delete from rider_event_areas where user_id = new.user_id;
  end if;
  return new;
end;
$$;
drop trigger if exists notification_settings_events_near on notification_settings;
create trigger notification_settings_events_near after insert or update of events_near_you on notification_settings
  for each row execute function events_near_forget();

-- The newest-to-the-rider event worth a push: public, scheduled, 2 to 45 days out, added in the
-- last 14 days, within 50 miles, in the rider's activity, not theirs, not answered, not sent before.
-- Found events only for riders who haven't turned Events Found on the Web off.
create or replace function event_near_pick(p_user uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select e.id
  from rider_event_areas a
  join rider_events e on e.status = 'scheduled' and e.hidden_at is null and e.visibility = 'public'
  where a.user_id = p_user
    and e.area_lat is not null and e.area_lng is not null
    and e.starts_at between now() + interval '2 days' and now() + interval '45 days'
    and e.created_at > now() - interval '14 days'
    and e.owner_id is distinct from p_user
    and (a.activity is null or e.activity = a.activity)
    and (e.source = 'rider' or (web_events_on() and coalesce(
          (select rs.settings #>> '{events.webFound.v1,v}' from rider_settings rs where rs.user_id = p_user), 'on') <> 'off'))
    and miles_between(a.lat, a.lng, e.area_lat, e.area_lng) <= 50
    and not exists (select 1 from event_near_pushes p where p.user_id = p_user and p.event_id = e.id)
    and not exists (select 1 from rider_event_rsvps v where v.user_id = p_user and v.event_id = e.id)
  order by e.starts_at, e.id
  limit 1;
$$;
revoke execute on function event_near_pick(uuid) from public, anon, authenticated;

-- The hourly timer: riders who are due one (none in the last 7 days), where it is 10 AM to 6 PM,
-- outside their quiet hours, with a phone signed up and the switches on.
create or replace function events_near_send()
returns int language plpgsql security definer set search_path = public as $$
declare
  r record;
  v_event uuid;
  v_sent int := 0;
begin
  if not events_near_push_on() then return 0; end if;
  for r in
    select a.user_id
    from rider_event_areas a
    join auth.users u on u.id = a.user_id
    left join notification_settings s on s.user_id = a.user_id
    cross join lateral (select now() at time zone coalesce(s.time_zone, 'America/Chicago') as local) t
    where a.updated_at > now() - interval '120 days'
      and (u.banned_until is null or u.banned_until < now())
      and coalesce(s.events_near_you, true) and coalesce(s.account_push, true)
      and extract(hour from t.local) between 10 and 17
      and not (coalesce(s.quiet_hours, false) and in_quiet_window(
        s.quiet_start, s.quiet_end, (extract(hour from t.local) * 60 + extract(minute from t.local))::int))
      and exists (select 1 from push_tokens k where k.user_id = a.user_id)
      and not exists (select 1 from event_near_pushes p where p.user_id = a.user_id and p.sent_at > now() - interval '7 days')
    limit 500
  loop
    v_event := event_near_pick(r.user_id);
    continue when v_event is null;
    insert into event_near_pushes (user_id, event_id) values (r.user_id, v_event) on conflict do nothing;
    perform queue_push(jsonb_build_object('type', 'event_near', 'event', v_event, 'user', r.user_id));
    v_sent := v_sent + 1;
  end loop;
  return v_sent;
end;
$$;
revoke execute on function events_near_send() from public, anon, authenticated;

-- What to send, to whom (service role only, like push_batch): {"type":"event_near","event":id,"user":id}.
-- The tap data is an event invite's, so every app build with Events opens the event's page.
create or replace function push_batch_events_near(p_event jsonb)
returns table (user_id uuid, token text, platform text, title text, body text, thread_id text, data jsonb)
language plpgsql stable security invoker set search_path = public as $$
declare
  e rider_events;
  v_user uuid := (p_event ->> 'user')::uuid;
  v_zone text;
  v_miles int;
begin
  if current_user not in ('service_role', 'postgres') then
    raise exception 'not allowed';
  end if;
  if p_event ->> 'type' is distinct from 'event_near' then return; end if;
  select * into e from rider_events where id = (p_event ->> 'event')::uuid;
  if not found or e.status <> 'scheduled' or e.hidden_at is not null or e.visibility <> 'public' or e.starts_at < now() then return; end if;
  if not exists (select 1 from event_near_pushes p where p.user_id = v_user and p.event_id = e.id) then return; end if;
  select coalesce(s.time_zone, 'America/Chicago') into v_zone from notification_settings s where s.user_id = v_user;
  select round(miles_between(a.lat, a.lng, e.area_lat, e.area_lng))::int into v_miles from rider_event_areas a where a.user_id = v_user;

  return query
  select t.user_id, t.token, t.platform,
         left('Near You: ' || e.title, 80),
         to_char(e.starts_at at time zone coalesce(v_zone, 'America/Chicago'), 'FMDay, FMMonth FMDD')
           || case when nullif(btrim(e.location_name), '') is not null then ' at ' || left(e.location_name, 60) else '' end
           || case when v_miles is not null then ', about ' || greatest(v_miles, 1) || ' mi away' else '' end
           || '. Tap to see the event.',
         'events-near'::text,
         jsonb_build_object('type', 'event_invite', 'eventId', e.id, 'eventCode', e.share_code, 'near', true)
  from push_tokens t
  left join notification_settings s on s.user_id = t.user_id
  where t.user_id = v_user
    and coalesce(s.events_near_you, true) and coalesce(s.account_push, true);
end;
$$;
revoke execute on function push_batch_events_near(jsonb) from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function push_batch_events_near(jsonb), events_near_send(), event_near_pick(uuid), events_near_push_on() to service_role;
  end if;
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('onmylead-events-near', '43 * * * *', 'select public.events_near_send()');
  end if;
end $$;
