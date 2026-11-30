-- 4.1 is live on Google Play and released by Apple (Chris, 2026-11-30: "Go"): switch on Events
-- Near You, the at-most-weekly push about one new event within 50 miles (20261128500000_events_near_push.sql).
-- Same as flipping `events_near_push` on Admin > Features; turning it back off there stops the pushes.
-- Only riders on 4.1 have an area saved, and 4.1 has the off switch.
update app_settings
set value = value || '{"events_near_push": true}'::jsonb
where key = 'flags' and jsonb_typeof(value) = 'object';

insert into app_settings (key, value) values ('flags', '{"events_near_push": true}'::jsonb)
on conflict (key) do nothing;
