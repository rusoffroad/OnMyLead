-- More Harley-Davidson dealers whose events pages the finder can read, starting with Gruene
-- Harley-Davidson in New Braunfels, Texas. The reader now also picks up Dealer Spike events that
-- have a picture (their block has a different class, so it used to skip them) and reads the dealer's
-- address from the card in the page header, so those events land on the map.

insert into web_event_sources (name, url, kind, activity, keywords, state) values
  ('Harley-Davidson of Scottsdale', 'https://www.hdofscottsdale.com/--xlistevents', 'dealerspike', 'motorcycle', '{}', 'AZ'),
  ('Riverside Harley-Davidson', 'https://riversideharley.com/events', 'room58', 'motorcycle', '{}', 'CA'),
  ('Adamec Harley-Davidson', 'https://www.adamecharley.com/--xlistevents', 'dealerspike', 'motorcycle', '{}', 'FL'),
  ('Bruce Rossmeyer''s Daytona Harley-Davidson', 'https://www.daytonaharleydavidson.com/--xlistevents', 'dealerspike', 'motorcycle', '{}', 'FL'),
  ('Chicago Harley-Davidson', 'https://chicagoharley.com/events', 'room58', 'motorcycle', '{}', 'IL'),
  ('Motown Harley-Davidson', 'https://motownharley.com/events', 'room58', 'motorcycle', '{}', 'MI'),
  ('Harley-Davidson of Asheville', 'https://www.hdofasheville.com/--xlistevents', 'dealerspike', 'motorcycle', '{}', 'NC'),
  ('Las Vegas Harley-Davidson', 'https://www.lasvegasharleydavidson.com/About/Events', 'dx1', 'motorcycle', '{}', 'NV'),
  ('Red Rock Harley-Davidson', 'https://redrockharley.com/events', 'room58', 'motorcycle', '{}', 'NV'),
  ('Low Country Harley-Davidson', 'https://www.lowcountryharley.com/--xlistevents', 'dealerspike', 'motorcycle', '{}', 'SC'),
  ('Myrtle Beach Harley-Davidson', 'https://www.myrtlebeachharley.com/--xlistevents', 'dealerspike', 'motorcycle', '{}', 'SC'),
  ('Cowboy Harley-Davidson of Austin', 'https://www.cowboyharleyaustin.com/events-calendar-harley-davidson-dealership--xlistevents', 'dealerspike', 'motorcycle', '{}', 'TX'),
  ('Gruene Harley-Davidson', 'https://www.grueneharley.com/--xlistevents', 'dealerspike', 'motorcycle', '{}', 'TX'),
  ('Javelina Harley-Davidson', 'https://www.javelinaharley.com/--xlistevents', 'dealerspike', 'motorcycle', '{}', 'TX')
on conflict (url) do nothing;

-- Read every Dealer Spike source again on the next hourly run, so the events the old reader skipped
-- show up today instead of tomorrow.
update web_event_sources set last_run_at = null where kind = 'dealerspike';
