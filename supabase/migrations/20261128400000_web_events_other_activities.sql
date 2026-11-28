-- More sources for the activities besides Harley dealers (Chris 2026-11-28: powersports dealers and
-- "things like that"). About 400 powersports, snowmobile and off-road dealer, park, club and
-- association sites were checked with scripts/web-events/discover.mjs. Nearly all dealers have an
-- events page that is empty (they post on Facebook), so these are the ones with events to read.
-- The two county and area calendars list everything in town, so they keep only riding events.

insert into web_event_sources (name, url, kind, activity, keywords, state) values
  ('Alaska State Snowmobile Association', 'https://alaskasnow.org/wp-json/tribe/events/v1/events', 'tribe', 'snowmobile', '{}', 'AK'),
  ('Top Trails', 'https://toptrails.net/wp-json/tribe/events/v1/events', 'tribe', 'offroad', '{}', 'AL'),
  ('Black Mountain Off-Road Adventure Area', 'https://harlancountytrails.com/wp-json/tribe/events/v1/events', 'tribe', 'offroad',
    '{ride,atv,utv,sxs,side-by-side,jeep,off-road,offroad,trail,crawl,mud,4x4}', 'KY'),
  ('Silver Lake Sand Dunes', 'https://thinkdunes.com/wp-json/tribe/events/v1/events', 'tribe', 'offroad',
    '{jeep,orv,off-road,offroad,atv,utv,4x4}', 'MI'),
  ('RideNow Chandler', 'https://www.ridenowchandler.com/--xlistevents', 'dealerspike', 'offroad', '{}', 'AZ'),
  ('BMW Motorcycle Owners of America', 'https://bmwmoa.org/wp-json/tribe/events/v1/events', 'tribe', 'motorcycle', '{}', null)
on conflict (url) do nothing;
