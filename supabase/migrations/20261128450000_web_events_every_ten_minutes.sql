-- The finder ran once an hour for two minutes, so 60 new sources took most of a day to be read for
-- the first time (Chris added Gruene Harley-Davidson and didn't see its events). It now runs every
-- ten minutes. Each source is still read about once a day, and a run with nothing due does nothing.
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('onmylead-web-events', '7-57/10 * * * *', 'select public.web_events_nightly()');
  end if;
end $$;
