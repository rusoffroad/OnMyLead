-- Events Found on the Web: a day of finds showed dealer calendars' in-store holiday filler passing
-- as events ("FREE Gift Wrapping", "Paint & Sip Party", "Shopping Event").
-- The finder now drops them (STORE_FILLER in supabase/functions/_shared/web-events.ts); this hides
-- the ones already saved, the same way an admin hides one (Show Again in Admin > Events brings one
-- back). Only finder events (source 'web'). Backward compatible: data only, plus one helper.

create or replace function web_event_store_filler(p_title text)
returns boolean language sql immutable set search_path = public as $$
  select coalesce(lower(p_title), '') ~ '\y(gift wrapping|paint (&|and|n|''n'') sip|shopping (event|night|party|spree))\y';
$$;
revoke execute on function web_event_store_filler(text) from public, anon, authenticated;

update rider_events
   set hidden_at = now(), hidden_reason = 'Store promotion, not an event (finder filter)'
 where source = 'web' and owner_id is null and hidden_at is null
   and web_event_store_filler(title);
